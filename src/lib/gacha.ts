import { GAMES } from '@/lib/games';
import { DAY_MS } from '@/lib/time';
import { GachaPlan, GameEvent } from '@/types/event';

export interface GachaProjection {
  daysRemaining: number;
  currentTotalPulls: number;
  dailyIncomeCurrency: number;
  monthlyPassCurrency: number;
  endgameIncomeCurrency: number;
  estimatedEventCurrency: number;
  projectedAdditionalPulls: number;
  projectedTotalPulls: number;
  effectivePityPulls: number;
  recommendedHardPityPulls: number;
  progressPercent: number;
  pullsDelta: number;
}

/**
 * Menghitung proyeksi tabungan gacha dari waktu sekarang hingga targetDate.
 * Event aktif/mendatang (belum selesai) di game yang sama memberi estimasi bonus
 * ~420 currency untuk Genshin/HSR/Silver Palace atau ~1000 Oroberyl untuk Endfield.
 */
export function calculateGachaProjection(
  plan: GachaPlan,
  nowMs: number,
  activeEventsForGame: GameEvent[] = []
): GachaProjection {
  const game = GAMES[plan.gameId];
  const pullCost = Math.max(1, game.pullCost);
  const daysRemaining = Math.max(
    0,
    Math.ceil((plan.targetDate - nowMs) / DAY_MS)
  );

  const currentCurrencyPulls = Math.floor(
    Math.max(0, plan.currentCurrency) / pullCost
  );
  const currentTotalPulls = Math.max(0, plan.currentPulls) + currentCurrencyPulls;

  const dailyIncomeCurrency = daysRemaining * game.dailyIncome;
  const monthlyPassCurrency = plan.monthlyPass
    ? daysRemaining * game.monthlyPassDailyIncome
    : 0;
  const endgameIncomeCurrency = Math.floor(
    (daysRemaining / 30) * game.endgameMonthlyIncome
  );

  const qualifyingEvents = activeEventsForGame.filter(
    (ev) =>
      ev.gameId === plan.gameId &&
      !ev.completed &&
      ev.category === 'event' &&
      ev.endTime > nowMs &&
      ev.startTime <= plan.targetDate
  );
  const perEventBonus = plan.gameId === 'endfield' ? 1000 : 420;
  const estimatedEventCurrency = qualifyingEvents.length * perEventBonus;

  const totalAdditionalCurrency =
    dailyIncomeCurrency +
    monthlyPassCurrency +
    endgameIncomeCurrency +
    estimatedEventCurrency;
  const projectedAdditionalPulls = Math.floor(
    totalAdditionalCurrency / pullCost
  );

  const projectedTotalPulls = currentTotalPulls + projectedAdditionalPulls;
  const effectivePityPulls = projectedTotalPulls + Math.max(0, plan.pityCount);
  const recommendedHardPityPulls = plan.guaranteed ? 90 : 160;
  const safeTarget = Math.max(1, plan.targetPulls);
  const progressPercent = Math.min(
    100,
    Math.round((effectivePityPulls / safeTarget) * 100)
  );
  const pullsDelta = effectivePityPulls - safeTarget;

  return {
    daysRemaining,
    currentTotalPulls,
    dailyIncomeCurrency,
    monthlyPassCurrency,
    endgameIncomeCurrency,
    estimatedEventCurrency,
    projectedAdditionalPulls,
    projectedTotalPulls,
    effectivePityPulls,
    recommendedHardPityPulls,
    progressPercent,
    pullsDelta,
  };
}
