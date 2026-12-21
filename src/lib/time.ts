import type { AttendanceSchedule, AttendanceStatus, CheckoutStatus } from '../types';

export const JAKARTA_TZ = 'Asia/Jakarta';

export function getJakartaDate(date: Date = new Date()): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: JAKARTA_TZ,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(date);
  const y = parts.find((p) => p.type === 'year')?.value ?? '2027';
  const m = parts.find((p) => p.type === 'month')?.value ?? '01';
  const d = parts.find((p) => p.type === 'day')?.value ?? '01';
  return `${y}-${m}-${d}`;
}

export function getJakartaTimeHHMM(date: Date = new Date()): string {
  return new Intl.DateTimeFormat('en-GB', {
    timeZone: JAKARTA_TZ,
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(date);
}

export function getJakartaTimeFull(date: Date = new Date()): string {
  return new Intl.DateTimeFormat('en-GB', {
    timeZone: JAKARTA_TZ,
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  }).format(date);
}

export function formatIndonesianDateLong(date: Date = new Date()): string {
  return new Intl.DateTimeFormat('id-ID', {
    timeZone: JAKARTA_TZ,
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(date);
}

export function formatShortDateTime(iso: string): string {
  try {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return iso;
    return new Intl.DateTimeFormat('id-ID', {
      timeZone: JAKARTA_TZ,
      day: '2-digit',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
    }).format(d);
  } catch {
    return iso;
  }
}

export function hhmmToMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(':').map((n) => parseInt(n, 10) || 0);
  return h * 60 + m;
}

export function evaluateCheckInStatus(
  timeHHMM: string,
  schedule: AttendanceSchedule
): { status: AttendanceStatus; lateMinutes: number } {
  const current = hhmmToMinutes(timeHHMM);
  const onTimeEnd = hhmmToMinutes(schedule.checkInOnTimeEnd);
  if (current <= onTimeEnd) {
    return { status: 'Hadir', lateMinutes: 0 };
  }
  return { status: 'Terlambat', lateMinutes: Math.max(1, current - onTimeEnd) };
}

export function evaluateCheckOutStatus(
  timeHHMM: string,
  schedule: AttendanceSchedule
): CheckoutStatus {
  const current = hhmmToMinutes(timeHHMM);
  const start = hhmmToMinutes(schedule.checkOutStart);
  return current < start ? 'Pulang Lebih Awal' : 'Sudah Pulang';
}

export function computeSkewMinutes(deviceIso: string, serverDate: Date = new Date()): number {
  const devMs = new Date(deviceIso).getTime();
  if (Number.isNaN(devMs)) return 999;
  return Math.round(Math.abs(serverDate.getTime() - devMs) / 60000);
}
