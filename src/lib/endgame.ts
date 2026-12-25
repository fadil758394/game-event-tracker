import { DAY_MS, WIB_OFFSET_MS } from '@/lib/time';
import { GameId } from '@/types/event';

const RESET_HOUR_WIB = 3; // 04:00 UTC+8 = 03:00 WIB

export interface EndgameModeDefinition {
  modeKey: string;
  gameId: GameId;
  name: string;
  unitLabel: string;
  maxStars: number;
  rewardHint: string;
  scheduleType: 'monthly_1' | 'monthly_16' | 'hsr_6week' | 'weekly_mon' | 'bi_monthly';
  /** Anchor epoch ms (WIB 03:00 Monday) for 6-week HSR cycles */
  anchorMs?: number;
}

export interface EndgameCycleInfo {
  mode: EndgameModeDefinition;
  cycleKey: string;
  startMs: number;
  endMs: number;
}

/**
 * Konversi tanggal lokal WIB (year, month 1..12, day, hour) ke UTC epoch ms.
 */
function wibDateToUtcMs(
  year: number,
  month1Based: number,
  day: number,
  hour = RESET_HOUR_WIB
): number {
  return Date.UTC(year, month1Based - 1, day, hour, 0, 0, 0) - WIB_OFFSET_MS;
}

function getWibParts(ms: number): {
  year: number;
  month: number;
  day: number;
  hour: number;
} {
  const d = new Date(ms + WIB_OFFSET_MS);
  return {
    year: d.getUTCFullYear(),
    month: d.getUTCMonth() + 1,
    day: d.getUTCDate(),
    hour: d.getUTCHours(),
  };
}

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

function getMonthlyCycle(
  nowMs: number,
  resetDay: number
): { startMs: number; endMs: number; cycleKey: string } {
  const p = getWibParts(nowMs);
  const currentMonthReset = wibDateToUtcMs(p.year, p.month, resetDay);

  let startYear = p.year;
  let startMonth = p.month;
  if (nowMs < currentMonthReset) {
    startMonth -= 1;
    if (startMonth < 1) {
      startMonth = 12;
      startYear -= 1;
    }
  }

  let endYear = startYear;
  let endMonth = startMonth + 1;
  if (endMonth > 12) {
    endMonth = 1;
    endYear += 1;
  }

  return {
    startMs: wibDateToUtcMs(startYear, startMonth, resetDay),
    endMs: wibDateToUtcMs(endYear, endMonth, resetDay),
    cycleKey: `${startYear}-${pad2(startMonth)}-${pad2(resetDay)}`,
  };
}

function getBiMonthlyCycle(
  nowMs: number
): { startMs: number; endMs: number; cycleKey: string } {
  const p = getWibParts(nowMs);
  const firstReset = wibDateToUtcMs(p.year, p.month, 1);
  const sixteenthReset = wibDateToUtcMs(p.year, p.month, 16);

  if (nowMs >= sixteenthReset) {
    let nextYear = p.year;
    let nextMonth = p.month + 1;
    if (nextMonth > 12) {
      nextMonth = 1;
      nextYear += 1;
    }
    return {
      startMs: sixteenthReset,
      endMs: wibDateToUtcMs(nextYear, nextMonth, 1),
      cycleKey: `${p.year}-${pad2(p.month)}-16`,
    };
  }

  if (nowMs >= firstReset) {
    return {
      startMs: firstReset,
      endMs: sixteenthReset,
      cycleKey: `${p.year}-${pad2(p.month)}-01`,
    };
  }

  let prevYear = p.year;
  let prevMonth = p.month - 1;
  if (prevMonth < 1) {
    prevMonth = 12;
    prevYear -= 1;
  }
  return {
    startMs: wibDateToUtcMs(prevYear, prevMonth, 16),
    endMs: firstReset,
    cycleKey: `${prevYear}-${pad2(prevMonth)}-16`,
  };
}

function getFixedPeriodCycle(
  nowMs: number,
  anchorMs: number,
  periodDays: number
): { startMs: number; endMs: number; cycleKey: string } {
  const periodMs = periodDays * DAY_MS;
  const idx = Math.floor((nowMs - anchorMs) / periodMs);
  const startMs = anchorMs + idx * periodMs;
  const endMs = startMs + periodMs;
  const p = getWibParts(startMs);
  return {
    startMs,
    endMs,
    cycleKey: `${p.year}-${pad2(p.month)}-${pad2(p.day)}`,
  };
}

