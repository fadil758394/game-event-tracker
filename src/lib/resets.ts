import { DAY_MS, WIB_OFFSET_MS } from '@/lib/time';
import { ResetTaskDefinition } from '@/types/event';

/**
 * Server Asia (UTC+8) melakukan daily & weekly reset pada 04:00 UTC+8 = 03:00 WIB (20:00 UTC hari sebelumnya).
 */
const RESET_HOUR_WIB = 3;
const RESET_HOUR_MS = RESET_HOUR_WIB * 60 * 60 * 1000;
const WEEK_MS = 7 * DAY_MS;

export interface ResetWindowInfo {
  lastResetMs: number;
  nextResetMs: number;
}

/**
 * Mengembalikan boundary reset harian terakhir & berikutnya (03:00 WIB).
 */
export function getDailyResetWindow(nowMs: number): ResetWindowInfo {
  const wibMs = nowMs + WIB_OFFSET_MS;
  const shiftedDayStart = Math.floor((wibMs - RESET_HOUR_MS) / DAY_MS) * DAY_MS;
  const lastResetMs = shiftedDayStart + RESET_HOUR_MS - WIB_OFFSET_MS;
  return {
    lastResetMs,
    nextResetMs: lastResetMs + DAY_MS,
  };
}

/**
 * Mengembalikan boundary reset mingguan terakhir & berikutnya (Senin 03:00 WIB).
 * Catatan: 1 Jan 1970 (epoch 0) adalah hari Kamis (offset 3 hari setelah Senin).
 */
export function getWeeklyResetWindow(nowMs: number): ResetWindowInfo {
  const wibMs = nowMs + WIB_OFFSET_MS;
  // Geser ke Senin 03:00 WIB: epoch 0 = Kamis 00:00 -> Senin sebelumnya = -3 hari
  const MONDAY_EPOCH_OFFSET_MS = 3 * DAY_MS;
  const shifted = wibMs - RESET_HOUR_MS + MONDAY_EPOCH_OFFSET_MS;
  const weekIndex = Math.floor(shifted / WEEK_MS);
  const lastResetWib =
    weekIndex * WEEK_MS - MONDAY_EPOCH_OFFSET_MS + RESET_HOUR_MS;
  const lastResetMs = lastResetWib - WIB_OFFSET_MS;
  return {
    lastResetMs,
    nextResetMs: lastResetMs + WEEK_MS,
  };
}

export const RESET_TASKS: ResetTaskDefinition[] = [
  // Daily (03:00 WIB)
  {
    id: 'genshin_daily',
    gameId: 'genshin',
    cadence: 'daily',
    label: 'Daily Commissions & Resin',
    hint: '4x Encounter Points / Komisi + habiskan Original Resin',
  },
  {
    id: 'hsr_daily',
    gameId: 'hsr',
    cadence: 'daily',
    label: 'Daily Training & Trailblaze Power',
    hint: '500 poin Daily Training + Assignment + habiskan Power',
  },
  {
    id: 'endfield_daily',
    gameId: 'endfield',
    cadence: 'daily',
    label: 'Daily Missions & Sanity',
    hint: 'Misi harian + produksi AIC Factory + habiskan Sanity',
  },
  {
    id: 'silver_palace_daily',
    gameId: 'silver_palace',
    cadence: 'daily',
    label: 'Daily Check-in & Stamina',
    hint: 'Misi harian + klaim check-in',
  },

  // Weekly (Senin 03:00 WIB)
  {
    id: 'genshin_weekly',
    gameId: 'genshin',
    cadence: 'weekly',
    label: 'Weekly Boss & Reputation',
    hint: '3x Weekly Boss (diskon Resin) + Parametric Transformer',
  },
  {
    id: 'hsr_weekly',
    gameId: 'hsr',
    cadence: 'weekly',
    label: 'Divergent Universe & Echo of War',
    hint: 'Skor mingguan SU/DU + 3x Echo of War',
  },
  {
    id: 'endfield_weekly',
    gameId: 'endfield',
    cadence: 'weekly',
    label: 'Weekly Operations & Boss',
    hint: 'Target operasi mingguan & material upgrade',
  },
  {
    id: 'silver_palace_weekly',
    gameId: 'silver_palace',
    cadence: 'weekly',
    label: 'Weekly Challenge & Shop',
    hint: 'Reset tantangan mingguan & tukar item toko',
  },
];
