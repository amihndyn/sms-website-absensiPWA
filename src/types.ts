export type UserRole = 'admin' | 'operator' | 'guru' | 'orang_tua';

export type AttendanceStatus =
  | 'Hadir'
  | 'Terlambat'
  | 'Izin'
  | 'Sakit'
  | 'Alpa'
  | 'Pulang Lebih Awal';

export type CheckoutStatus =
  | 'Belum Absen Pulang'
  | 'Sudah Pulang'
  | 'Pulang Lebih Awal'
  | '-';

export type AttendanceMethod = 'face' | 'qr' | 'manual';

export type SyncStatus =
  | 'Pending'
  | 'Syncing'
  | 'Synced'
  | 'Failed'
  | 'Needs Review';

export interface UserProfile {
  uid: string;
  email: string;
  displayName: string;
  role: UserRole;
  phone?: string;
  assignedClassId?: string;
  isActive: boolean;
  notifPush?: boolean;
  notifEmail?: boolean;
  notifWhatsapp?: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface RoleDef {
  code: UserRole;
  name: string;
  description?: string;
  permissions: string[];
  updatedAt?: string;
}

export interface AcademicYear {
  id: string;
  name: string;
  semester: 'Ganjil' | 'Genap';
  startDate: string;
  endDate: string;
  isActive: boolean;
}

export interface SchoolClass {
  id: string;
  name: string;
  gradeLevel: number;
  academicYearId: string;
  teacherId?: string;
  teacherName: string;
  studentCount?: number;
}

export interface Teacher {
  id: string;
  nip: string;
  fullName: string;
  email?: string;
  phone?: string;
  assignedClassId?: string;
  assignedClassName?: string;
  isActive: boolean;
}

export interface ParentProfile {
  id: string;
  userUid?: string;
  fullName: string;
  whatsapp: string;
  email?: string;
  relation?: string;
  studentIds?: string[];
}

export interface Student {
  id: string;
  nis: string;
  fullName: string;
  gender: 'L' | 'P';
  classId: string;
  className: string;
  academicYearId: string;
  parentName: string;
  parentWhatsapp: string;
  parentUid?: string;
  status: 'Aktif' | 'Arsip' | 'Lulus' | 'Pindah';
  faceRegistered: boolean;
  biometricConsent?: 'granted' | 'pending' | 'revoked' | 'none';
  qrRegistered: boolean;
  qrTokenId?: string;
}

export interface AttendanceSchedule {
  id: string;
  name: string;
  academicYearId?: string;
  checkInStart: string;
  checkInOnTimeEnd: string;
  lateLimit: string;
  checkOutStart: string;
  checkOutEnd: string;
  effectiveDays: string[];
  isActive: boolean;
}

export interface AttendanceRecord {
  id: string;
  studentId: string;
  studentName: string;
  nis: string;
  classId: string;
  className: string;
  parentUid?: string;
  academicYearId?: string;
  date: string;
  checkInTime?: string;
  checkOutTime?: string;
  checkInMethod?: 'face' | 'qr' | 'manual' | 'izin' | 'sakit' | '';
  checkOutMethod?: 'face' | 'qr' | 'manual' | '';
  status: AttendanceStatus;
  checkoutStatus: CheckoutStatus;
  lateMinutes?: number;
  deviceId?: string;
  syncStatus: 'Synced' | 'Pending' | 'Needs Review';
  notes?: string;
  updatedAt?: string;
}

export interface AttendanceTransaction {
  id: string;
  idempotencyKey: string;
  studentId: string;
  studentName?: string;
  classId?: string;
  className?: string;
  parentUid?: string;
  date: string;
  attendanceType: 'check_in' | 'check_out' | 'correction';
  method: AttendanceMethod;
  deviceId: string;
  deviceTimestamp: string;
  serverTimestamp?: string;
  skewMinutes?: number;
  confidenceScore?: number;
  syncStatus: 'Synced' | 'Needs Review' | 'Failed';
  conflictReason?: string;
  operatorUid?: string;
  notes?: string;
}

export interface OfflineSyncLog {
  id: string;
  deviceId: string;
  deviceName?: string;
  totalPending?: number;
  syncedCount: number;
  failedCount: number;
  reviewCount: number;
  triggeredBy?: string;
  syncedAt: string;
}

export interface QrCodeToken {
  id: string;
  studentId: string;
  parentUid?: string;
  token: string;
  tokenHash: string;
  isActive: boolean;
  expiresAt?: string;
  issuedAt: string;
}

export interface FaceTemplate {
  id: string;
  studentId: string;
  descriptor: number[];
  algorithmVersion: string;
  sampleCount?: number;
  qualityScore?: number;
  consentId: string;
  retentionUntil?: string;
  updatedAt: string;
}

export interface BiometricConsent {
  id: string;
  studentId: string;
  studentName: string;
  parentName: string;
  parentUid?: string;
  status: 'granted' | 'pending' | 'revoked';
  scope?: string;
  decidedAt: string;
  retentionPolicy?: string;
}

export interface AttendanceDevice {
  id: string;
  name: string;
  location: string;
  deviceType: 'Kiosk Tablet' | 'Smartphone Petugas' | 'Komputer Pos';
  isAuthorized: boolean;
  lastSyncAt?: string;
  pendingCount?: number;
  appVersion?: string;
}

export interface LeaveRequest {
  id: string;
  studentId: string;
  studentName: string;
  classId: string;
  className: string;
  parentUid?: string;
  parentName?: string;
  date: string;
  category: 'Sakit' | 'Izin keluarga' | 'Keperluan khusus' | 'Lainnya';
  reason: string;
  notes?: string;
  attachmentName?: string;
  status: 'Menunggu Persetujuan' | 'Disetujui' | 'Ditolak';
  reviewedBy?: string;
  createdAt: string;
}

export interface AppNotification {
  id: string;
  targetUid?: string;
  audience: 'user' | 'staff' | 'all';
  title: string;
  body: string;
  type: 'checkin' | 'checkout' | 'absent' | 'leave' | 'sync' | 'system';
  isRead: boolean;
  createdAt: string;
}

export interface Holiday {
  id: string;
  date: string;
  name: string;
  type: 'Libur Nasional' | 'Cuti Bersama' | 'Libur Sekolah' | 'Kegiatan Sekolah';
  academicYearId?: string;
}

export interface AuditLog {
  id: string;
  actorUid: string;
  actorName: string;
  actorRole?: string;
  action: string;
  target?: string;
  detail?: string;
  createdAt: string;
}

export interface SystemSetting {
  id: string;
  schoolName: string;
  academicYearLabel: string;
  enableFaceRecognition: boolean;
  enableQrCode: boolean;
  enableManualAssist: boolean;
  faceMatchThreshold?: number;
  requireLiveness?: boolean;
  maxOfflineSkewMinutes?: number;
  offlineRetentionHours?: number;
  whatsappEnabled?: boolean;
  emailNotifEnabled?: boolean;
  pwaVersion?: string;
  seeded?: boolean;
  updatedAt?: string;
}

export interface OfflineQueueItem {
  id: string;
  studentToken: string;
  studentId: string;
  studentLabel: string;
  classId: string;
  classLabel: string;
  attendanceType: 'check_in' | 'check_out';
  method: AttendanceMethod;
  deviceId: string;
  deviceTimestamp: string;
  localStatus: string;
  syncAttemptCount: number;
  syncStatus: SyncStatus;
  confidenceScore?: number;
  notes?: string;
  conflictReason?: string;
  lastAttemptAt?: string;
  expiresAt: string;
}

export interface AuthorizedOfflineToken {
  token: string;
  tokenHash: string;
  studentId: string;
  studentInitial: string;
  studentLabel: string;
  classId: string;
  className: string;
  expiresAt: string;
  syncedAt: string;
}

export type AppRoute =
  | 'kiosk'
  | 'dashboard'
  | 'absensi'
  | 'students'
  | 'classes'
  | 'biometrics'
  | 'leaves'
  | 'reports'
  | 'offline'
  | 'parent'
  | 'settings';
