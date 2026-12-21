import React, { useState } from 'react';
import { Bell, Plus, Trash2 } from 'lucide-react';
import { PWAInstallButton } from './PWAInstallModal';
import { StatusText } from './StatusBadge';
import { formatShortDateTime } from '../lib/time';
import type {
  AttendanceDevice,
  AttendanceSchedule,
  AuditLog,
  Holiday,
  SystemSetting,
} from '../types';

interface Props {
  settings: SystemSetting;
  schedule: AttendanceSchedule;
  holidays: Holiday[];
  devices: AttendanceDevice[];
  auditLogs: AuditLog[];
  isAdmin: boolean;
  onSaveSettings: (next: SystemSetting) => Promise<void>;
  onSaveSchedule: (next: AttendanceSchedule) => Promise<void>;
  onAddHoliday: (h: Omit<Holiday, 'id'>) => Promise<void>;
  onDeleteHoliday: (id: string) => Promise<void>;
  onAddDevice: (d: Omit<AttendanceDevice, 'id'>) => Promise<void>;
  onToggleDeviceAuth: (d: AttendanceDevice) => Promise<void>;
  onEnablePush: () => void;
  onSeedData: () => Promise<void>;
  seeding: boolean;
}

export const SettingsView: React.FC<Props> = ({
  settings,
  schedule,
  holidays,
  devices,
  auditLogs,
  isAdmin,
  onSaveSettings,
  onSaveSchedule,
  onAddHoliday,
  onDeleteHoliday,
  onAddDevice,
  onToggleDeviceAuth,
  onEnablePush,
  onSeedData,
  seeding,
}) => {
  const [draftSettings, setDraftSettings] = useState<SystemSetting>(settings);
  const [draftSchedule, setDraftSchedule] = useState<AttendanceSchedule>(schedule);
  const [holDate, setHolDate] = useState('');
  const [holName, setHolName] = useState('');
  const [holType, setHolType] = useState<Holiday['type']>('Libur Nasional');
  const [devName, setDevName] = useState('');
  const [devLoc, setDevLoc] = useState('');
  const [devType, setDevType] = useState<AttendanceDevice['deviceType']>('Kiosk Tablet');

  const notifState =
    typeof window !== 'undefined' && 'Notification' in window ? Notification.permission : 'unsupported';

  return (
    <div className="space-y-6 animate-fade-in">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-heading text-2xl font-semibold text-[#243B64]">
            Pengaturan Sistem & PWA
          </h1>
          <p className="text-xs text-[#5F6672] mt-1">
            Atur metode absensi, jadwal sekolah, hari libur, perangkat resmi, dan konfigurasi aplikasi PWA.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <PWAInstallButton compact />
          <button
            type="button"
            onClick={onEnablePush}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#E2E5EA] bg-white text-xs font-medium text-[#243B64] hover:bg-[#F2F3F5] cursor-pointer min-h-[36px]"
          >
            <Bell className="h-3.5 w-3.5" />
            <span>Push: {notifState === 'granted' ? 'Aktif' : 'Aktifkan'}</span>
          </button>
        </div>
      </div>

      {/* Methods & PWA Policy */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="bg-white rounded-xl border border-[#E2E5EA] p-5 space-y-4">
          <h3 className="text-sm font-semibold text-[#243B64]">Metode Absensi & Keamanan</h3>
          <div className="space-y-3 text-xs">
            <label className="flex items-center justify-between gap-3 py-1">
              <span>Aktifkan Scan Wajah (Face Recognition)</span>
              <input
                type="checkbox"
                checked={draftSettings.enableFaceRecognition}
                disabled={!isAdmin}
                onChange={(e) =>
                  setDraftSettings({ ...draftSettings, enableFaceRecognition: e.target.checked })
                }
                className="accent-[#243B64] h-4 w-4"
              />
            </label>
            <label className="flex items-center justify-between gap-3 py-1">
              <span>Aktifkan Scan QR Code</span>
              <input
                type="checkbox"
                checked={draftSettings.enableQrCode}
                disabled={!isAdmin}
                onChange={(e) =>
                  setDraftSettings({ ...draftSettings, enableQrCode: e.target.checked })
                }
                className="accent-[#243B64] h-4 w-4"
              />
            </label>
            <label className="flex items-center justify-between gap-3 py-1">
              <span>Aktifkan Bantuan Petugas (Manual)</span>
              <input
                type="checkbox"
                checked={draftSettings.enableManualAssist}
                disabled={!isAdmin}
                onChange={(e) =>
                  setDraftSettings({ ...draftSettings, enableManualAssist: e.target.checked })
                }
                className="accent-[#243B64] h-4 w-4"
              />
            </label>
            <label className="flex items-center justify-between gap-3 py-1">
              <span>Wajib Liveness Detection</span>
              <input
                type="checkbox"
                checked={draftSettings.requireLiveness !== false}
                disabled={!isAdmin}
                onChange={(e) =>
                  setDraftSettings({ ...draftSettings, requireLiveness: e.target.checked })
                }
                className="accent-[#243B64] h-4 w-4"
              />
            </label>
            <div className="grid grid-cols-2 gap-3 pt-2 border-t border-[#E2E5EA]">
              <div>
                <label className="block text-[#5F6672] mb-1">Batas Selisih Waktu (Menit)</label>
                <input
                  type="number"
                  min={1}
                  max={120}
                  disabled={!isAdmin}
                  value={draftSettings.maxOfflineSkewMinutes ?? 15}
                  onChange={(e) =>
                    setDraftSettings({
                      ...draftSettings,
                      maxOfflineSkewMinutes: Number(e.target.value),
                    })
                  }
                  className="w-full px-3 py-2 rounded-lg border border-[#E2E5EA]"
                />
              </div>
              <div>
                <label className="block text-[#5F6672] mb-1">Ambang Cocok Wajah (0.4–0.99)</label>
                <input
                  type="number"
                  step={0.02}
                  min={0.4}
                  max={0.99}
                  disabled={!isAdmin}
                  value={draftSettings.faceMatchThreshold ?? 0.78}
                  onChange={(e) =>
                    setDraftSettings({
                      ...draftSettings,
                      faceMatchThreshold: Number(e.target.value),
                    })
                  }
                  className="w-full px-3 py-2 rounded-lg border border-[#E2E5EA]"
                />
              </div>
            </div>
          </div>
          {isAdmin && (
            <div className="flex flex-wrap gap-2 pt-2">
              <button
                type="button"
                onClick={() => onSaveSettings(draftSettings)}
                className="px-4 py-2 rounded-lg bg-[#243B64] text-white text-xs font-medium hover:bg-[#1B2D4D] cursor-pointer"
              >
                Simpan Kebijakan
              </button>
              <button
                type="button"
                disabled={seeding}
                onClick={onSeedData}
                className="px-4 py-2 rounded-lg border border-[#C6A66B] bg-[#F7F1E4] text-[#243B64] text-xs font-medium hover:bg-[#EFE3CA] cursor-pointer disabled:opacity-50"
              >
                {seeding ? 'Memuat Data...' : 'Muat Data Contoh Sekolah'}
              </button>
            </div>
          )}
        </div>

        {/* Attendance Schedule */}
        <div className="bg-white rounded-xl border border-[#E2E5EA] p-5 space-y-4">
          <h3 className="text-sm font-semibold text-[#243B64]">Jadwal Absensi Sekolah</h3>
          <div className="grid grid-cols-2 gap-3 text-xs">
            <div className="col-span-2">
              <label className="block text-[#5F6672] mb-1">Nama Jadwal</label>
              <input
                disabled={!isAdmin}
                value={draftSchedule.name}
                onChange={(e) => setDraftSchedule({ ...draftSchedule, name: e.target.value })}
                className="w-full px-3 py-2 rounded-lg border border-[#E2E5EA]"
              />
            </div>
            <div>
              <label className="block text-[#5F6672] mb-1">Mulai Check-In</label>
              <input
                type="time"
                disabled={!isAdmin}
                value={draftSchedule.checkInStart}
                onChange={(e) => setDraftSchedule({ ...draftSchedule, checkInStart: e.target.value })}
                className="w-full px-3 py-2 rounded-lg border border-[#E2E5EA]"
              />
            </div>
            <div>
              <label className="block text-[#5F6672] mb-1">Batas Tepat Waktu</label>
              <input
                type="time"
                disabled={!isAdmin}
                value={draftSchedule.checkInOnTimeEnd}
                onChange={(e) =>
                  setDraftSchedule({ ...draftSchedule, checkInOnTimeEnd: e.target.value })
                }
                className="w-full px-3 py-2 rounded-lg border border-[#E2E5EA]"
              />
            </div>
            <div>
              <label className="block text-[#5F6672] mb-1">Batas Keterlambatan</label>
              <input
                type="time"
                disabled={!isAdmin}
                value={draftSchedule.lateLimit}
                onChange={(e) => setDraftSchedule({ ...draftSchedule, lateLimit: e.target.value })}
                className="w-full px-3 py-2 rounded-lg border border-[#E2E5EA]"
              />
            </div>
            <div>
              <label className="block text-[#5F6672] mb-1">Mulai Check-Out</label>
              <input
                type="time"
                disabled={!isAdmin}
                value={draftSchedule.checkOutStart}
                onChange={(e) => setDraftSchedule({ ...draftSchedule, checkOutStart: e.target.value })}
                className="w-full px-3 py-2 rounded-lg border border-[#E2E5EA]"
              />
            </div>
          </div>
          {isAdmin && (
            <button
              type="button"
              onClick={() => onSaveSchedule(draftSchedule)}
              className="px-4 py-2 rounded-lg bg-[#243B64] text-white text-xs font-medium hover:bg-[#1B2D4D] cursor-pointer"
            >
              Simpan Jadwal
            </button>
          )}
        </div>
      </div>

      {/* Holidays & Devices */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="bg-white rounded-xl border border-[#E2E5EA] p-5 space-y-4">
          <h3 className="text-sm font-semibold text-[#243B64]">Kalender & Hari Libur</h3>
          {isAdmin && (
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                if (!holDate || !holName.trim()) return;
                await onAddHoliday({
                  date: holDate,
                  name: holName.trim(),
                  type: holType,
                  academicYearId: 'ay_2027_2028',
                });
                setHolDate('');
                setHolName('');
              }}
              className="flex flex-wrap gap-2 text-xs"
            >
              <input type="date" required value={holDate} onChange={(e) => setHolDate(e.target.value)} className="px-2.5 py-2 rounded-lg border border-[#E2E5EA]" />
              <input required value={holName} onChange={(e) => setHolName(e.target.value)} placeholder="Nama hari libur" className="flex-1 min-w-[140px] px-2.5 py-2 rounded-lg border border-[#E2E5EA]" />
              <select value={holType} onChange={(e) => setHolType(e.target.value as Holiday['type'])} className="px-2.5 py-2 rounded-lg border border-[#E2E5EA]">
                <option value="Libur Nasional">Libur Nasional</option>
                <option value="Libur Sekolah">Libur Sekolah</option>
                <option value="Kegiatan Sekolah">Kegiatan Sekolah</option>
              </select>
              <button type="submit" className="px-3 py-2 rounded-lg bg-[#243B64] text-white cursor-pointer">
                <Plus className="h-3.5 w-3.5" />
              </button>
            </form>
          )}
          <div className="divide-y divide-[#E2E5EA] text-xs">
            {holidays.map((h) => (
              <div key={h.id} className="py-2.5 flex items-center justify-between gap-2">
                <div>
                  <p className="font-medium text-[#243B64]">{h.name}</p>
                  <p className="text-[11px] text-[#5F6672] font-mono">{h.date} · {h.type}</p>
                </div>
                {isAdmin && (
                  <button type="button" onClick={() => onDeleteHoliday(h.id)} className="p-1.5 text-[#9E3A3A] hover:bg-[#F8ECEC] rounded cursor-pointer">
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>

        <div className="bg-white rounded-xl border border-[#E2E5EA] p-5 space-y-4">
          <h3 className="text-sm font-semibold text-[#243B64]">Perangkat Absensi Terotorisasi</h3>
          {isAdmin && (
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                if (!devName.trim() || !devLoc.trim()) return;
                await onAddDevice({
                  name: devName.trim(),
                  location: devLoc.trim(),
                  deviceType: devType,
                  isAuthorized: true,
                  appVersion: '1.0.0',
                  pendingCount: 0,
                  lastSyncAt: new Date().toISOString(),
                });
                setDevName('');
                setDevLoc('');
              }}
              className="flex flex-wrap gap-2 text-xs"
            >
              <input required value={devName} onChange={(e) => setDevName(e.target.value)} placeholder="Nama perangkat" className="flex-1 min-w-[120px] px-2.5 py-2 rounded-lg border border-[#E2E5EA]" />
              <input required value={devLoc} onChange={(e) => setDevLoc(e.target.value)} placeholder="Lokasi" className="w-28 px-2.5 py-2 rounded-lg border border-[#E2E5EA]" />
              <select value={devType} onChange={(e) => setDevType(e.target.value as AttendanceDevice['deviceType'])} className="px-2.5 py-2 rounded-lg border border-[#E2E5EA]">
                <option value="Kiosk Tablet">Kiosk Tablet</option>
                <option value="Smartphone Petugas">Smartphone</option>
                <option value="Komputer Pos">Komputer Pos</option>
              </select>
              <button type="submit" className="px-3 py-2 rounded-lg bg-[#243B64] text-white cursor-pointer">
                <Plus className="h-3.5 w-3.5" />
              </button>
            </form>
          )}
          <div className="divide-y divide-[#E2E5EA] text-xs">
            {devices.map((d) => (
              <div key={d.id} className="py-2.5 flex items-center justify-between gap-2">
                <div>
                  <p className="font-medium text-[#243B64]">{d.name}</p>
                  <p className="text-[11px] text-[#5F6672]">{d.location} · {d.deviceType}</p>
                </div>
                {isAdmin && (
                  <button
                    type="button"
                    onClick={() => onToggleDeviceAuth(d)}
                    className="px-2.5 py-1 rounded border border-[#E2E5EA] text-[11px] cursor-pointer hover:bg-[#F2F3F5]"
                  >
                    <StatusText status={d.isAuthorized ? 'Aktif' : 'Revoked'} />
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Audit Logs */}
      {isAdmin && (
        <div className="bg-white rounded-xl border border-[#E2E5EA] overflow-hidden">
          <div className="px-5 py-4 border-b border-[#E2E5EA]">
            <h3 className="text-sm font-semibold text-[#243B64]">Log Audit Keamanan & Perubahan</h3>
          </div>
          <div className="divide-y divide-[#E2E5EA] text-xs">
            {auditLogs.length === 0 ? (
              <p className="p-5 text-[#5F6672]">Belum ada aktivitas audit yang tercatat.</p>
            ) : (
              auditLogs.slice(0, 10).map((log) => (
                <div key={log.id} className="px-5 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div>
                    <p className="font-medium text-[#243B64]">
                      {log.action} · <span className="font-normal text-[#30343B]">{log.target}</span>
                    </p>
                    <p className="text-[11px] text-[#5F6672] mt-0.5">
                      {log.actorName} ({log.actorRole || 'staff'}) — {log.detail}
                    </p>
                  </div>
                  <span className="font-mono text-[11px] text-[#5F6672] whitespace-nowrap">
                    {formatShortDateTime(log.createdAt)}
                  </span>
                </div>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
};
