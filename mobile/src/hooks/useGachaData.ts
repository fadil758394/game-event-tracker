import { useCallback, useEffect, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { DAY_MS } from '../lib/time';
import { GachaPlan, GameId, PullRecord, PullResult } from '../types/event';

const PLANS_KEY = 'game-event-tracker-mobile-gacha-plans-v1';
const PULLS_KEY = 'game-event-tracker-mobile-pull-history-v1';

function createInitialPlans(nowMs: number = Date.now()): GachaPlan[] {
  return [
    {
      id: 'demo-plan-genshin',
      gameId: 'genshin',
      targetName: 'Target 5★ Banner Berikutnya',
      targetDate: nowMs + 28 * DAY_MS,
      currentCurrency: 9600,
      currentPulls: 15,
      pityCount: 34,
      guaranteed: false,
      monthlyPass: true,
      targetPulls: 160,
      createdAt: nowMs,
      updatedAt: nowMs,
    },
    {
      id: 'demo-plan-hsr',
      gameId: 'hsr',
      targetName: 'Featured 5★ + Signature LC',
      targetDate: nowMs + 21 * DAY_MS,
      currentCurrency: 11200,
      currentPulls: 10,
      pityCount: 20,
      guaranteed: true,
      monthlyPass: true,
      targetPulls: 90,
      createdAt: nowMs,
      updatedAt: nowMs,
    },
  ];
}

function createInitialPulls(nowMs: number = Date.now()): PullRecord[] {
  return [
    {
      id: 'demo-pull-1',
      gameId: 'genshin',
      itemName: 'Furina',
      pity: 76,
      result: 'won_5050',
      pulledAt: nowMs - 14 * DAY_MS,
    },
    {
      id: 'demo-pull-2',
      gameId: 'hsr',
      itemName: 'Acheron',
      pity: 68,
      result: 'guaranteed',
      pulledAt: nowMs - 7 * DAY_MS,
    },
  ];
}

export interface AddGachaPlanInput {
  gameId: GameId;
  targetName: string;
  daysUntilBanner: number;
  currentCurrency: number;
  currentPulls: number;
  pityCount: number;
  guaranteed: boolean;
  monthlyPass: boolean;
  targetPulls: number;
}

export interface AddPullInput {
  gameId: GameId;
  itemName: string;
  pity: number;
  result: PullResult;
}

export function useGachaData() {
  const [plans, setPlans] = useState<GachaPlan[]>(() => createInitialPlans());
  const [pulls, setPulls] = useState<PullRecord[]>(() => createInitialPulls());

  useEffect(() => {
    let active = true;
    Promise.all([
      AsyncStorage.getItem(PLANS_KEY),
      AsyncStorage.getItem(PULLS_KEY),
    ])
      .then(([rawPlans, rawPulls]) => {
        if (!active) return;
        if (rawPlans) {
          const parsed = JSON.parse(rawPlans) as GachaPlan[];
          if (Array.isArray(parsed)) setPlans(parsed);
        }
        if (rawPulls) {
          const parsed = JSON.parse(rawPulls) as PullRecord[];
          if (Array.isArray(parsed)) setPulls(parsed);
        }
      })
      .catch(() => {});

    return () => {
      active = false;
    };
  }, []);

  const addPlan = useCallback((input: AddGachaPlanInput) => {
    const now = Date.now();
    const nextPlan: GachaPlan = {
      id: `plan-${input.gameId}-${now}`,
      gameId: input.gameId,
      targetName: input.targetName.trim(),
      targetDate: now + Math.max(1, input.daysUntilBanner) * DAY_MS,
      currentCurrency: Math.max(0, input.currentCurrency),
      currentPulls: Math.max(0, input.currentPulls),
      pityCount: Math.max(0, input.pityCount),
      guaranteed: input.guaranteed,
      monthlyPass: input.monthlyPass,
      targetPulls: Math.max(1, input.targetPulls),
      createdAt: now,
      updatedAt: now,
    };

    setPlans((prev) => {
      const updated = [nextPlan, ...prev];
      AsyncStorage.setItem(PLANS_KEY, JSON.stringify(updated)).catch(() => {});
      return updated;
    });
  }, []);

  const deletePlan = useCallback((planId: string) => {
    setPlans((prev) => {
      const updated = prev.filter((p) => p.id !== planId);
      AsyncStorage.setItem(PLANS_KEY, JSON.stringify(updated)).catch(() => {});
      return updated;
    });
  }, []);

  const addPull = useCallback((input: AddPullInput) => {
    const now = Date.now();
    const record: PullRecord = {
      id: `pull-${input.gameId}-${now}`,
      gameId: input.gameId,
      itemName: input.itemName.trim(),
      pity: Math.max(1, Math.min(90, input.pity)),
      result: input.result,
      pulledAt: now,
    };

    setPulls((prev) => {
      const updated = [record, ...prev];
      AsyncStorage.setItem(PULLS_KEY, JSON.stringify(updated)).catch(() => {});
      return updated;
    });
  }, []);

  const deletePull = useCallback((pullId: string) => {
    setPulls((prev) => {
      const updated = prev.filter((p) => p.id !== pullId);
      AsyncStorage.setItem(PULLS_KEY, JSON.stringify(updated)).catch(() => {});
      return updated;
    });
  }, []);

  return {
    plans,
    pulls,
    addPlan,
    deletePlan,
    addPull,
    deletePull,
  };
}
