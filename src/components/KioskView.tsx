import React, { useEffect, useMemo, useRef, useState } from 'react';
import jsQR from 'jsqr';
import {
  Camera,
  Check,
  Clock,
  QrCode,
  RefreshCw,
  ScanFace,
  Search,
  Upload,
  UserCheck,
  Wifi,
  WifiOff,
  X,
} from 'lucide-react';
import { analyzeFaceFrame, averageDescriptors, checkLivenessAcrossSamples, matchFaceTemplate } from '../lib/faceEngine';
import { findAuthorizedOfflineToken } from '../lib/offlineDb';
import { isValidQrTokenFormat, sha256Hex } from '../lib/crypto';
import { formatIndonesianDateLong, getJakartaTimeFull } from '../lib/time';
import { QrCardModal } from './QrCardModal';
import type {
  AttendanceMethod,
  AttendanceSchedule,
  FaceTemplate,
  QrCodeToken,
  Student,
  SystemSetting,
} from '../types';
import type { SubmitAttendanceResult } from '../lib/syncEngine';

const HERO_IMG = '/src/assets/images/hero_school_campus_1797862052166.jpg';
const CREST_IMG = '/src/assets/images/school_crest_logo_1797862054562.jpg';

interface Props {
  students: Student[];
  qrTokens: QrCodeToken[];
  faceTemplates: FaceTemplate[];
  schedule: AttendanceSchedule;
  settings: SystemSetting;
  isOnline: boolean;
  pendingCount: number;
  isSyncing: boolean;
  onSyncNow: () => void;
  onRecordAttendance: (params: {
    student: Student;
    attendanceType: 'check_in' | 'check_out';
    method: AttendanceMethod;
    confidenceScore?: number;
    notes?: string;
    studentToken?: string;
  }) => Promise<SubmitAttendanceResult>;
  onGoToDashboard?: () => void;
  onGoToMonitoring?: () => void;
  onGoToOffline?: () => void;
}

type ActiveModal = 'none' | 'face' | 'qr' | 'manual' | 'qr_list';

