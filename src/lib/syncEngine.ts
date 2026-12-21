import { doc, getDoc, setDoc } from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from './firebase';
import { generateUuid, safeId } from './crypto';
import {
  enqueueOfflineAttendance,
  listOfflineQueue,
  purgeExpiredOfflineData,
  requestBackgroundSync,
  setOfflineMeta,
  updateOfflineQueueItem,
} from './offlineDb';
import {
  computeSkewMinutes,
  evaluateCheckInStatus,
  evaluateCheckOutStatus,
  getJakartaDate,
  getJakartaTimeHHMM,
} from './time';
import type {
  AttendanceMethod,
  AttendanceRecord,
  AttendanceSchedule,
  AttendanceTransaction,
  OfflineQueueItem,
  OfflineSyncLog,
  Student,
} from '../types';

export interface SubmitAttendanceInput {
  student: Student;
  attendanceType: 'check_in' | 'check_out';
  method: AttendanceMethod;
  schedule: AttendanceSchedule;
  deviceId: string;
  isOnline: boolean;
  canWriteServer: boolean;
  operatorUid?: string;
  confidenceScore?: number;
  notes?: string;
  maxSkewMinutes?: number;
  offlineRetentionHours?: number;
  studentToken?: string;
}

export interface SubmitAttendanceResult {
  mode: 'synced' | 'offline_queued' | 'needs_review';
  txId: string;
  message: string;
  record?: AttendanceRecord;
  queueItem?: OfflineQueueItem;
}

export function triggerBrowserNotification(title: string, body: string): void {
  if (typeof window === 'undefined' || !('Notification' in window)) return;
  if (Notification.permission === 'granted') {
    try {
      new Notification(title, { body, icon: '/pwa-192x192.png' });
    } catch {
      // Ignore environments restricting direct Notification constructor
    }
  }
}

export async function recordAttendanceTransaction(
  input: SubmitAttendanceInput
): Promise<SubmitAttendanceResult> {
  const now = new Date();
  const deviceIso = now.toISOString();
  const dateKey = getJakartaDate(now);
  const timeHHMM = getJakartaTimeHHMM(now);
  const txId = generateUuid();
  const retentionHours = input.offlineRetentionHours ?? 72;
  const expiresAt = new Date(now.getTime() + retentionHours * 3600 * 1000).toISOString();

  const evalIn = evaluateCheckInStatus(timeHHMM, input.schedule);
  const evalOut = evaluateCheckOutStatus(timeHHMM, input.schedule);

  const localStatus =
    input.attendanceType === 'check_in'
      ? `${evalIn.status}${evalIn.lateMinutes > 0 ? ` (${evalIn.lateMinutes} mnt)` : ''}`
      : evalOut;

  // Offline OR unauthenticated kiosk mode -> ALWAYS save securely in IndexedDB queue first
  if (!input.isOnline || !input.canWriteServer) {
    const queueItem: OfflineQueueItem = {
      id: txId,
      studentToken: input.studentToken || `manual:${input.student.id}`,
      studentId: input.student.id,
      studentLabel: input.student.fullName,
      classId: input.student.classId,
      classLabel: input.student.className,
      attendanceType: input.attendanceType,
      method: input.method,
      deviceId: input.deviceId,
      deviceTimestamp: deviceIso,
      localStatus,
      syncAttemptCount: 0,
      syncStatus: 'Pending',
      confidenceScore: input.confidenceScore,
      notes: input.notes,
      expiresAt,
    };
    await enqueueOfflineAttendance(queueItem);
    await requestBackgroundSync();
    return {
      mode: 'offline_queued',
      txId,
      queueItem,
      message: !input.isOnline
        ? `Tersimpan offline (${localStatus}). Akan disinkronkan otomatis saat online.`
        : `Tersimpan di antrean lokal (${localStatus}). Masuk sebagai petugas untuk sinkronisasi ke server.`,
    };
  }

  // Online & authorized -> write directly to Firestore with duplicate & skew checks
  const res = await commitTransactionToServer({
    txId,
    student: input.student,
    attendanceType: input.attendanceType,
    method: input.method,
    schedule: input.schedule,
    deviceId: input.deviceId,
    deviceTimestamp: deviceIso,
    operatorUid: input.operatorUid,
    confidenceScore: input.confidenceScore,
    notes: input.notes,
    maxSkewMinutes: input.maxSkewMinutes ?? 15,
    dateKey,
    timeHHMM,
  });

  if (res.mode === 'synced') {
    const label = input.attendanceType === 'check_in' ? 'Absensi Masuk' : 'Absensi Pulang';
    triggerBrowserNotification(
      `${label} · ${input.student.fullName}`,
      `Kelas ${input.student.className} tercatat pukul ${timeHHMM} WIB (${localStatus}).`
    );
  }
  return res;
}

