import React from 'react';

interface StatusProps {
  status: string;
}

/**
 * Clean unboxed typographic status text adhering to strict Navy/Gold/Slate/Crimson palette (NO GREEN, NO PILLS).
 */
export const StatusText: React.FC<StatusProps> = ({ status }) => {
  const s = status.toLowerCase();
  let colorClass = 'text-[#5F6672]';
  let prefix = '';

  if (
    s === 'hadir' ||
    s === 'sudah pulang' ||
    s === 'synced' ||
    s === 'disetujui' ||
    s === 'granted' ||
    s === 'aktif' ||
    s === 'online'
  ) {
    colorClass = 'text-[#243B64] font-semibold';
    prefix = '';
  } else if (
    s === 'terlambat' ||
    s === 'pending' ||
    s === 'syncing' ||
    s === 'menunggu persetujuan' ||
    s === 'belum absen pulang' ||
    s === 'offline'
  ) {
    colorClass = 'text-[#937238] font-semibold';
  } else if (s === 'izin' || s === 'sakit') {
    colorClass = 'text-[#4A628A] font-medium';
  } else if (
    s === 'alpa' ||
    s === 'failed' ||
    s === 'ditolak' ||
    s === 'needs review' ||
    s === 'revoked'
  ) {
    colorClass = 'text-[#9E3A3A] font-semibold';
  }

  return (
    <span className={`text-xs whitespace-nowrap ${colorClass}`}>
      {prefix}
      {status}
    </span>
  );
};

export function methodLabel(method?: string): string {
  switch (method) {
    case 'face':
      return 'Wajah';
    case 'qr':
      return 'QR Code';
    case 'manual':
      return 'Petugas';
    case 'izin':
      return 'Izin';
    case 'sakit':
      return 'Sakit';
    default:
      return '-';
  }
}
