import React, { useState } from 'react';
import { Download, Monitor, Smartphone, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

interface Props {
  compact?: boolean;
}

export const PWAInstallButton: React.FC<Props> = ({ compact = false }) => {
  const { isInstallable, isInstalled, platform, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  if (isInstalled) {
    return null;
  }

  const handleClick = async () => {
    if (isInstallable) {
      await install();
    } else {
      setShowGuide(true);
    }
  };

  return (
    <>
      <button
        type="button"
        onClick={handleClick}
        className={`inline-flex items-center justify-center gap-2 rounded-lg border border-[#C6A66B] bg-[#F7F1E4] text-[#243B64] font-medium transition-colors hover:bg-[#EFE3CA] whitespace-nowrap shrink-0 cursor-pointer ${
          compact ? 'px-3 py-1.5 text-xs min-h-[36px]' : 'px-4 py-2 text-xs min-h-[40px]'
        }`}
      >
        <Download className="h-3.5 w-3.5" strokeWidth={1.8} />
        <span>Install App</span>
      </button>

      {showGuide && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#243B64]/50 backdrop-blur-xs p-4"
          onClick={() => setShowGuide(false)}
        >
          <div
            className="w-full max-w-md rounded-xl bg-white p-6 border border-[#E2E5EA] animate-fade-in"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-4 pb-4 border-b border-[#E2E5EA]">
              <div>
                <h3 className="text-base font-semibold text-[#243B64]">
                  Install Aplikasi Al Ikhlas
                </h3>
                <p className="text-xs text-[#5F6672] mt-1">
                  Akses absensi lebih cepat seperti aplikasi native di layar utama perangkat Anda.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                className="p-2 rounded-lg text-[#5F6672] hover:bg-[#F2F3F5] cursor-pointer"
                aria-label="Tutup panduan instalasi"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-4 py-4 text-sm text-[#30343B]">
              <div className={`p-3 rounded-lg border ${platform === 'android' ? 'border-[#C6A66B] bg-[#F7F1E4]' : 'border-[#E2E5EA] bg-[#F2F3F5]/60'}`}>
                <div className="flex items-center gap-2 font-medium text-[#243B64] mb-1">
                  <Smartphone className="h-4 w-4" />
                  <span>Android (Google Chrome)</span>
                </div>
                <p className="text-xs text-[#5F6672] leading-relaxed">
                  Ketuk menu tiga titik di kanan atas browser, lalu pilih <strong>Install app</strong> atau <strong>Tambahkan ke layar utama</strong>.
                </p>
              </div>

              <div className={`p-3 rounded-lg border ${platform === 'ios' ? 'border-[#C6A66B] bg-[#F7F1E4]' : 'border-[#E2E5EA] bg-[#F2F3F5]/60'}`}>
                <div className="flex items-center gap-2 font-medium text-[#243B64] mb-1">
                  <Smartphone className="h-4 w-4" />
                  <span>iPhone / iPad (Safari)</span>
                </div>
                <p className="text-xs text-[#5F6672] leading-relaxed">
                  Ketuk tombol <strong>Bagikan (Share)</strong> di toolbar Safari, gulir ke bawah, lalu pilih <strong>Add to Home Screen</strong>.
                </p>
              </div>

              <div className={`p-3 rounded-lg border ${platform === 'desktop' ? 'border-[#C6A66B] bg-[#F7F1E4]' : 'border-[#E2E5EA] bg-[#F2F3F5]/60'}`}>
                <div className="flex items-center gap-2 font-medium text-[#243B64] mb-1">
                  <Monitor className="h-4 w-4" />
                  <span>Desktop (Chrome / Edge)</span>
                </div>
                <p className="text-xs text-[#5F6672] leading-relaxed">
                  Klik ikon <strong>Install</strong> di sisi kanan address bar browser, lalu konfirmasi dengan menekan tombol <strong>Install</strong>.
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setShowGuide(false)}
              className="w-full py-2.5 rounded-lg bg-[#243B64] text-white text-sm font-medium hover:bg-[#1B2D4D] transition-colors cursor-pointer"
            >
              Mengerti
            </button>
          </div>
        </div>
      )}
    </>
  );
};
