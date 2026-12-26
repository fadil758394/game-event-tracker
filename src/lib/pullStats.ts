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


