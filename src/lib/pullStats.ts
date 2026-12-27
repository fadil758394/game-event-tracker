import { PullHistoryEntry } from '@/types/event';

export interface PullHistoryStats {
  totalFiveStars: number;
  totalPullsSpent: number;
  averagePity: number;
  fiftyFiftyWins: number;
  fiftyFiftyLosses: number;
  fiftyFiftyWinRate: number | null;
  earliestPity: number | null;
}

export function calculatePullStats(
  entries: PullHistoryEntry[]
): PullHistoryStats {
  if (entries.length === 0) {
    return {
      totalFiveStars: 0,
      totalPullsSpent: 0,
      averagePity: 0,
      fiftyFiftyWins: 0,
      fiftyFiftyLosses: 0,
      fiftyFiftyWinRate: null,
      earliestPity: null,
    };
  }

  let totalPullsSpent = 0;
  let fiftyFiftyWins = 0;
  let fiftyFiftyLosses = 0;
  let earliestPity = Infinity;

  for (const e of entries) {
    const p = Math.max(1, e.pity);
    totalPullsSpent += p;
    if (p < earliestPity) earliestPity = p;
    if (e.result === 'won') fiftyFiftyWins += 1;
    if (e.result === 'lost') fiftyFiftyLosses += 1;
  }

  const decided = fiftyFiftyWins + fiftyFiftyLosses;
  const fiftyFiftyWinRate =
    decided > 0 ? Math.round((fiftyFiftyWins / decided) * 100) : null;

  return {
    totalFiveStars: entries.length,
    totalPullsSpent,
    averagePity: Math.round((totalPullsSpent / entries.length) * 10) / 10,
    fiftyFiftyWins,
    fiftyFiftyLosses,
    fiftyFiftyWinRate,
    earliestPity: Number.isFinite(earliestPity) ? earliestPity : null,
  };
}

export interface PityDistributionBucket {
  id: 'early' | 'mid' | 'soft' | 'hard';
  label: string;
  rangeLabel: string;
  count: number;
  percent: number;
  barClass: string;
}

export interface PityDistributionSummary {
  buckets: PityDistributionBucket[];
  characterAvgPity: number | null;
  weaponAvgPity: number | null;
  standardAvgPity: number | null;
}

export interface BannerBreakdownStats {
  character: PullHistoryStats;
  weapon: PullHistoryStats;
  standard: PullHistoryStats;
}

export function calculateBannerBreakdown(
  entries: PullHistoryEntry[]
): BannerBreakdownStats {
  const character: PullHistoryEntry[] = [];
  const weapon: PullHistoryEntry[] = [];
  const standard: PullHistoryEntry[] = [];

  for (const e of entries) {
    if (e.bannerType === 'weapon') weapon.push(e);
    else if (e.bannerType === 'standard') standard.push(e);
    else character.push(e);
  }

  return {
    character: calculatePullStats(character),
    weapon: calculatePullStats(weapon),
    standard: calculatePullStats(standard),
  };
}

export function calculatePityDistribution(
  entries: PullHistoryEntry[]
): PityDistributionSummary {
  let early = 0;
  let mid = 0;
  let soft = 0;
  let hard = 0;

  let charSum = 0;
  let charCount = 0;
  let weapSum = 0;
  let weapCount = 0;
  let stdSum = 0;
  let stdCount = 0;

  for (const e of entries) {
    const p = Math.max(1, e.pity);
    if (p <= 30) early += 1;
    else if (p <= 60) mid += 1;
    else if (p <= 75) soft += 1;
    else hard += 1;

    if (e.bannerType === 'character') {
      charSum += p;
      charCount += 1;
    } else if (e.bannerType === 'weapon') {
      weapSum += p;
      weapCount += 1;
    } else {
      stdSum += p;
      stdCount += 1;
    }
  }

  const total = entries.length;
  const pct = (count: number) =>
    total > 0 ? Math.round((count / total) * 100) : 0;

  return {
    buckets: [
      {
        id: 'early',
        label: 'Early',
        rangeLabel: '1–30',
        count: early,
        percent: pct(early),
        barClass: 'bg-emerald-400',
      },
      {
        id: 'mid',
        label: 'Mid',
        rangeLabel: '31–60',
        count: mid,
        percent: pct(mid),
        barClass: 'bg-sky-400',
      },
      {
        id: 'soft',
        label: 'Soft Pity',
        rangeLabel: '61–75',
        count: soft,
        percent: pct(soft),
        barClass: 'bg-amber-400',
      },
      {
        id: 'hard',
        label: 'Hard Pity',
        rangeLabel: '76+',
        count: hard,
        percent: pct(hard),
        barClass: 'bg-rose-400',
      },
    ],
    characterAvgPity:
      charCount > 0 ? Math.round((charSum / charCount) * 10) / 10 : null,
    weaponAvgPity:
      weapCount > 0 ? Math.round((weapSum / weapCount) * 10) / 10 : null,
    standardAvgPity:
      stdCount > 0 ? Math.round((stdSum / stdCount) * 10) / 10 : null,
  };
}

