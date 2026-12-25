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
