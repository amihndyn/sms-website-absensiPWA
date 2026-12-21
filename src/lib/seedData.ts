import { doc, writeBatch } from 'firebase/firestore';
import { db } from './firebase';
import { generateOpaqueQrToken } from './crypto';
import { getJakartaDate } from './time';
import type {
  AcademicYear,
  AttendanceDevice,
  AttendanceRecord,
  AttendanceSchedule,
  BiometricConsent,
  Holiday,
  LeaveRequest,
  RoleDef,
  SchoolClass,
  Student,
  SystemSetting,
  Teacher,
} from '../types';

export const DEFAULT_SCHEDULE: AttendanceSchedule = {
  id: 'sched_default_2027',
  name: 'Jadwal Reguler SD (Senin - Jumat)',
  academicYearId: 'ay_2027_2028',
  checkInStart: '06:00',
  checkInOnTimeEnd: '07:15',
  lateLimit: '08:30',
  checkOutStart: '13:30',
  checkOutEnd: '15:30',
  effectiveDays: ['Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat'],
  isActive: true,
};

export const DEFAULT_SETTINGS: SystemSetting = {
  id: 'main',
  schoolName: 'SD Islam Al Ikhlas',
  academicYearLabel: '2027/2028',
  enableFaceRecognition: true,
  enableQrCode: true,
  enableManualAssist: true,
  faceMatchThreshold: 0.78,
  requireLiveness: true,
  maxOfflineSkewMinutes: 15,
  offlineRetentionHours: 72,
  whatsappEnabled: true,
  emailNotifEnabled: true,
  pwaVersion: '1.0.0',
  seeded: false,
  updatedAt: new Date().toISOString(),
};

