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

export interface MultiBannerStep {
  planId: string;
  targetName: string;
  targetDate: number;
  daysFromPrevious: number;
  startingPulls: number;
  intervalIncomePulls: number;
  availableBeforePull: number;
  targetPulls: number;
  surplusOrDeficit: number;
  carryoverAfterPull: number;
  status: 'safe' | 'tight' | 'deficit';
}

export interface MultiBannerRoadmap {
  gameId: GachaPlan['gameId'];
  initialEffectivePulls: number;
  totalTargetPulls: number;
  totalProjectedIncomePulls: number;
  finalBalancePulls: number;
  steps: MultiBannerStep[];
}

/**
 * Mensimulasikan roadmap tarik multi-banner berurutan untuk satu game.
 * Sisa pull (carryover) setelah banner N otomatis diteruskan ke banner N+1,
 * ditambah pemasukan harian, monthly pass, endgame, dan event di jeda waktu antar banner.
 */
export function calculateMultiBannerRoadmap(
  plans: GachaPlan[],
  gameId: GachaPlan['gameId'],
  nowMs: number,
  activeEventsForGame: GameEvent[] = []
): MultiBannerRoadmap | null {
  const ordered = plans
    .filter((p) => p.gameId === gameId)
    .sort((a, b) => a.targetDate - b.targetDate);

  if (ordered.length === 0) return null;

  const game = GAMES[gameId];
  const pullCost = Math.max(1, game.pullCost);
  const first = ordered[0];
  const initialCurrencyPulls = Math.floor(
    Math.max(0, first.currentCurrency) / pullCost
  );
  const initialEffectivePulls =
    Math.max(0, first.currentPulls) +
    initialCurrencyPulls +
    Math.max(0, first.pityCount);

  let carryover = initialEffectivePulls;
  let prevTimestamp = nowMs;
  let totalTargetPulls = 0;
  let totalProjectedIncomePulls = 0;
  const perEventBonus = gameId === 'endfield' ? 1000 : 420;

  const steps: MultiBannerStep[] = ordered.map((plan) => {
    const windowStart = prevTimestamp;
    const windowEnd = Math.max(windowStart, plan.targetDate);
    const daysFromPrevious = Math.max(
      0,
      Math.ceil((windowEnd - windowStart) / DAY_MS)
    );

    const dailyCurrency = daysFromPrevious * game.dailyIncome;
    const passCurrency = plan.monthlyPass
      ? daysFromPrevious * game.monthlyPassDailyIncome
      : 0;
    const endgameCurrency = Math.floor(
      (daysFromPrevious / 30) * game.endgameMonthlyIncome
    );

    const windowEvents = activeEventsForGame.filter(
      (ev) =>
        ev.gameId === gameId &&
        !ev.completed &&
        ev.category === 'event' &&
        ev.endTime > windowStart &&
        ev.startTime <= windowEnd
    );
    const eventCurrency = windowEvents.length * perEventBonus;

    const intervalIncomePulls = Math.floor(
      (dailyCurrency + passCurrency + endgameCurrency + eventCurrency) / pullCost
    );

    const startingPulls = carryover;
    const availableBeforePull = startingPulls + intervalIncomePulls;
    const targetPulls = Math.max(1, plan.targetPulls);
    const surplusOrDeficit = availableBeforePull - targetPulls;
    const carryoverAfterPull = Math.max(0, surplusOrDeficit);

    const status: MultiBannerStep['status'] =
      surplusOrDeficit >= 0
        ? 'safe'
        : surplusOrDeficit >= -25
          ? 'tight'
          : 'deficit';

    totalTargetPulls += targetPulls;
    totalProjectedIncomePulls += intervalIncomePulls;
    carryover = carryoverAfterPull;
    prevTimestamp = windowEnd;

    return {
      planId: plan.id,
      targetName: plan.targetName,
      targetDate: plan.targetDate,
      daysFromPrevious,
      startingPulls,
      intervalIncomePulls,
      availableBeforePull,
      targetPulls,
      surplusOrDeficit,
      carryoverAfterPull,
      status,
    };
  });

  const finalBalancePulls =
    initialEffectivePulls + totalProjectedIncomePulls - totalTargetPulls;

  return {
    gameId,
    initialEffectivePulls,
    totalTargetPulls,
    totalProjectedIncomePulls,
    finalBalancePulls,
    steps,
  };
}
