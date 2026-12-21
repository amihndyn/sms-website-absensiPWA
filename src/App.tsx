import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  onAuthStateChanged,
  sendEmailVerification,
  signOut,
  type User as FirebaseUser,
} from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { useRegisterSW } from 'virtual:pwa-register/react';
import {
  BarChart3,
  BookOpen,
  ClipboardCheck,
  CloudOff,
  FileText,
  Home,
  LayoutDashboard,
  LogIn,
  LogOut,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  RefreshCw,
  ScanFace,
  Settings,
  Users,
  Wifi,
  WifiOff,
  X,
} from 'lucide-react';
import {
  auth,
  BOOTSTRAPPED_ADMIN_EMAIL,
  db,
  testConnection,
} from './lib/firebase';
import { generateOpaqueQrToken, getOrCreateDeviceId, safeId } from './lib/crypto';
import {
  countAuthorizedOfflineTokens,
  getOfflineMeta,
  listOfflineQueue,
  purgeExpiredOfflineData,
  removeOfflineQueueItem,
  saveAuthorizedOfflineTokens,
} from './lib/offlineDb';
import { DEFAULT_SCHEDULE, DEFAULT_SETTINGS, seedInitialSchoolData } from './lib/seedData';
import { recordAttendanceTransaction, synchronizeOfflineQueue } from './lib/syncEngine';
import { useOnlineStatus } from './hooks/useOnlineStatus';
import { AuthModal } from './components/AuthModal';
import { PWAInstallButton } from './components/PWAInstallModal';
import { KioskView } from './components/KioskView';
import { DashboardView } from './components/DashboardView';
import { AttendanceLogView } from './components/AttendanceLogView';
import { StudentsClassesView } from './components/StudentsClassesView';
import { BiometricsView } from './components/BiometricsView';
import { LeavesView } from './components/LeavesView';
import { ReportsView } from './components/ReportsView';
import { OfflineSyncView } from './components/OfflineSyncView';
import { ParentPortalView } from './components/ParentPortalView';
import { SettingsView } from './components/SettingsView';
import { ToastStack, type ToastItem } from './components/Toast';
import type {
  AppNotification,
  AppRoute,
  AttendanceDevice,
  AttendanceMethod,
  AttendanceRecord,
  AttendanceSchedule,
  AttendanceStatus,
  AuditLog,
  BiometricConsent,
  FaceTemplate,
  Holiday,
  LeaveRequest,
  OfflineQueueItem,
  OfflineSyncLog,
  QrCodeToken,
  SchoolClass,
  Student,
  SystemSetting,
  Teacher,
  UserProfile,
  UserRole,
} from './types';

const CREST_IMG = '/src/assets/images/school_crest_logo_1797862054562.jpg';

const ROLE_LABELS: Record<UserRole, string> = {
  admin: 'Admin Sekolah',
  operator: 'Petugas Absensi',
  guru: 'Guru / Wali Kelas',
  orang_tua: 'Orang Tua / Wali',
};