export async function seedInitialSchoolData(adminUid: string, adminEmail: string): Promise<void> {
  const nowIso = new Date().toISOString();
  const today = getJakartaDate();

  const batch = writeBatch(db);

  // Roles
  const roles: RoleDef[] = [
    {
      code: 'admin',
      name: 'Administrator',
      description: 'Akses penuh seluruh modul, biometrik, perangkat, laporan, dan konfigurasi PWA.',
      permissions: ['all'],
      updatedAt: nowIso,
    },
    {
      code: 'operator',
      name: 'Operator / Petugas Absensi',
      description: 'Monitoring harian, absensi manual, verifikasi QR/wajah, koreksi, dan sinkronisasi offline.',
      permissions: ['attendance.write', 'attendance.correct', 'offline.sync', 'leaves.review'],
      updatedAt: nowIso,
    },
    {
      code: 'guru',
      name: 'Guru / Wali Kelas',
      description: 'Pemantauan kelas binaan, keterlambatan, izin/sakit, dan rekap kehadiran kelas.',
      permissions: ['class.read', 'attendance.read', 'leaves.review', 'correction.request'],
      updatedAt: nowIso,
    },
    {
      code: 'orang_tua',
      name: 'Orang Tua / Wali',
      description: 'Portal pemantauan kehadiran anak, jam masuk/pulang, pengajuan izin, dan unduh laporan.',
      permissions: ['child.read', 'leaves.create', 'report.download'],
      updatedAt: nowIso,
    },
  ];
  for (const r of roles) {
    batch.set(doc(db, 'roles', r.code), r);
  }

  // Academic Year
  const ay: AcademicYear = {
    id: 'ay_2027_2028',
    name: '2027/2028',
    semester: 'Ganjil',
    startDate: '2027-07-12',
    endDate: '2027-12-18',
    isActive: true,
  };
  batch.set(doc(db, 'academic_years', ay.id), ay);

  // Classes
  const classes: SchoolClass[] = [
    { id: 'cls_1a', name: '1A', gradeLevel: 1, academicYearId: ay.id, teacherId: 'tch_01', teacherName: 'Ustadzah Siti Rahmah, S.Pd.', studentCount: 3 },
    { id: 'cls_2b', name: '2B', gradeLevel: 2, academicYearId: ay.id, teacherId: 'tch_02', teacherName: 'Ustadz Ahmad Fauzan, S.Pd.I.', studentCount: 3 },
    { id: 'cls_3a', name: '3A', gradeLevel: 3, academicYearId: ay.id, teacherId: 'tch_03', teacherName: 'Ustadzah Nur Hidayah, S.Pd.', studentCount: 2 },
    { id: 'cls_4a', name: '4A', gradeLevel: 4, academicYearId: ay.id, teacherId: 'tch_04', teacherName: 'Ustadz Muhammad Rizky, M.Pd.', studentCount: 2 },
  ];
  for (const c of classes) batch.set(doc(db, 'classes', c.id), c);

  // Teachers
  const teachers: Teacher[] = [
    { id: 'tch_01', nip: '198804122014022001', fullName: 'Ustadzah Siti Rahmah, S.Pd.', email: 'siti.rahmah@alikhlas.sch.id', phone: '081234560001', assignedClassId: 'cls_1a', assignedClassName: '1A', isActive: true },
    { id: 'tch_02', nip: '199001252016031002', fullName: 'Ustadz Ahmad Fauzan, S.Pd.I.', email: 'ahmad.fauzan@alikhlas.sch.id', phone: '081234560002', assignedClassId: 'cls_2b', assignedClassName: '2B', isActive: true },
    { id: 'tch_03', nip: '199108092017022003', fullName: 'Ustadzah Nur Hidayah, S.Pd.', email: 'nur.hidayah@alikhlas.sch.id', phone: '081234560003', assignedClassId: 'cls_3a', assignedClassName: '3A', isActive: true },
    { id: 'tch_04', nip: '198611152012011004', fullName: 'Ustadz Muhammad Rizky, M.Pd.', email: 'm.rizky@alikhlas.sch.id', phone: '081234560004', assignedClassId: 'cls_4a', assignedClassName: '4A', isActive: true },
  ];
  for (const t of teachers) batch.set(doc(db, 'teachers', t.id), t);

  // Schedule
  batch.set(doc(db, 'attendance_schedules', DEFAULT_SCHEDULE.id), DEFAULT_SCHEDULE);

  // Holidays
  const holidays: Holiday[] = [
    { id: 'hol_01', date: '2027-08-17', name: 'Hari Kemerdekaan RI', type: 'Libur Nasional', academicYearId: ay.id },
    { id: 'hol_02', date: '2027-08-25', name: 'Maulid Nabi Muhammad SAW', type: 'Libur Nasional', academicYearId: ay.id },
    { id: 'hol_03', date: '2027-09-18', name: 'Pekan Muharram & Literasi Islam', type: 'Kegiatan Sekolah', academicYearId: ay.id },
  ];
  for (const h of holidays) batch.set(doc(db, 'holidays', h.id), h);

  // Devices
  const devices: AttendanceDevice[] = [
    { id: 'dev_gerbang_utama', name: 'Tablet Kiosk Gerbang Utama', location: 'Lobby Depan', deviceType: 'Kiosk Tablet', isAuthorized: true, lastSyncAt: nowIso, pendingCount: 0, appVersion: '1.0.0' },
    { id: 'dev_pos_selatan', name: 'Smartphone Pos Selatan', location: 'Pintu Selatan', deviceType: 'Smartphone Petugas', isAuthorized: true, lastSyncAt: nowIso, pendingCount: 0, appVersion: '1.0.0' },
  ];
  for (const d of devices) batch.set(doc(db, 'attendance_devices', d.id), d);

  // Students (10 realistic Indonesian elementary students across 4 classes)
  // First 2 linked to adminUid so admin can also preview multi-child Parent Portal directly
  const studentDefs: Array<Omit<Student, 'qrTokenId'>> = [
    { id: 'std_001', nis: '202701001', fullName: 'Aisyah Putri Azzahra', gender: 'P', classId: 'cls_1a', className: '1A', academicYearId: ay.id, parentName: 'Bapak Hendra Wijaya', parentWhatsapp: '081288990001', parentUid: adminUid, status: 'Aktif', faceRegistered: false, biometricConsent: 'granted', qrRegistered: true },
    { id: 'std_002', nis: '202701002', fullName: 'Muhammad Rayyan Al Farizi', gender: 'L', classId: 'cls_1a', className: '1A', academicYearId: ay.id, parentName: 'Ibu Dewi Lestari', parentWhatsapp: '081288990002', parentUid: '', status: 'Aktif', faceRegistered: false, biometricConsent: 'pending', qrRegistered: true },
    { id: 'std_003', nis: '202701003', fullName: 'Zara Nabila Khairunnisa', gender: 'P', classId: 'cls_1a', className: '1A', academicYearId: ay.id, parentName: 'Bapak Rudi Santoso', parentWhatsapp: '081288990003', parentUid: '', status: 'Aktif', faceRegistered: false, biometricConsent: 'none', qrRegistered: true },
    { id: 'std_004', nis: '202702004', fullName: 'Fathan Malik Ibrahim', gender: 'L', classId: 'cls_2b', className: '2B', academicYearId: ay.id, parentName: 'Bapak Hendra Wijaya', parentWhatsapp: '081288990001', parentUid: adminUid, status: 'Aktif', faceRegistered: false, biometricConsent: 'granted', qrRegistered: true },
    { id: 'std_005', nis: '202702005', fullName: 'Hafizah Salma Rahmadani', gender: 'P', classId: 'cls_2b', className: '2B', academicYearId: ay.id, parentName: 'Ibu Rina Marlina', parentWhatsapp: '081288990005', parentUid: '', status: 'Aktif', faceRegistered: false, biometricConsent: 'granted', qrRegistered: true },
    { id: 'std_006', nis: '202702006', fullName: 'Arkaan Yusuf Maulana', gender: 'L', classId: 'cls_2b', className: '2B', academicYearId: ay.id, parentName: 'Bapak Agung Prasetyo', parentWhatsapp: '081288990006', parentUid: '', status: 'Aktif', faceRegistered: false, biometricConsent: 'revoked', qrRegistered: true },
    { id: 'std_007', nis: '202703007', fullName: 'Maryam Syifa Azkia', gender: 'P', classId: 'cls_3a', className: '3A', academicYearId: ay.id, parentName: 'Ibu Laila Safitri', parentWhatsapp: '081288990007', parentUid: '', status: 'Aktif', faceRegistered: false, biometricConsent: 'granted', qrRegistered: true },
    { id: 'std_008', nis: '202703008', fullName: 'Daffa Keenan Ramadhan', gender: 'L', classId: 'cls_3a', className: '3A', academicYearId: ay.id, parentName: 'Bapak Eko Kurniawan', parentWhatsapp: '081288990008', parentUid: '', status: 'Aktif', faceRegistered: false, biometricConsent: 'none', qrRegistered: true },
    { id: 'std_009', nis: '202704009', fullName: 'Nadia Safira Humaira', gender: 'P', classId: 'cls_4a', className: '4A', academicYearId: ay.id, parentName: 'Ibu Mega Puspita', parentWhatsapp: '081288990009', parentUid: '', status: 'Aktif', faceRegistered: false, biometricConsent: 'granted', qrRegistered: true },
    { id: 'std_010', nis: '202704010', fullName: 'Bilal Hakim Pratama', gender: 'L', classId: 'cls_4a', className: '4A', academicYearId: ay.id, parentName: 'Bapak Irfan Hakim', parentWhatsapp: '081288990010', parentUid: '', status: 'Aktif', faceRegistered: false, biometricConsent: 'pending', qrRegistered: true },
  ];

  // Generate real opaque signed QR tokens for each student
  for (const s of studentDefs) {
    const { token, tokenHash } = await generateOpaqueQrToken(s.id);
    const qrId = `qr_${s.id}`;
    const student: Student = { ...s, qrTokenId: qrId };
    batch.set(doc(db, 'students', s.id), student);
    batch.set(doc(db, 'qr_codes', qrId), {
      id: qrId,
      studentId: s.id,
      parentUid: s.parentUid || '',
      token,
      tokenHash,
      isActive: true,
      expiresAt: '2028-07-31T23:59:59.000Z',
      issuedAt: nowIso,
    });

    if (s.biometricConsent && s.biometricConsent !== 'none') {
      const consent: BiometricConsent = {
        id: `cns_${s.id}`,
        studentId: s.id,
        studentName: s.fullName,
        parentName: s.parentName,
        parentUid: s.parentUid || '',
        status: s.biometricConsent,
        scope: 'Verifikasi wajah lokal untuk absensi harian siswa',
        decidedAt: nowIso,
        retentionPolicy: 'Hapus otomatis saat siswa lulus/pindah atau persetujuan dicabut',
      };
      batch.set(doc(db, 'biometric_consents', consent.id), consent);
    }
  }

  // Sample Parent record linked to current admin account for Portal Orang Tua demo
  batch.set(doc(db, 'parents', 'prt_demo_01'), {
    id: 'prt_demo_01',
    userUid: adminUid,
    fullName: 'Bapak Hendra Wijaya',
    whatsapp: '081288990001',
    email: adminEmail,
    relation: 'Ayah',
    studentIds: ['std_001', 'std_004'],
  });

  // Sample today attendance records so dashboard, charts, & tables immediately have meaningful data
  const sampleRecords: AttendanceRecord[] = [
    { id: `std_001_${today}`, studentId: 'std_001', studentName: 'Aisyah Putri Azzahra', nis: '202701001', classId: 'cls_1a', className: '1A', parentUid: adminUid, academicYearId: ay.id, date: today, checkInTime: '06:54', checkOutTime: '', checkInMethod: 'qr', checkOutMethod: '', status: 'Hadir', checkoutStatus: 'Belum Absen Pulang', lateMinutes: 0, deviceId: 'dev_gerbang_utama', syncStatus: 'Synced', updatedAt: nowIso },
    { id: `std_002_${today}`, studentId: 'std_002', studentName: 'Muhammad Rayyan Al Farizi', nis: '202701002', classId: 'cls_1a', className: '1A', parentUid: '', academicYearId: ay.id, date: today, checkInTime: '07:08', checkOutTime: '', checkInMethod: 'qr', checkOutMethod: '', status: 'Hadir', checkoutStatus: 'Belum Absen Pulang', lateMinutes: 0, deviceId: 'dev_gerbang_utama', syncStatus: 'Synced', updatedAt: nowIso },
    { id: `std_004_${today}`, studentId: 'std_004', studentName: 'Fathan Malik Ibrahim', nis: '202702004', classId: 'cls_2b', className: '2B', parentUid: adminUid, academicYearId: ay.id, date: today, checkInTime: '07:24', checkOutTime: '', checkInMethod: 'manual', checkOutMethod: '', status: 'Terlambat', checkoutStatus: 'Belum Absen Pulang', lateMinutes: 9, deviceId: 'dev_pos_selatan', syncStatus: 'Synced', notes: 'Ban sepeda bocor di jalan', updatedAt: nowIso },
    { id: `std_005_${today}`, studentId: 'std_005', studentName: 'Hafizah Salma Rahmadani', nis: '202702005', classId: 'cls_2b', className: '2B', parentUid: '', academicYearId: ay.id, date: today, checkInTime: '06:59', checkOutTime: '13:35', checkInMethod: 'qr', checkOutMethod: 'qr', status: 'Hadir', checkoutStatus: 'Sudah Pulang', lateMinutes: 0, deviceId: 'dev_gerbang_utama', syncStatus: 'Synced', updatedAt: nowIso },
    { id: `std_007_${today}`, studentId: 'std_007', studentName: 'Maryam Syifa Azkia', nis: '202703007', classId: 'cls_3a', className: '3A', parentUid: '', academicYearId: ay.id, date: today, checkInTime: '', checkOutTime: '', checkInMethod: 'sakit', checkOutMethod: '', status: 'Sakit', checkoutStatus: '-', lateMinutes: 0, deviceId: 'portal', syncStatus: 'Synced', notes: 'Demam ringan, surat dokter terlampir', updatedAt: nowIso },
    { id: `std_009_${today}`, studentId: 'std_009', studentName: 'Nadia Safira Humaira', nis: '202704009', classId: 'cls_4a', className: '4A', parentUid: '', academicYearId: ay.id, date: today, checkInTime: '07:02', checkOutTime: '', checkInMethod: 'qr', checkOutMethod: '', status: 'Hadir', checkoutStatus: 'Belum Absen Pulang', lateMinutes: 0, deviceId: 'dev_gerbang_utama', syncStatus: 'Synced', updatedAt: nowIso },
  ];
  for (const r of sampleRecords) batch.set(doc(db, 'attendance_records', r.id), r);

  // Sample leave request awaiting approval
  const leave: LeaveRequest = {
    id: 'lv_001',
    studentId: 'std_003',
    studentName: 'Zara Nabila Khairunnisa',
    classId: 'cls_1a',
    className: '1A',
    parentUid: '',
    parentName: 'Bapak Rudi Santoso',
    date: today,
    category: 'Izin keluarga',
    reason: 'Menghadiri acara keluarga di luar kota',
    notes: 'Mohon izin untuk satu hari penuh.',
    attachmentName: 'surat_izin_zara.pdf',
    status: 'Menunggu Persetujuan',
    createdAt: nowIso,
  };
  batch.set(doc(db, 'leave_requests', leave.id), leave);

  // System settings marked seeded
  batch.set(doc(db, 'system_settings', 'main'), {
    ...DEFAULT_SETTINGS,
    seeded: true,
    updatedAt: nowIso,
  });

  // Initial notification
  batch.set(doc(db, 'notifications', 'ntf_welcome'), {
    id: 'ntf_welcome',
    audience: 'all',
    title: 'Sistem Absensi Digital TA 2027/2028 Siap Digunakan',
    body: 'Basis data awal SD Islam Al Ikhlas berhasil dimuat. Mode online dan antrean offline IndexedDB aktif.',
    type: 'system',
    isRead: false,
    createdAt: nowIso,
  });

  await batch.commit();
}