export const KioskView: React.FC<Props> = ({
  students,
  qrTokens,
  faceTemplates,
  schedule,
  settings,
  isOnline,
  pendingCount,
  isSyncing,
  onSyncNow,
  onRecordAttendance,
  onGoToDashboard,
  onGoToMonitoring,
  onGoToOffline,
}) => {
  const [now, setNow] = useState(new Date());
  const [attendanceType, setAttendanceType] = useState<'check_in' | 'check_out'>('check_in');
  const [modal, setModal] = useState<ActiveModal>('none');
  const [lastResult, setLastResult] = useState<{
    studentName: string;
    className: string;
    result: SubmitAttendanceResult;
  } | null>(null);

  // Manual search state
  const [search, setSearch] = useState('');
  const [manualNote, setManualNote] = useState('');
  const [submitting, setSubmitting] = useState(false);

  // Camera / Scanner refs
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const rafRef = useRef<number | null>(null);
  const modalRef = useRef<ActiveModal>('none');
  const [cameraError, setCameraError] = useState('');
  const [cameraReady, setCameraReady] = useState(false);

  // Face Recognition live state (ref-gated to prevent mobile jitter/re-renders)
  const [faceStatus, setFaceStatus] = useState('Arahkan wajah ke tengah bingkai kamera...');
  const [faceQuality, setFaceQuality] = useState(0);
  const [faceDetected, setFaceDetected] = useState(false);
  const [livenessProgress, setLivenessProgress] = useState(0);
  const samplesRef = useRef<number[][]>([]);
  const scanBusyRef = useRef(false);
  const lastFaceStatusRef = useRef('Arahkan wajah ke tengah bingkai kamera...');
  const lastFaceQualityRef = useRef(0);
  const lastFaceDetectedRef = useRef(false);
  const lastLivenessRef = useRef(0);

  // QR manual token fallback & card viewer
  const [tokenInput, setTokenInput] = useState('');
  const [qrStatus, setQrStatus] = useState('Arahkan Kartu QR Siswa ke kamera perangkat.');
  const [qrSearch, setQrSearch] = useState('');
  const [previewQrStudent, setPreviewQrStudent] = useState<Student | null>(null);

  useEffect(() => {
    modalRef.current = modal;
  }, [modal]);

  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(id);
  }, []);

  const stopCamera = () => {
    if (rafRef.current) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setCameraReady(false);
    scanBusyRef.current = false;
  };

  useEffect(() => {
    return () => stopCamera();
  }, []);

  // Attach MediaStream cleanly AFTER the <video> element mounts inside modal
  useEffect(() => {
    if ((modal === 'face' || modal === 'qr') && cameraReady && videoRef.current && streamRef.current) {
      if (videoRef.current.srcObject !== streamRef.current) {
        videoRef.current.srcObject = streamRef.current;
      }
      videoRef.current.play().catch(() => {});
    }
  }, [modal, cameraReady]);

  const closeModal = () => {
    modalRef.current = 'none';
    stopCamera();
    setModal('none');
    setCameraError('');
    setLivenessProgress(0);
    lastLivenessRef.current = 0;
    samplesRef.current = [];
  };

  const startCamera = async (facingMode: 'user' | 'environment', expectedModal: ActiveModal) => {
    stopCamera();
    setCameraError('');
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setCameraError('Perangkat atau browser ini tidak mendukung akses kamera langsung.');
      return false;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode, width: { ideal: 640 }, height: { ideal: 480 } },
        audio: false,
      });
      if (modalRef.current !== expectedModal) {
        stream.getTracks().forEach((t) => t.stop());
        return false;
      }
      streamRef.current = stream;
      setCameraReady(true);
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        videoRef.current.play().catch(() => {});
      }
      return true;
    } catch {
      if (modalRef.current === expectedModal) {
        setCameraError(
          'Izin kamera ditolak atau kamera sedang digunakan aplikasi lain. Gunakan unggah gambar QR atau Bantuan Petugas.'
        );
      }
      return false;
    }
  };

  const handleOpenFace = async () => {
    stopCamera();
    modalRef.current = 'face';
    setModal('face');
    setCameraError('');
    samplesRef.current = [];
    setLivenessProgress(0);
    setFaceDetected(false);
    setFaceQuality(0);
    lastFaceDetectedRef.current = false;
    lastFaceQualityRef.current = 0;
    lastLivenessRef.current = 0;
    const initMsg = 'Mempersiapkan kamera dan memeriksa persetujuan biometrik...';
    lastFaceStatusRef.current = initMsg;
    setFaceStatus(initMsg);

    const consentedTemplates = faceTemplates.filter((tpl) => {
      const st = students.find((s) => s.id === tpl.studentId);
      return st && st.status === 'Aktif' && st.biometricConsent === 'granted';
    });

    if (consentedTemplates.length === 0) {
      setCameraError(
        'Belum ada template wajah siswa terdaftar dengan persetujuan biometrik. Daftarkan wajah terlebih dahulu di menu Biometrik & QR, atau gunakan Scan QR Code / Bantuan Petugas.'
      );
      return;
    }

    const ok = await startCamera('user', 'face');
    if (!ok) return;

    const updateFaceUi = (detected: boolean, quality: number, reason: string, prog?: number) => {
      if (detected !== lastFaceDetectedRef.current) {
        lastFaceDetectedRef.current = detected;
        setFaceDetected(detected);
      }
      const roundedQ = Math.round(quality / 5) * 5;
      if (roundedQ !== lastFaceQualityRef.current) {
        lastFaceQualityRef.current = roundedQ;
        setFaceQuality(roundedQ);
      }
      if (reason !== lastFaceStatusRef.current) {
        lastFaceStatusRef.current = reason;
        setFaceStatus(reason);
      }
      if (typeof prog === 'number' && prog !== lastLivenessRef.current) {
        lastLivenessRef.current = prog;
        setLivenessProgress(prog);
      }
    };

    let lastTickMs = 0;
    const tick = async (ts: number) => {
      if (modalRef.current !== 'face') return;
      if (ts - lastTickMs < 220) {
        rafRef.current = requestAnimationFrame(tick);
        return;
      }
      lastTickMs = ts;

      const video = videoRef.current;
      const canvas = canvasRef.current;
      if (!video || !canvas || video.readyState < 2 || scanBusyRef.current) {
        rafRef.current = requestAnimationFrame(tick);
        return;
      }

      const res = analyzeFaceFrame(video, canvas);

      if (res.detected && res.centered && res.qualityScore >= 42) {
        samplesRef.current.push(res.descriptor);
        if (samplesRef.current.length > 6) samplesRef.current.shift();
        const prog = Math.min(100, Math.round((samplesRef.current.length / 5) * 100));
        updateFaceUi(res.detected, res.qualityScore, 'Tahan posisi wajah sebentar...', prog);

        if (samplesRef.current.length >= 5) {
          scanBusyRef.current = true;
          const requireLiveness = settings.requireLiveness !== false;
          const liveCheck = checkLivenessAcrossSamples(samplesRef.current);
          if (requireLiveness && !liveCheck.passed) {
            samplesRef.current = [];
            updateFaceUi(
              res.detected,
              res.qualityScore,
              'Gerakkan wajah sedikit untuk verifikasi keaslian.',
              0
            );
            scanBusyRef.current = false;
            rafRef.current = requestAnimationFrame(tick);
            return;
          }

          const probe = averageDescriptors(samplesRef.current);
          const threshold = settings.faceMatchThreshold ?? 0.78;
          const matched = matchFaceTemplate(probe, consentedTemplates, threshold);
          if (matched.template) {
            const student = students.find((s) => s.id === matched.template?.studentId);
            if (student) {
              const conf = Math.round(matched.score * 100);
              try {
                const submitRes = await onRecordAttendance({
                  student,
                  attendanceType,
                  method: 'face',
                  confidenceScore: conf,
                  notes: `Liveness OK (${liveCheck.variance})`,
                });
                setLastResult({
                  studentName: student.fullName,
                  className: student.className,
                  result: submitRes,
                });
                closeModal();
              } catch {
                samplesRef.current = [];
                setCameraError(
                  'Wajah cocok, tetapi gagal menyimpan absensi ke server. Periksa koneksi, verifikasi email, atau gunakan Bantuan Petugas.'
                );
                scanBusyRef.current = false;
              }
              return;
            }
          } else {
            samplesRef.current = [];
            updateFaceUi(
              res.detected,
              res.qualityScore,
              `Wajah belum cocok (${Math.round(matched.score * 100)}% < ${Math.round(threshold * 100)}%). Coba lagi atau gunakan QR.`,
              0
            );
            scanBusyRef.current = false;
          }
        }
      } else {
        updateFaceUi(res.detected, res.qualityScore, res.reason);
      }

      if (modalRef.current === 'face') {
        rafRef.current = requestAnimationFrame(tick);
      }
    };
    rafRef.current = requestAnimationFrame(tick);
  };

  const resolveAndSubmitQr = async (raw: string) => {
    const clean = raw.trim().toUpperCase();
    if (!isValidQrTokenFormat(clean)) {
      setQrStatus('Format token QR tidak valid. Pastikan memindai Kartu Siswa SD Islam Al Ikhlas.');
      return;
    }

    const tokenHash = await sha256Hex(clean);
    let matchedStudent: Student | undefined;

    // 1. Check online/loaded token store first
    const foundOnline = qrTokens.find((t) => t.tokenHash === tokenHash && t.isActive);
    if (foundOnline) {
      matchedStudent = students.find((s) => s.id === foundOnline.studentId && s.status === 'Aktif');
    }

    // 2. Fallback to authorized IndexedDB offline tokens
    if (!matchedStudent) {
      const offlineHit = await findAuthorizedOfflineToken(tokenHash);
      if (offlineHit) {
        matchedStudent = students.find((s) => s.id === offlineHit.studentId) || {
          id: offlineHit.studentId,
          nis: '-',
          fullName: offlineHit.studentLabel,
          gender: 'L',
          classId: offlineHit.classId,
          className: offlineHit.className,
          academicYearId: 'ay_2027_2028',
          parentName: '-',
          parentWhatsapp: '-',
          status: 'Aktif',
          faceRegistered: false,
          qrRegistered: true,
        };
      }
    }

    if (!matchedStudent) {
      setQrStatus('Token QR tidak dikenali atau sudah dinonaktifkan.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await onRecordAttendance({
        student: matchedStudent,
        attendanceType,
        method: 'qr',
        studentToken: clean,
      });
      setLastResult({
        studentName: matchedStudent.fullName,
        className: matchedStudent.className,
        result: res,
      });
      setTokenInput('');
      closeModal();
    } finally {
      setSubmitting(false);
    }
  };

  const handleOpenQr = async () => {
    stopCamera();
    modalRef.current = 'qr';
    setModal('qr');
    setCameraError('');
    setQrStatus('Arahkan Kartu QR Siswa ke kamera perangkat.');
    const ok = await startCamera('environment', 'qr');
    if (!ok) return;

    let lastQrTick = 0;
    const tick = (ts: number) => {
      if (modalRef.current !== 'qr') return;
      if (ts - lastQrTick < 160) {
        rafRef.current = requestAnimationFrame(tick);
        return;
      }
      lastQrTick = ts;

      const video = videoRef.current;
      const canvas = canvasRef.current;
      if (!video || !canvas || video.readyState < 2 || scanBusyRef.current) {
        rafRef.current = requestAnimationFrame(tick);
        return;
      }
      canvas.width = video.videoWidth || 480;
      canvas.height = video.videoHeight || 360;
      const ctx = canvas.getContext('2d', { willReadFrequently: true });
      if (ctx) {
        ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
        const img = ctx.getImageData(0, 0, canvas.width, canvas.height);
        const decoded = jsQR(img.data, img.width, img.height, { inversionAttempts: 'dontInvert' });
        if (decoded?.data) {
          scanBusyRef.current = true;
          setQrStatus('QR terdeteksi, memvalidasi token...');
          resolveAndSubmitQr(decoded.data).finally(() => {
            scanBusyRef.current = false;
            if (modalRef.current === 'qr') {
              rafRef.current = requestAnimationFrame(tick);
            }
          });
          return;
        }
      }
      rafRef.current = requestAnimationFrame(tick);
    };
    rafRef.current = requestAnimationFrame(tick);
  };

  const handleQrFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = async () => {
      const c = document.createElement('canvas');
      c.width = img.width;
      c.height = img.height;
      const ctx = c.getContext('2d');
      if (ctx) {
        ctx.drawImage(img, 0, 0);
        const data = ctx.getImageData(0, 0, c.width, c.height);
        const decoded = jsQR(data.data, data.width, data.height);
        if (decoded?.data) {
          await resolveAndSubmitQr(decoded.data);
        } else {
          setQrStatus('Kode QR tidak ditemukan pada gambar yang diunggah.');
        }
      }
      URL.revokeObjectURL(url);
    };
    img.src = url;
    e.target.value = '';
  };

  const filteredStudents = useMemo(() => {
    const q = search.trim().toLowerCase();
    return students
      .filter((s) => s.status === 'Aktif')
      .filter(
        (s) =>
          !q ||
          s.fullName.toLowerCase().includes(q) ||
          s.nis.toLowerCase().includes(q) ||
          s.className.toLowerCase().includes(q)
      )
      .slice(0, 12);
  }, [students, search]);

  const qrDirectoryStudents = useMemo(() => {
    const q = qrSearch.trim().toLowerCase();
    return students
      .filter((s) => s.status === 'Aktif')
      .filter(
        (s) =>
          !q ||
          s.fullName.toLowerCase().includes(q) ||
          s.nis.toLowerCase().includes(q) ||
          s.className.toLowerCase().includes(q)
      );
  }, [students, qrSearch]);

  const handleManualPick = async (student: Student) => {
    setSubmitting(true);
    try {
      const res = await onRecordAttendance({
        student,
        attendanceType,
        method: 'manual',
        notes: manualNote.trim() || 'Dibantu petugas di kiosk',
      });
      setLastResult({
        studentName: student.fullName,
        className: student.className,
        result: res,
      });
      setManualNote('');
      setSearch('');
      closeModal();
    } finally {
      setSubmitting(false);
    }
  };

  const methodsCount =
    (settings.enableFaceRecognition ? 1 : 0) +
    (settings.enableQrCode ? 1 : 0) +
    (settings.enableManualAssist ? 1 : 0);

  return (
    <div className="space-y-6 animate-fade-in">
      {/* Compact Hero Split */}
      <section className="relative rounded-xl overflow-hidden border border-[#E2E5EA] bg-[#243B64] text-white">
        <img
          src={HERO_IMG}
          alt="Halaman SD Islam Al Ikhlas"
          referrerPolicy="no-referrer"
          className="absolute inset-0 h-full w-full object-cover"
        />
        <div className="absolute inset-0 bg-gradient-to-r from-[#243B64]/95 via-[#243B64]/82 to-[#243B64]/50" />

        <div className="relative z-10 p-6 md:p-10 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-6">
          <div className="max-w-2xl">
            <div className="flex items-center gap-3 mb-4">
              <img
                src={CREST_IMG}
                alt="Logo SD Islam Al Ikhlas"
                referrerPolicy="no-referrer"
                className="h-12 w-12 rounded-lg object-cover bg-[#F5F0E6] border border-[#C6A66B]/60 shrink-0"
              />
              <div>
                <p className="font-heading text-xs font-semibold tracking-wider text-[#C6A66B]">
                  ABSENSI DIGITAL · TA {settings.academicYearLabel}
                </p>
                <p className="text-xs text-[#F5F0E6]/85 mt-0.5">{formatIndonesianDateLong(now)}</p>
              </div>
            </div>

            <h1 className="font-heading text-2xl sm:text-3xl lg:text-[34px] font-semibold leading-tight text-white">
              SELAMAT DATANG DI SD ISLAM AL IKHLAS
            </h1>
            <p className="text-sm sm:text-base text-[#F5F0E6]/90 mt-2.5 max-w-xl leading-relaxed">
              Silakan lakukan absensi untuk mencatat kehadiran Anda.
            </p>

            {/* Segmented Mode Check-In / Check-Out */}
            <div className="mt-6 inline-flex items-center gap-1 p-1 rounded-lg bg-[#1B2D4D]/90 border border-white/15">
              <button
                type="button"
                onClick={() => setAttendanceType('check_in')}
                className={`px-4 py-2 rounded-md text-xs font-medium transition-colors whitespace-nowrap cursor-pointer min-h-[40px] ${
                  attendanceType === 'check_in'
                    ? 'bg-[#C6A66B] text-[#1B2D4D] font-semibold'
                    : 'text-[#F5F0E6]/85 hover:text-white'
                }`}
              >
                Absensi Masuk
              </button>
              <button
                type="button"
                onClick={() => setAttendanceType('check_out')}
                className={`px-4 py-2 rounded-md text-xs font-medium transition-colors whitespace-nowrap cursor-pointer min-h-[40px] ${
                  attendanceType === 'check_out'
                    ? 'bg-[#C6A66B] text-[#1B2D4D] font-semibold'
                    : 'text-[#F5F0E6]/85 hover:text-white'
                }`}
              >
                Absensi Pulang
              </button>
            </div>
          </div>

          {/* Right Live Clock & Sync Block */}
          <div className="bg-[#1B2D4D]/80 backdrop-blur-xs border border-white/15 rounded-xl p-5 min-w-[230px] shrink-0">
            <div className="flex items-center gap-2 text-xs text-[#C6A66B] font-medium">
              <Clock className="h-3.5 w-3.5" />
              <span>Waktu Sekolah (WIB)</span>
            </div>
            <p className="font-mono text-3xl font-semibold text-white tracking-tight mt-2 tabular-nums">
              {getJakartaTimeFull(now)}
            </p>
            <div className="mt-4 pt-3 border-t border-white/15 flex items-center justify-between gap-3 text-xs">
              <span className="inline-flex items-center gap-1.5 text-[#F5F0E6]">
                {isOnline ? <Wifi className="h-3.5 w-3.5 text-[#C6A66B]" /> : <WifiOff className="h-3.5 w-3.5 text-[#C6A66B]" />}
                {isOnline ? 'Online' : 'Offline'}
              </span>
              <span className="text-[#F5F0E6]/80 tabular-nums">
                Antrean: <strong className="text-white">{pendingCount}</strong>
              </span>
            </div>
            {pendingCount > 0 && isOnline && (
              <button
                type="button"
                onClick={onSyncNow}
                disabled={isSyncing}
                className="mt-3 w-full inline-flex items-center justify-center gap-2 px-3 py-2 rounded-lg bg-[#C6A66B] text-[#1B2D4D] text-xs font-semibold hover:bg-[#D4B882] transition-colors cursor-pointer disabled:opacity-60"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${isSyncing ? 'animate-spin' : ''}`} />
                <span>{isSyncing ? 'Menyinkronkan...' : 'SINKRONKAN SEKARANG'}</span>
              </button>
            )}
          </div>
        </div>
      </section>

      {/* Latest Confirmation Receipt */}
      {lastResult && (
        <div
          className={`rounded-xl border p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 animate-fade-in ${
            lastResult.result.mode === 'needs_review'
              ? 'bg-[#F8ECEC] border-[#9E3A3A]/40'
              : lastResult.result.mode === 'offline_queued'
              ? 'bg-[#F7F1E4] border-[#C6A66B]'
              : 'bg-white border-[#243B64]'
          }`}
        >
          <div className="flex items-start gap-3">
            <div
              className={`h-10 w-10 rounded-lg flex items-center justify-center shrink-0 ${
                lastResult.result.mode === 'needs_review'
                  ? 'bg-[#9E3A3A] text-white'
                  : lastResult.result.mode === 'offline_queued'
                  ? 'bg-[#C6A66B] text-[#1B2D4D]'
                  : 'bg-[#243B64] text-white'
              }`}
            >
              <Check className="h-5 w-5" />
            </div>
            <div>
              <p className="text-sm font-semibold text-[#243B64]">
                {lastResult.studentName} · Kelas {lastResult.className}
              </p>
              <p className="text-xs text-[#30343B] mt-0.5">{lastResult.result.message}</p>
              <p className="text-[11px] text-[#5F6672] font-mono mt-1">
                ID Transaksi: {lastResult.result.txId.slice(0, 18)}…
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 self-end sm:self-center shrink-0">
            {lastResult.result.mode === 'offline_queued' && onGoToOffline && (
              <button
                type="button"
                onClick={onGoToOffline}
                className="text-xs font-medium text-[#243B64] border border-[#C6A66B] bg-white px-3 py-1.5 rounded-lg hover:bg-[#EFE3CA] cursor-pointer whitespace-nowrap"
              >
                Lihat Antrean
              </button>
            )}
            {lastResult.result.mode !== 'offline_queued' && onGoToMonitoring && (
              <button
                type="button"
                onClick={onGoToMonitoring}
                className="text-xs font-medium text-[#243B64] border border-[#243B64]/30 bg-white px-3 py-1.5 rounded-lg hover:bg-[#E9EEF5] cursor-pointer whitespace-nowrap"
              >
                Lihat di Monitoring
              </button>
            )}
            <button
              type="button"
              onClick={() => setLastResult(null)}
              className="text-xs font-medium text-[#5F6672] hover:text-[#243B64] px-3 py-1.5 rounded-lg hover:bg-black/5 cursor-pointer"
            >
              Tutup
            </button>
          </div>
        </div>
      )}

      {/* Three Primary Attendance Method Cards */}
      <section>
        <div className="flex items-end justify-between mb-3">
          <div>
            <h2 className="text-base font-semibold text-[#243B64]">Pilih Metode Absensi</h2>
            <p className="text-xs text-[#5F6672] mt-0.5">
              Mode aktif saat ini:{' '}
              <strong className="text-[#243B64]">
                {attendanceType === 'check_in' ? 'Absensi Masuk (Check-In)' : 'Absensi Pulang (Check-Out)'}
              </strong>
            </p>
          </div>
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => {
                stopCamera();
                setModal('qr_list');
              }}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-[#937238] hover:text-[#243B64] hover:underline whitespace-nowrap cursor-pointer"
            >
              <QrCode className="h-3.5 w-3.5" />
              <span>Kartu QR Siswa</span>
            </button>
            {onGoToDashboard && (
              <button
                type="button"
                onClick={onGoToDashboard}
                className="text-xs font-medium text-[#243B64] hover:underline whitespace-nowrap cursor-pointer"
              >
                Buka Dashboard
              </button>
            )}
          </div>
        </div>

        <div
          className={`grid grid-cols-1 gap-4 ${
            methodsCount >= 3 ? 'md:grid-cols-3' : methodsCount === 2 ? 'md:grid-cols-2' : 'md:grid-cols-1'
          }`}
        >
          {settings.enableFaceRecognition && (
            <button
              type="button"
              onClick={handleOpenFace}
              className="group text-left bg-white rounded-xl border border-[#E2E5EA] hover:border-[#243B64] p-6 transition-colors cursor-pointer flex flex-col justify-between min-h-[188px]"
            >
              <div>
                <div className="h-12 w-12 rounded-xl bg-[#E9EEF5] text-[#243B64] flex items-center justify-center group-hover:bg-[#243B64] group-hover:text-white transition-colors">
                  <ScanFace className="h-6 w-6" strokeWidth={1.7} />
                </div>
                <h3 className="font-heading text-lg font-semibold text-[#243B64] mt-4">
                  Scan Wajah
                </h3>
                <p className="text-xs text-[#5F6672] mt-1.5 leading-relaxed">
                  Pengenalan wajah otomatis dengan pemeriksaan kualitas gambar dan liveness detection lokal.
                </p>
              </div>
              <p className="text-xs font-medium text-[#937238] mt-4 pt-3 border-t border-[#E2E5EA]">
                Memerlukan persetujuan biometrik aktif
              </p>
            </button>
          )}

          {settings.enableQrCode && (
            <button
              type="button"
              onClick={handleOpenQr}
              className="group text-left bg-white rounded-xl border border-[#E2E5EA] hover:border-[#243B64] p-6 transition-colors cursor-pointer flex flex-col justify-between min-h-[188px]"
            >
              <div>
                <div className="h-12 w-12 rounded-xl bg-[#F7F1E4] text-[#937238] flex items-center justify-center group-hover:bg-[#C6A66B] group-hover:text-[#1B2D4D] transition-colors">
                  <QrCode className="h-6 w-6" strokeWidth={1.7} />
                </div>
                <h3 className="font-heading text-lg font-semibold text-[#243B64] mt-4">
                  Scan QR Code
                </h3>
                <p className="text-xs text-[#5F6672] mt-1.5 leading-relaxed">
                  Pindai kartu siswa digital dengan token terverifikasi. Berfungsi online maupun offline.
                </p>
              </div>
              <p className="text-xs font-medium text-[#243B64] mt-4 pt-3 border-t border-[#E2E5EA]">
                Cepat · Mendukung antrean offline
              </p>
            </button>
          )}

          {settings.enableManualAssist && (
            <button
              type="button"
              onClick={() => setModal('manual')}
              className="group text-left bg-white rounded-xl border border-[#E2E5EA] hover:border-[#243B64] p-6 transition-colors cursor-pointer flex flex-col justify-between min-h-[188px]"
            >
              <div>
                <div className="h-12 w-12 rounded-xl bg-[#F2F3F5] text-[#30343B] flex items-center justify-center group-hover:bg-[#243B64] group-hover:text-white transition-colors">
                  <UserCheck className="h-6 w-6" strokeWidth={1.7} />
                </div>
                <h3 className="font-heading text-lg font-semibold text-[#243B64] mt-4">
                  Bantuan Petugas
                </h3>
                <p className="text-xs text-[#5F6672] mt-1.5 leading-relaxed">
                  Alternatif pencatatan manual oleh petugas apabila pemindaian wajah atau QR mengalami kendala.
                </p>
              </div>
              <p className="text-xs font-medium text-[#5F6672] mt-4 pt-3 border-t border-[#E2E5EA]">
                Tersedia kapan saja untuk siswa
              </p>
            </button>
          )}
        </div>
      </section>

      {/* Schedule & System Info Row */}
      <section className="grid grid-cols-2 lg:grid-cols-5 gap-3 bg-white rounded-xl border border-[#E2E5EA] p-5">
        <div>
          <p className="text-[11px] text-[#5F6672]">Jadwal Masuk</p>
          <p className="font-mono text-sm font-semibold text-[#243B64] mt-1 tabular-nums">
            {schedule.checkInStart} – {schedule.checkInOnTimeEnd}
          </p>
        </div>
        <div>
          <p className="text-[11px] text-[#5F6672]">Batas Keterlambatan</p>
          <p className="font-mono text-sm font-semibold text-[#937238] mt-1 tabular-nums">
            {schedule.lateLimit} WIB
          </p>
        </div>
        <div>
          <p className="text-[11px] text-[#5F6672]">Jadwal Pulang</p>
          <p className="font-mono text-sm font-semibold text-[#243B64] mt-1 tabular-nums">
            {schedule.checkOutStart} – {schedule.checkOutEnd}
          </p>
        </div>
        <div>
          <p className="text-[11px] text-[#5F6672]">Status Koneksi</p>
          <p className={`text-sm font-semibold mt-1 ${isOnline ? 'text-[#243B64]' : 'text-[#937238]'}`}>
            {isOnline ? 'Terhubung' : 'Mode Offline'}
          </p>
        </div>
        <div className="col-span-2 lg:col-span-1">
          <p className="text-[11px] text-[#5F6672]">Status Sistem Absensi</p>
          <p className="text-sm font-semibold text-[#243B64] mt-1">
            {pendingCount > 0 ? `Aktif · ${pendingCount} pending` : 'Aktif · Siap Digunakan'}
          </p>
        </div>
      </section>

      {/* Hidden reusable processing canvas */}
      <canvas ref={canvasRef} className="hidden" />

      {/* Face Recognition Modal */}
      {modal === 'face' && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#243B64]/60 backdrop-blur-xs p-4"
          onClick={closeModal}
        >
          <div
            className="w-full max-w-lg max-h-[92vh] overflow-y-auto rounded-xl bg-white border border-[#E2E5EA] animate-fade-in"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between px-5 py-4 border-b border-[#E2E5EA]">
              <div>
                <h3 className="text-base font-semibold text-[#243B64]">Scan Wajah</h3>
                <p className="text-xs text-[#5F6672]">
                  {attendanceType === 'check_in' ? 'Absensi Masuk' : 'Absensi Pulang'} · Liveness Detection
                </p>
              </div>
              <button
                type="button"
                onClick={closeModal}
                className="p-2 rounded-lg text-[#5F6672] hover:bg-[#F2F3F5] cursor-pointer"
                aria-label="Tutup kamera wajah"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="p-5 space-y-4">
              <div className="relative aspect-[4/3] max-h-[44vh] w-full rounded-xl overflow-hidden bg-[#1B2D4D]">
                <video
                  ref={videoRef}
                  autoPlay
                  playsInline
                  muted
                  className="h-full w-full object-cover scale-x-[-1]"
                />
                {cameraReady && (
                  <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
                    <div
                      className={`h-44 w-36 sm:h-52 sm:w-44 rounded-[48%] border-2 transition-colors duration-200 ${
                        faceDetected ? 'border-[#C6A66B]' : 'border-white/60'
                      }`}
                    />
                  </div>
                )}
                {!cameraReady && !cameraError && (
                  <div className="absolute inset-0 flex flex-col items-center justify-center text-white/85 text-xs gap-2">
                    <Camera className="h-7 w-7 text-[#C6A66B]" />
                    <span>Mengaktifkan kamera...</span>
                  </div>
                )}
              </div>

              {cameraError ? (
                <div className="rounded-lg border border-[#9E3A3A]/40 bg-[#F8ECEC] p-3.5 text-xs text-[#9E3A3A] leading-relaxed">
                  {cameraError}
                </div>
              ) : (
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-3 text-xs min-h-[40px]">
                    <span className="text-[#30343B] font-medium leading-snug">{faceStatus}</span>
                    <span className="font-mono text-[#243B64] tabular-nums shrink-0">
                      Kualitas {faceQuality}%
                    </span>
                  </div>
                  <div className="h-2 rounded-full bg-[#F2F3F5] overflow-hidden">
                    <div
                      className="h-full bg-[#243B64] transition-[width] duration-200"
                      style={{ width: `${livenessProgress}%` }}
                    />
                  </div>
                </div>
              )}

              <div className="flex gap-2 pt-2 border-t border-[#E2E5EA]">
                <button
                  type="button"
                  onClick={() => {
                    closeModal();
                    handleOpenQr();
                  }}
                  className="flex-1 py-2.5 rounded-lg border border-[#C6A66B] bg-[#F7F1E4] text-[#243B64] text-xs font-medium hover:bg-[#EFE3CA] cursor-pointer"
                >
                  Beralih ke QR Code
                </button>
                <button
                  type="button"
                  onClick={() => {
                    closeModal();
                    setModal('manual');
                  }}
                  className="flex-1 py-2.5 rounded-lg border border-[#E2E5EA] text-[#30343B] text-xs font-medium hover:bg-[#F2F3F5] cursor-pointer"
                >
                  Bantuan Petugas
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* QR Code Scanner Modal */}
      {modal === 'qr' && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#243B64]/60 backdrop-blur-xs p-4"
          onClick={closeModal}
        >
          <div
            className="w-full max-w-lg max-h-[92vh] overflow-y-auto rounded-xl bg-white border border-[#E2E5EA] animate-fade-in"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between px-5 py-4 border-b border-[#E2E5EA]">
              <div>
                <h3 className="text-base font-semibold text-[#243B64]">Scan QR Code Siswa</h3>
                <p className="text-xs text-[#5F6672]">
                  {attendanceType === 'check_in' ? 'Absensi Masuk' : 'Absensi Pulang'} · Token Terverifikasi
                </p>
              </div>
              <button
                type="button"
                onClick={closeModal}
                className="p-2 rounded-lg text-[#5F6672] hover:bg-[#F2F3F5] cursor-pointer"
                aria-label="Tutup scanner QR"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="p-5 space-y-4">
              <div className="relative aspect-[4/3] max-h-[40vh] w-full rounded-xl overflow-hidden bg-[#1B2D4D]">
                <video ref={videoRef} autoPlay playsInline muted className="h-full w-full object-cover" />
                {cameraReady && (
                  <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
                    <div className="h-44 w-44 rounded-xl border-2 border-[#C6A66B]" />
                  </div>
                )}
                {!cameraReady && !cameraError && (
                  <div className="absolute inset-0 flex flex-col items-center justify-center text-white/85 text-xs gap-2">
                    <QrCode className="h-7 w-7 text-[#C6A66B]" />
                    <span>Mengaktifkan kamera...</span>
                  </div>
                )}
              </div>

              {cameraError && (
                <div className="rounded-lg border border-[#C6A66B] bg-[#F7F1E4] p-3 text-xs text-[#937238]">
                  {cameraError}
                </div>
              )}

              <p className="text-xs text-[#30343B] min-h-[20px]">{qrStatus}</p>

              {/* Upload QR Image, View Student Cards & Manual Token Fallback */}
              <div className="pt-3 border-t border-[#E2E5EA] space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <label className="flex items-center justify-center gap-2 px-3 py-2.5 rounded-lg border border-[#E2E5EA] bg-[#F2F3F5]/60 text-xs font-medium text-[#243B64] hover:bg-[#F2F3F5] cursor-pointer">
                    <Upload className="h-3.5 w-3.5 shrink-0" />
                    <span>Unggah Gambar QR</span>
                    <input type="file" accept="image/*" onChange={handleQrFileUpload} className="hidden" />
                  </label>
                  <button
                    type="button"
                    onClick={() => {
                      stopCamera();
                      setModal('qr_list');
                    }}
                    className="flex items-center justify-center gap-2 px-3 py-2.5 rounded-lg border border-[#C6A66B] bg-[#F7F1E4] text-xs font-medium text-[#243B64] hover:bg-[#EFE3CA] cursor-pointer"
                  >
                    <QrCode className="h-3.5 w-3.5 shrink-0" />
                    <span>Lihat Kartu QR Siswa</span>
                  </button>
                </div>

                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    resolveAndSubmitQr(tokenInput);
                  }}
                  className="flex gap-2"
                >
                  <input
                    type="text"
                    value={tokenInput}
                    onChange={(e) => setTokenInput(e.target.value)}
                    placeholder="Atau ketik token: AIX1.XXXX.XXXX"
                    className="flex-1 min-w-0 px-3 py-2 rounded-lg border border-[#E2E5EA] text-xs font-mono focus:outline-none focus:border-[#243B64]"
                  />
                  <button
                    type="submit"
                    disabled={submitting || !tokenInput.trim()}
                    className="px-4 py-2 rounded-lg bg-[#243B64] text-white text-xs font-medium hover:bg-[#1B2D4D] disabled:opacity-40 cursor-pointer whitespace-nowrap"
                  >
                    Validasi
                  </button>
                </form>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Manual Assist Modal */}
      {modal === 'manual' && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#243B64]/60 backdrop-blur-xs p-4"
          onClick={closeModal}
        >
          <div
            className="w-full max-w-lg rounded-xl bg-white border border-[#E2E5EA] overflow-hidden animate-fade-in"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between px-5 py-4 border-b border-[#E2E5EA]">
              <div>
                <h3 className="text-base font-semibold text-[#243B64]">Bantuan Petugas (Absensi Manual)</h3>
                <p className="text-xs text-[#5F6672]">
                  Catat {attendanceType === 'check_in' ? 'Absensi Masuk' : 'Absensi Pulang'} siswa secara langsung
                </p>
              </div>
              <button
                type="button"
                onClick={closeModal}
                className="p-2 rounded-lg text-[#5F6672] hover:bg-[#F2F3F5] cursor-pointer"
                aria-label="Tutup modal manual"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="p-5 space-y-3">
              <div className="relative">
                <Search className="h-4 w-4 text-[#5F6672] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Cari nama siswa, NIS, atau kelas..."
                  className="w-full pl-9 pr-3 py-2.5 rounded-lg border border-[#E2E5EA] text-sm focus:outline-none focus:border-[#243B64]"
                />
              </div>

              <input
                type="text"
                value={manualNote}
                onChange={(e) => setManualNote(e.target.value)}
                placeholder="Alasan bantuan manual (opsional, mis. kartu QR tertinggal)"
                className="w-full px-3 py-2 rounded-lg border border-[#E2E5EA] text-xs focus:outline-none focus:border-[#243B64]"
              />

              <div className="max-h-72 overflow-y-auto divide-y divide-[#E2E5EA] border border-[#E2E5EA] rounded-lg">
                {filteredStudents.length === 0 ? (
                  <p className="p-5 text-center text-xs text-[#5F6672]">
                    Tidak ada siswa yang sesuai pencarian.
                  </p>
                ) : (
                  filteredStudents.map((s) => (
                    <div
                      key={s.id}
                      className="flex items-center justify-between gap-3 px-4 py-3 hover:bg-[#F5F0E6]/60"
                    >
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-[#243B64] truncate">{s.fullName}</p>
                        <p className="text-xs text-[#5F6672] tabular-nums">
                          Kelas {s.className} · NIS {s.nis}
                        </p>
                      </div>
                      <button
                        type="button"
                        disabled={submitting}
                        onClick={() => handleManualPick(s)}
                        className="px-3.5 py-2 rounded-lg bg-[#243B64] text-white text-xs font-medium hover:bg-[#1B2D4D] whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-40"
                      >
                        Catat {attendanceType === 'check_in' ? 'Masuk' : 'Pulang'}
                      </button>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        </div>
      )}
      {/* Student QR Code Directory Modal */}
      {modal === 'qr_list' && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#243B64]/60 backdrop-blur-xs p-4"
          onClick={closeModal}
        >
          <div
            className="w-full max-w-lg max-h-[90vh] flex flex-col rounded-xl bg-white border border-[#E2E5EA] overflow-hidden animate-fade-in"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between px-5 py-4 border-b border-[#E2E5EA] shrink-0">
              <div>
                <h3 className="text-base font-semibold text-[#243B64]">Daftar Kartu QR Siswa</h3>
                <p className="text-xs text-[#5F6672]">
                  Tampilkan kartu QR untuk dipindai, diunduh, atau gunakan langsung token siswa.
                </p>
              </div>
              <button
                type="button"
                onClick={closeModal}
                className="p-2 rounded-lg text-[#5F6672] hover:bg-[#F2F3F5] cursor-pointer"
                aria-label="Tutup daftar kartu QR"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="p-5 space-y-3 overflow-y-auto">
              <div className="relative">
                <Search className="h-4 w-4 text-[#5F6672] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={qrSearch}
                  onChange={(e) => setQrSearch(e.target.value)}
                  placeholder="Cari nama siswa, NIS, atau kelas..."
                  className="w-full pl-9 pr-3 py-2.5 rounded-lg border border-[#E2E5EA] text-sm focus:outline-none focus:border-[#243B64]"
                />
              </div>

              {qrDirectoryStudents.length === 0 ? (
                <div className="rounded-lg border border-[#E2E5EA] bg-[#F5F0E6]/60 p-5 text-center text-xs text-[#5F6672]">
                  Belum ada data siswa aktif yang termuat. Pastikan Anda sudah masuk dan menginisialisasi data sekolah pada menu Pengaturan.
                </div>
              ) : (
                <div className="max-h-80 overflow-y-auto divide-y divide-[#E2E5EA] border border-[#E2E5EA] rounded-lg">
                  {qrDirectoryStudents.map((s) => {
                    const tok = qrTokens.find((t) => t.studentId === s.id && t.isActive) || null;
                    return (
                      <div
                        key={s.id}
                        className="flex items-center justify-between gap-3 px-4 py-3 hover:bg-[#F5F0E6]/50"
                      >
                        <div className="min-w-0">
                          <p className="text-sm font-medium text-[#243B64] truncate">{s.fullName}</p>
                          <p className="text-xs text-[#5F6672] tabular-nums">
                            Kelas {s.className} · NIS {s.nis}
                          </p>
                          <p className="text-[11px] font-mono text-[#937238] truncate mt-0.5">
                            {tok ? tok.token : 'Token QR belum diterbitkan'}
                          </p>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => setPreviewQrStudent(s)}
                            className="px-2.5 py-1.5 rounded-lg border border-[#243B64] text-[#243B64] text-[11px] font-medium hover:bg-[#E9EEF5] cursor-pointer whitespace-nowrap"
                          >
                            Kartu
                          </button>
                          {tok && (
                            <button
                              type="button"
                              disabled={submitting}
                              onClick={() => resolveAndSubmitQr(tok.token)}
                              className="px-2.5 py-1.5 rounded-lg bg-[#243B64] text-white text-[11px] font-medium hover:bg-[#1B2D4D] cursor-pointer whitespace-nowrap disabled:opacity-40"
                            >
                              Pakai
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              <div className="pt-2 border-t border-[#E2E5EA] flex justify-end">
                <button
                  type="button"
                  onClick={handleOpenQr}
                  className="px-4 py-2 rounded-lg border border-[#C6A66B] bg-[#F7F1E4] text-[#243B64] text-xs font-medium hover:bg-[#EFE3CA] cursor-pointer"
                >
                  Kembali ke Kamera Scanner
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {previewQrStudent && (
        <QrCardModal
          student={previewQrStudent}
          qrToken={qrTokens.find((t) => t.studentId === previewQrStudent.id && t.isActive) || null}
          onClose={() => setPreviewQrStudent(null)}
        />
      )}
    </div>
  );
};
