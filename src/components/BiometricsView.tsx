import React, { useEffect, useRef, useState } from 'react';
import { Camera, QrCode, RefreshCw, ScanFace, ShieldCheck, Trash2, X } from 'lucide-react';
import { StatusText } from './StatusBadge';
import { analyzeFaceFrame, averageDescriptors } from '../lib/faceEngine';
import type { BiometricConsent, FaceTemplate, QrCodeToken, Student } from '../types';

interface Props {
  students: Student[];
  consents: BiometricConsent[];
  faceTemplates: FaceTemplate[];
  qrTokens: QrCodeToken[];
  canManage: boolean;
  onUpdateConsent: (student: Student, status: 'granted' | 'revoked') => Promise<void>;
  onSaveFaceTemplate: (student: Student, consentId: string, descriptor: number[], qualityScore: number) => Promise<void>;
  onDeleteFaceTemplate: (student: Student) => Promise<void>;
  onSyncOfflineQrTokens: () => Promise<number>;
}

export const BiometricsView: React.FC<Props> = ({
  students,
  consents,
  faceTemplates,
  qrTokens,
  canManage,
  onUpdateConsent,
  onSaveFaceTemplate,
  onDeleteFaceTemplate,
  onSyncOfflineQrTokens,
}) => {
  const [enrollingStudent, setEnrollingStudent] = useState<Student | null>(null);
  const [captureMsg, setCaptureMsg] = useState('Arahkan wajah siswa ke tengah bingkai.');
  const [quality, setQuality] = useState(0);
  const [capturedCount, setCapturedCount] = useState(0);
  const [syncingTokens, setSyncingTokens] = useState(false);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const samplesRef = useRef<number[][]>([]);
  const activeRef = useRef(false);
  const [camError, setCamError] = useState('');
  const [camReady, setCamReady] = useState(false);
  const [saving, setSaving] = useState(false);

  const stopCam = () => {
    activeRef.current = false;
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setCamReady(false);
  };

  useEffect(() => () => stopCam(), []);

  useEffect(() => {
    if (enrollingStudent && camReady && videoRef.current && streamRef.current) {
      if (videoRef.current.srcObject !== streamRef.current) {
        videoRef.current.srcObject = streamRef.current;
      }
      videoRef.current.play().catch(() => {});
    }
  }, [enrollingStudent, camReady]);

  const openEnroll = async (s: Student) => {
    const consent = consents.find((c) => c.studentId === s.id);
    if (!consent || consent.status !== 'granted') return;
    stopCam();
    activeRef.current = true;
    setEnrollingStudent(s);
    setCamError('');
    samplesRef.current = [];
    setCapturedCount(0);
    setCaptureMsg('Mengaktifkan kamera pendaftaran...');

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 } },
        audio: false,
      });
      if (!activeRef.current) {
        stream.getTracks().forEach((t) => t.stop());
        return;
      }
      streamRef.current = stream;
      setCamReady(true);
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        videoRef.current.play().catch(() => {});
      }
      setCaptureMsg('Ambil 3 sampel wajah berkualitas baik.');
    } catch {
      setCamError('Izin kamera tidak tersedia. Pastikan perangkat memiliki kamera aktif.');
    }
  };

  const handleCaptureSample = async () => {
    if (!videoRef.current || !canvasRef.current || !enrollingStudent || saving) return;
    setCamError('');
    const res = analyzeFaceFrame(videoRef.current, canvasRef.current);
    setQuality(res.qualityScore);
    if (!res.detected) {
      setCaptureMsg(res.reason);
      return;
    }
    samplesRef.current.push(res.descriptor);
    const cnt = samplesRef.current.length;
    setCapturedCount(cnt);
    setCaptureMsg(`Sampel ${cnt}/3 berhasil diambil (kualitas ${res.qualityScore}%).`);

    if (cnt >= 3) {
      const consent = consents.find((c) => c.studentId === enrollingStudent.id && c.status === 'granted');
      if (!consent) {
        setCamError('Persetujuan biometrik aktif tidak ditemukan. Setujui izin siswa terlebih dahulu.');
        samplesRef.current = [];
        setCapturedCount(0);
        return;
      }
      setSaving(true);
      setCaptureMsg('Menyimpan template wajah ke database...');
      try {
        const avg = averageDescriptors(samplesRef.current);
        await onSaveFaceTemplate(enrollingStudent, consent.id, avg, res.qualityScore);
        stopCam();
        setEnrollingStudent(null);
      } catch {
        setCamError(
          'Gagal menyimpan template wajah ke server. Pastikan koneksi stabil dan email akun sudah terverifikasi.'
        );
        samplesRef.current = [];
        setCapturedCount(0);
      } finally {
        setSaving(false);
      }
    }
  };

  const activeStudents = students.filter((s) => s.status === 'Aktif');

  return (
    <div className="space-y-6 animate-fade-in">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <h1 className="font-heading text-2xl font-semibold text-[#243B64]">
            Persetujuan Biometrik & Token QR
          </h1>
          <p className="text-xs text-[#5F6672] mt-1">
            Template wajah dipisahkan dari data kehadiran, tidak menyimpan foto mentah, dan wajib memiliki persetujuan orang tua.
          </p>
        </div>
        <button
          type="button"
          disabled={syncingTokens}
          onClick={async () => {
            setSyncingTokens(true);
            try {
              await onSyncOfflineQrTokens();
            } finally {
              setSyncingTokens(false);
            }
          }}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#243B64] text-white text-xs font-medium hover:bg-[#1B2D4D] cursor-pointer disabled:opacity-45 whitespace-nowrap"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${syncingTokens ? 'animate-spin' : ''}`} />
          <span>Sinkronkan Token QR Offline</span>
        </button>
      </div>

      {/* Overview Stats */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white rounded-xl border border-[#E2E5EA] p-4 flex items-center gap-3">
          <div className="h-10 w-10 rounded-lg bg-[#E9EEF5] text-[#243B64] flex items-center justify-center shrink-0">
            <ShieldCheck className="h-5 w-5" />
          </div>
          <div>
            <p className="text-xs text-[#5F6672]">Persetujuan Biometrik</p>
            <p className="font-heading text-xl font-semibold text-[#243B64] tabular-nums">
              {consents.filter((c) => c.status === 'granted').length} / {activeStudents.length}
            </p>
          </div>
        </div>
        <div className="bg-white rounded-xl border border-[#E2E5EA] p-4 flex items-center gap-3">
          <div className="h-10 w-10 rounded-lg bg-[#F7F1E4] text-[#937238] flex items-center justify-center shrink-0">
            <ScanFace className="h-5 w-5" />
          </div>
          <div>
            <p className="text-xs text-[#5F6672]">Template Wajah Terdaftar</p>
            <p className="font-heading text-xl font-semibold text-[#243B64] tabular-nums">
              {faceTemplates.length}
            </p>
          </div>
        </div>
        <div className="bg-white rounded-xl border border-[#E2E5EA] p-4 flex items-center gap-3">
          <div className="h-10 w-10 rounded-lg bg-[#F2F3F5] text-[#30343B] flex items-center justify-center shrink-0">
            <QrCode className="h-5 w-5" />
          </div>
          <div>
            <p className="text-xs text-[#5F6672]">Token QR Aktif</p>
            <p className="font-heading text-xl font-semibold text-[#243B64] tabular-nums">
              {qrTokens.filter((q) => q.isActive).length}
            </p>
          </div>
        </div>
      </div>

      {/* Table */}
      <div className="bg-white rounded-xl border border-[#E2E5EA] overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-[#F2F3F5] text-[11px] font-medium text-[#5F6672]">
                <th className="py-3 px-4">Siswa</th>
                <th className="py-3 px-4">Kelas</th>
                <th className="py-3 px-4">Persetujuan Biometrik</th>
                <th className="py-3 px-4">Template Wajah</th>
                <th className="py-3 px-4">Token QR</th>
                {canManage && <th className="py-3 px-4 text-right">Aksi</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E2E5EA]">
              {activeStudents.map((s) => {
                const consent = consents.find((c) => c.studentId === s.id);
                const consentStatus = consent?.status || s.biometricConsent || 'none';
                const tpl = faceTemplates.find((f) => f.studentId === s.id);
                const qr = qrTokens.find((q) => q.studentId === s.id && q.isActive);
                return (
                  <tr key={s.id} className="hover:bg-[#F5F0E6]/40">
                    <td className="py-3 px-4 font-medium text-[#243B64]">{s.fullName}</td>
                    <td className="py-3 px-4">{s.className}</td>
                    <td className="py-3 px-4">
                      <StatusText
                        status={
                          consentStatus === 'granted'
                            ? 'Granted'
                            : consentStatus === 'revoked'
                            ? 'Revoked'
                            : consentStatus === 'pending'
                            ? 'Pending'
                            : 'Belum Ada'
                        }
                      />
                    </td>
                    <td className="py-3 px-4 text-[#5F6672]">
                      {tpl ? `Terdaftar (${tpl.descriptor.length}d)` : 'Belum terdaftar'}
                    </td>
                    <td className="py-3 px-4 font-mono text-[11px] text-[#5F6672]">
                      {qr ? `${qr.token.slice(0, 14)}…` : '-'}
                    </td>
                    {canManage && (
                      <td className="py-3 px-4 text-right whitespace-nowrap space-x-2">
                        {consentStatus !== 'granted' ? (
                          <button
                            type="button"
                            onClick={() => onUpdateConsent(s, 'granted')}
                            className="px-2.5 py-1.5 rounded-md border border-[#243B64] text-[#243B64] text-[11px] font-medium hover:bg-[#E9EEF5] cursor-pointer"
                          >
                            Setujui Izin
                          </button>
                        ) : (
                          <>
                            <button
                              type="button"
                              onClick={() => openEnroll(s)}
                              className="px-2.5 py-1.5 rounded-md bg-[#243B64] text-white text-[11px] font-medium hover:bg-[#1B2D4D] cursor-pointer"
                            >
                              {tpl ? 'Perbarui Wajah' : 'Daftarkan Wajah'}
                            </button>
                            <button
                              type="button"
                              onClick={() => onUpdateConsent(s, 'revoked')}
                              className="px-2.5 py-1.5 rounded-md border border-[#9E3A3A]/50 text-[#9E3A3A] text-[11px] font-medium hover:bg-[#F8ECEC] cursor-pointer"
                            >
                              Cabut
                            </button>
                          </>
                        )}
                        {tpl && (
                          <button
                            type="button"
                            onClick={() => onDeleteFaceTemplate(s)}
                            className="inline-flex items-center p-1.5 rounded-md border border-[#E2E5EA] text-[#9E3A3A] hover:bg-[#F8ECEC] cursor-pointer"
                            title="Hapus template biometrik"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </td>
                    )}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      <canvas ref={canvasRef} className="hidden" />

      {/* Face Enrollment Modal */}
      {enrollingStudent && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#243B64]/60 backdrop-blur-xs p-4"
          onClick={() => {
            stopCam();
            setEnrollingStudent(null);
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md max-h-[92vh] overflow-y-auto bg-white rounded-xl border border-[#E2E5EA] animate-fade-in"
          >
            <div className="flex items-center justify-between px-5 py-4 border-b border-[#E2E5EA]">
              <div>
                <h3 className="text-base font-semibold text-[#243B64]">Pendaftaran Template Wajah</h3>
                <p className="text-xs text-[#5F6672]">{enrollingStudent.fullName}</p>
              </div>
              <button
                type="button"
                onClick={() => {
                  stopCam();
                  setEnrollingStudent(null);
                }}
                className="p-1.5 rounded-lg hover:bg-[#F2F3F5] cursor-pointer"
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
                <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
                  <div className="h-44 w-36 rounded-[48%] border-2 border-[#C6A66B]" />
                </div>
                {!camReady && !camError && (
                  <div className="absolute inset-0 flex flex-col items-center justify-center text-white/85 text-xs gap-2">
                    <Camera className="h-6 w-6 text-[#C6A66B]" />
                    <span>Mengaktifkan kamera...</span>
                  </div>
                )}
              </div>
              {camError ? (
                <p className="text-xs text-[#9E3A3A] bg-[#F8ECEC] p-3 rounded-lg">{camError}</p>
              ) : (
                <div className="flex items-center justify-between gap-3 text-xs min-h-[36px]">
                  <span className="text-[#30343B] leading-snug">{captureMsg}</span>
                  <span className="font-mono text-[#243B64] tabular-nums shrink-0">{quality}%</span>
                </div>
              )}
              <button
                type="button"
                disabled={!!camError || saving}
                onClick={handleCaptureSample}
                className="w-full inline-flex items-center justify-center gap-2 py-2.5 rounded-lg bg-[#243B64] text-white text-xs font-medium hover:bg-[#1B2D4D] disabled:opacity-40 cursor-pointer"
              >
                <Camera className="h-4 w-4" />
                <span>{saving ? 'Menyimpan Template...' : `Ambil Sampel Wajah (${capturedCount}/3)`}</span>
              </button>
              <p className="text-[11px] text-[#5F6672] text-center">
                Hanya vektor numerik 128-dimensi yang disimpan; foto mentah langsung dibuang.
              </p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
