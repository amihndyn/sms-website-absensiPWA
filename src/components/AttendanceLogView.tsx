import React, { useMemo, useState } from 'react';
import { Check, Edit3, Search, X } from 'lucide-react';
import { StatusText, methodLabel } from './StatusBadge';
import { getJakartaDate } from '../lib/time';
import type { AttendanceRecord, AttendanceStatus, SchoolClass, Student } from '../types';

interface Props {
  students: Student[];
  classes: SchoolClass[];
  records: AttendanceRecord[];
  userRole: string;
  assignedClassId?: string;
  canEdit: boolean;
  onManualRecord: (student: Student, type: 'check_in' | 'check_out') => Promise<void>;
  onCorrectRecord: (record: AttendanceRecord, newStatus: AttendanceStatus, reason: string) => Promise<void>;
}

export const AttendanceLogView: React.FC<Props> = ({
  students,
  classes,
  records,
  userRole,
  assignedClassId,
  canEdit,
  onManualRecord,
  onCorrectRecord,
}) => {
  const [dateFilter, setDateFilter] = useState(getJakartaDate());
  const [classFilter, setClassFilter] = useState(
    userRole === 'guru' && assignedClassId ? assignedClassId : 'ALL'
  );
  const [tab, setTab] = useState<'present' | 'absent'>('present');
  const [search, setSearch] = useState('');
  const [editing, setEditing] = useState<AttendanceRecord | null>(null);
  const [corrStatus, setCorrStatus] = useState<AttendanceStatus>('Hadir');
  const [corrReason, setCorrReason] = useState('');
  const [busyId, setBusyId] = useState('');

  const scopedStudents = useMemo(
    () =>
      students.filter(
        (s) =>
          s.status === 'Aktif' &&
          (classFilter === 'ALL' || s.classId === classFilter) &&
          (!search.trim() ||
            s.fullName.toLowerCase().includes(search.toLowerCase()) ||
            s.nis.includes(search))
      ),
    [students, classFilter, search]
  );

  const dayRecordMap = useMemo(() => {
    const map = new Map<string, AttendanceRecord>();
    for (const r of records) {
      if (r.date === dateFilter) map.set(r.studentId, r);
    }
    return map;
  }, [records, dateFilter]);

  const presentRows = useMemo(
    () =>
      scopedStudents
        .map((s) => dayRecordMap.get(s.id))
        .filter((r): r is AttendanceRecord => !!r),
    [scopedStudents, dayRecordMap]
  );

  const absentStudents = useMemo(
    () => scopedStudents.filter((s) => !dayRecordMap.has(s.id)),
    [scopedStudents, dayRecordMap]
  );

  const handleSaveCorrection = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing || !corrReason.trim()) return;
    setBusyId(editing.id);
    try {
      await onCorrectRecord(editing, corrStatus, corrReason.trim());
      setEditing(null);
      setCorrReason('');
    } finally {
      setBusyId('');
    }
  };

  return (
    <div className="space-y-5 animate-fade-in">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <h1 className="font-heading text-2xl font-semibold text-[#243B64]">
            Monitoring & Koreksi Absensi
          </h1>
          <p className="text-xs text-[#5F6672] mt-1">
            Pantau kehadiran harian, siswa belum absen masuk/pulang, dan lakukan koreksi dengan alasan audit.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <input
            type="date"
            value={dateFilter}
            onChange={(e) => setDateFilter(e.target.value)}
            className="px-3 py-2 rounded-lg border border-[#E2E5EA] bg-white text-xs"
          />
          <select
            value={classFilter}
            onChange={(e) => setClassFilter(e.target.value)}
            className="px-3 py-2 rounded-lg border border-[#E2E5EA] bg-white text-xs"
          >
            <option value="ALL">Semua Kelas</option>
            {classes.map((c) => (
              <option key={c.id} value={c.id}>
                Kelas {c.name}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Controls Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="inline-flex items-center gap-1 p-1 bg-white border border-[#E2E5EA] rounded-lg w-fit">
          <button
            type="button"
            onClick={() => setTab('present')}
            className={`px-3.5 py-1.5 rounded-md text-xs font-medium cursor-pointer whitespace-nowrap ${
              tab === 'present' ? 'bg-[#243B64] text-white' : 'text-[#5F6672] hover:text-[#243B64]'
            }`}
          >
            Sudah Tercatat ({presentRows.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('absent')}
            className={`px-3.5 py-1.5 rounded-md text-xs font-medium cursor-pointer whitespace-nowrap ${
              tab === 'absent' ? 'bg-[#243B64] text-white' : 'text-[#5F6672] hover:text-[#243B64]'
            }`}
          >
            Belum Hadir ({absentStudents.length})
          </button>
        </div>

        <div className="relative w-full sm:w-64">
          <Search className="h-4 w-4 text-[#5F6672] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cari siswa atau NIS..."
            className="w-full pl-9 pr-3 py-2 rounded-lg border border-[#E2E5EA] bg-white text-xs focus:outline-none focus:border-[#243B64]"
          />
        </div>
      </div>

      {/* Table */}
      <div className="bg-white rounded-xl border border-[#E2E5EA] overflow-hidden">
        <div className="overflow-x-auto">
          {tab === 'present' ? (
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-[#F2F3F5] text-[11px] font-medium text-[#5F6672]">
                  <th className="py-3 px-4">Siswa</th>
                  <th className="py-3 px-4">Kelas</th>
                  <th className="py-3 px-4">Masuk</th>
                  <th className="py-3 px-4">Pulang</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4">Kepulangan</th>
                  <th className="py-3 px-4">Metode</th>
                  {canEdit && <th className="py-3 px-4 text-right">Aksi</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E5EA] text-xs">
                {presentRows.length === 0 ? (
                  <tr>
                    <td colSpan={canEdit ? 8 : 7} className="py-8 text-center text-[#5F6672]">
                      Belum ada catatan kehadiran pada tanggal ini.
                    </td>
                  </tr>
                ) : (
                  presentRows.map((r) => {
                    const st = students.find((s) => s.id === r.studentId);
                    return (
                      <tr key={r.id} className="hover:bg-[#F5F0E6]/40">
                        <td className="py-3 px-4">
                          <p className="font-medium text-[#243B64]">{r.studentName}</p>
                          <p className="text-[11px] text-[#5F6672] font-mono tabular-nums">{r.nis}</p>
                        </td>
                        <td className="py-3 px-4">{r.className}</td>
                        <td className="py-3 px-4 font-mono tabular-nums">{r.checkInTime || '-'}</td>
                        <td className="py-3 px-4 font-mono tabular-nums">{r.checkOutTime || '-'}</td>
                        <td className="py-3 px-4">
                          <StatusText status={r.status} />
                          {(r.lateMinutes ?? 0) > 0 && (
                            <span className="text-[11px] text-[#937238] ml-1.5 tabular-nums">
                              (+{r.lateMinutes}m)
                            </span>
                          )}
                        </td>
                        <td className="py-3 px-4">
                          <StatusText status={r.checkoutStatus} />
                        </td>
                        <td className="py-3 px-4 text-[#5F6672]">{methodLabel(r.checkInMethod)}</td>
                        {canEdit && (
                          <td className="py-3 px-4 text-right whitespace-nowrap space-x-2">
                            {!r.checkOutTime && (r.status === 'Hadir' || r.status === 'Terlambat') && st && (
                              <button
                                type="button"
                                disabled={busyId === st.id}
                                onClick={async () => {
                                  setBusyId(st.id);
                                  try {
                                    await onManualRecord(st, 'check_out');
                                  } finally {
                                    setBusyId('');
                                  }
                                }}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md border border-[#C6A66B] bg-[#F7F1E4] text-[#243B64] text-[11px] font-medium hover:bg-[#EFE3CA] cursor-pointer"
                              >
                                <Check className="h-3 w-3" />
                                <span>Pulang</span>
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => {
                                setEditing(r);
                                setCorrStatus(r.status);
                                setCorrReason('');
                              }}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md border border-[#E2E5EA] text-[#30343B] text-[11px] font-medium hover:bg-[#F2F3F5] cursor-pointer"
                            >
                              <Edit3 className="h-3 w-3" />
                              <span>Koreksi</span>
                            </button>
                          </td>
                        )}
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          ) : (
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-[#F2F3F5] text-[11px] font-medium text-[#5F6672]">
                  <th className="py-3 px-4">Siswa</th>
                  <th className="py-3 px-4">NIS</th>
                  <th className="py-3 px-4">Kelas</th>
                  <th className="py-3 px-4">Orang Tua / Wali</th>
                  {canEdit && <th className="py-3 px-4 text-right">Aksi Manual</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E5EA] text-xs">
                {absentStudents.length === 0 ? (
                  <tr>
                    <td colSpan={canEdit ? 5 : 4} className="py-8 text-center text-[#5F6672]">
                      Seluruh siswa aktif telah memiliki catatan kehadiran hari ini.
                    </td>
                  </tr>
                ) : (
                  absentStudents.map((s) => (
                    <tr key={s.id} className="hover:bg-[#F5F0E6]/40">
                      <td className="py-3 px-4 font-medium text-[#243B64]">{s.fullName}</td>
                      <td className="py-3 px-4 font-mono tabular-nums">{s.nis}</td>
                      <td className="py-3 px-4">{s.className}</td>
                      <td className="py-3 px-4 text-[#5F6672]">{s.parentName} · {s.parentWhatsapp}</td>
                      {canEdit && (
                        <td className="py-3 px-4 text-right">
                          <button
                            type="button"
                            disabled={busyId === s.id}
                            onClick={async () => {
                              setBusyId(s.id);
                              try {
                                await onManualRecord(s, 'check_in');
                              } finally {
                                setBusyId('');
                              }
                            }}
                            className="px-3 py-1.5 rounded-md bg-[#243B64] text-white text-[11px] font-medium hover:bg-[#1B2D4D] cursor-pointer disabled:opacity-40"
                          >
                            Catat Masuk
                          </button>
                        </td>
                      )}
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          )}
        </div>
      </div>

      {/* Correction Modal */}
      {editing && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#243B64]/55 backdrop-blur-xs p-4"
          onClick={() => setEditing(null)}
        >
          <form
            onSubmit={handleSaveCorrection}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-xl bg-white border border-[#E2E5EA] p-5 space-y-4 animate-fade-in"
          >
            <div className="flex items-start justify-between pb-3 border-b border-[#E2E5EA]">
              <div>
                <h3 className="text-base font-semibold text-[#243B64]">Koreksi Data Absensi</h3>
                <p className="text-xs text-[#5F6672] mt-0.5">
                  {editing.studentName} · {editing.date}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEditing(null)}
                className="p-1.5 rounded-lg hover:bg-[#F2F3F5] cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-3">
              <div>
                <label className="block text-xs font-medium text-[#30343B] mb-1">
                  Status Kehadiran Baru
                </label>
                <select
                  value={corrStatus}
                  onChange={(e) => setCorrStatus(e.target.value as AttendanceStatus)}
                  className="w-full px-3 py-2 rounded-lg border border-[#E2E5EA] text-sm"
                >
                  <option value="Hadir">Hadir</option>
                  <option value="Terlambat">Terlambat</option>
                  <option value="Izin">Izin</option>
                  <option value="Sakit">Sakit</option>
                  <option value="Alpa">Alpa</option>
                  <option value="Pulang Lebih Awal">Pulang Lebih Awal</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-[#30343B] mb-1">
                  Alasan Koreksi (Wajib untuk Audit Log)
                </label>
                <textarea
                  required
                  rows={3}
                  value={corrReason}
                  onChange={(e) => setCorrReason(e.target.value)}
                  placeholder="Contoh: Kartu QR gagal terbaca saat hujan, verifikasi manual oleh wali kelas."
                  className="w-full px-3 py-2 rounded-lg border border-[#E2E5EA] text-sm focus:outline-none focus:border-[#243B64]"
                />
              </div>
            </div>

            <div className="flex gap-2 justify-end pt-2">
              <button
                type="button"
                onClick={() => setEditing(null)}
                className="px-4 py-2 rounded-lg border border-[#E2E5EA] text-xs font-medium text-[#30343B] hover:bg-[#F2F3F5] cursor-pointer"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={!!busyId || !corrReason.trim()}
                className="px-4 py-2 rounded-lg bg-[#243B64] text-white text-xs font-medium hover:bg-[#1B2D4D] disabled:opacity-45 cursor-pointer"
              >
                Simpan Koreksi
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
