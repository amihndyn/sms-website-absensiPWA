import React, { useMemo, useState } from 'react';
import { Archive, Plus, QrCode, Search, Upload, X } from 'lucide-react';
import { StatusText } from './StatusBadge';
import { QrCardModal } from './QrCardModal';
import { parseStudentsFromSpreadsheet } from '../lib/exports';
import type { QrCodeToken, SchoolClass, Student, Teacher } from '../types';

interface Props {
  mode: 'students' | 'classes';
  students: Student[];
  classes: SchoolClass[];
  teachers: Teacher[];
  qrTokens: QrCodeToken[];
  isAdmin: boolean;
  onSaveStudent: (student: Omit<Student, 'id'> & { id?: string }) => Promise<void>;
  onArchiveStudent: (student: Student) => Promise<void>;
  onImportStudents: (rows: Array<{
    nis: string;
    fullName: string;
    gender: 'L' | 'P';
    className: string;
    parentName: string;
    parentWhatsapp: string;
  }>) => Promise<void>;
  onSaveClass: (cls: Omit<SchoolClass, 'id'> & { id?: string }) => Promise<void>;
  onReissueQr: (student: Student) => Promise<void>;
}

export const StudentsClassesView: React.FC<Props> = ({
  mode,
  students,
  classes,
  teachers,
  qrTokens,
  isAdmin,
  onSaveStudent,
  onArchiveStudent,
  onImportStudents,
  onSaveClass,
  onReissueQr,
}) => {
  const [search, setSearch] = useState('');
  const [classFilter, setClassFilter] = useState('ALL');
  const [showArchived, setShowArchived] = useState(false);
  const [qrStudent, setQrStudent] = useState<Student | null>(null);

  // Student form modal
  const [studentModalOpen, setStudentModalOpen] = useState(false);
  const [editStudent, setEditStudent] = useState<Student | null>(null);
  const [formNis, setFormNis] = useState('');
  const [formName, setFormName] = useState('');
  const [formGender, setFormGender] = useState<'L' | 'P'>('L');
  const [formClassId, setFormClassId] = useState(classes[0]?.id || 'cls_1a');
  const [formParentName, setFormParentName] = useState('');
  const [formParentWa, setFormParentWa] = useState('');

  // Class form modal
  const [classModalOpen, setClassModalOpen] = useState(false);
  const [clsName, setClsName] = useState('');
  const [clsGrade, setClsGrade] = useState(1);
  const [clsTeacher, setClsTeacher] = useState('');

  const filteredStudents = useMemo(() => {
    const q = search.trim().toLowerCase();
    return students.filter((s) => {
      if (!showArchived && s.status === 'Arsip') return false;
      if (classFilter !== 'ALL' && s.classId !== classFilter) return false;
      return (
        !q ||
        s.fullName.toLowerCase().includes(q) ||
        s.nis.toLowerCase().includes(q) ||
        s.parentName.toLowerCase().includes(q)
      );
    });
  }, [students, search, classFilter, showArchived]);

  const openAddStudent = () => {
    setEditStudent(null);
    setFormNis('');
    setFormName('');
    setFormGender('L');
    setFormClassId(classes[0]?.id || 'cls_1a');
    setFormParentName('');
    setFormParentWa('');
    setStudentModalOpen(true);
  };

  const openEditStudent = (s: Student) => {
    setEditStudent(s);
    setFormNis(s.nis);
    setFormName(s.fullName);
    setFormGender(s.gender);
    setFormClassId(s.classId);
    setFormParentName(s.parentName);
    setFormParentWa(s.parentWhatsapp);
    setStudentModalOpen(true);
  };

  const submitStudent = async (e: React.FormEvent) => {
    e.preventDefault();
    const cls = classes.find((c) => c.id === formClassId);
    await onSaveStudent({
      id: editStudent?.id,
      nis: formNis.trim(),
      fullName: formName.trim(),
      gender: formGender,
      classId: formClassId,
      className: cls?.name || '1A',
      academicYearId: cls?.academicYearId || 'ay_2027_2028',
      parentName: formParentName.trim(),
      parentWhatsapp: formParentWa.trim(),
      parentUid: editStudent?.parentUid || '',
      status: editStudent?.status || 'Aktif',
      faceRegistered: editStudent?.faceRegistered || false,
      biometricConsent: editStudent?.biometricConsent || 'none',
      qrRegistered: editStudent?.qrRegistered ?? true,
      qrTokenId: editStudent?.qrTokenId,
    });
    setStudentModalOpen(false);
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const rows = await parseStudentsFromSpreadsheet(file);
    if (rows.length > 0) {
      await onImportStudents(rows);
    }
    e.target.value = '';
  };

  const submitClass = async (e: React.FormEvent) => {
    e.preventDefault();
    await onSaveClass({
      name: clsName.trim(),
      gradeLevel: clsGrade,
      academicYearId: 'ay_2027_2028',
      teacherName: clsTeacher.trim() || 'Wali Kelas',
      studentCount: 0,
    });
    setClsName('');
    setClsTeacher('');
    setClassModalOpen(false);
  };

  if (mode === 'classes') {
    return (
      <div className="space-y-6 animate-fade-in">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div>
            <h1 className="font-heading text-2xl font-semibold text-[#243B64]">
              Data Kelas & Guru
            </h1>
            <p className="text-xs text-[#5F6672] mt-1">
              Kelola rombongan belajar, tingkat kelas, wali kelas, dan jumlah siswa TA 2027/2028.
            </p>
          </div>
          {isAdmin && (
            <button
              type="button"
              onClick={() => setClassModalOpen(true)}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#243B64] text-white text-xs font-medium hover:bg-[#1B2D4D] cursor-pointer whitespace-nowrap"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Tambah Kelas</span>
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
          {classes.map((c) => {
            const count = students.filter((s) => s.classId === c.id && s.status === 'Aktif').length;
            return (
              <div key={c.id} className="bg-white rounded-xl border border-[#E2E5EA] p-5">
                <p className="text-xs text-[#937238] font-medium">Tingkat {c.gradeLevel}</p>
                <h3 className="font-heading text-xl font-semibold text-[#243B64] mt-1">
                  Kelas {c.name}
                </h3>
                <p className="text-xs text-[#5F6672] mt-3">{c.teacherName}</p>
                <div className="mt-4 pt-3 border-t border-[#E2E5EA] flex items-center justify-between text-xs">
                  <span className="text-[#5F6672]">Siswa aktif</span>
                  <span className="font-mono font-semibold text-[#243B64] tabular-nums">{count}</span>
                </div>
              </div>
            );
          })}
        </div>

        <div className="bg-white rounded-xl border border-[#E2E5EA] overflow-hidden">
          <div className="px-5 py-4 border-b border-[#E2E5EA]">
            <h3 className="text-sm font-semibold text-[#243B64]">Daftar Guru & Wali Kelas</h3>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-[#F2F3F5] text-[11px] font-medium text-[#5F6672]">
                  <th className="py-3 px-4">NIP</th>
                  <th className="py-3 px-4">Nama Lengkap</th>
                  <th className="py-3 px-4">Wali Kelas</th>
                  <th className="py-3 px-4">Kontak</th>
                  <th className="py-3 px-4">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E5EA]">
                {teachers.map((t) => (
                  <tr key={t.id} className="hover:bg-[#F5F0E6]/40">
                    <td className="py-3 px-4 font-mono tabular-nums text-[#5F6672]">{t.nip}</td>
                    <td className="py-3 px-4 font-medium text-[#243B64]">{t.fullName}</td>
                    <td className="py-3 px-4">{t.assignedClassName ? `Kelas ${t.assignedClassName}` : '-'}</td>
                    <td className="py-3 px-4 text-[#5F6672]">{t.phone || t.email || '-'}</td>
                    <td className="py-3 px-4">
                      <StatusText status={t.isActive ? 'Aktif' : 'Arsip'} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {classModalOpen && (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-[#243B64]/55 backdrop-blur-xs p-4"
            onClick={() => setClassModalOpen(false)}
          >
            <form
              onSubmit={submitClass}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-md bg-white rounded-xl border border-[#E2E5EA] p-5 space-y-4"
            >
              <div className="flex items-center justify-between pb-3 border-b border-[#E2E5EA]">
                <h3 className="text-base font-semibold text-[#243B64]">Tambah Kelas Baru</h3>
                <button type="button" onClick={() => setClassModalOpen(false)} className="p-1.5 rounded-lg hover:bg-[#F2F3F5] cursor-pointer">
                  <X className="h-4 w-4" />
                </button>
              </div>
              <div className="space-y-3">
                <div>
                  <label className="block text-xs font-medium mb-1">Nama Kelas</label>
                  <input required value={clsName} onChange={(e) => setClsName(e.target.value)} placeholder="mis. 5A" className="w-full px-3 py-2 rounded-lg border border-[#E2E5EA] text-sm" />
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">Tingkat</label>
                  <select value={clsGrade} onChange={(e) => setClsGrade(Number(e.target.value))} className="w-full px-3 py-2 rounded-lg border border-[#E2E5EA] text-sm">
                    {[1, 2, 3, 4, 5, 6].map((g) => (
                      <option key={g} value={g}>Kelas {g}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">Nama Wali Kelas</label>
                  <input required value={clsTeacher} onChange={(e) => setClsTeacher(e.target.value)} placeholder="Ustadz/Ustadzah..." className="w-full px-3 py-2 rounded-lg border border-[#E2E5EA] text-sm" />
                </div>
              </div>
              <div className="flex justify-end gap-2">
                <button type="button" onClick={() => setClassModalOpen(false)} className="px-4 py-2 rounded-lg border border-[#E2E5EA] text-xs cursor-pointer">Batal</button>
                <button type="submit" className="px-4 py-2 rounded-lg bg-[#243B64] text-white text-xs font-medium cursor-pointer">Simpan</button>
              </div>
            </form>
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-5 animate-fade-in">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <h1 className="font-heading text-2xl font-semibold text-[#243B64]">Data Siswa</h1>
          <p className="text-xs text-[#5F6672] mt-1">
            Manajemen profil siswa, status biometrik/QR, arsip, dan import Excel/CSV.
          </p>
        </div>
        {isAdmin && (
          <div className="flex flex-wrap gap-2">
            <label className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border border-[#C6A66B] bg-[#F7F1E4] text-[#243B64] text-xs font-medium hover:bg-[#EFE3CA] cursor-pointer whitespace-nowrap">
              <Upload className="h-3.5 w-3.5" />
              <span>Import Excel/CSV</span>
              <input type="file" accept=".xlsx,.xls,.csv" onChange={handleImportFile} className="hidden" />
            </label>
            <button
              type="button"
              onClick={openAddStudent}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#243B64] text-white text-xs font-medium hover:bg-[#1B2D4D] cursor-pointer whitespace-nowrap"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Tambah Siswa</span>
            </button>
          </div>
        )}
      </div>

      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search className="h-4 w-4 text-[#5F6672] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari nama, NIS, wali..."
              className="pl-9 pr-3 py-2 rounded-lg border border-[#E2E5EA] bg-white text-xs w-56 focus:outline-none focus:border-[#243B64]"
            />
          </div>
          <select
            value={classFilter}
            onChange={(e) => setClassFilter(e.target.value)}
            className="px-3 py-2 rounded-lg border border-[#E2E5EA] bg-white text-xs"
          >
            <option value="ALL">Semua Kelas</option>
            {classes.map((c) => (
              <option key={c.id} value={c.id}>Kelas {c.name}</option>
            ))}
          </select>
        </div>
        <label className="inline-flex items-center gap-2 text-xs text-[#5F6672] cursor-pointer">
          <input
            type="checkbox"
            checked={showArchived}
            onChange={(e) => setShowArchived(e.target.checked)}
            className="accent-[#243B64]"
          />
          <span>Tampilkan arsip</span>
        </label>
      </div>

      <div className="bg-white rounded-xl border border-[#E2E5EA] overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-[#F2F3F5] text-[11px] font-medium text-[#5F6672]">
                <th className="py-3 px-4">NIS</th>
                <th className="py-3 px-4">Nama Lengkap</th>
                <th className="py-3 px-4">L/P</th>
                <th className="py-3 px-4">Kelas</th>
                <th className="py-3 px-4">Orang Tua / WA</th>
                <th className="py-3 px-4">Wajah / QR</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E2E5EA]">
              {filteredStudents.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-8 text-center text-[#5F6672]">
                    Tidak ada data siswa ditemukan.
                  </td>
                </tr>
              ) : (
                filteredStudents.map((s) => (
                  <tr key={s.id} className="hover:bg-[#F5F0E6]/40">
                    <td className="py-3 px-4 font-mono tabular-nums text-[#5F6672]">{s.nis}</td>
                    <td className="py-3 px-4 font-medium text-[#243B64]">{s.fullName}</td>
                    <td className="py-3 px-4">{s.gender}</td>
                    <td className="py-3 px-4">{s.className}</td>
                    <td className="py-3 px-4 text-[#5F6672]">
                      {s.parentName} · <span className="font-mono tabular-nums">{s.parentWhatsapp}</span>
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap text-[11px]">
                      <span className={s.faceRegistered ? 'text-[#243B64] font-semibold' : 'text-[#5F6672]'}>
                        {s.faceRegistered ? 'Wajah OK' : 'Wajah -'}
                      </span>
                      <span className="mx-1 text-[#B8BEC8]">·</span>
                      <span className={s.qrRegistered ? 'text-[#243B64] font-semibold' : 'text-[#9E3A3A]'}>
                        {s.qrRegistered ? 'QR OK' : 'QR -'}
                      </span>
                    </td>
                    <td className="py-3 px-4">
                      <StatusText status={s.status} />
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap space-x-2">
                      <button
                        type="button"
                        onClick={() => setQrStudent(s)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md border border-[#C6A66B] bg-[#F7F1E4] text-[#243B64] text-[11px] font-medium hover:bg-[#EFE3CA] cursor-pointer"
                      >
                        <QrCode className="h-3 w-3" />
                        <span>Kartu QR</span>
                      </button>
                      {isAdmin && (
                        <>
                          <button
                            type="button"
                            onClick={() => openEditStudent(s)}
                            className="px-2.5 py-1.5 rounded-md border border-[#E2E5EA] text-[#30343B] text-[11px] font-medium hover:bg-[#F2F3F5] cursor-pointer"
                          >
                            Edit
                          </button>
                          {s.status === 'Aktif' && (
                            <button
                              type="button"
                              onClick={() => onArchiveStudent(s)}
                              className="inline-flex items-center p-1.5 rounded-md border border-[#E2E5EA] text-[#9E3A3A] hover:bg-[#F8ECEC] cursor-pointer"
                              title="Arsipkan siswa"
                            >
                              <Archive className="h-3.5 w-3.5" />
                            </button>
                          )}
                        </>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Add/Edit Student Modal */}
      {studentModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#243B64]/55 backdrop-blur-xs p-4"
          onClick={() => setStudentModalOpen(false)}
        >
          <form
            onSubmit={submitStudent}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md bg-white rounded-xl border border-[#E2E5EA] p-5 space-y-4 animate-fade-in"
          >
            <div className="flex items-center justify-between pb-3 border-b border-[#E2E5EA]">
              <h3 className="text-base font-semibold text-[#243B64]">
                {editStudent ? 'Edit Data Siswa' : 'Tambah Siswa Baru'}
              </h3>
              <button type="button" onClick={() => setStudentModalOpen(false)} className="p-1.5 rounded-lg hover:bg-[#F2F3F5] cursor-pointer">
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="grid grid-cols-2 gap-3 text-xs">
              <div>
                <label className="block font-medium mb-1">NIS</label>
                <input required value={formNis} onChange={(e) => setFormNis(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-[#E2E5EA]" />
              </div>
              <div>
                <label className="block font-medium mb-1">Jenis Kelamin</label>
                <select value={formGender} onChange={(e) => setFormGender(e.target.value as 'L' | 'P')} className="w-full px-3 py-2 rounded-lg border border-[#E2E5EA]">
                  <option value="L">Laki-laki</option>
                  <option value="P">Perempuan</option>
                </select>
              </div>
              <div className="col-span-2">
                <label className="block font-medium mb-1">Nama Lengkap</label>
                <input required value={formName} onChange={(e) => setFormName(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-[#E2E5EA]" />
              </div>
              <div className="col-span-2">
                <label className="block font-medium mb-1">Kelas</label>
                <select value={formClassId} onChange={(e) => setFormClassId(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-[#E2E5EA]">
                  {classes.map((c) => (
                    <option key={c.id} value={c.id}>Kelas {c.name}</option>
                  ))}
                </select>
              </div>
              <div className="col-span-2">
                <label className="block font-medium mb-1">Nama Orang Tua / Wali</label>
                <input required value={formParentName} onChange={(e) => setFormParentName(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-[#E2E5EA]" />
              </div>
              <div className="col-span-2">
                <label className="block font-medium mb-1">No. WhatsApp Orang Tua</label>
                <input required value={formParentWa} onChange={(e) => setFormParentWa(e.target.value)} placeholder="0812xxxxxxxx" className="w-full px-3 py-2 rounded-lg border border-[#E2E5EA]" />
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setStudentModalOpen(false)} className="px-4 py-2 rounded-lg border border-[#E2E5EA] text-xs cursor-pointer">Batal</button>
              <button type="submit" className="px-4 py-2 rounded-lg bg-[#243B64] text-white text-xs font-medium cursor-pointer">Simpan</button>
            </div>
          </form>
        </div>
      )}

      {/* QR Digital Card Modal */}
      {qrStudent && (
        <QrCardModal
          student={qrStudent}
          qrToken={qrTokens.find((q) => q.studentId === qrStudent.id && q.isActive) || null}
          onClose={() => setQrStudent(null)}
          onIssueNewToken={isAdmin ? () => onReissueQr(qrStudent) : undefined}
        />
      )}
    </div>
  );
};
