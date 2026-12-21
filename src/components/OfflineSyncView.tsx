import React from 'react';
import { Database, RefreshCw, Trash2, Wifi, WifiOff } from 'lucide-react';
import { StatusText, methodLabel } from './StatusBadge';
import { formatShortDateTime } from '../lib/time';
import type { AttendanceDevice, OfflineQueueItem, OfflineSyncLog } from '../types';

interface Props {
  isOnline: boolean;
  networkOnline: boolean;
  simulatedOffline: boolean;
  onToggleSimulatedOffline: (next: boolean) => void;
  queue: OfflineQueueItem[];
  syncLogs: OfflineSyncLog[];
  devices: AttendanceDevice[];
  lastSyncAt: string | null;
  offlineTokenCount: number;
  isSyncing: boolean;
  onSyncNow: () => void;
  onPurgeExpired: () => void;
  onRemoveQueueItem: (id: string) => void;
  onRefreshTokens: () => void;
}

export const OfflineSyncView: React.FC<Props> = ({
  isOnline,
  networkOnline,
  simulatedOffline,
  onToggleSimulatedOffline,
  queue,
  syncLogs,
  devices,
  lastSyncAt,
  offlineTokenCount,
  isSyncing,
  onSyncNow,
  onPurgeExpired,
  onRemoveQueueItem,
  onRefreshTokens,
}) => {
  const pending = queue.filter((q) => q.syncStatus === 'Pending').length;
  const synced = queue.filter((q) => q.syncStatus === 'Synced').length;
  const failed = queue.filter((q) => q.syncStatus === 'Failed').length;
  const review = queue.filter((q) => q.syncStatus === 'Needs Review').length;

  return (
    <div className="space-y-6 animate-fade-in">
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div>
          <h1 className="font-heading text-2xl font-semibold text-[#243B64]">
            Antrean Offline & Sinkronisasi
          </h1>
          <p className="text-xs text-[#5F6672] mt-1">
            Transaksi lokal disimpan di IndexedDB dengan UUID idempotent, batas masa simpan, dan validasi ulang oleh server.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => onToggleSimulatedOffline(!simulatedOffline)}
            className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border text-xs font-medium cursor-pointer whitespace-nowrap ${
              simulatedOffline
                ? 'border-[#C6A66B] bg-[#F7F1E4] text-[#937238]'
                : 'border-[#E2E5EA] bg-white text-[#30343B] hover:bg-[#F2F3F5]'
            }`}
          >
            {isOnline ? <Wifi className="h-3.5 w-3.5" /> : <WifiOff className="h-3.5 w-3.5" />}
            <span>{simulatedOffline ? 'Matikan Simulasi Offline' : 'Uji Simulasi Offline'}</span>
          </button>

          <button
            type="button"
            disabled={isSyncing || !isOnline}
            onClick={onSyncNow}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#243B64] text-white text-xs font-semibold hover:bg-[#1B2D4D] disabled:opacity-45 cursor-pointer whitespace-nowrap"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${isSyncing ? 'animate-spin' : ''}`} />
            <span>{isSyncing ? 'Menyinkronkan...' : 'SINKRONKAN SEKARANG'}</span>
          </button>
        </div>
      </div>

      {/* KPI Row */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
        <div className="bg-white rounded-xl border border-[#E2E5EA] p-4">
          <p className="text-xs text-[#5F6672]">Pending</p>
          <p className="font-heading text-2xl font-semibold text-[#937238] mt-1 tabular-nums">{pending}</p>
        </div>
        <div className="bg-white rounded-xl border border-[#E2E5EA] p-4">
          <p className="text-xs text-[#5F6672]">Berhasil (Synced)</p>
          <p className="font-heading text-2xl font-semibold text-[#243B64] mt-1 tabular-nums">{synced}</p>
        </div>
        <div className="bg-white rounded-xl border border-[#E2E5EA] p-4">
          <p className="text-xs text-[#5F6672]">Gagal</p>
          <p className="font-heading text-2xl font-semibold text-[#9E3A3A] mt-1 tabular-nums">{failed}</p>
        </div>
        <div className="bg-white rounded-xl border border-[#E2E5EA] p-4">
          <p className="text-xs text-[#5F6672]">Perlu Pemeriksaan</p>
          <p className="font-heading text-2xl font-semibold text-[#9E3A3A] mt-1 tabular-nums">{review}</p>
        </div>
        <div className="bg-white rounded-xl border border-[#E2E5EA] p-4 col-span-2 lg:col-span-1">
          <p className="text-xs text-[#5F6672]">Sinkron Terakhir</p>
          <p className="text-xs font-semibold text-[#243B64] mt-2">
            {lastSyncAt ? formatShortDateTime(lastSyncAt) : 'Belum pernah'}
          </p>
          <p className="text-[11px] text-[#5F6672] mt-0.5 tabular-nums">
            Jaringan: {networkOnline ? 'Aktif' : 'Terputus'}
          </p>
        </div>
      </div>

      {/* Local Storage Policy Bar */}
      <div className="bg-white rounded-xl border border-[#E2E5EA] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-start gap-3">
          <Database className="h-5 w-5 text-[#243B64] shrink-0 mt-0.5" />
          <div className="text-xs">
            <p className="font-semibold text-[#243B64]">
              Penyimpanan Lokal IndexedDB · {offlineTokenCount} Token QR Terotorisasi
            </p>
            <p className="text-[#5F6672] mt-0.5">
              Tidak menyimpan password, foto wajah, atau template biometrik di cache umum browser.
            </p>
          </div>
        </div>
        <div className="flex gap-2 shrink-0">
          <button
            type="button"
            onClick={onRefreshTokens}
            className="px-3 py-1.5 rounded-lg border border-[#C6A66B] bg-[#F7F1E4] text-[#243B64] text-xs font-medium cursor-pointer whitespace-nowrap"
          >
            Perbarui Token
          </button>
          <button
            type="button"
            onClick={onPurgeExpired}
            className="px-3 py-1.5 rounded-lg border border-[#E2E5EA] text-[#30343B] text-xs font-medium hover:bg-[#F2F3F5] cursor-pointer whitespace-nowrap"
          >
            Bersihkan Kedaluwarsa
          </button>
        </div>
      </div>

      {/* Queue Table */}
      <div className="bg-white rounded-xl border border-[#E2E5EA] overflow-hidden">
        <div className="px-5 py-4 border-b border-[#E2E5EA]">
          <h3 className="text-sm font-semibold text-[#243B64]">Daftar Transaksi Lokal (IndexedDB)</h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-[#F2F3F5] text-[11px] font-medium text-[#5F6672]">
                <th className="py-3 px-4">ID Transaksi (UUID)</th>
                <th className="py-3 px-4">Siswa</th>
                <th className="py-3 px-4">Jenis / Metode</th>
                <th className="py-3 px-4">Waktu Perangkat</th>
                <th className="py-3 px-4">Percobaan</th>
                <th className="py-3 px-4">Status Sync</th>
                <th className="py-3 px-4">Keterangan / Konflik</th>
                <th className="py-3 px-4 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E2E5EA]">
              {queue.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-8 text-center text-[#5F6672]">
                    Antrean lokal kosong. Uji dengan mengaktifkan Simulasi Offline lalu catat absensi di Halaman Kiosk.
                  </td>
                </tr>
              ) : (
                queue.map((item) => (
                  <tr key={item.id} className="hover:bg-[#F5F0E6]/40">
                    <td className="py-3 px-4 font-mono text-[11px] text-[#5F6672]">
                      {item.id.slice(0, 13)}…
                    </td>
                    <td className="py-3 px-4 font-medium text-[#243B64]">
                      {item.studentLabel} <span className="text-[#5F6672] font-normal">({item.classLabel})</span>
                    </td>
                    <td className="py-3 px-4">
                      {item.attendanceType === 'check_in' ? 'Masuk' : 'Pulang'} · {methodLabel(item.method)}
                    </td>
                    <td className="py-3 px-4 font-mono tabular-nums text-[#5F6672]">
                      {formatShortDateTime(item.deviceTimestamp)}
                    </td>
                    <td className="py-3 px-4 font-mono tabular-nums">{item.syncAttemptCount}×</td>
                    <td className="py-3 px-4">
                      <StatusText status={item.syncStatus} />
                    </td>
                    <td className="py-3 px-4 max-w-xs text-[#5F6672]">
                      {item.conflictReason || item.localStatus}
                    </td>
                    <td className="py-3 px-4 text-right">
                      <button
                        type="button"
                        onClick={() => onRemoveQueueItem(item.id)}
                        className="p-1.5 rounded-md border border-[#E2E5EA] text-[#9E3A3A] hover:bg-[#F8ECEC] cursor-pointer"
                        title="Hapus item dari antrean lokal"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Devices & Server Sync Logs */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="bg-white rounded-xl border border-[#E2E5EA] overflow-hidden">
          <div className="px-5 py-4 border-b border-[#E2E5EA]">
            <h3 className="text-sm font-semibold text-[#243B64]">Perangkat Absensi Terdaftar</h3>
          </div>
          <div className="divide-y divide-[#E2E5EA] text-xs">
            {devices.length === 0 ? (
              <p className="p-5 text-[#5F6672]">Belum ada perangkat terdaftar.</p>
            ) : (
              devices.map((d) => (
                <div key={d.id} className="p-4 flex items-center justify-between gap-3">
                  <div>
                    <p className="font-medium text-[#243B64]">{d.name}</p>
                    <p className="text-[11px] text-[#5F6672] mt-0.5">
                      {d.location} · {d.deviceType}
                    </p>
                  </div>
                  <div className="text-right">
                    <StatusText status={d.isAuthorized ? 'Aktif' : 'Revoked'} />
                    <p className="text-[11px] text-[#5F6672] mt-0.5">
                      {d.lastSyncAt ? formatShortDateTime(d.lastSyncAt) : 'Belum sync'}
                    </p>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>

        <div className="bg-white rounded-xl border border-[#E2E5EA] overflow-hidden">
          <div className="px-5 py-4 border-b border-[#E2E5EA]">
            <h3 className="text-sm font-semibold text-[#243B64]">Riwayat Sinkronisasi Server</h3>
          </div>
          <div className="divide-y divide-[#E2E5EA] text-xs">
            {syncLogs.length === 0 ? (
              <p className="p-5 text-[#5F6672]">Belum ada riwayat batch sinkronisasi.</p>
            ) : (
              syncLogs.slice(0, 8).map((log) => (
                <div key={log.id} className="p-4 flex items-center justify-between gap-3">
                  <div>
                    <p className="font-medium text-[#243B64]">
                      Synced: {log.syncedCount} · Review: {log.reviewCount} · Gagal: {log.failedCount}
                    </p>
                    <p className="text-[11px] text-[#5F6672] mt-0.5">
                      {log.triggeredBy || 'otomatis'} · {log.deviceId}
                    </p>
                  </div>
                  <span className="text-[11px] font-mono text-[#5F6672] whitespace-nowrap">
                    {formatShortDateTime(log.syncedAt)}
                  </span>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
