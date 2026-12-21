import React from 'react';
import { X } from 'lucide-react';

export interface ToastItem {
  id: string;
  title: string;
  message?: string;
  tone: 'info' | 'warning' | 'error';
}

interface Props {
  toasts: ToastItem[];
  onDismiss: (id: string) => void;
}

export const ToastStack: React.FC<Props> = ({ toasts, onDismiss }) => {
  if (toasts.length === 0) return null;

  return (
    <div className="fixed bottom-20 md:bottom-6 right-4 z-50 flex flex-col gap-2 max-w-sm w-[calc(100vw-2rem)] pointer-events-none">
      {toasts.map((t) => {
        const borderClass =
          t.tone === 'error'
            ? 'border-[#9E3A3A] bg-[#F8ECEC] text-[#9E3A3A]'
            : t.tone === 'warning'
            ? 'border-[#C6A66B] bg-[#F7F1E4] text-[#937238]'
            : 'border-[#243B64] bg-white text-[#243B64]';

        return (
          <div
            key={t.id}
            className={`pointer-events-auto rounded-lg border p-3.5 shadow-sm flex items-start justify-between gap-3 animate-fade-in ${borderClass}`}
            role="status"
          >
            <div className="min-w-0">
              <p className="text-xs font-semibold leading-snug">{t.title}</p>
              {t.message && (
                <p className="text-xs text-[#30343B]/85 mt-0.5 leading-relaxed">{t.message}</p>
              )}
            </div>
            <button
              type="button"
              onClick={() => onDismiss(t.id)}
              className="p-1 rounded hover:bg-black/5 shrink-0 cursor-pointer"
              aria-label="Tutup notifikasi"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        );
      })}
    </div>
  );
};
