import { GAMES } from './games';
import { DAY_MS } from './time';
import { GachaPlan, GameEvent } from '../types/event';

export interface GachaProjection {
  daysRemaining: number;
  currentTotalPulls: number;
  projectedAdditionalPulls: number;
  projectedTotalPulls: number;
  effectivePityPulls: number;
  progressPercent: number;
  pullsDelta: number;
}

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
  const currentTotalPulls =
    Math.max(0, plan.currentPulls) + currentCurrencyPulls;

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
  const safeTarget = Math.max(1, plan.targetPulls);
  const progressPercent = Math.min(
    100,
    Math.round((effectivePityPulls / safeTarget) * 100)
  );
  const pullsDelta = effectivePityPulls - safeTarget;

  return {
    daysRemaining,
    currentTotalPulls,
    projectedAdditionalPulls,
    projectedTotalPulls,
    effectivePityPulls,
    progressPercent,
    pullsDelta,
  };
}
