import React, { useState } from 'react';
import { Check, Plus, X } from 'lucide-react';
import { StatusText } from './StatusBadge';
import { getJakartaDate } from '../lib/time';
import type { LeaveRequest, Student } from '../types';

interface Props {
  students: Student[];
  leaves: LeaveRequest[];
  canReview: boolean;
  onCreateLeave: (input: {
    student: Student;
    date: string;
    category: LeaveRequest['category'];
    reason: string;
    notes: string;
    attachmentName: string;
  }) => Promise<void>;
  onReviewLeave: (leave: LeaveRequest, status: 'Disetujui' | 'Ditolak') => Promise<void>;
}

export const LeavesView: React.FC<Props> = ({
  students,
  leaves,
  canReview,
  onCreateLeave,
  onReviewLeave,
}) => {
  const [modalOpen, setModalOpen] = useState(false);
  const [studentId, setStudentId] = useState(students[0]?.id || '');
  const [date, setDate] = useState(getJakartaDate());
  const [category, setCategory] = useState<LeaveRequest['category']>('Sakit');
  const [reason, setReason] = useState('');
  const [notes, setNotes] = useState('');
  const [attachmentName, setAttachmentName] = useState('');
  const [busy, setBusy] = useState(false);

  const activeStudents = students.filter((s) => s.status === 'Aktif');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const st = activeStudents.find((s) => s.id === (studentId || activeStudents[0]?.id));
    if (!st) return;
    setBusy(true);
    try {
      await onCreateLeave({
        student: st,
        date,
        category,
        reason: reason.trim(),
        notes: notes.trim(),
        attachmentName: attachmentName.trim(),
      });
      setModalOpen(false);
      setReason('');
      setNotes('');
      setAttachmentName('');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-5 animate-fade-in">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-heading text-2xl font-semibold text-[#243B64]">
            Pengajuan Izin & Sakit
          </h1>
          <p className="text-xs text-[#5F6672] mt-1">
            Izin yang disetujui otomatis terintegrasi ke rekap absensi harian dan bulanan siswa.
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            setStudentId(activeStudents[0]?.id || '');
            setModalOpen(true);
          }}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#243B64] text-white text-xs font-medium hover:bg-[#1B2D4D] cursor-pointer whitespace-nowrap"
        >
          <Plus className="h-3.5 w-3.5" />
          <span>Ajukan Izin</span>
        </button>
      </div>

      <div className="bg-white rounded-xl border border-[#E2E5EA] overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-[#F2F3F5] text-[11px] font-medium text-[#5F6672]">
                <th className="py-3 px-4">Tanggal</th>
                <th className="py-3 px-4">Siswa</th>
                <th className="py-3 px-4">Kelas</th>
                <th className="py-3 px-4">Kategori</th>
                <th className="py-3 px-4">Alasan</th>
                <th className="py-3 px-4">Status</th>
                {canReview && <th className="py-3 px-4 text-right">Tindakan</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E2E5EA]">
              {leaves.length === 0 ? (
                <tr>
                  <td colSpan={canReview ? 7 : 6} className="py-8 text-center text-[#5F6672]">
                    Belum ada pengajuan izin atau sakit.
                  </td>
                </tr>
              ) : (
                leaves.map((lv) => (
                  <tr key={lv.id} className="hover:bg-[#F5F0E6]/40">
                    <td className="py-3 px-4 font-mono tabular-nums whitespace-nowrap">{lv.date}</td>
                    <td className="py-3 px-4 font-medium text-[#243B64]">{lv.studentName}</td>
                    <td className="py-3 px-4">{lv.className}</td>
                    <td className="py-3 px-4 text-[#4A628A] font-medium">{lv.category}</td>
                    <td className="py-3 px-4 max-w-xs">
                      <p className="text-[#30343B]">{lv.reason}</p>
                      {lv.attachmentName && (
                        <p className="text-[11px] text-[#5F6672] mt-0.5">Lampiran: {lv.attachmentName}</p>
                      )}
                    </td>
                    <td className="py-3 px-4">
                      <StatusText status={lv.status} />
                    </td>
                    {canReview && (
                      <td className="py-3 px-4 text-right whitespace-nowrap space-x-2">
                        {lv.status === 'Menunggu Persetujuan' ? (
                          <>
                            <button
                              type="button"
                              onClick={() => onReviewLeave(lv, 'Disetujui')}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md bg-[#243B64] text-white text-[11px] font-medium hover:bg-[#1B2D4D] cursor-pointer"
                            >
                              <Check className="h-3 w-3" />
                              <span>Setujui</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => onReviewLeave(lv, 'Ditolak')}
                              className="px-2.5 py-1.5 rounded-md border border-[#9E3A3A]/50 text-[#9E3A3A] text-[11px] font-medium hover:bg-[#F8ECEC] cursor-pointer"
                            >
                              Tolak
                            </button>
                          </>
                        ) : (
                          <span className="text-[11px] text-[#5F6672]">
                            {lv.reviewedBy || 'Selesai'}
                          </span>
                        )}
                      </td>
                    )}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {modalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#243B64]/55 backdrop-blur-xs p-4"
          onClick={() => setModalOpen(false)}
        >
          <form
            onSubmit={handleSubmit}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md bg-white rounded-xl border border-[#E2E5EA] p-5 space-y-4 animate-fade-in"
          >
            <div className="flex items-center justify-between pb-3 border-b border-[#E2E5EA]">
              <h3 className="text-base font-semibold text-[#243B64]">Formulir Pengajuan Izin</h3>
              <button type="button" onClick={() => setModalOpen(false)} className="p-1.5 rounded-lg hover:bg-[#F2F3F5] cursor-pointer">
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="space-y-3 text-xs">
              <div>
                <label className="block font-medium mb-1">Nama Siswa</label>
                <select
                  required
                  value={studentId}
                  onChange={(e) => setStudentId(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-[#E2E5EA]"
                >
                  {activeStudents.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.fullName} (Kelas {s.className})
                    </option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium mb-1">Tanggal Izin</label>
                  <input type="date" required value={date} onChange={(e) => setDate(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-[#E2E5EA]" />
                </div>
                <div>
                  <label className="block font-medium mb-1">Kategori</label>
                  <select
                    value={category}
                    onChange={(e) => setCategory(e.target.value as LeaveRequest['category'])}
                    className="w-full px-3 py-2 rounded-lg border border-[#E2E5EA]"
                  >
                    <option value="Sakit">Sakit</option>
                    <option value="Izin keluarga">Izin keluarga</option>
                    <option value="Keperluan khusus">Keperluan khusus</option>
                    <option value="Lainnya">Lainnya</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="block font-medium mb-1">Alasan Singkat</label>
                <input required value={reason} onChange={(e) => setReason(e.target.value)} placeholder="mis. Demam sejak semalam" className="w-full px-3 py-2 rounded-lg border border-[#E2E5EA]" />
              </div>
              <div>
                <label className="block font-medium mb-1">Keterangan Tambahan</label>
                <textarea rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-[#E2E5EA]" />
              </div>
              <div>
                <label className="block font-medium mb-1">Nama Dokumen Pendukung (Opsional)</label>
                <input
                  type="file"
                  accept=".pdf,.jpg,.jpeg,.png"
                  onChange={(e) => setAttachmentName(e.target.files?.[0]?.name || '')}
                  className="w-full text-[11px]"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setModalOpen(false)} className="px-4 py-2 rounded-lg border border-[#E2E5EA] text-xs cursor-pointer">Batal</button>
              <button type="submit" disabled={busy} className="px-4 py-2 rounded-lg bg-[#243B64] text-white text-xs font-medium cursor-pointer disabled:opacity-45">
                Kirim Pengajuan
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
