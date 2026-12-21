import React, { useMemo, useState } from 'react';
import { Download } from 'lucide-react';
import { StatusText } from './StatusBadge';
import {
  computeMonthlySummary,
  exportAttendanceToCSV,
  exportAttendanceToExcel,
  exportAttendanceToPDF,
} from '../lib/exports';
import { getJakartaDate } from '../lib/time';
import type { AttendanceRecord, SchoolClass, Student } from '../types';

interface Props {
  students: Student[];
  classes: SchoolClass[];
  records: AttendanceRecord[];
}

export const ReportsView: React.FC<Props> = ({ students, classes, records }) => {
  const [reportType, setReportType] = useState<'daily' | 'monthly' | 'class'>('daily');
  const [dateFilter, setDateFilter] = useState(getJakartaDate());
  const [monthFilter, setMonthFilter] = useState(getJakartaDate().slice(0, 7));
  const [classFilter, setClassFilter] = useState('ALL');

  const scopedStudents = useMemo(
    () =>
      students.filter(
        (s) => s.status === 'Aktif' && (classFilter === 'ALL' || s.classId === classFilter)
      ),
    [students, classFilter]
  );

  const filteredRecords = useMemo(() => {
    return records.filter((r) => {
      if (classFilter !== 'ALL' && r.classId !== classFilter) return false;
      if (reportType === 'daily') return r.date === dateFilter;
      if (reportType === 'monthly') return r.date.startsWith(monthFilter);
      return r.date.startsWith(monthFilter);
    });
  }, [records, classFilter, reportType, dateFilter, monthFilter]);

  const monthlySummary = useMemo(
    () => computeMonthlySummary(scopedStudents, filteredRecords),
    [scopedStudents, filteredRecords]
  );

  const classSummary = useMemo(() => {
    return classes
      .filter((c) => classFilter === 'ALL' || c.id === classFilter)
      .map((c) => {
        const clsStudents = students.filter((s) => s.status === 'Aktif' && s.classId === c.id);
        const clsRecords = filteredRecords.filter((r) => r.classId === c.id);
        const hadir = clsRecords.filter((r) => r.status === 'Hadir').length;
        const terlambat = clsRecords.filter((r) => r.status === 'Terlambat').length;
        const izinSakit = clsRecords.filter((r) => r.status === 'Izin' || r.status === 'Sakit').length;
        const alpa = clsRecords.filter((r) => r.status === 'Alpa').length;
        return { cls: c, totalSiswa: clsStudents.length, hadir, terlambat, izinSakit, alpa };
      });
  }, [classes, students, filteredRecords, classFilter]);

  const periodLabel = reportType === 'daily' ? dateFilter : monthFilter;

  return (
    <div className="space-y-5 animate-fade-in">
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div>
          <h1 className="font-heading text-2xl font-semibold text-[#243B64]">
            Laporan & Rekapitulasi
          </h1>
          <p className="text-xs text-[#5F6672] mt-1">
            Ekspor laporan harian, bulanan, dan per kelas dalam format PDF, Excel, atau CSV.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() =>
              exportAttendanceToPDF(
                filteredRecords,
                `Laporan ${reportType === 'daily' ? 'Harian' : reportType === 'monthly' ? 'Bulanan' : 'Per Kelas'}`,
                `Periode: ${periodLabel} · TA 2027/2028`,
                `laporan-absensi-${reportType}-${periodLabel}`
              )
            }
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#243B64] text-white text-xs font-medium hover:bg-[#1B2D4D] cursor-pointer whitespace-nowrap"
          >
            <Download className="h-3.5 w-3.5" />
            <span>Ekspor PDF</span>
          </button>
          <button
            type="button"
            onClick={() =>
              exportAttendanceToExcel(
                filteredRecords,
                `laporan-absensi-${reportType}-${periodLabel}`
              )
            }
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-[#C6A66B] bg-[#F7F1E4] text-[#243B64] text-xs font-medium hover:bg-[#EFE3CA] cursor-pointer whitespace-nowrap"
          >
            <Download className="h-3.5 w-3.5" />
            <span>Ekspor Excel</span>
          </button>
          <button
            type="button"
            onClick={() =>
              exportAttendanceToCSV(
                filteredRecords,
                `laporan-absensi-${reportType}-${periodLabel}`
              )
            }
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-[#E2E5EA] bg-white text-[#30343B] text-xs font-medium hover:bg-[#F2F3F5] cursor-pointer whitespace-nowrap"
          >
            <Download className="h-3.5 w-3.5" />
            <span>Ekspor CSV</span>
          </button>
        </div>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex items-center gap-1 p-1 bg-white border border-[#E2E5EA] rounded-lg">
          <button
            type="button"
            onClick={() => setReportType('daily')}
            className={`px-3.5 py-1.5 rounded-md text-xs font-medium cursor-pointer ${
              reportType === 'daily' ? 'bg-[#243B64] text-white' : 'text-[#5F6672]'
            }`}
          >
            Harian
          </button>
          <button
            type="button"
            onClick={() => setReportType('monthly')}
            className={`px-3.5 py-1.5 rounded-md text-xs font-medium cursor-pointer ${
              reportType === 'monthly' ? 'bg-[#243B64] text-white' : 'text-[#5F6672]'
            }`}
          >
            Bulanan
          </button>
          <button
            type="button"
            onClick={() => setReportType('class')}
            className={`px-3.5 py-1.5 rounded-md text-xs font-medium cursor-pointer ${
              reportType === 'class' ? 'bg-[#243B64] text-white' : 'text-[#5F6672]'
            }`}
          >
            Per Kelas
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {reportType === 'daily' ? (
            <input
              type="date"
              value={dateFilter}
              onChange={(e) => setDateFilter(e.target.value)}
              className="px-3 py-2 rounded-lg border border-[#E2E5EA] bg-white text-xs"
            />
          ) : (
            <input
              type="month"
              value={monthFilter}
              onChange={(e) => setMonthFilter(e.target.value)}
              className="px-3 py-2 rounded-lg border border-[#E2E5EA] bg-white text-xs"
            />
          )}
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
      </div>

      {/* Report Table */}
      <div className="bg-white rounded-xl border border-[#E2E5EA] overflow-hidden">
        <div className="overflow-x-auto">
          {reportType === 'daily' && (
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-[#F2F3F5] text-[11px] font-medium text-[#5F6672]">
                  <th className="py-3 px-4">NIS</th>
                  <th className="py-3 px-4">Nama Siswa</th>
                  <th className="py-3 px-4">Kelas</th>
                  <th className="py-3 px-4">Masuk</th>
                  <th className="py-3 px-4">Pulang</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4">Keterangan</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E5EA]">
                {filteredRecords.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-8 text-center text-[#5F6672]">
                      Tidak ada data laporan harian untuk tanggal {dateFilter}.
                    </td>
                  </tr>
                ) : (
                  filteredRecords.map((r) => (
                    <tr key={r.id} className="hover:bg-[#F5F0E6]/40">
                      <td className="py-3 px-4 font-mono tabular-nums">{r.nis}</td>
                      <td className="py-3 px-4 font-medium text-[#243B64]">{r.studentName}</td>
                      <td className="py-3 px-4">{r.className}</td>
                      <td className="py-3 px-4 font-mono tabular-nums">{r.checkInTime || '-'}</td>
                      <td className="py-3 px-4 font-mono tabular-nums">{r.checkOutTime || '-'}</td>
                      <td className="py-3 px-4"><StatusText status={r.status} /></td>
                      <td className="py-3 px-4 text-[#5F6672]">{r.notes || '-'}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          )}

          {reportType === 'monthly' && (
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-[#F2F3F5] text-[11px] font-medium text-[#5F6672]">
                  <th className="py-3 px-4">Siswa</th>
                  <th className="py-3 px-4">Kelas</th>
                  <th className="py-3 px-4 text-right">Hadir</th>
                  <th className="py-3 px-4 text-right">Terlambat</th>
                  <th className="py-3 px-4 text-right">Sakit</th>
                  <th className="py-3 px-4 text-right">Izin</th>
                  <th className="py-3 px-4 text-right">Alpa</th>
                  <th className="py-3 px-4 text-right">Kehadiran</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E5EA]">
                {monthlySummary.map((row) => {
                  const total = row.hadir + row.terlambat + row.sakit + row.izin + row.alpa;
                  const pct = total > 0 ? Math.round(((row.hadir + row.terlambat) / total) * 100) : 0;
                  return (
                    <tr key={row.student.id} className="hover:bg-[#F5F0E6]/40">
                      <td className="py-3 px-4 font-medium text-[#243B64]">{row.student.fullName}</td>
                      <td className="py-3 px-4">{row.student.className}</td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums">{row.hadir}</td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-[#937238]">{row.terlambat}</td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums">{row.sakit}</td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums">{row.izin}</td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-[#9E3A3A]">{row.alpa}</td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums font-semibold text-[#243B64]">
                        {total > 0 ? `${pct}%` : '-'}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}

          {reportType === 'class' && (
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-[#F2F3F5] text-[11px] font-medium text-[#5F6672]">
                  <th className="py-3 px-4">Kelas</th>
                  <th className="py-3 px-4">Wali Kelas</th>
                  <th className="py-3 px-4 text-right">Jml Siswa</th>
                  <th className="py-3 px-4 text-right">Hadir</th>
                  <th className="py-3 px-4 text-right">Terlambat</th>
                  <th className="py-3 px-4 text-right">Izin/Sakit</th>
                  <th className="py-3 px-4 text-right">Alpa</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E5EA]">
                {classSummary.map((c) => (
                  <tr key={c.cls.id} className="hover:bg-[#F5F0E6]/40">
                    <td className="py-3 px-4 font-medium text-[#243B64]">Kelas {c.cls.name}</td>
                    <td className="py-3 px-4 text-[#5F6672]">{c.cls.teacherName}</td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums">{c.totalSiswa}</td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums">{c.hadir}</td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-[#937238]">{c.terlambat}</td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums">{c.izinSakit}</td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-[#9E3A3A]">{c.alpa}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </div>
  );
};
