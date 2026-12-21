import React, { useState } from 'react';
import { Download } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

interface Props {
  compact?: boolean;
  onUnavailable?: (message: string) => void;
}

export const PWAInstallButton: React.FC<Props> = ({ compact = false, onUnavailable }) => {
  const { isInstalled, platform, install } = usePWAInstall();
  const [installing, setInstalling] = useState(false);

  if (isInstalled) {
    return null;
  }

  const handleClick = async () => {
    setInstalling(true);
    try {
      const outcome = await install();
      if (outcome === 'unavailable') {
        const hint =
          platform === 'ios'
            ? 'Pada Safari iPhone/iPad, ketuk tombol Bagikan lalu pilih Add to Home Screen.'
            : 'Dialog install otomatis belum tersedia di browser ini. Buka aplikasi langsung di tab Chrome lalu pilih menu titik tiga → Install app.';
        if (onUnavailable) {
          onUnavailable(hint);
        }
      }
    } finally {
      setInstalling(false);
    }
  };

  return (
    <button
      type="button"
      disabled={installing}
      onClick={handleClick}
      className={`inline-flex items-center justify-center gap-2 rounded-lg border border-[#C6A66B] bg-[#F7F1E4] text-[#243B64] font-medium transition-colors hover:bg-[#EFE3CA] whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60 ${
        compact ? 'px-3 py-1.5 text-xs min-h-[36px]' : 'w-full px-4 py-2 text-xs min-h-[40px]'
      }`}
    >
      <Download className="h-3.5 w-3.5" strokeWidth={1.8} />
      <span>{installing ? 'Memasang...' : 'Install App'}</span>
    </button>
  );
};