export default function App() {
  const { isOnline, networkOnline, simulatedOffline, setSimulatedOffline } = useOnlineStatus();
  const deviceIdRef = useRef(getOrCreateDeviceId());

  // PWA Service Worker update prompt with resilient fallback
  const [updatingApp, setUpdatingApp] = useState(false);
  const {
    needRefresh: [needRefresh, setNeedRefresh],
    updateServiceWorker,
  } = useRegisterSW({
    onRegisteredSW(_swUrl, reg) {
      if (reg) {
        reg.update().catch(() => {});
        const onFocus = () => reg.update().catch(() => {});
        window.addEventListener('focus', onFocus);
      }
    },
  });

  const handleApplyAppUpdate = useCallback(async () => {
    setUpdatingApp(true);
    try {
      await Promise.race([
        updateServiceWorker(true),
        new Promise((resolve) => setTimeout(resolve, 1200)),
      ]);
      if ('serviceWorker' in navigator) {
        const regs = await navigator.serviceWorker.getRegistrations();
        await Promise.all(
          regs.map(async (r) => {
            if (r.waiting) {
              r.waiting.postMessage({ type: 'SKIP_WAITING' });
            }
            await r.update().catch(() => {});
          })
        );
      }
      if ('caches' in window) {
        // Delete ONLY static asset caches; NEVER touch IndexedDB offline attendance queue
        const keys = await caches.keys();
        await Promise.all(keys.map((k) => caches.delete(k)));
      }
    } catch {
      // Proceed to reload even if SW API throws in restricted webview
    } finally {
      window.location.reload();
    }
  }, [updateServiceWorker]);

  // Auth & Role state
  const [authReady, setAuthReady] = useState(false);
  const [fbUser, setFbUser] = useState<FirebaseUser | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [previewRole, setPreviewRole] = useState<UserRole | null>(null);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [resendingVerification, setResendingVerification] = useState(false);

  // Navigation & UI
  const [route, setRoute] = useState<AppRoute>('kiosk');
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const [loadingData, setLoadingData] = useState(false);
  const [seeding, setSeeding] = useState(false);

  // Core data stores
  const [settings, setSettings] = useState<SystemSetting>(DEFAULT_SETTINGS);
  const [schedule, setSchedule] = useState<AttendanceSchedule>(DEFAULT_SCHEDULE);
  const [classes, setClasses] = useState<SchoolClass[]>([]);
  const [teachers, setTeachers] = useState<Teacher[]>([]);
  const [students, setStudents] = useState<Student[]>([]);
  const [records, setRecords] = useState<AttendanceRecord[]>([]);
  const [qrTokens, setQrTokens] = useState<QrCodeToken[]>([]);
  const [faceTemplates, setFaceTemplates] = useState<FaceTemplate[]>([]);
  const [consents, setConsents] = useState<BiometricConsent[]>([]);
  const [leaves, setLeaves] = useState<LeaveRequest[]>([]);
  const [holidays, setHolidays] = useState<Holiday[]>([]);
  const [devices, setDevices] = useState<AttendanceDevice[]>([]);
  const [syncLogs, setSyncLogs] = useState<OfflineSyncLog[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLog[]>([]);
  const [notifications, setNotifications] = useState<AppNotification[]>([]);

  // Offline IndexedDB queue state
  const [offlineQueue, setOfflineQueue] = useState<OfflineQueueItem[]>([]);
  const [offlineTokenCount, setOfflineTokenCount] = useState(0);
  const [lastSyncAt, setLastSyncAt] = useState<string | null>(null);
  const [isSyncing, setIsSyncing] = useState(false);

  const pushToast = useCallback((title: string, message?: string, tone: ToastItem['tone'] = 'info') => {
    const id = safeId('tst');
    setToasts((prev) => [{ id, title, message, tone }, ...prev].slice(0, 4));
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 5000);
  }, []);

  const refreshOfflineState = useCallback(async () => {
    try {
      const [q, cnt, syncTime] = await Promise.all([
        listOfflineQueue(),
        countAuthorizedOfflineTokens(),
        getOfflineMeta('lastSyncAt'),
      ]);
      setOfflineQueue(q);
      setOfflineTokenCount(cnt);
      setLastSyncAt(syncTime);
    } catch {
      // IndexedDB unavailable in private sandbox fallback
    }
  }, []);

  useEffect(() => {
    testConnection();
    refreshOfflineState();
  }, [refreshOfflineState]);

  const hydrateProfile = useCallback(async (user: FirebaseUser) => {
    if (!user.emailVerified) {
      setProfile(null);
      return;
    }
    const isBootAdmin = user.email?.toLowerCase() === BOOTSTRAPPED_ADMIN_EMAIL.toLowerCase();
    const userRef = doc(db, 'users', user.uid);
    const snap = await getDoc(userRef);
    const nowIso = new Date().toISOString();
    if (snap.exists()) {
      setProfile(snap.data() as UserProfile);
    } else {
      const initialProfile: UserProfile = {
        uid: user.uid,
        email: user.email || '',
        displayName: user.displayName || user.email?.split('@')[0] || 'Pengguna',
        role: isBootAdmin ? 'admin' : 'orang_tua',
        isActive: true,
        notifPush: true,
        notifEmail: true,
        notifWhatsapp: false,
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      await setDoc(userRef, initialProfile);
      if (isBootAdmin) {
        await setDoc(doc(db, 'admins', user.uid), initialProfile);
      }
      setProfile(initialProfile);
    }
  }, []);

  // Auth listener & profile hydration
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (user) => {
      setFbUser(user);
      if (!user) {
        setProfile(null);
        setPreviewRole(null);
        setAuthReady(true);
        return;
      }
      try {
        await hydrateProfile(user);
      } catch (err) {
        console.error('Auth profile error:', err);
      } finally {
        setAuthReady(true);
      }
    });
    return unsub;
  }, [hydrateProfile]);

  const actualRole: UserRole = profile?.role || 'orang_tua';
  const effectiveRole: UserRole = actualRole === 'admin' && previewRole ? previewRole : actualRole;
  const isStaffRole = actualRole === 'admin' || actualRole === 'operator' || actualRole === 'guru';
  const isAdmin = effectiveRole === 'admin';
  const canEditAttendance = effectiveRole === 'admin' || effectiveRole === 'operator';
  const canReviewLeaves =
    effectiveRole === 'admin' || effectiveRole === 'operator' || effectiveRole === 'guru';

  const syncOfflineTokensFromState = useCallback(
    async (studentList: Student[], tokenList: QrCodeToken[]) => {
      const expiresAt = new Date(Date.now() + 72 * 3600 * 1000).toISOString();
      const syncedAt = new Date().toISOString();
      const mapped = tokenList
        .filter((t) => t.isActive)
        .map((t) => {
          const st = studentList.find((s) => s.id === t.studentId);
          if (!st) return null;
          return {
            token: t.token,
            tokenHash: t.tokenHash,
            studentId: st.id,
            studentInitial: st.fullName.slice(0, 1).toUpperCase(),
            studentLabel: st.fullName,
            classId: st.classId,
            className: st.className,
            expiresAt,
            syncedAt,
          };
        })
        .filter((x): x is NonNullable<typeof x> => !!x);

      await saveAuthorizedOfflineTokens(mapped);
      setOfflineTokenCount(mapped.length);
      return mapped.length;
    },
    []
  );

  // Load Firestore data scoped strictly by user role
  const loadAllData = useCallback(async () => {
    if (!fbUser || !profile) return;
    setLoadingData(true);
    try {
      // Settings & schedules & classes & holidays (verified users)
      const [setSnap, schSnap, clsSnap, holSnap] = await Promise.all([
        getDoc(doc(db, 'system_settings', 'main')),
        getDocs(query(collection(db, 'attendance_schedules'), limit(10))),
        getDocs(query(collection(db, 'classes'), limit(50))),
        getDocs(query(collection(db, 'holidays'), limit(50))),
      ]);

      const loadedSettings = setSnap.exists()
        ? (setSnap.data() as SystemSetting)
        : DEFAULT_SETTINGS;
      setSettings(loadedSettings);

      if (!schSnap.empty) {
        const list = schSnap.docs.map((d) => d.data() as AttendanceSchedule);
        setSchedule(list.find((s) => s.isActive) || list[0]);
      }
      setClasses(clsSnap.docs.map((d) => d.data() as SchoolClass));
      setHolidays(holSnap.docs.map((d) => d.data() as Holiday));

      if (isStaffRole) {
        const [stSnap, recSnap, qrSnap, cnsSnap, lvSnap, tchSnap, devSnap, syncSnap, ntfSnap] =
          await Promise.all([
            getDocs(query(collection(db, 'students'), limit(200))),
            getDocs(query(collection(db, 'attendance_records'), limit(300))),
            getDocs(query(collection(db, 'qr_codes'), limit(200))),
            getDocs(query(collection(db, 'biometric_consents'), limit(200))),
            getDocs(query(collection(db, 'leave_requests'), limit(100))),
            getDocs(query(collection(db, 'teachers'), limit(50))),
            getDocs(query(collection(db, 'attendance_devices'), limit(30))),
            getDocs(query(collection(db, 'offline_sync_logs'), limit(30))),
            getDocs(query(collection(db, 'notifications'), where('audience', '==', 'all'), limit(25))),
          ]);

        const stList = stSnap.docs.map((d) => d.data() as Student);
        const qrList = qrSnap.docs.map((d) => d.data() as QrCodeToken);
        setStudents(stList);
        setRecords(recSnap.docs.map((d) => d.data() as AttendanceRecord));
        setQrTokens(qrList);
        setConsents(cnsSnap.docs.map((d) => d.data() as BiometricConsent));
        setLeaves(lvSnap.docs.map((d) => d.data() as LeaveRequest));
        setTeachers(tchSnap.docs.map((d) => d.data() as Teacher));
        setDevices(devSnap.docs.map((d) => d.data() as AttendanceDevice));
        setSyncLogs(
          syncSnap.docs
            .map((d) => d.data() as OfflineSyncLog)
            .sort((a, b) => b.syncedAt.localeCompare(a.syncedAt))
        );
        setNotifications(ntfSnap.docs.map((d) => d.data() as AppNotification));

        // Cache minimal authorized QR token index offline
        if (qrList.length > 0) {
          syncOfflineTokensFromState(stList, qrList);
        }

        // Face templates strictly isolated to admin/operator
        if (actualRole === 'admin' || actualRole === 'operator') {
          const ftSnap = await getDocs(query(collection(db, 'face_templates'), limit(200)));
          setFaceTemplates(ftSnap.docs.map((d) => d.data() as FaceTemplate));
        }

        if (actualRole === 'admin') {
          const audSnap = await getDocs(query(collection(db, 'audit_logs'), limit(50)));
          setAuditLogs(
            audSnap.docs
              .map((d) => d.data() as AuditLog)
              .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
          );
        }
      } else {
        // Parent role: strictly scoped to parentUid == fbUser.uid
        const [stSnap, recSnap, qrSnap, lvSnap, ntfUserSnap] = await Promise.all([
          getDocs(query(collection(db, 'students'), where('parentUid', '==', fbUser.uid), limit(15))),
          getDocs(
            query(collection(db, 'attendance_records'), where('parentUid', '==', fbUser.uid), limit(120))
          ),
          getDocs(query(collection(db, 'qr_codes'), where('parentUid', '==', fbUser.uid), limit(15))),
          getDocs(
            query(collection(db, 'leave_requests'), where('parentUid', '==', fbUser.uid), limit(50))
          ),
          getDocs(
            query(collection(db, 'notifications'), where('targetUid', '==', fbUser.uid), limit(30))
          ),
        ]);
        setStudents(stSnap.docs.map((d) => d.data() as Student));
        setRecords(recSnap.docs.map((d) => d.data() as AttendanceRecord));
        setQrTokens(qrSnap.docs.map((d) => d.data() as QrCodeToken));
        setLeaves(lvSnap.docs.map((d) => d.data() as LeaveRequest));
        setNotifications(ntfUserSnap.docs.map((d) => d.data() as AppNotification));
      }
    } catch (err) {
      console.error('Load data error:', err);
      pushToast('Gagal memuat sebagian data', 'Periksa koneksi atau hak akses akun Anda.', 'warning');
    } finally {
      setLoadingData(false);
    }
  }, [fbUser, profile, isStaffRole, actualRole, pushToast, syncOfflineTokensFromState]);

  useEffect(() => {
    if (authReady && fbUser && profile) {
      loadAllData();
    }
  }, [authReady, fbUser, profile, loadAllData]);

  // Write audit log helper
  const logAudit = useCallback(
    async (action: string, target: string, detail: string) => {
      if (!fbUser || !profile) return;
      const entry: AuditLog = {
        id: safeId('aud'),
        actorUid: fbUser.uid,
        actorName: profile.displayName,
        actorRole: actualRole,
        action,
        target,
        detail,
        createdAt: new Date().toISOString(),
      };
      try {
        await setDoc(doc(db, 'audit_logs', entry.id), entry);
        setAuditLogs((prev) => [entry, ...prev]);
      } catch {
        // Non-fatal
      }
    },
    [fbUser, profile, actualRole]
  );

  // Sync queue handler (manual + auto)
  const handleSyncNow = useCallback(
    async (triggeredBy = 'manual') => {
      if (isSyncing) return;
      if (!isOnline) {
        pushToast('Masih offline', 'Sambungkan koneksi internet sebelum menyinkronkan.', 'warning');
        return;
      }
      if (!fbUser || !isStaffRole) {
        pushToast('Autentikasi diperlukan', 'Masuk sebagai Admin/Petugas untuk sinkronisasi ke server.', 'warning');
        return;
      }
      setIsSyncing(true);
      try {
        const res = await synchronizeOfflineQueue({
          students,
          schedule,
          deviceId: deviceIdRef.current,
          operatorUid: fbUser.uid,
          triggeredBy,
          maxSkewMinutes: settings.maxOfflineSkewMinutes ?? 15,
        });
        await refreshOfflineState();
        if (res.total > 0) {
          pushToast(
            'Sinkronisasi selesai',
            `${res.synced} berhasil · ${res.review} perlu tinjauan · ${res.failed} gagal.`,
            res.failed > 0 || res.review > 0 ? 'warning' : 'info'
          );
          await loadAllData();
        } else if (triggeredBy === 'manual') {
          pushToast('Antrean sudah sinkron', 'Tidak ada transaksi offline pending saat ini.', 'info');
        }
      } finally {
        setIsSyncing(false);
      }
    },
    [isSyncing, isOnline, fbUser, isStaffRole, students, schedule, settings, refreshOfflineState, loadAllData, pushToast]
  );

  // Automatic Background Sync on reconnect & tab visibility
  useEffect(() => {
    if (!isOnline || !fbUser || !isStaffRole) return;
    const pending = offlineQueue.some((q) => q.syncStatus === 'Pending' || q.syncStatus === 'Failed');
    if (pending) {
      handleSyncNow('otomatis');
    }
  }, [isOnline, fbUser, isStaffRole, offlineQueue, handleSyncNow]);

  useEffect(() => {
    const onVisible = () => {
      if (document.visibilityState === 'visible' && isOnline && fbUser && isStaffRole) {
        refreshOfflineState();
      }
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => document.removeEventListener('visibilitychange', onVisible);
  }, [isOnline, fbUser, isStaffRole, refreshOfflineState]);

  const handleSignIn = () => {
    setAuthModalOpen(true);
  };

  const handleResendVerification = async () => {
    if (!auth.currentUser) return;
    setResendingVerification(true);
    try {
      await sendEmailVerification(auth.currentUser);
      pushToast('Email verifikasi terkirim', 'Periksa kotak masuk atau folder spam email Anda.', 'info');
    } catch {
      pushToast('Gagal mengirim email', 'Tunggu beberapa menit sebelum mengirim ulang.', 'warning');
    } finally {
      setResendingVerification(false);
    }
  };

  const handleCheckVerification = async () => {
    if (!auth.currentUser) return;
    await auth.currentUser.reload();
    await auth.currentUser.getIdToken(true);
    const refreshed = auth.currentUser;
    setFbUser(refreshed);
    if (refreshed.emailVerified) {
      await hydrateProfile(refreshed);
      pushToast('Email terverifikasi', 'Akses database akun Anda kini aktif.', 'info');
    } else {
      pushToast('Belum terverifikasi', 'Klik tautan verifikasi di email Anda terlebih dahulu.', 'warning');
    }
  };

  const handleSignOut = async () => {
    await signOut(auth);
    setRoute('kiosk');
    pushToast('Telah keluar', 'Sesi akun berhasil ditutup.', 'info');
  };

  const handleSeedData = async () => {
    if (!fbUser || actualRole !== 'admin') return;
    setSeeding(true);
    try {
      await seedInitialSchoolData(fbUser.uid, fbUser.email || BOOTSTRAPPED_ADMIN_EMAIL);
      await loadAllData();
      pushToast('Data sekolah dimuat', '10 siswa, 4 kelas, guru, jadwal, QR, dan contoh absensi siap digunakan.', 'info');
    } catch (err) {
      console.error(err);
      pushToast('Gagal memuat data contoh', 'Pastikan Anda masuk sebagai Admin.', 'error');
    } finally {
      setSeeding(false);
    }
  };

  const handleRecordAttendance = async (params: {
    student: Student;
    attendanceType: 'check_in' | 'check_out';
    method: AttendanceMethod;
    confidenceScore?: number;
    notes?: string;
    studentToken?: string;
  }) => {
    try {
      const result = await recordAttendanceTransaction({
        ...params,
        schedule,
        deviceId: deviceIdRef.current,
        isOnline,
        canWriteServer:
          !!fbUser &&
          fbUser.emailVerified &&
          (actualRole === 'admin' || actualRole === 'operator'),
        operatorUid: fbUser?.uid,
        maxSkewMinutes: settings.maxOfflineSkewMinutes ?? 15,
        offlineRetentionHours: settings.offlineRetentionHours ?? 72,
      });
      await refreshOfflineState();
      if (result.record) {
        setRecords((prev) => {
          const idx = prev.findIndex((r) => r.id === result.record!.id);
          if (idx >= 0) {
            const copy = [...prev];
            copy[idx] = result.record!;
            return copy;
          }
          return [result.record!, ...prev];
        });
      }
      pushToast(
        result.mode === 'offline_queued'
          ? 'Disimpan di antrean offline'
          : result.mode === 'needs_review'
          ? 'Transaksi perlu pemeriksaan'
          : 'Absensi tercatat',
        result.message,
        result.mode === 'needs_review' ? 'warning' : 'info'
      );
      return result;
    } catch (err) {
      console.error('Attendance save error:', err);
      pushToast(
        'Gagal menyimpan absensi',
        'Periksa koneksi internet, verifikasi email, atau hak akses akun Anda.',
        'error'
      );
      throw err;
    }
  };

  const handleCorrectRecord = async (
    rec: AttendanceRecord,
    newStatus: AttendanceStatus,
    reason: string
  ) => {
    const nowIso = new Date().toISOString();
    const updated: AttendanceRecord = {
      ...rec,
      status: newStatus,
      notes: `${reason} (Dikoreksi ${profile?.displayName || 'petugas'})`,
      updatedAt: nowIso,
    };
    await setDoc(doc(db, 'attendance_records', rec.id), updated);
    setRecords((prev) => prev.map((r) => (r.id === rec.id ? updated : r)));
    await logAudit('Koreksi Absensi', `${rec.studentName} (${rec.date})`, `Ubah ${rec.status} -> ${newStatus}. Alasan: ${reason}`);
    pushToast('Koreksi disimpan', `Status ${rec.studentName} diperbarui menjadi ${newStatus}.`, 'info');
  };

  const handleSaveStudent = async (data: Omit<Student, 'id'> & { id?: string }) => {
    const isNew = !data.id;
    const id = data.id || safeId('std');
    const student: Student = { ...data, id };
    if (isNew) {
      const { token, tokenHash } = await generateOpaqueQrToken(id);
      const qrId = `qr_${id}`;
      student.qrRegistered = true;
      student.qrTokenId = qrId;
      const qrDoc: QrCodeToken = {
        id: qrId,
        studentId: id,
        parentUid: student.parentUid || '',
        token,
        tokenHash,
        isActive: true,
        expiresAt: '2028-07-31T23:59:59.000Z',
        issuedAt: new Date().toISOString(),
      };
      await setDoc(doc(db, 'students', id), student);
      await setDoc(doc(db, 'qr_codes', qrId), qrDoc);
      setStudents((prev) => [...prev, student]);
      setQrTokens((prev) => [...prev, qrDoc]);
      await logAudit('Tambah Siswa', student.fullName, `NIS ${student.nis} · Kelas ${student.className}`);
    } else {
      await setDoc(doc(db, 'students', id), student);
      setStudents((prev) => prev.map((s) => (s.id === id ? student : s)));
      await logAudit('Edit Siswa', student.fullName, `Perbarui data kelas ${student.className}`);
    }
    pushToast('Data siswa tersimpan', student.fullName, 'info');
  };

  const handleArchiveStudent = async (s: Student) => {
    const updated: Student = { ...s, status: 'Arsip' };
    await setDoc(doc(db, 'students', s.id), updated);
    setStudents((prev) => prev.map((x) => (x.id === s.id ? updated : x)));
    await logAudit('Arsipkan Siswa', s.fullName, 'Status diubah ke Arsip, riwayat absensi tetap disimpan.');
    pushToast('Siswa diarsipkan', `${s.fullName} dipindahkan ke arsip.`, 'info');
  };

  const handleImportStudents = async (
    rows: Array<{
      nis: string;
      fullName: string;
      gender: 'L' | 'P';
      className: string;
      parentName: string;
      parentWhatsapp: string;
    }>
  ) => {
    let added = 0;
    for (const r of rows) {
      const cls = classes.find((c) => c.name.toLowerCase() === r.className.toLowerCase()) || classes[0];
      if (!cls) continue;
      await handleSaveStudent({
        nis: r.nis,
        fullName: r.fullName,
        gender: r.gender,
        classId: cls.id,
        className: cls.name,
        academicYearId: cls.academicYearId,
        parentName: r.parentName,
        parentWhatsapp: r.parentWhatsapp,
        parentUid: '',
        status: 'Aktif',
        faceRegistered: false,
        biometricConsent: 'none',
        qrRegistered: true,
      });
      added++;
    }
    pushToast('Import selesai', `${added} siswa berhasil ditambahkan dari spreadsheet.`, 'info');
  };

  const handleSaveClass = async (data: Omit<SchoolClass, 'id'> & { id?: string }) => {
    const id = data.id || safeId('cls');
    const cls: SchoolClass = { ...data, id };
    await setDoc(doc(db, 'classes', id), cls);
    setClasses((prev) => [...prev, cls]);
    pushToast('Kelas ditambahkan', `Kelas ${cls.name} berhasil disimpan.`, 'info');
  };

  const handleReissueQr = async (student: Student) => {
    const { token, tokenHash } = await generateOpaqueQrToken(student.id);
    const qrId = `qr_${student.id}`;
    const qrDoc: QrCodeToken = {
      id: qrId,
      studentId: student.id,
      parentUid: student.parentUid || '',
      token,
      tokenHash,
      isActive: true,
      expiresAt: '2028-07-31T23:59:59.000Z',
      issuedAt: new Date().toISOString(),
    };
    await setDoc(doc(db, 'qr_codes', qrId), qrDoc);
    setQrTokens((prev) => [...prev.filter((q) => q.studentId !== student.id), qrDoc]);
    await logAudit('Terbitkan Ulang QR', student.fullName, 'Token QR baru dibuat tanpa mengekspos NIS.');
    pushToast('Token QR diperbarui', `Kartu digital ${student.fullName} siap digunakan.`, 'info');
  };

  const handleUpdateConsent = async (student: Student, status: 'granted' | 'revoked') => {
    const cId = `cns_${student.id}`;
    const nowIso = new Date().toISOString();
    const consentDoc: BiometricConsent = {
      id: cId,
      studentId: student.id,
      studentName: student.fullName,
      parentName: student.parentName,
      parentUid: student.parentUid || '',
      status,
      scope: 'Verifikasi wajah lokal untuk absensi harian siswa',
      decidedAt: nowIso,
      retentionPolicy: 'Hapus otomatis saat lulus/pindah atau persetujuan dicabut',
    };
    await setDoc(doc(db, 'biometric_consents', cId), consentDoc);
    await updateDoc(doc(db, 'students', student.id), {
      biometricConsent: status,
      ...(status === 'revoked' ? { faceRegistered: false } : {}),
    });

    if (status === 'revoked') {
      const tpl = faceTemplates.find((f) => f.studentId === student.id);
      if (tpl) {
        await deleteDoc(doc(db, 'face_templates', tpl.id));
        setFaceTemplates((prev) => prev.filter((f) => f.id !== tpl.id));
      }
    }

    setConsents((prev) => [...prev.filter((c) => c.studentId !== student.id), consentDoc]);
    setStudents((prev) =>
      prev.map((s) =>
        s.id === student.id
          ? { ...s, biometricConsent: status, faceRegistered: status === 'revoked' ? false : s.faceRegistered }
          : s
      )
    );
    await logAudit('Persetujuan Biometrik', student.fullName, `Status diubah menjadi ${status}.`);
    pushToast(
      status === 'granted' ? 'Persetujuan aktif' : 'Persetujuan dicabut',
      status === 'revoked' ? 'Template biometrik siswa telah dihapus.' : 'Siswa kini dapat mendaftarkan wajah.',
      'info'
    );
  };

  const handleSaveFaceTemplate = async (
    student: Student,
    consentId: string,
    descriptor: number[],
    qualityScore: number
  ) => {
    try {
      const id = `ft_${student.id}`;
      const tpl: FaceTemplate = {
        id,
        studentId: student.id,
        descriptor,
        algorithmVersion: 'ALIKHLAS_HOG_LBP_128_V1',
        sampleCount: 3,
        qualityScore,
        consentId,
        retentionUntil: '2028-07-31T23:59:59.000Z',
        updatedAt: new Date().toISOString(),
      };
      await setDoc(doc(db, 'face_templates', id), tpl);
      await updateDoc(doc(db, 'students', student.id), { faceRegistered: true });
      setFaceTemplates((prev) => [...prev.filter((f) => f.studentId !== student.id), tpl]);
      setStudents((prev) =>
        prev.map((s) => (s.id === student.id ? { ...s, faceRegistered: true } : s))
      );
      await logAudit('Daftar Wajah', student.fullName, `Template 128d tersimpan (kualitas ${qualityScore}%).`);
      pushToast('Wajah terdaftar', `Template biometrik ${student.fullName} berhasil disimpan.`, 'info');
    } catch (err) {
      console.error('Save face template error:', err);
      pushToast(
        'Gagal menyimpan template wajah',
        'Pastikan persetujuan biometrik aktif dan email akun sudah terverifikasi.',
        'error'
      );
      throw err;
    }
  };

  const handleDeleteFaceTemplate = async (student: Student) => {
    const id = `ft_${student.id}`;
    await deleteDoc(doc(db, 'face_templates', id));
    await updateDoc(doc(db, 'students', student.id), { faceRegistered: false });
    setFaceTemplates((prev) => prev.filter((f) => f.studentId !== student.id));
    setStudents((prev) =>
      prev.map((s) => (s.id === student.id ? { ...s, faceRegistered: false } : s))
    );
    pushToast('Template dihapus', `Data biometrik ${student.fullName} telah dihapus.`, 'info');
  };

  const handleCreateLeave = async (input: {
    student: Student;
    date: string;
    category: LeaveRequest['category'];
    reason: string;
    notes: string;
    attachmentName: string;
  }) => {
    const id = safeId('lv');
    const lv: LeaveRequest = {
      id,
      studentId: input.student.id,
      studentName: input.student.fullName,
      classId: input.student.classId,
      className: input.student.className,
      parentUid: fbUser?.uid || input.student.parentUid || '',
      parentName: profile?.displayName || input.student.parentName,
      date: input.date,
      category: input.category,
      reason: input.reason,
      notes: input.notes,
      attachmentName: input.attachmentName,
      status: 'Menunggu Persetujuan',
      createdAt: new Date().toISOString(),
    };
    await setDoc(doc(db, 'leave_requests', id), lv);
    setLeaves((prev) => [lv, ...prev]);
    pushToast('Pengajuan terkirim', `Izin untuk ${input.student.fullName} menunggu persetujuan.`, 'info');
  };

  const handleReviewLeave = async (lv: LeaveRequest, status: 'Disetujui' | 'Ditolak') => {
    await updateDoc(doc(db, 'leave_requests', lv.id), {
      status,
      reviewedBy: profile?.displayName || 'Petugas',
    });
    setLeaves((prev) =>
      prev.map((x) => (x.id === lv.id ? { ...x, status, reviewedBy: profile?.displayName } : x))
    );
    // Integrate approved leave into attendance_records
    if (status === 'Disetujui') {
      const recId = `${lv.studentId}_${lv.date}`;
      const st = students.find((s) => s.id === lv.studentId);
      const rec: AttendanceRecord = {
        id: recId,
        studentId: lv.studentId,
        studentName: lv.studentName,
        nis: st?.nis || '-',
        classId: lv.classId,
        className: lv.className,
        parentUid: lv.parentUid || st?.parentUid || '',
        academicYearId: st?.academicYearId || 'ay_2027_2028',
        date: lv.date,
        checkInTime: '',
        checkOutTime: '',
        checkInMethod: lv.category === 'Sakit' ? 'sakit' : 'izin',
        checkOutMethod: '',
        status: lv.category === 'Sakit' ? 'Sakit' : 'Izin',
        checkoutStatus: '-',
        lateMinutes: 0,
        deviceId: 'leave-approval',
        syncStatus: 'Synced',
        notes: lv.reason,
        updatedAt: new Date().toISOString(),
      };
      await setDoc(doc(db, 'attendance_records', recId), rec);
      setRecords((prev) => [...prev.filter((r) => r.id !== recId), rec]);
    }
    pushToast(`Pengajuan ${status.toLowerCase()}`, `${lv.studentName} · ${lv.date}`, 'info');
  };

  const handleEnablePushNotifications = async () => {
    if (typeof window === 'undefined' || !('Notification' in window)) {
      pushToast('Tidak didukung', 'Browser ini belum mendukung Web Notification API.', 'warning');
      return;
    }
    const perm = await Notification.requestPermission();
    pushToast(
      perm === 'granted' ? 'Notifikasi aktif' : 'Izin ditolak',
      perm === 'granted'
        ? 'Anda akan menerima pemberitahuan absensi dan sinkronisasi.'
        : 'Aktifkan izin notifikasi di pengaturan browser bila diperlukan.',
      perm === 'granted' ? 'info' : 'warning'
    );
  };

  const pendingOfflineCount = useMemo(
    () => offlineQueue.filter((q) => q.syncStatus === 'Pending' || q.syncStatus === 'Failed').length,
    [offlineQueue]
  );
  const needsReviewCount = useMemo(
    () => offlineQueue.filter((q) => q.syncStatus === 'Needs Review').length,
    [offlineQueue]
  );

  // Role-filtered navigation items
  const navItems = useMemo(() => {
    const items: Array<{ id: AppRoute; label: string; icon: React.ComponentType<{ className?: string }> }> = [
      { id: 'kiosk', label: 'Absensi Utama', icon: Home },
    ];
    if (fbUser && (effectiveRole === 'admin' || effectiveRole === 'operator' || effectiveRole === 'guru')) {
      items.push(
        { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
        { id: 'absensi', label: 'Monitoring', icon: ClipboardCheck },
        { id: 'leaves', label: 'Izin & Sakit', icon: FileText },
        { id: 'reports', label: 'Laporan', icon: BarChart3 }
      );
    }
    if (fbUser && (effectiveRole === 'admin' || effectiveRole === 'operator')) {
      items.push(
        { id: 'biometrics', label: 'Biometrik & QR', icon: ScanFace },
        { id: 'offline', label: 'Sinkronisasi', icon: RefreshCw }
      );
    }
    if (fbUser && effectiveRole === 'admin') {
      items.push(
        { id: 'students', label: 'Data Siswa', icon: Users },
        { id: 'classes', label: 'Kelas & Guru', icon: BookOpen },
        { id: 'settings', label: 'Pengaturan', icon: Settings }
      );
    }
    if (fbUser && (effectiveRole === 'orang_tua' || actualRole === 'admin')) {
      items.push({ id: 'parent', label: 'Portal Ortu', icon: Users });
    }
    return items;
  }, [fbUser, effectiveRole, actualRole]);

  const parentChildren = useMemo(() => {
    if (!fbUser) return [];
    return students.filter((s) => s.parentUid === fbUser.uid);
  }, [students, fbUser]);

  const hasMobileOverflow = navItems.length > 5;
  const mobileNavItems = hasMobileOverflow ? navItems.slice(0, 4) : navItems;
  const isRouteInOverflow = hasMobileOverflow && !mobileNavItems.some((n) => n.id === route);

  return (
    <div className="min-h-screen bg-[#F5F0E6] text-[#30343B] flex flex-col md:flex-row">
      {/* Desktop Collapsible Sidebar */}
      <aside
        className={`hidden md:flex flex-col bg-white border-r border-[#E2E5EA] shrink-0 transition-all duration-200 ${
          sidebarCollapsed ? 'w-[72px]' : 'w-[244px]'
        }`}
      >
        <div className="h-16 px-4 border-b border-[#E2E5EA] flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <img
              src={CREST_IMG}
              alt="Logo SD Islam Al Ikhlas"
              referrerPolicy="no-referrer"
              className="h-9 w-9 rounded-lg object-cover bg-[#F5F0E6] shrink-0"
            />
            {!sidebarCollapsed && (
              <div className="min-w-0">
                <p className="font-heading text-xs font-semibold text-[#243B64] truncate">
                  SD Islam Al Ikhlas
                </p>
                <p className="text-[10px] text-[#937238] truncate">Absensi Digital</p>
              </div>
            )}
          </div>
          <button
            type="button"
            onClick={() => setSidebarCollapsed((c) => !c)}
            className="p-1.5 rounded-lg text-[#5F6672] hover:bg-[#F2F3F5] shrink-0 cursor-pointer"
            aria-label="Toggle sidebar"
          >
            {sidebarCollapsed ? <PanelLeftOpen className="h-4 w-4" /> : <PanelLeftClose className="h-4 w-4" />}
          </button>
        </div>

        <nav className="flex-1 p-3 space-y-1 overflow-y-auto">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = route === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setRoute(item.id)}
                title={item.label}
                className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                  active
                    ? 'bg-[#243B64] text-white'
                    : 'text-[#30343B] hover:bg-[#F5F0E6] hover:text-[#243B64]'
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" />
                {!sidebarCollapsed && <span className="truncate">{item.label}</span>}
                {!sidebarCollapsed && item.id === 'offline' && pendingOfflineCount > 0 && (
                  <span className="ml-auto font-mono text-[11px] font-semibold text-[#C6A66B]">
                    {pendingOfflineCount}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        {!sidebarCollapsed && (
          <div className="p-4 border-t border-[#E2E5EA] space-y-2">
            <PWAInstallButton
              onUnavailable={(msg) => pushToast('Install Aplikasi', msg, 'info')}
            />
            <p className="text-[11px] text-[#5F6672]">
              Tahun Ajaran {settings.academicYearLabel}
            </p>
          </div>
        )}
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Clean Compact Topbar */}
        <header className="h-14 md:h-16 bg-white border-b border-[#E2E5EA] px-4 md:px-6 flex items-center justify-between gap-4 sticky top-0 z-30">
          <div className="flex items-center gap-2.5 min-w-0">
            <img
              src={CREST_IMG}
              alt="Logo Al Ikhlas"
              referrerPolicy="no-referrer"
              className="md:hidden h-8 w-8 rounded-lg object-cover bg-[#F5F0E6] shrink-0"
            />
            <span className="font-heading text-sm font-semibold text-[#243B64] truncate whitespace-nowrap">
              {navItems.find((n) => n.id === route)?.label || 'Absensi Digital'}
            </span>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            {/* Connectivity Indicator */}
            <span
              className={`hidden sm:inline-flex items-center gap-1.5 text-xs font-medium whitespace-nowrap ${
                isOnline ? 'text-[#243B64]' : 'text-[#937238]'
              }`}
            >
              {isOnline ? <Wifi className="h-3.5 w-3.5" /> : <WifiOff className="h-3.5 w-3.5" />}
              <span>{isOnline ? 'Online' : 'Offline'}</span>
            </span>

            {/* Admin Role Preview Switcher */}
            {fbUser && actualRole === 'admin' && (
              <select
                value={previewRole || 'admin'}
                onChange={(e) => {
                  const val = e.target.value as UserRole;
                  setPreviewRole(val === 'admin' ? null : val);
                  if (val === 'orang_tua') setRoute('parent');
                }}
                aria-label="Pratinjau peran pengguna"
                className="hidden lg:block px-2.5 py-1.5 rounded-lg border border-[#E2E5EA] bg-[#F5F0E6] text-[11px] font-medium text-[#243B64] cursor-pointer"
              >
                <option value="admin">Peran: Admin</option>
                <option value="operator">Pratinjau: Operator</option>
                <option value="guru">Pratinjau: Guru</option>
                <option value="orang_tua">Pratinjau: Orang Tua</option>
              </select>
            )}

            {!fbUser ? (
              <button
                type="button"
                onClick={handleSignIn}
                className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-[#243B64] text-white text-xs font-medium hover:bg-[#1B2D4D] whitespace-nowrap cursor-pointer min-h-[38px]"
              >
                <LogIn className="h-3.5 w-3.5" />
                <span>Masuk</span>
              </button>
            ) : (
              <div className="flex items-center gap-2">
                <div className="hidden sm:block text-right leading-tight">
                  <p className="text-xs font-medium text-[#243B64] truncate max-w-[140px]">
                    {profile?.displayName}
                  </p>
                  <p className="text-[10px] text-[#5F6672]">{ROLE_LABELS[effectiveRole]}</p>
                </div>
                <button
                  type="button"
                  onClick={handleSignOut}
                  className="p-2 rounded-lg border border-[#E2E5EA] text-[#5F6672] hover:bg-[#F2F3F5] cursor-pointer"
                  title="Keluar"
                  aria-label="Keluar"
                >
                  <LogOut className="h-4 w-4" />
                </button>
              </div>
            )}
          </div>
        </header>

        {/* Email Verification Notice for Email/Password accounts */}
        {fbUser && !fbUser.emailVerified && (
          <div className="bg-[#F7F1E4] border-b border-[#C6A66B] px-4 py-2.5 flex flex-wrap items-center justify-between gap-3 text-xs text-[#30343B]">
            <span>
              Email <strong>{fbUser.email}</strong> belum terverifikasi. Verifikasi email diperlukan untuk mengakses database.
            </span>
            <div className="flex gap-2">
              <button
                type="button"
                disabled={resendingVerification}
                onClick={handleResendVerification}
                className="px-3 py-1 rounded-md border border-[#C6A66B] bg-white text-[#243B64] font-medium cursor-pointer disabled:opacity-50"
              >
                {resendingVerification ? 'Mengirim...' : 'Kirim Ulang'}
              </button>
              <button
                type="button"
                onClick={handleCheckVerification}
                className="px-3 py-1 rounded-md bg-[#243B64] text-white font-medium cursor-pointer"
              >
                Saya Sudah Verifikasi
              </button>
            </div>
          </div>
        )}

        {/* Mandatory Exact Offline Banner */}
        {!isOnline && (
          <div className="bg-[#F7F1E4] border-b border-[#C6A66B] px-4 py-2.5 flex items-center justify-center gap-2 text-xs text-[#937238] font-medium text-center">
            <CloudOff className="h-4 w-4 shrink-0" />
            <span>
              Anda sedang offline. Data absensi akan disimpan sementara dan dikirim ketika koneksi internet kembali tersedia.
            </span>
          </div>
        )}

        {/* PWA Update Prompt Banner */}
        {needRefresh && (
          <div className="bg-[#243B64] text-white px-4 py-2.5 flex flex-wrap items-center justify-between gap-3 text-xs">
            <span>
              Versi baru aplikasi tersedia. Pembaruan tidak akan menghapus transaksi offline yang belum tersinkronisasi.
            </span>
            <div className="flex gap-2">
              <button
                type="button"
                disabled={updatingApp}
                onClick={handleApplyAppUpdate}
                className="px-3 py-1.5 rounded-md bg-[#C6A66B] text-[#1B2D4D] font-semibold cursor-pointer disabled:opacity-60"
              >
                {updatingApp ? 'Memperbarui...' : 'Update Sekarang'}
              </button>
              <button
                type="button"
                disabled={updatingApp}
                onClick={() => setNeedRefresh(false)}
                className="px-2.5 py-1.5 rounded-md border border-white/25 cursor-pointer"
              >
                Nanti
              </button>
            </div>
          </div>
        )}

        {/* Empty State CTA for fresh Admin setup */}
        {fbUser && actualRole === 'admin' && !loadingData && students.length === 0 && route !== 'kiosk' && (
          <div className="mx-4 md:mx-6 mt-5 bg-white border border-[#C6A66B] rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h3 className="text-sm font-semibold text-[#243B64]">
                Basis Data Sekolah Belum Terisi
              </h3>
              <p className="text-xs text-[#5F6672] mt-0.5">
                Muat data contoh awal SD Islam Al Ikhlas TA 2027/2028 (kelas, guru, siswa, token QR, jadwal, dan hari libur).
              </p>
            </div>
            <button
              type="button"
              disabled={seeding}
              onClick={handleSeedData}
              className="px-4 py-2 rounded-lg bg-[#243B64] text-white text-xs font-medium hover:bg-[#1B2D4D] cursor-pointer whitespace-nowrap disabled:opacity-50"
            >
              {seeding ? 'Memuat Data...' : 'Inisialisasi Data Sekolah'}
            </button>
          </div>
        )}

        {/* Page Body */}
        <main className="flex-1 p-4 md:p-6 pb-24 md:pb-8 max-w-[1360px] w-full mx-auto">
          {route === 'kiosk' && (
            <KioskView
              students={students}
              qrTokens={qrTokens}
              faceTemplates={faceTemplates}
              schedule={schedule}
              settings={settings}
              isOnline={isOnline}
              pendingCount={pendingOfflineCount}
              isSyncing={isSyncing}
              onSyncNow={() => handleSyncNow('manual')}
              onRecordAttendance={handleRecordAttendance}
              onGoToDashboard={
                fbUser && isStaffRole ? () => setRoute('dashboard') : undefined
              }
              onGoToMonitoring={
                fbUser && isStaffRole ? () => setRoute('absensi') : undefined
              }
              onGoToOffline={
                fbUser && (effectiveRole === 'admin' || effectiveRole === 'operator')
                  ? () => setRoute('offline')
                  : undefined
              }
            />
          )}

          {route === 'dashboard' && (
            <DashboardView
              students={students}
              classes={classes}
              records={records}
              pendingOfflineCount={pendingOfflineCount}
              needsReviewCount={needsReviewCount}
              isOnline={isOnline}
              onSyncNow={() => handleSyncNow('manual')}
              isSyncing={isSyncing}
              onQuickNavigate={(t) => setRoute(t)}
            />
          )}

          {route === 'absensi' && (
            <AttendanceLogView
              students={students}
              classes={classes}
              records={records}
              userRole={effectiveRole}
              assignedClassId={profile?.assignedClassId}
              canEdit={canEditAttendance}
              onManualRecord={async (st, type) => {
                await handleRecordAttendance({
                  student: st,
                  attendanceType: type,
                  method: 'manual',
                });
              }}
              onCorrectRecord={handleCorrectRecord}
            />
          )}

          {(route === 'students' || route === 'classes') && (
            <StudentsClassesView
              mode={route}
              students={students}
              classes={classes}
              teachers={teachers}
              qrTokens={qrTokens}
              isAdmin={isAdmin}
              onSaveStudent={handleSaveStudent}
              onArchiveStudent={handleArchiveStudent}
              onImportStudents={handleImportStudents}
              onSaveClass={handleSaveClass}
              onReissueQr={handleReissueQr}
            />
          )}

          {route === 'biometrics' && (
            <BiometricsView
              students={students}
              consents={consents}
              faceTemplates={faceTemplates}
              qrTokens={qrTokens}
              canManage={canEditAttendance}
              onUpdateConsent={handleUpdateConsent}
              onSaveFaceTemplate={handleSaveFaceTemplate}
              onDeleteFaceTemplate={handleDeleteFaceTemplate}
              onSyncOfflineQrTokens={async () => {
                const count = await syncOfflineTokensFromState(students, qrTokens);
                pushToast('Token QR tersinkron', `${count} token aman disimpan untuk validasi offline.`, 'info');
                return count;
              }}
            />
          )}

          {route === 'leaves' && (
            <LeavesView
              students={students}
              leaves={leaves}
              canReview={canReviewLeaves}
              onCreateLeave={handleCreateLeave}
              onReviewLeave={handleReviewLeave}
            />
          )}

          {route === 'reports' && (
            <ReportsView students={students} classes={classes} records={records} />
          )}

          {route === 'offline' && (
            <OfflineSyncView
              isOnline={isOnline}
              networkOnline={networkOnline}
              simulatedOffline={simulatedOffline}
              onToggleSimulatedOffline={setSimulatedOffline}
              queue={offlineQueue}
              syncLogs={syncLogs}
              devices={devices}
              lastSyncAt={lastSyncAt}
              offlineTokenCount={offlineTokenCount}
              isSyncing={isSyncing}
              onSyncNow={() => handleSyncNow('manual')}
              onPurgeExpired={async () => {
                const count = await purgeExpiredOfflineData();
                await refreshOfflineState();
                pushToast('Pembersihan selesai', `${count} data lokal kedaluwarsa dihapus.`, 'info');
              }}
              onRemoveQueueItem={async (id) => {
                await removeOfflineQueueItem(id);
                await refreshOfflineState();
              }}
              onRefreshTokens={async () => {
                const count = await syncOfflineTokensFromState(students, qrTokens);
                pushToast('Token diperbarui', `${count} token QR terotorisasi tersimpan di perangkat.`, 'info');
              }}
            />
          )}

          {route === 'parent' && (
            <ParentPortalView
              childrenList={parentChildren}
              records={records}
              qrTokens={qrTokens}
              notifications={notifications}
              userName={profile?.displayName || 'Orang Tua'}
              onSubmitLeave={handleCreateLeave}
              onEnableNotifications={handleEnablePushNotifications}
            />
          )}

          {route === 'settings' && (
            <SettingsView
              settings={settings}
              schedule={schedule}
              holidays={holidays}
              devices={devices}
              auditLogs={auditLogs}
              isAdmin={isAdmin}
              seeding={seeding}
              onSeedData={handleSeedData}
              onEnablePush={handleEnablePushNotifications}
              onSaveSettings={async (next) => {
                const payload = { ...next, id: 'main', updatedAt: new Date().toISOString() };
                await setDoc(doc(db, 'system_settings', 'main'), payload);
                setSettings(payload);
                await logAudit('Update Pengaturan', 'System Settings', 'Kebijakan metode absensi & PWA diperbarui.');
                pushToast('Pengaturan tersimpan', 'Konfigurasi sistem berhasil diperbarui.', 'info');
              }}
              onSaveSchedule={async (next) => {
                await setDoc(doc(db, 'attendance_schedules', next.id), next);
                setSchedule(next);
                await logAudit('Update Jadwal', next.name, `${next.checkInStart} - ${next.checkOutEnd}`);
                pushToast('Jadwal diperbarui', 'Aturan keterlambatan langsung berlaku.', 'info');
              }}
              onAddHoliday={async (h) => {
                const id = safeId('hol');
                const docData: Holiday = { ...h, id };
                await setDoc(doc(db, 'holidays', id), docData);
                setHolidays((prev) => [...prev, docData]);
                pushToast('Hari libur ditambahkan', docData.name, 'info');
              }}
              onDeleteHoliday={async (id) => {
                await deleteDoc(doc(db, 'holidays', id));
                setHolidays((prev) => prev.filter((h) => h.id !== id));
                pushToast('Hari libur dihapus', undefined, 'info');
              }}
              onAddDevice={async (d) => {
                const id = safeId('dev');
                const docData: AttendanceDevice = { ...d, id };
                await setDoc(doc(db, 'attendance_devices', id), docData);
                setDevices((prev) => [...prev, docData]);
                pushToast('Perangkat ditambahkan', docData.name, 'info');
              }}
              onToggleDeviceAuth={async (d) => {
                const next = !d.isAuthorized;
                await updateDoc(doc(db, 'attendance_devices', d.id), { isAuthorized: next });
                setDevices((prev) => prev.map((x) => (x.id === d.id ? { ...x, isAuthorized: next } : x)));
                pushToast('Otorisasi perangkat diperbarui', d.name, 'info');
              }}
            />
          )}
        </main>
      </div>

      {/* Mobile Bottom Navigation (Compact <= 15% Viewport Cap) */}
      <nav className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/95 backdrop-blur-xs border-t border-[#E2E5EA] pb-safe">
        <div
          className="grid items-center h-14"
          style={{
            gridTemplateColumns: `repeat(${Math.max(1, mobileNavItems.length + (hasMobileOverflow ? 1 : 0))}, minmax(0, 1fr))`,
          }}
        >
          {mobileNavItems.map((item) => {
            const Icon = item.icon;
            const active = route === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setRoute(item.id);
                  setMobileMenuOpen(false);
                }}
                className={`flex flex-col items-center justify-center gap-0.5 py-1.5 text-[10px] font-medium cursor-pointer ${
                  active ? 'text-[#243B64] font-semibold' : 'text-[#5F6672]'
                }`}
              >
                <Icon className="h-5 w-5" />
                <span className="truncate max-w-full px-1">{item.label}</span>
              </button>
            );
          })}
          {hasMobileOverflow && (
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className={`relative flex flex-col items-center justify-center gap-0.5 py-1.5 text-[10px] font-medium cursor-pointer ${
                isRouteInOverflow || mobileMenuOpen ? 'text-[#243B64] font-semibold' : 'text-[#5F6672]'
              }`}
              aria-label="Lihat semua menu"
            >
              <Menu className="h-5 w-5" />
              <span className="truncate max-w-full px-1">Lainnya</span>
              {pendingOfflineCount > 0 && (
                <span className="font-mono text-[9px] font-semibold text-[#937238] absolute top-0.5 right-2">
                  {pendingOfflineCount}
                </span>
              )}
            </button>
          )}
        </div>
      </nav>

      {/* Mobile Full Navigation Drawer */}
      {mobileMenuOpen && (
        <div
          className="md:hidden fixed inset-0 z-50 flex bg-[#243B64]/55 backdrop-blur-xs"
          onClick={() => setMobileMenuOpen(false)}
        >
          <aside
            className="w-[280px] max-w-[85vw] h-full bg-white border-r border-[#E2E5EA] flex flex-col animate-fade-in"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="h-14 px-4 border-b border-[#E2E5EA] flex items-center justify-between gap-2 shrink-0">
              <div className="flex items-center gap-2.5 min-w-0">
                <img
                  src={CREST_IMG}
                  alt="Logo SD Islam Al Ikhlas"
                  referrerPolicy="no-referrer"
                  className="h-8 w-8 rounded-lg object-cover bg-[#F5F0E6] shrink-0"
                />
                <div className="min-w-0">
                  <p className="font-heading text-xs font-semibold text-[#243B64] truncate">
                    SD Islam Al Ikhlas
                  </p>
                  <p className="text-[10px] text-[#937238] truncate">
                    TA {settings.academicYearLabel}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                className="p-2 rounded-lg text-[#5F6672] hover:bg-[#F2F3F5] cursor-pointer"
                aria-label="Tutup menu navigasi"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="px-4 py-3 border-b border-[#E2E5EA] flex items-center justify-between text-xs bg-[#F5F0E6]/60 shrink-0">
              <span className="inline-flex items-center gap-1.5 font-medium text-[#243B64]">
                {isOnline ? <Wifi className="h-3.5 w-3.5" /> : <WifiOff className="h-3.5 w-3.5 text-[#937238]" />}
                <span>{isOnline ? 'Terhubung (Online)' : 'Mode Offline'}</span>
              </span>
              {pendingOfflineCount > 0 && (
                <span className="font-mono text-[11px] font-semibold text-[#937238]">
                  {pendingOfflineCount} pending
                </span>
              )}
            </div>

            <nav className="flex-1 p-3 space-y-1 overflow-y-auto">
              {navItems.map((item) => {
                const Icon = item.icon;
                const active = route === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setRoute(item.id);
                      setMobileMenuOpen(false);
                    }}
                    className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors cursor-pointer ${
                      active
                        ? 'bg-[#243B64] text-white'
                        : 'text-[#30343B] hover:bg-[#F5F0E6] hover:text-[#243B64]'
                    }`}
                  >
                    <Icon className="h-4 w-4 shrink-0" />
                    <span className="truncate">{item.label}</span>
                    {item.id === 'offline' && pendingOfflineCount > 0 && (
                      <span className="ml-auto font-mono text-[11px] font-semibold text-[#C6A66B]">
                        {pendingOfflineCount}
                      </span>
                    )}
                  </button>
                );
              })}

              {fbUser && actualRole === 'admin' && (
                <div className="pt-3 mt-3 border-t border-[#E2E5EA] px-1">
                  <label className="block text-[11px] font-medium text-[#5F6672] mb-1.5">
                    Pratinjau Peran
                  </label>
                  <select
                    value={previewRole || 'admin'}
                    onChange={(e) => {
                      const val = e.target.value as UserRole;
                      setPreviewRole(val === 'admin' ? null : val);
                      if (val === 'orang_tua') setRoute('parent');
                      setMobileMenuOpen(false);
                    }}
                    className="w-full px-3 py-2 rounded-lg border border-[#E2E5EA] bg-[#F5F0E6] text-xs font-medium text-[#243B64] cursor-pointer"
                  >
                    <option value="admin">Peran: Admin</option>
                    <option value="operator">Pratinjau: Operator</option>
                    <option value="guru">Pratinjau: Guru</option>
                    <option value="orang_tua">Pratinjau: Orang Tua</option>
                  </select>
                </div>
              )}
            </nav>

            <div className="p-4 border-t border-[#E2E5EA] space-y-3 shrink-0">
              <PWAInstallButton
                onUnavailable={(msg) => {
                  setMobileMenuOpen(false);
                  pushToast('Install Aplikasi', msg, 'info');
                }}
              />
              {fbUser ? (
                <div className="flex items-center justify-between gap-2 pt-2 border-t border-[#E2E5EA]">
                  <div className="min-w-0">
                    <p className="text-xs font-medium text-[#243B64] truncate">
                      {profile?.displayName}
                    </p>
                    <p className="text-[10px] text-[#5F6672] truncate">
                      {ROLE_LABELS[effectiveRole]}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setMobileMenuOpen(false);
                      handleSignOut();
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#E2E5EA] text-xs font-medium text-[#5F6672] hover:bg-[#F2F3F5] cursor-pointer shrink-0"
                  >
                    <LogOut className="h-3.5 w-3.5" />
                    <span>Keluar</span>
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    handleSignIn();
                  }}
                  className="w-full inline-flex items-center justify-center gap-2 px-3.5 py-2.5 rounded-lg bg-[#243B64] text-white text-xs font-medium hover:bg-[#1B2D4D] cursor-pointer"
                >
                  <LogIn className="h-3.5 w-3.5" />
                  <span>Masuk ke Akun</span>
                </button>
              )}
            </div>
          </aside>
        </div>
      )}

      {authModalOpen && (
        <AuthModal
          onClose={() => setAuthModalOpen(false)}
          onSuccess={(msg) => pushToast('Autentikasi', msg, 'info')}
        />
      )}

      <ToastStack
        toasts={toasts}
        onDismiss={(id) => setToasts((prev) => prev.filter((t) => t.id !== id))}
      />
    </div>
  );
}
