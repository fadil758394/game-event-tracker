export const WIB_OFFSET_MS = 7 * 60 * 60 * 1000;
export const DAY_MS = 24 * 60 * 60 * 1000;
export const PRIORITY_WINDOW_MS = 3 * DAY_MS;

const MONTHS_ID = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'Mei',
  'Jun',
  'Jul',
  'Agu',
  'Sep',
  'Okt',
  'Nov',
  'Des',
];

const DAYS_ID = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'];

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

/**
 * Format timestamp UTC ms ke tampilan WIB (UTC+7) secara manual agar 100% konsisten
 * di semua engine JS Android (Hermes) tanpa bergantung pada ICU timezone database.
 */
export function formatWibDateTime(ms: number): string {
  const d = new Date(ms + WIB_OFFSET_MS);
  const dd = pad2(d.getUTCDate());
  const mon = MONTHS_ID[d.getUTCMonth()];
  const yyyy = d.getUTCFullYear();
  const hh = pad2(d.getUTCHours());
  const mm = pad2(d.getUTCMinutes());
  return `${dd} ${mon} ${yyyy}, ${hh}:${mm} WIB`;
}

export function formatWibShortDate(ms: number): string {
  const d = new Date(ms + WIB_OFFSET_MS);
  return `${d.getUTCDate()} ${MONTHS_ID[d.getUTCMonth()]}`;
}

export function formatWibClock(ms: number): string {
  const d = new Date(ms + WIB_OFFSET_MS);
  const day = DAYS_ID[d.getUTCDay()];
  const dd = d.getUTCDate();
  const mon = MONTHS_ID[d.getUTCMonth()];
  const hh = pad2(d.getUTCHours());
  const mm = pad2(d.getUTCMinutes());
  const ss = pad2(d.getUTCSeconds());
  return `${day}, ${dd} ${mon} • ${hh}:${mm}:${ss} WIB`;
}

export interface CountdownParts {
  days: number;
  hours: number;
  minutes: number;
  seconds: number;
  label: string;
  urgency: 'critical' | 'warning' | 'normal' | 'ended';
}

export function getCountdown(endTimeMs: number, nowMs: number): CountdownParts {
  const diff = endTimeMs - nowMs;
  if (diff <= 0) {
    return {
      days: 0,
      hours: 0,
      minutes: 0,
      seconds: 0,
      label: 'Berakhir',
      urgency: 'ended',
    };
  }

  const totalSeconds = Math.floor(diff / 1000);
  const days = Math.floor(totalSeconds / 86400);
  const hours = Math.floor((totalSeconds % 86400) / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;

  const label =
    days > 0
      ? `${days}h ${pad2(hours)}j ${pad2(minutes)}m ${pad2(seconds)}d`
      : `${pad2(hours)}j ${pad2(minutes)}m ${pad2(seconds)}d`;

  const urgency =
    diff < DAY_MS ? 'critical' : diff < PRIORITY_WINDOW_MS ? 'warning' : 'normal';

  return { days, hours, minutes, seconds, label, urgency };
}
