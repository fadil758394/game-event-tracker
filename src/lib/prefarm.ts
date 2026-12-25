import { WIB_OFFSET_MS } from '@/lib/time';
import { GameId, PrefarmItem } from '@/types/event';

/**
 * Mengembalikan hari dalam minggu menurut zona WIB (0 = Minggu, 1 = Senin, ..., 6 = Sabtu).
 * Catatan: Reset domain mengikuti 03:00 WIB (04:00 server Asia), jadi jam 00:00–02:59 WIB
 * masih terhitung jadwal domain hari sebelumnya.
 */
export function getWibDomainWeekday(nowMs: number): number {
  const RESET_SHIFT_MS = 3 * 60 * 60 * 1000;
  const d = new Date(nowMs + WIB_OFFSET_MS - RESET_SHIFT_MS);
  return d.getUTCDay();
}

export const DOMAIN_SCHEDULE_PRESETS: Array<{
  id: string;
  label: string;
  days: number[];
}> = [
  { id: 'every_day', label: 'Setiap Hari', days: [] },
  { id: 'mon_thu', label: 'Senin / Kamis (+ Minggu)', days: [1, 4] },
  { id: 'tue_fri', label: 'Selasa / Jumat (+ Minggu)', days: [2, 5] },
  { id: 'wed_sat', label: 'Rabu / Sabtu (+ Minggu)', days: [3, 6] },
];

const WEEKDAY_SHORT: Record<number, string> = {
  0: 'Min',
  1: 'Sen',
  2: 'Sel',
  3: 'Rab',
  4: 'Kam',
  5: 'Jum',
  6: 'Sab',
};

export function formatDomainDaysLabel(domainDays: number[]): string {
  if (!domainDays || domainDays.length === 0) return 'Buka setiap hari';
  const sorted = [...domainDays].sort((a, b) => a - b);
  return `${sorted.map((d) => WEEKDAY_SHORT[d] ?? '').filter(Boolean).join(' / ')} & Min`;
}

/**
 * Mengecek apakah domain/talent material untuk karakter ini buka hari ini (WIB).
 * Jika `domainDays` kosong -> selalu buka. Hari Minggu (0) selalu buka semua domain.
 */
export function isDomainOpenToday(domainDays: number[], nowMs: number): boolean {
  if (!domainDays || domainDays.length === 0) return true;
  const weekday = getWibDomainWeekday(nowMs);
  if (weekday === 0) return true;
  return domainDays.includes(weekday);
}

export function createPresetPrefarmItems(gameId: GameId): PrefarmItem[] {
  if (gameId === 'genshin') {
    return [
      { id: 'boss', label: 'World Boss Drops', current: 0, target: 46 },
      { id: 'local', label: 'Local Specialty', current: 0, target: 168 },
      { id: 'talent_gold', label: 'Talent Books (Gold)', current: 0, target: 114 },
      { id: 'weekly', label: 'Weekly Boss Drops', current: 0, target: 18 },
      { id: 'xp', label: "Hero's Wit", current: 0, target: 419 },
    ];
  }
  if (gameId === 'hsr') {
    return [
      { id: 'stagnant', label: 'Stagnant Shadow Drops', current: 0, target: 65 },
      { id: 'trace_purple', label: 'Trace Material (Purple)', current: 0, target: 139 },
      { id: 'echo', label: 'Echo of War Drops', current: 0, target: 12 },
      { id: 'xp', label: "Traveler's Guide", current: 0, target: 290 },
    ];
  }
  if (gameId === 'endfield') {
    return [
      { id: 'ascension', label: 'Ascension Material', current: 0, target: 40 },
      { id: 'skill', label: 'Skill Upgrade Modules', current: 0, target: 80 },
      { id: 'boss', label: 'Weekly Boss Material', current: 0, target: 12 },
    ];
  }
  return [
    { id: 'ascension', label: 'Ascension Material', current: 0, target: 40 },
    { id: 'skill', label: 'Skill Material', current: 0, target: 60 },
    { id: 'xp', label: 'EXP Material', current: 0, target: 200 },
  ];
}
