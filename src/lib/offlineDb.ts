import type { AuthorizedOfflineToken, OfflineQueueItem } from '../types';

const DB_NAME = 'al_ikhlas_absensi_offline_v1';
const DB_VERSION = 1;
const STORE_QUEUE = 'attendance_queue';
const STORE_TOKENS = 'authorized_tokens';
const STORE_META = 'app_meta';

function openOfflineDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_QUEUE)) {
        const q = db.createObjectStore(STORE_QUEUE, { keyPath: 'id' });
        q.createIndex('syncStatus', 'syncStatus', { unique: false });
        q.createIndex('deviceTimestamp', 'deviceTimestamp', { unique: false });
      }
      if (!db.objectStoreNames.contains(STORE_TOKENS)) {
        const t = db.createObjectStore(STORE_TOKENS, { keyPath: 'tokenHash' });
        t.createIndex('expiresAt', 'expiresAt', { unique: false });
      }
      if (!db.objectStoreNames.contains(STORE_META)) {
        db.createObjectStore(STORE_META, { keyPath: 'key' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function enqueueOfflineAttendance(item: OfflineQueueItem): Promise<void> {
  const db = await openOfflineDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_QUEUE, 'readwrite');
    tx.objectStore(STORE_QUEUE).put(item);
    tx.oncomplete = () => {
      db.close();
      resolve();
    };
    tx.onerror = () => {
      db.close();
      reject(tx.error);
    };
  });
}

export async function listOfflineQueue(): Promise<OfflineQueueItem[]> {
  const db = await openOfflineDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_QUEUE, 'readonly');
    const req = tx.objectStore(STORE_QUEUE).getAll();
    req.onsuccess = () => {
      const items = (req.result as OfflineQueueItem[]) || [];
      items.sort((a, b) => b.deviceTimestamp.localeCompare(a.deviceTimestamp));
      db.close();
      resolve(items);
    };
    req.onerror = () => {
      db.close();
      reject(req.error);
    };
  });
}

export async function updateOfflineQueueItem(
  id: string,
  patch: Partial<OfflineQueueItem>
): Promise<void> {
  const db = await openOfflineDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_QUEUE, 'readwrite');
    const store = tx.objectStore(STORE_QUEUE);
    const getReq = store.get(id);
    getReq.onsuccess = () => {
      if (getReq.result) {
        store.put({ ...(getReq.result as OfflineQueueItem), ...patch });
      }
    };
    tx.oncomplete = () => {
      db.close();
      resolve();
    };
    tx.onerror = () => {
      db.close();
      reject(tx.error);
    };
  });
}

export async function removeOfflineQueueItem(id: string): Promise<void> {
  const db = await openOfflineDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_QUEUE, 'readwrite');
    tx.objectStore(STORE_QUEUE).delete(id);
    tx.oncomplete = () => {
      db.close();
      resolve();
    };
    tx.onerror = () => {
      db.close();
      reject(tx.error);
    };
  });
}

export async function purgeExpiredOfflineData(): Promise<number> {
  const db = await openOfflineDb();
  const nowIso = new Date().toISOString();
  const cutoffSyncedMs = Date.now() - 24 * 60 * 60 * 1000;
  let purged = 0;
  return new Promise((resolve, reject) => {
    const tx = db.transaction([STORE_QUEUE, STORE_TOKENS], 'readwrite');
    const qStore = tx.objectStore(STORE_QUEUE);
    const qReq = qStore.getAll();
    qReq.onsuccess = () => {
      const items = (qReq.result as OfflineQueueItem[]) || [];
      for (const it of items) {
        const isExpiredSynced =
          it.syncStatus === 'Synced' && new Date(it.deviceTimestamp).getTime() < cutoffSyncedMs;
        if (isExpiredSynced || (it.syncStatus === 'Synced' && it.expiresAt < nowIso)) {
          qStore.delete(it.id);
          purged++;
        }
      }
    };
    const tStore = tx.objectStore(STORE_TOKENS);
    const tReq = tStore.getAll();
    tReq.onsuccess = () => {
      const toks = (tReq.result as AuthorizedOfflineToken[]) || [];
      for (const t of toks) {
        if (t.expiresAt < nowIso) {
          tStore.delete(t.tokenHash);
          purged++;
        }
      }
    };
    tx.oncomplete = () => {
      db.close();
      resolve(purged);
    };
    tx.onerror = () => {
      db.close();
      reject(tx.error);
    };
  });
}

export async function saveAuthorizedOfflineTokens(tokens: AuthorizedOfflineToken[]): Promise<void> {
  const db = await openOfflineDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_TOKENS, 'readwrite');
    const store = tx.objectStore(STORE_TOKENS);
    store.clear();
    for (const t of tokens) {
      store.put(t);
    }
    tx.oncomplete = () => {
      db.close();
      resolve();
    };
    tx.onerror = () => {
      db.close();
      reject(tx.error);
    };
  });
}

export async function findAuthorizedOfflineToken(
  tokenHash: string
): Promise<AuthorizedOfflineToken | null> {
  const db = await openOfflineDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_TOKENS, 'readonly');
    const req = tx.objectStore(STORE_TOKENS).get(tokenHash);
    req.onsuccess = () => {
      const res = (req.result as AuthorizedOfflineToken | undefined) ?? null;
      db.close();
      if (res && res.expiresAt < new Date().toISOString()) {
        resolve(null);
      } else {
        resolve(res);
      }
    };
    req.onerror = () => {
      db.close();
      reject(req.error);
    };
  });
}

export async function countAuthorizedOfflineTokens(): Promise<number> {
  const db = await openOfflineDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_TOKENS, 'readonly');
    const req = tx.objectStore(STORE_TOKENS).count();
    req.onsuccess = () => {
      db.close();
      resolve(req.result || 0);
    };
    req.onerror = () => {
      db.close();
      reject(req.error);
    };
  });
}

export async function setOfflineMeta(key: string, value: string): Promise<void> {
  const db = await openOfflineDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_META, 'readwrite');
    tx.objectStore(STORE_META).put({ key, value });
    tx.oncomplete = () => {
      db.close();
      resolve();
    };
    tx.onerror = () => {
      db.close();
      reject(tx.error);
    };
  });
}

export async function getOfflineMeta(key: string): Promise<string | null> {
  const db = await openOfflineDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_META, 'readonly');
    const req = tx.objectStore(STORE_META).get(key);
    req.onsuccess = () => {
      const row = req.result as { key: string; value: string } | undefined;
      db.close();
      resolve(row?.value ?? null);
    };
    req.onerror = () => {
      db.close();
      reject(req.error);
    };
  });
}

export async function requestBackgroundSync(): Promise<boolean> {
  if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return false;
  try {
    const reg = await navigator.serviceWorker.ready;
    const syncMgr = (reg as unknown as { sync?: { register: (tag: string) => Promise<void> } }).sync;
    if (syncMgr && typeof syncMgr.register === 'function') {
      await syncMgr.register('al-ikhlas-attendance-sync');
      return true;
    }
    return false;
  } catch {
    return false;
  }
}
