import React, { useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { RefreshCw } from 'lucide-react';
import { StatusText, methodLabel } from './StatusBadge';
import { getJakartaDate } from '../lib/time';
import type { AttendanceRecord, SchoolClass, Student } from '../types';

interface Props {
  students: Student[];
  classes: SchoolClass[];
  records: AttendanceRecord[];
  pendingOfflineCount: number;
  needsReviewCount: number;
  isOnline: boolean;
  onSyncNow: () => void;
  isSyncing: boolean;
  onQuickNavigate?: (tab: 'absensi' | 'offline' | 'leaves') => void;
}

const CHART_NAVY = '#243B64';
const CHART_GOLD = '#C6A66B';
const CHART_SLATE = '#4A628A';
const CHART_CRIMSON = '#9E3A3A';
const CHART_GRAY = '#B8BEC8';

export const DashboardView: React.FC<Props> = ({
  students,
  classes,
  records,
  pendingOfflineCount,
  needsReviewCount,
  isOnline,
  onSyncNow,
  isSyncing,
  onQuickNavigate,
}) => {
  const [dateFilter, setDateFilter] = useState(getJakartaDate());
  const [classFilter, setClassFilter] = useState('ALL');
  const [statusFilter, setStatusFilter] = useState('ALL');

  const activeStudents = useMemo(
    () =>
      students.filter(
        (s) => s.status === 'Aktif' && (classFilter === 'ALL' || s.classId === classFilter)
      ),
    [students, classFilter]
  );

  const dayRecords = useMemo(
    () =>
      records.filter(
        (r) =>
          r.date === dateFilter && (classFilter === 'ALL' || r.classId === classFilter)
      ),
    [records, dateFilter, classFilter]
  );

  const filteredTableRecords = useMemo(
    () =>
      dayRecords.filter((r) => statusFilter === 'ALL' || r.status === statusFilter),
    [dayRecords, statusFilter]
  );

  const kpis = useMemo(() => {
    const total = activeStudents.length;
    const hadir = dayRecords.filter((r) => r.status === 'Hadir').length;
    const terlambat = dayRecords.filter((r) => r.status === 'Terlambat').length;
    const izinSakit = dayRecords.filter((r) => r.status === 'Izin' || r.status === 'Sakit').length;
    const alpa = dayRecords.filter((r) => r.status === 'Alpa').length;
    const belumHadir = Math.max(0, total - (hadir + terlambat + izinSakit + alpa));
    return { total, hadir, terlambat, izinSakit, belumHadir, pending: pendingOfflineCount };
  }, [activeStudents, dayRecords, pendingOfflineCount]);

  // Chart 1: Kehadiran per Kelas
  const perClassData = useMemo(() => {
    return classes.map((c) => {
      const clsStudents = students.filter((s) => s.status === 'Aktif' && s.classId === c.id);
      const clsRecs = records.filter((r) => r.date === dateFilter && r.classId === c.id);
      const hadir = clsRecs.filter((r) => r.status === 'Hadir').length;
      const terlambat = clsRecs.filter((r) => r.status === 'Terlambat').length;
      const izinSakit = clsRecs.filter((r) => r.status === 'Izin' || r.status === 'Sakit').length;
      const belum = Math.max(0, clsStudents.length - hadir - terlambat - izinSakit);
      return { name: `Kelas ${c.name}`, Hadir: hadir, Terlambat: terlambat, 'Izin/Sakit': izinSakit, Belum: belum };
    });
  }, [classes, students, records, dateFilter]);

  // Chart 2: Perbandingan Hadir vs Tidak Hadir
  const comparisonData = useMemo(
    () => [
      { name: 'Hadir', value: kpis.hadir, color: CHART_NAVY },
      { name: 'Terlambat', value: kpis.terlambat, color: CHART_GOLD },
      { name: 'Izin / Sakit', value: kpis.izinSakit, color: CHART_SLATE },
      { name: 'Belum Hadir', value: kpis.belumHadir, color: CHART_GRAY },
    ].filter((d) => d.value > 0),
    [kpis]
  );

  // Chart 3: Metode Absensi
  const methodData = useMemo(() => {
    const face = dayRecords.filter((r) => r.checkInMethod === 'face').length;
    const qr = dayRecords.filter((r) => r.checkInMethod === 'qr').length;
    const manual = dayRecords.filter((r) => r.checkInMethod === 'manual').length;
    return [
      { name: 'Scan Wajah', jumlah: face },
      { name: 'QR Code', jumlah: qr },
      { name: 'Manual', jumlah: manual },
    ];
  }, [dayRecords]);

  // Chart 4: Ringkasan 5 tanggal terakhir
  const trendData = useMemo(() => {
    const dateSet = Array.from(new Set(records.map((r) => r.date))).sort().slice(-6);
    if (!dateSet.includes(dateFilter)) dateSet.push(dateFilter);
    return dateSet.sort().map((d) => {
      const dr = records.filter((r) => r.date === d);
      return {
        tanggal: d.slice(5),
        Hadir: dr.filter((r) => r.status === 'Hadir').length,
        Terlambat: dr.filter((r) => r.status === 'Terlambat').length,
        TidakHadir: dr.filter((r) => r.status === 'Izin' || r.status === 'Sakit' || r.status === 'Alpa').length,
      };
    });
  }, [records, dateFilter]);

  const statCards = [
    { label: 'Total Siswa', value: kpis.total, sub: 'Siswa aktif TA 2027/2028', color: 'text-[#243B64]' },
    { label: 'Siswa Hadir', value: kpis.hadir, sub: 'Tepat waktu hari ini', color: 'text-[#243B64]' },
    { label: 'Terlambat', value: kpis.terlambat, sub: 'Melewati batas jam masuk', color: 'text-[#937238]' },
    { label: 'Belum Hadir', value: kpis.belumHadir, sub: 'Belum check-in tercatat', color: 'text-[#5F6672]' },
    { label: 'Izin / Sakit', value: kpis.izinSakit, sub: 'Tercatat & disetujui', color: 'text-[#4A628A]' },
    {
      label: 'Offline Pending',
      value: kpis.pending,
      sub: needsReviewCount > 0 ? `${needsReviewCount} perlu tinjauan` : 'Antrean lokal perangkat',
      color: kpis.pending > 0 ? 'text-[#937238]' : 'text-[#243B64]',
    },
  ];

  return (
    <div className="space-y-6 animate-fade-in">
      {/* Header & Filters */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div>
          <h1 className="font-heading text-2xl font-semibold text-[#243B64]">
            Dashboard Kehadiran
          </h1>
          <p className="text-xs text-[#5F6672] mt-1">
            Ringkasan kehadiran siswa real-time, grafik per kelas, dan status sinkronisasi offline.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <input
            type="date"
            value={dateFilter}
            onChange={(e) => setDateFilter(e.target.value)}
            className="px-3 py-2 rounded-lg border border-[#E2E5EA] bg-white text-xs text-[#30343B] focus:outline-none focus:border-[#243B64]"
          />
          <select
            value={classFilter}
            onChange={(e) => setClassFilter(e.target.value)}
            className="px-3 py-2 rounded-lg border border-[#E2E5EA] bg-white text-xs text-[#30343B] focus:outline-none focus:border-[#243B64]"
          >
            <option value="ALL">Semua Kelas</option>
            {classes.map((c) => (
              <option key={c.id} value={c.id}>
                Kelas {c.name}
              </option>
            ))}
          </select>
          <button
            type="button"
            onClick={onSyncNow}
            disabled={isSyncing || !isOnline}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-[#243B64] text-white text-xs font-medium hover:bg-[#1B2D4D] disabled:opacity-45 whitespace-nowrap cursor-pointer"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${isSyncing ? 'animate-spin' : ''}`} />
            <span>Sinkronkan</span>
          </button>
        </div>
      </div>

      {/* 6 KPI Stat Cards */}
      <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-3">
        {statCards.map((card) => (
          <div
            key={card.label}
            className="bg-white rounded-xl border border-[#E2E5EA] p-4 flex flex-col justify-between"
          >
            <p className="text-xs text-[#5F6672]">{card.label}</p>
            <p className={`font-heading text-2xl font-semibold mt-2 tabular-nums ${card.color}`}>
              {card.value}
            </p>
            <p className="text-[11px] text-[#5F6672] mt-1">{card.sub}</p>
          </div>
        ))}
      </div>

      {/* Charts Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className="lg:col-span-2 bg-white rounded-xl border border-[#E2E5EA] p-5">
          <h3 className="text-sm font-semibold text-[#243B64]">Kehadiran per Kelas</h3>
          <p className="text-xs text-[#5F6672] mt-0.5 mb-4">Tanggal {dateFilter}</p>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={perClassData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E5EA" />
                <XAxis dataKey="name" tick={{ fontSize: 12, fill: '#30343B' }} />
                <YAxis allowDecimals={false} tick={{ fontSize: 12, fill: '#5F6672' }} />
                <Tooltip />
                <Legend wrapperStyle={{ fontSize: 12 }} />
                <Bar dataKey="Hadir" stackId="a" fill={CHART_NAVY} radius={[0, 0, 0, 0]} />
                <Bar dataKey="Terlambat" stackId="a" fill={CHART_GOLD} />
                <Bar dataKey="Izin/Sakit" stackId="a" fill={CHART_SLATE} />
                <Bar dataKey="Belum" stackId="a" fill={CHART_GRAY} radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="bg-white rounded-xl border border-[#E2E5EA] p-5">
          <h3 className="text-sm font-semibold text-[#243B64]">Proporsi Kehadiran</h3>
          <p className="text-xs text-[#5F6672] mt-0.5 mb-4">Hadir vs tidak hadir</p>
          <div className="h-64">
            {comparisonData.length === 0 ? (
              <div className="h-full flex items-center justify-center text-xs text-[#5F6672]">
                Belum ada data siswa aktif.
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={comparisonData}
                    dataKey="value"
                    nameKey="name"
                    cx="50%"
                    cy="50%"
                    innerRadius={52}
                    outerRadius={80}
                    paddingAngle={2}
                  >
                    {comparisonData.map((entry) => (
                      <Cell key={entry.name} fill={entry.color} />
                    ))}
                  </Pie>
                  <Tooltip />
                  <Legend wrapperStyle={{ fontSize: 11 }} />
                </PieChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="bg-white rounded-xl border border-[#E2E5EA] p-5">
          <h3 className="text-sm font-semibold text-[#243B64]">Statistik Metode Absensi</h3>
          <p className="text-xs text-[#5F6672] mt-0.5 mb-4">Check-in berdasarkan metode</p>
          <div className="h-52">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={methodData} layout="vertical">
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E5EA" />
                <XAxis type="number" allowDecimals={false} tick={{ fontSize: 12, fill: '#5F6672' }} />
                <YAxis dataKey="name" type="category" width={90} tick={{ fontSize: 12, fill: '#30343B' }} />
                <Tooltip />
                <Bar dataKey="jumlah" fill={CHART_NAVY} radius={[0, 4, 4, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="bg-white rounded-xl border border-[#E2E5EA] p-5">
          <h3 className="text-sm font-semibold text-[#243B64]">Tren Kehadiran & Keterlambatan</h3>
          <p className="text-xs text-[#5F6672] mt-0.5 mb-4">Ringkasan tanggal tercatat</p>
          <div className="h-52">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={trendData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E5EA" />
                <XAxis dataKey="tanggal" tick={{ fontSize: 12, fill: '#30343B' }} />
                <YAxis allowDecimals={false} tick={{ fontSize: 12, fill: '#5F6672' }} />
                <Tooltip />
                <Legend wrapperStyle={{ fontSize: 11 }} />
                <Bar dataKey="Hadir" fill={CHART_NAVY} radius={[3, 3, 0, 0]} />
                <Bar dataKey="Terlambat" fill={CHART_GOLD} radius={[3, 3, 0, 0]} />
                <Bar dataKey="TidakHadir" name="Izin/Sakit/Alpa" fill={CHART_CRIMSON} radius={[3, 3, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Latest Activity Table */}
      <div className="bg-white rounded-xl border border-[#E2E5EA] overflow-hidden">
        <div className="p-5 border-b border-[#E2E5EA] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-semibold text-[#243B64]">Aktivitas Absensi Terbaru</h3>
            <p className="text-xs text-[#5F6672] mt-0.5">
              {filteredTableRecords.length} catatan pada {dateFilter}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="px-3 py-1.5 rounded-lg border border-[#E2E5EA] text-xs text-[#30343B] bg-white"
            >
              <option value="ALL">Semua Status</option>
              <option value="Hadir">Hadir</option>
              <option value="Terlambat">Terlambat</option>
              <option value="Izin">Izin</option>
              <option value="Sakit">Sakit</option>
              <option value="Alpa">Alpa</option>
            </select>
            {onQuickNavigate && (
              <button
                type="button"
                onClick={() => onQuickNavigate('absensi')}
                className="text-xs font-medium text-[#243B64] hover:underline px-2 cursor-pointer"
              >
                Kelola Absensi
              </button>
            )}
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-[#F2F3F5] text-[11px] font-medium text-[#5F6672]">
                <th className="py-3 px-4">Nama Siswa</th>
                <th className="py-3 px-4">Kelas</th>
                <th className="py-3 px-4">Jam Masuk</th>
                <th className="py-3 px-4">Jam Pulang</th>
                <th className="py-3 px-4">Metode</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4">Sinkronisasi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E2E5EA] text-xs">
              {filteredTableRecords.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-8 text-center text-[#5F6672]">
                    Belum ada catatan absensi pada filter yang dipilih.
                  </td>
                </tr>
              ) : (
                filteredTableRecords.map((r) => (
                  <tr key={r.id} className="hover:bg-[#F5F0E6]/50">
                    <td className="py-3 px-4 font-medium text-[#243B64]">{r.studentName}</td>
                    <td className="py-3 px-4 text-[#30343B]">{r.className}</td>
                    <td className="py-3 px-4 font-mono tabular-nums text-[#30343B]">
                      {r.checkInTime || '-'}
                    </td>
                    <td className="py-3 px-4 font-mono tabular-nums text-[#30343B]">
                      {r.checkOutTime || '-'}
                    </td>
                    <td className="py-3 px-4 text-[#5F6672]">{methodLabel(r.checkInMethod)}</td>
                    <td className="py-3 px-4">
                      <StatusText status={r.status} />
                    </td>
                    <td className="py-3 px-4">
                      <StatusText status={r.syncStatus} />
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
