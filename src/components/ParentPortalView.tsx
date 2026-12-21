import React, { useMemo, useState } from 'react';
import { Bell, Download, Plus, QrCode, X } from 'lucide-react';
import { StatusText } from './StatusBadge';
import { PWAInstallButton } from './PWAInstallModal';
import { QrCardModal } from './QrCardModal';
import { exportAttendanceToPDF } from '../lib/exports';
import { formatShortDateTime, getJakartaDate } from '../lib/time';
import type {
  AppNotification,
  AttendanceRecord,
  LeaveRequest,
  QrCodeToken,
  Student,
} from '../types';

interface Props {
  childrenList: Student[];
  records: AttendanceRecord[];
  qrTokens: QrCodeToken[];
  notifications: AppNotification[];
  userName: string;
  onSubmitLeave: (input: {
    student: Student;
    date: string;
    category: LeaveRequest['category'];
    reason: string;
    notes: string;
    attachmentName: string;
  }) => Promise<void>;
  onEnableNotifications: () => void;
}

export const ParentPortalView: React.FC<Props> = ({
  childrenList,
  records,
  qrTokens,
  notifications,
  userName,
  onSubmitLeave,
  onEnableNotifications,
}) => {
  const [selectedId, setSelectedId] = useState(childrenList[0]?.id || '');
  const [showLeaveModal, setShowLeaveModal] = useState(false);
  const [showQr, setShowQr] = useState(false);
  const [date, setDate] = useState(getJakartaDate());
  const [category, setCategory] = useState<LeaveRequest['category']>('Sakit');
  const [reason, setReason] = useState('');
  const [notes, setNotes] = useState('');

  const activeChild = useMemo(
    () => childrenList.find((c) => c.id === selectedId) || childrenList[0] || null,
    [childrenList, selectedId]
  );

  const today = getJakartaDate();
  const childRecords = useMemo(
    () =>
      activeChild
        ? records
            .filter((r) => r.studentId === activeChild.id)
            .sort((a, b) => b.date.localeCompare(a.date))
        : [],
    [activeChild, records]
  );

  const todayRecord = childRecords.find((r) => r.date === today) || null;

  const handleLeaveSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeChild || !reason.trim()) return;
    await onSubmitLeave({
      student: activeChild,
      date,
      category,
      reason: reason.trim(),
      notes: notes.trim(),
      attachmentName: '',
    });
    setReason('');
    setNotes('');
    setShowLeaveModal(false);
  };

  if (!activeChild) {
    return (
      <div className="bg-white rounded-xl border border-[#E2E5EA] p-8 text-center animate-fade-in">
        <h2 className="font-heading text-lg font-semibold text-[#243B64]">Portal Orang Tua / Wali</h2>
        <p className="text-sm text-[#5F6672] mt-2 max-w-md mx-auto leading-relaxed">
          Akun Anda belum terhubung dengan data siswa. Hubungi admin sekolah SD Islam Al Ikhlas untuk memverifikasi hubungan orang tua dan anak.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-5 animate-fade-in">
      {/* Header & Multi-Child Switcher */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="text-xs text-[#937238] font-medium">Assalamu&apos;alaikum, {userName}</p>
          <h1 className="font-heading text-2xl font-semibold text-[#243B64] mt-0.5">
            Portal Orang Tua / Wali
          </h1>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <PWAInstallButton compact />
          <button
            type="button"
            onClick={onEnableNotifications}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#E2E5EA] bg-white text-xs font-medium text-[#243B64] hover:bg-[#F2F3F5] cursor-pointer min-h-[36px]"
          >
            <Bell className="h-3.5 w-3.5" />
            <span>Notifikasi</span>
          </button>
        </div>
      </div>

      {/* Multi-child tabs */}
      {childrenList.length > 1 && (
        <div className="flex items-center gap-2 overflow-x-auto pb-1">
          {childrenList.map((child) => (
            <button
              key={child.id}
              type="button"
              onClick={() => setSelectedId(child.id)}
              className={`px-4 py-2 rounded-lg border text-xs font-medium whitespace-nowrap cursor-pointer ${
                child.id === activeChild.id
                  ? 'bg-[#243B64] text-white border-[#243B64]'
                  : 'bg-white text-[#30343B] border-[#E2E5EA] hover:border-[#243B64]'
              }`}
            >
              {child.fullName} · Kelas {child.className}
            </button>
          ))}
        </div>
      )}

      {/* Today Child Status Hero */}
      <div className="bg-[#243B64] text-white rounded-xl p-6 flex flex-col md:flex-row md:items-center justify-between gap-6">
        <div>
          <p className="text-xs text-[#C6A66B] font-medium">Status Kehadiran Hari Ini · {today}</p>
          <h2 className="font-heading text-xl font-semibold mt-1">{activeChild.fullName}</h2>
          <p className="text-xs text-[#F5F0E6]/80 mt-0.5 tabular-nums">
            Kelas {activeChild.className} · NIS {activeChild.nis}
          </p>

          <div className="mt-5 grid grid-cols-3 gap-4 max-w-md">
            <div>
              <p className="text-[11px] text-[#F5F0E6]/70">Status</p>
              <p className="text-sm font-semibold text-[#C6A66B] mt-0.5">
                {todayRecord?.status || 'Belum Hadir'}
              </p>
            </div>
            <div>
              <p className="text-[11px] text-[#F5F0E6]/70">Jam Masuk</p>
              <p className="font-mono text-sm font-semibold text-white mt-0.5 tabular-nums">
                {todayRecord?.checkInTime || '-'}
              </p>
            </div>
            <div>
              <p className="text-[11px] text-[#F5F0E6]/70">Jam Pulang</p>
              <p className="font-mono text-sm font-semibold text-white mt-0.5 tabular-nums">
                {todayRecord?.checkOutTime || '-'}
              </p>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setShowLeaveModal(true)}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[#C6A66B] text-[#1B2D4D] text-xs font-semibold hover:bg-[#D4B882] cursor-pointer whitespace-nowrap"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Ajukan Izin / Sakit</span>
          </button>
          <button
            type="button"
            onClick={() => setShowQr(true)}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg border border-white/25 text-white text-xs font-medium hover:bg-white/10 cursor-pointer whitespace-nowrap"
          >
            <QrCode className="h-3.5 w-3.5" />
            <span>Kartu QR</span>
          </button>
          <button
            type="button"
            onClick={() =>
              exportAttendanceToPDF(
                childRecords,
                `Laporan Kehadiran ${activeChild.fullName}`,
                `Kelas ${activeChild.className} · TA 2027/2028`,
                `kehadiran-${activeChild.nis}`
              )
            }
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg border border-white/25 text-white text-xs font-medium hover:bg-white/10 cursor-pointer whitespace-nowrap"
          >
            <Download className="h-3.5 w-3.5" />
            <span>Unduh PDF</span>
          </button>
        </div>
      </div>

      {/* History & Notifications */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className="lg:col-span-2 bg-white rounded-xl border border-[#E2E5EA] overflow-hidden">
          <div className="px-5 py-4 border-b border-[#E2E5EA]">
            <h3 className="text-sm font-semibold text-[#243B64]">Riwayat Kehadiran Anak</h3>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-[#F2F3F5] text-[11px] font-medium text-[#5F6672]">
                  <th className="py-3 px-4">Tanggal</th>
                  <th className="py-3 px-4">Masuk</th>
                  <th className="py-3 px-4">Pulang</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4">Catatan</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E5EA]">
                {childRecords.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-8 text-center text-[#5F6672]">
                      Belum ada riwayat kehadiran tercatat.
                    </td>
                  </tr>
                ) : (
                  childRecords.map((r) => (
                    <tr key={r.id}>
                      <td className="py-3 px-4 font-mono tabular-nums">{r.date}</td>
                      <td className="py-3 px-4 font-mono tabular-nums">{r.checkInTime || '-'}</td>
                      <td className="py-3 px-4 font-mono tabular-nums">{r.checkOutTime || '-'}</td>
                      <td className="py-3 px-4">
                        <StatusText status={r.status} />
                      </td>
                      <td className="py-3 px-4 text-[#5F6672]">{r.notes || r.checkoutStatus}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>

        <div className="bg-white rounded-xl border border-[#E2E5EA] overflow-hidden">
          <div className="px-5 py-4 border-b border-[#E2E5EA]">
            <h3 className="text-sm font-semibold text-[#243B64]">Pemberitahuan Terbaru</h3>
          </div>
          <div className="divide-y divide-[#E2E5EA] text-xs">
            {notifications.length === 0 ? (
              <p className="p-5 text-[#5F6672]">Belum ada notifikasi baru.</p>
            ) : (
              notifications.slice(0, 6).map((n) => (
                <div key={n.id} className="p-4">
                  <p className="font-medium text-[#243B64]">{n.title}</p>
                  <p className="text-[#5F6672] mt-1 leading-relaxed">{n.body}</p>
                  <p className="text-[11px] text-[#5F6672] font-mono mt-1.5">
                    {formatShortDateTime(n.createdAt)}
                  </p>
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      {showQr && (
        <QrCardModal
          student={activeChild}
          qrToken={qrTokens.find((q) => q.studentId === activeChild.id && q.isActive) || null}
          onClose={() => setShowQr(false)}
        />
      )}

      {showLeaveModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#243B64]/55 backdrop-blur-xs p-4"
          onClick={() => setShowLeaveModal(false)}
        >
          <form
            onSubmit={handleLeaveSubmit}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md bg-white rounded-xl border border-[#E2E5EA] p-5 space-y-4"
          >
            <div className="flex items-center justify-between pb-3 border-b border-[#E2E5EA]">
              <h3 className="text-base font-semibold text-[#243B64]">
                Ajukan Izin · {activeChild.fullName}
              </h3>
              <button type="button" onClick={() => setShowLeaveModal(false)} className="p-1.5 rounded-lg hover:bg-[#F2F3F5] cursor-pointer">
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="space-y-3 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium mb-1">Tanggal</label>
                  <input type="date" required value={date} onChange={(e) => setDate(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-[#E2E5EA]" />
                </div>
                <div>
                  <label className="block font-medium mb-1">Kategori</label>
                  <select value={category} onChange={(e) => setCategory(e.target.value as LeaveRequest['category'])} className="w-full px-3 py-2 rounded-lg border border-[#E2E5EA]">
                    <option value="Sakit">Sakit</option>
                    <option value="Izin keluarga">Izin keluarga</option>
                    <option value="Keperluan khusus">Keperluan khusus</option>
                    <option value="Lainnya">Lainnya</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="block font-medium mb-1">Alasan</label>
                <input required value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Tuliskan alasan izin/sakit" className="w-full px-3 py-2 rounded-lg border border-[#E2E5EA]" />
              </div>
              <div>
                <label className="block font-medium mb-1">Catatan (Opsional)</label>
                <textarea rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-[#E2E5EA]" />
              </div>
            </div>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setShowLeaveModal(false)} className="px-4 py-2 rounded-lg border border-[#E2E5EA] text-xs cursor-pointer">Batal</button>
              <button type="submit" className="px-4 py-2 rounded-lg bg-[#243B64] text-white text-xs font-medium cursor-pointer">Kirim</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
