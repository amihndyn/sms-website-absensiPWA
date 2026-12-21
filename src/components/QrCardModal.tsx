import React, { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { Download, Printer, X } from 'lucide-react';
import type { QrCodeToken, Student } from '../types';

const CARD_BG = '/src/assets/images/student_card_pattern_1797862057267.jpg';
const CREST_IMG = '/src/assets/images/school_crest_logo_1797862054562.jpg';

interface Props {
  student: Student;
  qrToken: QrCodeToken | null;
  onClose: () => void;
  onIssueNewToken?: () => Promise<void>;
}

export const QrCardModal: React.FC<Props> = ({ student, qrToken, onClose, onIssueNewToken }) => {
  const [dataUrl, setDataUrl] = useState<string>('');
  const [issuing, setIssuing] = useState(false);

  useEffect(() => {
    let active = true;
    if (qrToken?.token) {
      QRCode.toDataURL(qrToken.token, {
        width: 320,
        margin: 2,
        color: {
          dark: '#243B64',
          light: '#FFFFFF',
        },
        errorCorrectionLevel: 'H',
      })
        .then((url) => {
          if (active) setDataUrl(url);
        })
        .catch(() => {
          if (active) setDataUrl('');
        });
    } else {
      setDataUrl('');
    }
    return () => {
      active = false;
    };
  }, [qrToken?.token]);

  const handleDownload = () => {
    if (!dataUrl) return;
    const a = document.createElement('a');
    a.href = dataUrl;
    a.download = `qr-${student.nis}-${student.fullName.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.png`;
    a.click();
  };

  const handleIssue = async () => {
    if (!onIssueNewToken) return;
    setIssuing(true);
    try {
      await onIssueNewToken();
    } finally {
      setIssuing(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#243B64]/55 backdrop-blur-xs p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md rounded-xl bg-white border border-[#E2E5EA] overflow-hidden animate-fade-in"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-5 py-4 border-b border-[#E2E5EA]">
          <h3 className="text-base font-semibold text-[#243B64]">Kartu Siswa Digital</h3>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-lg text-[#5F6672] hover:bg-[#F2F3F5] cursor-pointer"
            aria-label="Tutup kartu"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="p-5">
          {/* Card preview */}
          <div className="relative rounded-xl overflow-hidden border border-[#C6A66B]/60 bg-[#243B64] text-white p-5">
            <img
              src={CARD_BG}
              alt="Latar geometris kartu siswa"
              referrerPolicy="no-referrer"
              className="absolute inset-0 h-full w-full object-cover opacity-35"
            />
            <div className="relative z-10 flex items-center gap-3 pb-4 border-b border-[#C6A66B]/40">
              <img
                src={CREST_IMG}
                alt="Logo SD Islam Al Ikhlas"
                referrerPolicy="no-referrer"
                className="h-11 w-11 rounded-lg object-cover bg-[#F5F0E6] shrink-0"
              />
              <div>
                <p className="font-heading text-sm font-semibold tracking-wide text-white">
                  SD ISLAM AL IKHLAS
                </p>
                <p className="text-[11px] text-[#F5F0E6]/85">
                  Kartu Absensi Digital · TA 2027/2028
                </p>
              </div>
            </div>

            <div className="relative z-10 mt-5 flex flex-col sm:flex-row items-center gap-5">
              <div className="bg-white p-2.5 rounded-lg shrink-0">
                {dataUrl ? (
                  <img src={dataUrl} alt={`QR token untuk ${student.fullName}`} className="h-32 w-32" />
                ) : (
                  <div className="h-32 w-32 flex items-center justify-center text-center text-xs text-[#5F6672] bg-[#F2F3F5] rounded">
                    Token belum diterbitkan
                  </div>
                )}
              </div>
              <div className="text-center sm:text-left min-w-0">
                <p className="font-heading text-base font-semibold text-white truncate">
                  {student.fullName}
                </p>
                <p className="text-xs text-[#F5F0E6]/85 mt-1 tabular-nums">
                  Kelas {student.className} · NIS {student.nis}
                </p>
                <p className="text-[11px] text-[#C6A66B] font-mono mt-3 break-all">
                  {qrToken?.token || 'Token tidak tersedia'}
                </p>
                <p className="text-[10px] text-[#F5F0E6]/70 mt-1">
                  QR hanya memuat token terverifikasi, tanpa NIS atau data pribadi.
                </p>
              </div>
            </div>
          </div>

          <div className="mt-4 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={handleDownload}
              disabled={!dataUrl}
              className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-[#243B64] text-white text-xs font-medium hover:bg-[#1B2D4D] disabled:opacity-40 cursor-pointer whitespace-nowrap"
            >
              <Download className="h-3.5 w-3.5" />
              <span>Unduh PNG</span>
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg border border-[#E2E5EA] text-[#30343B] text-xs font-medium hover:bg-[#F2F3F5] cursor-pointer whitespace-nowrap"
            >
              <Printer className="h-3.5 w-3.5" />
              <span>Cetak</span>
            </button>
            {onIssueNewToken && (
              <button
                type="button"
                onClick={handleIssue}
                disabled={issuing}
                className="w-full py-2 rounded-lg border border-[#C6A66B] text-[#243B64] text-xs font-medium hover:bg-[#F7F1E4] disabled:opacity-50 cursor-pointer"
              >
                {issuing ? 'Menerbitkan ulang...' : 'Terbitkan Token QR Baru'}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