// Anchors Senin 03:00 WIB untuk rotasi 6-mingguan (42 hari) HSR yang berselang 2 minggu
const HSR_MOC_ANCHOR = wibDateToUtcMs(2025, 1, 6, RESET_HOUR_WIB);
const HSR_PF_ANCHOR = wibDateToUtcMs(2025, 1, 20, RESET_HOUR_WIB);
const HSR_AS_ANCHOR = wibDateToUtcMs(2025, 2, 3, RESET_HOUR_WIB);
const WEEKLY_MON_ANCHOR = wibDateToUtcMs(2025, 1, 6, RESET_HOUR_WIB);

export const ENDGAME_MODES: EndgameModeDefinition[] = [
  {
    modeKey: 'genshin_abyss',
    gameId: 'genshin',
    name: 'Spiral Abyss',
    unitLabel: 'Bintang',
    maxStars: 36,
    rewardHint: '800 Primogem • Reset tiap tgl 16',
    scheduleType: 'monthly_16',
  },
  {
    modeKey: 'genshin_theater',
    gameId: 'genshin',
    name: 'Imaginarium Theater',
    unitLabel: 'Act',
    maxStars: 10,
    rewardHint: '800 Primogem • Reset tiap tgl 1',
    scheduleType: 'monthly_1',
  },
  {
    modeKey: 'hsr_moc',
    gameId: 'hsr',
    name: 'Memory of Chaos',
    unitLabel: 'Bintang',
    maxStars: 36,
    rewardHint: '800 Stellar Jade • Siklus 6 minggu',
    scheduleType: 'hsr_6week',
    anchorMs: HSR_MOC_ANCHOR,
  },
  {
    modeKey: 'hsr_pf',
    gameId: 'hsr',
    name: 'Pure Fiction',
    unitLabel: 'Bintang',
    maxStars: 12,
    rewardHint: '800 Stellar Jade • Siklus 6 minggu',
    scheduleType: 'hsr_6week',
    anchorMs: HSR_PF_ANCHOR,
  },
  {
    modeKey: 'hsr_as',
    gameId: 'hsr',
    name: 'Apocalyptic Shadow',
    unitLabel: 'Bintang',
    maxStars: 12,
    rewardHint: '800 Stellar Jade • Siklus 6 minggu',
    scheduleType: 'hsr_6week',
    anchorMs: HSR_AS_ANCHOR,
  },
  {
    modeKey: 'endfield_ops',
    gameId: 'endfield',
    name: 'Endgame Tactical Ops',
    unitLabel: 'Stage',
    maxStars: 6,
    rewardHint: 'Oroberyl & Material • Reset Senin',
    scheduleType: 'weekly_mon',
  },
  {
    modeKey: 'silver_palace_trial',
    gameId: 'silver_palace',
    name: 'Endgame Trial',
    unitLabel: 'Bintang',
    maxStars: 12,
    rewardHint: 'Silver Gem • Reset tgl 1 & 16',
    scheduleType: 'bi_monthly',
  },
];

export function getEndgameCycleInfo(
  mode: EndgameModeDefinition,
  nowMs: number
): EndgameCycleInfo {
  let cycle: { startMs: number; endMs: number; cycleKey: string };

  switch (mode.scheduleType) {
    case 'monthly_1':
      cycle = getMonthlyCycle(nowMs, 1);
      break;
    case 'monthly_16':
      cycle = getMonthlyCycle(nowMs, 16);
      break;
    case 'hsr_6week':
      cycle = getFixedPeriodCycle(nowMs, mode.anchorMs ?? HSR_MOC_ANCHOR, 42);
      break;
    case 'weekly_mon':
      cycle = getFixedPeriodCycle(nowMs, WEEKLY_MON_ANCHOR, 7);
      break;
    case 'bi_monthly':
      cycle = getBiMonthlyCycle(nowMs);
      break;
  }

  return {
    mode,
    ...cycle,
  };
}
