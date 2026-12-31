export const WIB_TIMEZONE = 'Asia/Jakarta';
export const WIB_OFFSET_MS = 7 * 60 * 60 * 1000;
export const DAY_MS = 24 * 60 * 60 * 1000;
export const PRIORITY_WINDOW_MS = 3 * DAY_MS;

const wibDateTimeFormatter = new Intl.DateTimeFormat('id-ID', {
  timeZone: WIB_TIMEZONE,
  day: '2-digit',
  month: 'short',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
  hour12: false,
});

const wibShortDateFormatter = new Intl.DateTimeFormat('id-ID', {
  timeZone: WIB_TIMEZONE,
  day: 'numeric',
  month: 'short',
});

const wibWeekdayFormatter = new Intl.DateTimeFormat('id-ID', {
  timeZone: WIB_TIMEZONE,
  weekday: 'short',
});

const wibClockFormatter = new Intl.DateTimeFormat('id-ID', {
  timeZone: WIB_TIMEZONE,
  weekday: 'long',
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
  hour12: false,
});

const wibTimeFormatter = new Intl.DateTimeFormat('id-ID', {
  timeZone: WIB_TIMEZONE,
  hour: '2-digit',
  minute: '2-digit',
  hour12: false,
});

export function formatWibDateTime(ms: number): string {
  return `${wibDateTimeFormatter.format(new Date(ms))} WIB`;
}

export function formatWibShortDate(ms: number): string {
  return wibShortDateFormatter.format(new Date(ms));
}

export function formatWibWeekday(ms: number): string {
  return wibWeekdayFormatter.format(new Date(ms));
}

export function formatWibClock(ms: number): string {
  return `${wibClockFormatter.format(new Date(ms))} WIB`;
}

export function formatWibTime(ms: number, referenceNowMs?: number): string {
  const timeStr = wibTimeFormatter.format(new Date(ms)).replace('.', ':');
  if (referenceNowMs && referenceNowMs > 0) {
    const refDay = getWibDayStartMs(referenceNowMs);
    const targetDay = getWibDayStartMs(ms);
    if (targetDay > refDay) {
      return `Besok ${timeStr} WIB`;
    }
  }
  return `${timeStr} WIB`;
}

/**
 * Mengembalikan UTC epoch ms untuk awal hari (00:00:00 WIB) dari timestamp yang diberikan.
 */
export function getWibDayStartMs(ms: number): number {
  const shifted = ms + WIB_OFFSET_MS;
  const startOfShiftedDay = Math.floor(shifted / DAY_MS) * DAY_MS;
  return startOfShiftedDay - WIB_OFFSET_MS;
}

/**
 * Mengonversi UTC epoch ms menjadi nilai untuk <input type="datetime-local"> dalam zona WIB.
 */
export function toWibDateTimeInput(ms: number): string {
  const d = new Date(ms + WIB_OFFSET_MS);
  const yyyy = d.getUTCFullYear();
  const mm = String(d.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(d.getUTCDate()).padStart(2, '0');
  const hh = String(d.getUTCHours()).padStart(2, '0');
  const min = String(d.getUTCMinutes()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}T${hh}:${min}`;
}

/**
 * Mengonversi string dari <input type="datetime-local"> (dianggap WIB) menjadi UTC epoch ms.
 */
export function fromWibDateTimeInput(value: string): number {
  if (!value) return Date.now();
  const [datePart, timePart = '00:00'] = value.split('T');
  const [y, m, d] = datePart.split('-').map(Number);
  const [hh, mm] = timePart.split(':').map(Number);
  return Date.UTC(y, m - 1, d, hh, mm, 0, 0) - WIB_OFFSET_MS;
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

  const pad = (n: number) => String(n).padStart(2, '0');
  const label =
    days > 0
      ? `${days}h ${pad(hours)}j ${pad(minutes)}m ${pad(seconds)}d`
      : `${pad(hours)}j ${pad(minutes)}m ${pad(seconds)}d`;

  const urgency =
    diff < DAY_MS ? 'critical' : diff < PRIORITY_WINDOW_MS ? 'warning' : 'normal';

  return { days, hours, minutes, seconds, label, urgency };
}

export interface EventCountdownParts extends CountdownParts {
  phase: 'upcoming' | 'ongoing' | 'ended';
}

export function getEventCountdown(
  startTimeMs: number,
  endTimeMs: number,
  nowMs: number
): EventCountdownParts {
  if (nowMs < startTimeMs) {
    const untilStart = getCountdown(startTimeMs, nowMs);
    return {
      ...untilStart,
      label: `Mulai ${untilStart.label}`,
      urgency: 'normal',
      phase: 'upcoming',
    };
  }

  const untilEnd = getCountdown(endTimeMs, nowMs);
  return {
    ...untilEnd,
    phase: untilEnd.urgency === 'ended' ? 'ended' : 'ongoing',
  };
}

