import * as XLSX from 'xlsx';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import type { AttendanceRecord, Student } from '../types';

export function exportAttendanceToCSV(records: AttendanceRecord[], filename: string): void {
  const headers = [
    'Tanggal',
    'NIS',
    'Nama Siswa',
    'Kelas',
    'Jam Masuk',
    'Metode Masuk',
    'Jam Pulang',
    'Status Kehadiran',
    'Status Kepulangan',
    'Terlambat (Menit)',
    'Sinkronisasi',
    'Keterangan',
  ];
  const rows = records.map((r) => [
    r.date,
    r.nis,
    r.studentName,
    r.className,
    r.checkInTime || '-',
    r.checkInMethod || '-',
    r.checkOutTime || '-',
    r.status,
    r.checkoutStatus,
    String(r.lateMinutes ?? 0),
    r.syncStatus,
    (r.notes || '').replace(/"/g, '""'),
  ]);
  const csv = [headers.join(','), ...rows.map((row) => row.map((v) => `"${v}"`).join(','))].join('\n');
  const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8;' });
  triggerDownload(blob, `${filename}.csv`);
}

export function exportAttendanceToExcel(
  records: AttendanceRecord[],
  filename: string,
  sheetName = 'Rekap Absensi'
): void {
  const data = records.map((r, i) => ({
    No: i + 1,
    Tanggal: r.date,
    NIS: r.nis,
    'Nama Siswa': r.studentName,
    Kelas: r.className,
    'Jam Masuk': r.checkInTime || '-',
    'Metode Masuk': r.checkInMethod || '-',
    'Jam Pulang': r.checkOutTime || '-',
    'Status Kehadiran': r.status,
    'Status Kepulangan': r.checkoutStatus,
    'Terlambat (Menit)': r.lateMinutes ?? 0,
    Sinkronisasi: r.syncStatus,
    Keterangan: r.notes || '',
  }));
  const ws = XLSX.utils.json_to_sheet(data);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, sheetName);
  XLSX.writeFile(wb, `${filename}.xlsx`);
}

export function exportAttendanceToPDF(
  records: AttendanceRecord[],
  title: string,
  subtitle: string,
  filename: string
): void {
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
  doc.setFillColor(36, 59, 100);
  doc.rect(0, 0, 297, 24, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(14);
  doc.text('SD ISLAM AL IKHLAS — SISTEM ABSENSI DIGITAL', 14, 11);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.setTextColor(245, 240, 230);
  doc.text(`${title}  |  ${subtitle}`, 14, 18);

  autoTable(doc, {
    startY: 30,
    head: [['No', 'Tanggal', 'NIS', 'Nama Siswa', 'Kelas', 'Masuk', 'Pulang', 'Status', 'Kepulangan', 'Metode', 'Sync']],
    body: records.map((r, idx) => [
      String(idx + 1),
      r.date,
      r.nis,
      r.studentName,
      r.className,
      r.checkInTime || '-',
      r.checkOutTime || '-',
      r.status,
      r.checkoutStatus,
      r.checkInMethod || '-',
      r.syncStatus,
    ]),
    styles: {
      fontSize: 8.5,
      textColor: [48, 52, 59],
      lineColor: [226, 229, 234],
      lineWidth: 0.2,
    },
    headStyles: {
      fillColor: [36, 59, 100],
      textColor: [255, 255, 255],
      fontStyle: 'bold',
    },
    alternateRowStyles: {
      fillColor: [245, 240, 230],
    },
  });

  doc.save(`${filename}.pdf`);
}

export async function parseStudentsFromSpreadsheet(file: File): Promise<
  Array<{
    nis: string;
    fullName: string;
    gender: 'L' | 'P';
    className: string;
    parentName: string;
    parentWhatsapp: string;
  }>
> {
  const buf = await file.arrayBuffer();
  const wb = XLSX.read(buf, { type: 'array' });
  const ws = wb.Sheets[wb.SheetNames[0]];
  const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(ws, { defval: '' });
  return rows
    .map((row) => {
      const nis = String(row.NIS ?? row.nis ?? '').trim();
      const fullName = String(row['Nama Lengkap'] ?? row.Nama ?? row.fullName ?? row.name ?? '').trim();
      const gRaw = String(row['Jenis Kelamin'] ?? row.JK ?? row.gender ?? 'L').trim().toUpperCase();
      const gender: 'L' | 'P' = gRaw.startsWith('P') ? 'P' : 'L';
      const className = String(row.Kelas ?? row.className ?? '1A').trim();
      const parentName = String(row['Nama Orang Tua'] ?? row.parentName ?? 'Wali Murid').trim();
      const parentWhatsapp = String(row['WhatsApp Orang Tua'] ?? row.WA ?? row.parentWhatsapp ?? '081200000000').trim();
      return { nis, fullName, gender, className, parentName, parentWhatsapp };
    })
    .filter((r) => r.nis.length >= 3 && r.fullName.length >= 2);
}

function triggerDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function computeMonthlySummary(students: Student[], records: AttendanceRecord[]) {
  const map = new Map<
    string,
    {
      student: Student;
      hadir: number;
      terlambat: number;
      sakit: number;
      izin: number;
      alpa: number;
      earlyOut: number;
    }
  >();
  for (const s of students) {
    map.set(s.id, { student: s, hadir: 0, terlambat: 0, sakit: 0, izin: 0, alpa: 0, earlyOut: 0 });
  }
  for (const r of records) {
    const entry = map.get(r.studentId);
    if (!entry) continue;
    if (r.status === 'Hadir') entry.hadir++;
    else if (r.status === 'Terlambat') entry.terlambat++;
    else if (r.status === 'Sakit') entry.sakit++;
    else if (r.status === 'Izin') entry.izin++;
    else if (r.status === 'Alpa') entry.alpa++;
    if (r.checkoutStatus === 'Pulang Lebih Awal' || r.status === 'Pulang Lebih Awal') entry.earlyOut++;
  }
  return Array.from(map.values());
}