async function commitTransactionToServer(params: {
  txId: string;
  student: Student;
  attendanceType: 'check_in' | 'check_out';
  method: AttendanceMethod;
  schedule: AttendanceSchedule;
  deviceId: string;
  deviceTimestamp: string;
  operatorUid?: string;
  confidenceScore?: number;
  notes?: string;
  maxSkewMinutes: number;
  dateKey: string;
  timeHHMM: string;
}): Promise<SubmitAttendanceResult> {
  const serverNow = new Date();
  const serverIso = serverNow.toISOString();
  const skewMinutes = computeSkewMinutes(params.deviceTimestamp, serverNow);
  const recordId = `${params.student.id}_${params.dateKey}`;

  // 1. Check idempotency key duplicate transaction first
  try {
    const existingTxSnap = await getDoc(doc(db, 'attendance_transactions', params.txId));
    if (existingTxSnap.exists()) {
      return {
        mode: 'synced',
        txId: params.txId,
        message: 'Transaksi sudah pernah tercatat (idempotency aktif).',
      };
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, `attendance_transactions/${params.txId}`);
  }

  // 2. Check existing daily attendance record to prevent duplicate check-ins & handle conflicts
  let existingRecord: AttendanceRecord | null = null;
  try {
    const recSnap = await getDoc(doc(db, 'attendance_records', recordId));
    if (recSnap.exists()) {
      existingRecord = recSnap.data() as AttendanceRecord;
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, `attendance_records/${recordId}`);
  }

  let conflictReason = '';
  if (skewMinutes > params.maxSkewMinutes) {
    conflictReason = `Selisih waktu perangkat & server ${skewMinutes} menit (batas ${params.maxSkewMinutes} menit).`;
  }
  if (
    params.attendanceType === 'check_in' &&
    existingRecord &&
    existingRecord.checkInTime &&
    existingRecord.checkInTime.length > 0
  ) {
    conflictReason = conflictReason
      ? `${conflictReason} Siswa sudah check-in pukul ${existingRecord.checkInTime}.`
      : `Duplikasi check-in: siswa sudah tercatat masuk pukul ${existingRecord.checkInTime} WIB.`;
  }
  if (
    params.attendanceType === 'check_out' &&
    existingRecord &&
    existingRecord.checkOutTime &&
    existingRecord.checkOutTime.length > 0
  ) {
    conflictReason = conflictReason
      ? `${conflictReason} Siswa sudah check-out pukul ${existingRecord.checkOutTime}.`
      : `Duplikasi check-out: siswa sudah tercatat pulang pukul ${existingRecord.checkOutTime} WIB.`;
  }

  const syncStatus: 'Synced' | 'Needs Review' = conflictReason ? 'Needs Review' : 'Synced';

  // Always record immutable transaction log (never drop audit trail!)
  const txDoc: AttendanceTransaction = {
    id: params.txId,
    idempotencyKey: params.txId,
    studentId: params.student.id,
    studentName: params.student.fullName,
    classId: params.student.classId,
    className: params.student.className,
    parentUid: params.student.parentUid || '',
    date: params.dateKey,
    attendanceType: params.attendanceType,
    method: params.method,
    deviceId: params.deviceId,
    deviceTimestamp: params.deviceTimestamp,
    serverTimestamp: serverIso,
    skewMinutes,
    confidenceScore: params.confidenceScore ?? 0,
    syncStatus,
    conflictReason,
    operatorUid: params.operatorUid || '',
    notes: params.notes || '',
  };

  try {
    await setDoc(doc(db, 'attendance_transactions', params.txId), txDoc);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `attendance_transactions/${params.txId}`);
  }

  // If conflict detected, do NOT silently overwrite server attendance_record!
  if (conflictReason) {
    return {
      mode: 'needs_review',
      txId: params.txId,
      message: conflictReason,
      record: existingRecord ?? undefined,
    };
  }

  let nextRecord: AttendanceRecord;
  if (params.attendanceType === 'check_in') {
    const { status, lateMinutes } = evaluateCheckInStatus(params.timeHHMM, params.schedule);
    nextRecord = {
      id: recordId,
      studentId: params.student.id,
      studentName: params.student.fullName,
      nis: params.student.nis,
      classId: params.student.classId,
      className: params.student.className,
      parentUid: params.student.parentUid || '',
      academicYearId: params.student.academicYearId,
      date: params.dateKey,
      checkInTime: params.timeHHMM,
      checkOutTime: existingRecord?.checkOutTime || '',
      checkInMethod: params.method,
      checkOutMethod: existingRecord?.checkOutMethod || '',
      status,
      checkoutStatus: existingRecord?.checkOutTime ? existingRecord.checkoutStatus : 'Belum Absen Pulang',
      lateMinutes,
      deviceId: params.deviceId,
      syncStatus: 'Synced',
      notes: params.notes || '',
      updatedAt: serverIso,
    };
  } else {
    const checkoutStatus = evaluateCheckOutStatus(params.timeHHMM, params.schedule);
    nextRecord = {
      id: recordId,
      studentId: params.student.id,
      studentName: params.student.fullName,
      nis: params.student.nis,
      classId: params.student.classId,
      className: params.student.className,
      parentUid: params.student.parentUid || '',
      academicYearId: params.student.academicYearId,
      date: params.dateKey,
      checkInTime: existingRecord?.checkInTime || '',
      checkOutTime: params.timeHHMM,
      checkInMethod: existingRecord?.checkInMethod || '',
      checkOutMethod: params.method,
      status: existingRecord?.status || (checkoutStatus === 'Pulang Lebih Awal' ? 'Pulang Lebih Awal' : 'Hadir'),
      checkoutStatus,
      lateMinutes: existingRecord?.lateMinutes ?? 0,
      deviceId: params.deviceId,
      syncStatus: 'Synced',
      notes: params.notes || existingRecord?.notes || '',
      updatedAt: serverIso,
    };
  }

  try {
    await setDoc(doc(db, 'attendance_records', recordId), nextRecord);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `attendance_records/${recordId}`);
  }

  // Create notification scoped to parent (if linked)
  if (params.student.parentUid) {
    const notifId = safeId('ntf');
    const title =
      params.attendanceType === 'check_in'
        ? `Ananda ${params.student.fullName} telah tiba di sekolah`
        : `Ananda ${params.student.fullName} telah absen pulang`;
    const body =
      params.attendanceType === 'check_in'
        ? `Check-in pukul ${params.timeHHMM} WIB via ${params.method.toUpperCase()} (${nextRecord.status}).`
        : `Check-out pukul ${params.timeHHMM} WIB (${nextRecord.checkoutStatus}).`;
    try {
      await setDoc(doc(db, 'notifications', notifId), {
        id: notifId,
        targetUid: params.student.parentUid,
        audience: 'user',
        title,
        body,
        type: params.attendanceType === 'check_in' ? 'checkin' : 'checkout',
        isRead: false,
        createdAt: serverIso,
      });
    } catch {
      // Non-fatal notification write error
    }
  }

  return {
    mode: 'synced',
    txId: params.txId,
    record: nextRecord,
    message:
      params.attendanceType === 'check_in'
        ? `Check-in berhasil pukul ${params.timeHHMM} WIB (${nextRecord.status}).`
        : `Check-out berhasil pukul ${params.timeHHMM} WIB (${nextRecord.checkoutStatus}).`,
  };
}