export interface LuckRating {
  tier: 'S+' | 'S' | 'A' | 'B' | 'C';
  label: string;
  score: number;
  badgeClass: string;
  summary: string;
}

/**
 * Menghitung rating keberuntungan (Luck Index 0-100) berdasarkan rata-rata pity
 * (baseline ~62.5) dan win-rate 50/50 (baseline 50%).
 */
export function calculateLuckRating(stats: PullHistoryStats): LuckRating {
  if (stats.totalFiveStars === 0) {
    return {
      tier: 'B',
      label: 'Belum Ada Data',
      score: 50,
      badgeClass: 'border-slate-700 bg-slate-800/70 text-slate-300',
      summary: 'Tambahkan atau impor riwayat pull B5 untuk menghitung rating hoki.',
    };
  }

  // Semakin rendah averagePity dari 62.5, semakin tinggi skor pity (maks +35 / min -35)
  const pityDelta = (62.5 - stats.averagePity) * 1.35;
  const winRateDelta =
    stats.fiftyFiftyWinRate !== null
      ? (stats.fiftyFiftyWinRate - 50) * 0.45
      : 0;

  const rawScore = Math.round(
    Math.max(5, Math.min(99, 55 + pityDelta + winRateDelta))
  );

  if (rawScore >= 82) {
    return {
      tier: 'S+',
      label: 'Hoki Sultan',
      score: rawScore,
      badgeClass: 'border-amber-400/50 bg-amber-500/20 text-amber-200',
      summary: `Rata-rata pity ${stats.averagePity} jauh lebih hemat dari ekspektasi (~62.5).`,
    };
  }
  if (rawScore >= 68) {
    return {
      tier: 'S',
      label: 'Di Atas Rata-rata',
      score: rawScore,
      badgeClass: 'border-emerald-400/50 bg-emerald-500/20 text-emerald-200',
      summary: `Rata-rata pity ${stats.averagePity} cukup konsisten dapat B5 sebelum hard pity.`,
    };
  }
  if (rawScore >= 52) {
    return {
      tier: 'A',
      label: 'Cukup Hoki',
      score: rawScore,
      badgeClass: 'border-sky-400/50 bg-sky-500/20 text-sky-200',
      summary: `Performa gacha berada di kisaran normal-sehat (avg pity ${stats.averagePity}).`,
    };
  }
  if (rawScore >= 36) {
    return {
      tier: 'B',
      label: 'Rata-rata',
      score: rawScore,
      badgeClass: 'border-slate-600 bg-slate-800/80 text-slate-200',
      summary: `Sering menyentuh soft pity (avg pity ${stats.averagePity}).`,
    };
  }
  return {
    tier: 'C',
    label: 'Langganan Hard Pity',
    score: rawScore,
    badgeClass: 'border-rose-400/50 bg-rose-500/20 text-rose-200',
    summary: `Rata-rata pity ${stats.averagePity} cenderung berat—siapkan tabungan ekstra.`,
  };
}

export interface MonthlyPullBucket {
  monthKey: string;
  label: string;
  pulls: number;
  fiveStars: number;
  avgPity: number;
}

const MONTH_SHORT_ID = [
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

export function calculateMonthlyPullTimeline(
  entries: PullHistoryEntry[],
  maxMonths = 8
): MonthlyPullBucket[] {
  const byMonth = new Map<string, { pulls: number; fiveStars: number }>();

  for (const e of entries) {
    if (!Number.isFinite(e.pulledAt)) continue;
    // Geser ke WIB (UTC+7)
    const wib = new Date(e.pulledAt + 7 * 60 * 60 * 1000);
    const year = wib.getUTCFullYear();
    const month = wib.getUTCMonth();
    const key = `${year}-${String(month + 1).padStart(2, '0')}`;
    const prev = byMonth.get(key) ?? { pulls: 0, fiveStars: 0 };
    prev.pulls += Math.max(1, e.pity);
    prev.fiveStars += 1;
    byMonth.set(key, prev);
  }

  return Array.from(byMonth.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .slice(-Math.max(1, maxMonths))
    .map(([monthKey, data]) => {
      const [yStr, mStr] = monthKey.split('-');
      const mIdx = Math.max(0, Math.min(11, Number(mStr) - 1));
      return {
        monthKey,
        label: `${MONTH_SHORT_ID[mIdx]} '${yStr.slice(-2)}`,
        pulls: data.pulls,
        fiveStars: data.fiveStars,
        avgPity: Math.round((data.pulls / Math.max(1, data.fiveStars)) * 10) / 10,
      };
    });
}