export async function synchronizeOfflineQueue(params: {
  students: Student[];
  schedule: AttendanceSchedule;
  deviceId: string;
  operatorUid?: string;
  triggeredBy: string;
  maxSkewMinutes?: number;
}): Promise<{ synced: number; failed: number; review: number; total: number }> {
  const queue = await listOfflineQueue();
  const candidates = queue.filter(
    (q) => q.syncStatus === 'Pending' || q.syncStatus === 'Failed'
  );
  if (candidates.length === 0) {
    return { synced: 0, failed: 0, review: 0, total: 0 };
  }

  const studentMap = new Map(params.students.map((s) => [s.id, s]));
  let synced = 0;
  let failed = 0;
  let review = 0;

  for (const item of candidates) {
    await updateOfflineQueueItem(item.id, {
      syncStatus: 'Syncing',
      syncAttemptCount: (item.syncAttemptCount || 0) + 1,
      lastAttemptAt: new Date().toISOString(),
    });

    const student = studentMap.get(item.studentId);
    if (!student) {
      await updateOfflineQueueItem(item.id, {
        syncStatus: 'Needs Review',
        conflictReason: 'Data siswa tidak ditemukan di server.',
      });
      review++;
      continue;
    }

    try {
      const d = new Date(item.deviceTimestamp);
      const res = await commitTransactionToServer({
        txId: item.id,
        student,
        attendanceType: item.attendanceType,
        method: item.method,
        schedule: params.schedule,
        deviceId: item.deviceId,
        deviceTimestamp: item.deviceTimestamp,
        operatorUid: params.operatorUid,
        confidenceScore: item.confidenceScore,
        notes: item.notes,
        maxSkewMinutes: params.maxSkewMinutes ?? 15,
        dateKey: getJakartaDate(d),
        timeHHMM: getJakartaTimeHHMM(d),
      });

      if (res.mode === 'synced') {
        await updateOfflineQueueItem(item.id, {
          syncStatus: 'Synced',
          conflictReason: '',
        });
        synced++;
      } else {
        await updateOfflineQueueItem(item.id, {
          syncStatus: 'Needs Review',
          conflictReason: res.message,
        });
        review++;
      }
    } catch (err) {
      await updateOfflineQueueItem(item.id, {
        syncStatus: 'Failed',
        conflictReason: err instanceof Error ? err.message : 'Gagal terhubung ke server.',
      });
      failed++;
    }
  }

  const syncedAt = new Date().toISOString();
  await setOfflineMeta('lastSyncAt', syncedAt);

  // Record sync log on server
  try {
    const log: OfflineSyncLog = {
      id: safeId('sync'),
      deviceId: params.deviceId,
      deviceName: 'Perangkat Web/PWA',
      totalPending: candidates.length,
      syncedCount: synced,
      failedCount: failed,
      reviewCount: review,
      triggeredBy: params.triggeredBy,
      syncedAt,
    };
    await setDoc(doc(db, 'offline_sync_logs', log.id), log);
  } catch {
    // Non-fatal if offline log cannot be pushed
  }

  await purgeExpiredOfflineData();

  if (synced > 0) {
    triggerBrowserNotification(
      'Sinkronisasi Selesai',
      `${synced} transaksi offline berhasil disinkronkan${review > 0 ? `, ${review} perlu pemeriksaan` : ''}.`
    );
  }

  return { synced, failed, review, total: candidates.length };
}
