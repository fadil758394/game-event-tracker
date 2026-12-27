import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createInitialSimulatorState,
  deriveSimulatorSyncDefaults,
  executeMultiPull,
  executeSinglePull,
  executeUntilTopRarity,
  getBannerRules,
  getTopRarityProbability,
  runMonteCarloSimulation,
  SimulatorConfig,
} from '../src/lib/gachaSimulator';
import { GachaPlan, PullHistoryEntry } from '../src/types/event';

function createSeededRng(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (1664525 * state + 1013904223) >>> 0;
    return state / 0x100000000;
  };
}

test('gachaSimulator: soft pity and hard pity curves match Genshin/HSR/Endfield rules', () => {
  const genshinChar = getBannerRules('genshin', 'character');
  assert.equal(getTopRarityProbability(genshinChar, 1), 0.006);
  assert.equal(getTopRarityProbability(genshinChar, 73), 0.006);
  assert.ok(getTopRarityProbability(genshinChar, 74) > 0.06);
  assert.equal(getTopRarityProbability(genshinChar, 90), 1);

  const hsrLc = getBannerRules('hsr', 'weapon');
  assert.equal(getTopRarityProbability(hsrLc, 65), 0.008);
  assert.ok(getTopRarityProbability(hsrLc, 66) > 0.07);
  assert.equal(getTopRarityProbability(hsrLc, 80), 1);

  const endfieldChar = getBannerRules('endfield', 'character');
  assert.equal(endfieldChar.topRarity, 6);
  assert.equal(getTopRarityProbability(endfieldChar, 80), 1);
});

test('gachaSimulator: hard pity guarantees top rarity and resets pity to 0', () => {
  const config: SimulatorConfig = {
    gameId: 'hsr',
    bannerType: 'character',
    featuredName: 'Castorice',
    standardPool: ['Yanqing', 'Welt'],
    midPool: ['Gallagher', 'Pela'],
    lowPool: ['Meshing Cogs'],
  };

  // Start at pity 89 with guaranteed=true -> next pull MUST be featured 5*
  const state = createInitialSimulatorState(89, true);
  const { nextState, result } = executeSinglePull(state, config, () => 0.99);

  assert.equal(result.isTopRarity, true);
  assert.equal(result.rarity, 5);
  assert.equal(result.itemName, 'Castorice');
  assert.equal(result.outcome, 'guaranteed');
  assert.equal(result.pityAtDrop, 90);
  assert.equal(nextState.pityTop, 0);
  assert.equal(nextState.guaranteed, false);
  assert.equal(nextState.featuredObtained, 1);
});

test('gachaSimulator: losing 50/50 sets guaranteed flag for the next top drop', () => {
  const config: SimulatorConfig = {
    gameId: 'hsr',
    bannerType: 'character',
    featuredName: 'Phainon',
    standardPool: ['Yanqing'],
    midPool: ['Pela'],
    lowPool: ['Meshing Cogs'],
  };

  // Sequence of rolls: top hit (0.0), lose 50/50 (0.9), pick standard (0.0)
  const rolls = [0.0, 0.9, 0.0];
  let idx = 0;
  const rng = () => rolls[idx++] ?? 0.5;

  const { nextState, result } = executeSinglePull(
    createInitialSimulatorState(0, false),
    config,
    rng
  );

  assert.equal(result.isTopRarity, true);
  assert.equal(result.isFeatured, false);
  assert.equal(result.outcome, 'lost');
  assert.equal(result.itemName, 'Yanqing');
  assert.equal(nextState.guaranteed, true);
  assert.equal(nextState.featuredLosses, 1);
});

test('gachaSimulator: 10-pull guarantees at least one mid-rarity or higher item', () => {
  const config: SimulatorConfig = {
    gameId: 'genshin',
    bannerType: 'character',
    featuredName: 'Furina',
    standardPool: ['Qiqi'],
    midPool: ['Bennett'],
    lowPool: ['Cool Steel'],
  };

  // Always roll 0.99 -> should still hit 4* hard pity at pull 10
  const { results } = executeMultiPull(
    createInitialSimulatorState(0, false),
    config,
    10,
    () => 0.99
  );
  assert.equal(results.length, 10);
  assert.equal(results.some((r) => r.isMidRarity || r.isTopRarity), true);
});

test('gachaSimulator: executeUntilTopRarity stops right on top drop', () => {
  const config: SimulatorConfig = {
    gameId: 'hsr',
    bannerType: 'character',
    featuredName: 'Acheron',
    standardPool: ['Himeko'],
    midPool: ['Tingyun'],
    lowPool: ['Chorus'],
  };

  const { results, nextState } = executeUntilTopRarity(
    createInitialSimulatorState(0, false),
    config,
    90,
    createSeededRng(42)
  );
  assert.ok(results.length >= 1 && results.length <= 90);
  assert.equal(results[results.length - 1].isTopRarity, true);
  assert.equal(nextState.pityTop, 0);
});

test('gachaSimulator: Monte Carlo simulation returns high success rate for 180 pulls on 1 copy', () => {
  const rules = getBannerRules('hsr', 'character');
  const res = runMonteCarloSimulation(
    {
      rules,
      initialPity: 0,
      initialGuaranteed: false,
      availablePulls: 180,
      targetCopies: 1,
      trials: 500,
    },
    createSeededRng(12345)
  );

  assert.equal(res.successRate, 100);
  assert.ok(res.medianPullsToTarget !== null && res.medianPullsToTarget > 50);
  assert.ok(res.averageCopies >= 1);
});

test('gachaSimulator: deriveSimulatorSyncDefaults pulls pity, savings, and guaranteed status from account data', () => {
  const plans: GachaPlan[] = [
    {
      id: 'p1',
      gameId: 'genshin',
      targetName: 'Furina',
      targetDate: 1_800_000_000_000,
      currentCurrency: 16000,
      currentPulls: 25,
      pityCount: 42,
      guaranteed: true,
      targetPulls: 90,
      monthlyPass: true,
      createdAt: 100,
      updatedAt: 200,
    },
  ];
  const history: PullHistoryEntry[] = [
    {
      id: 'h1',
      gameId: 'hsr',
      bannerType: 'weapon',
      itemName: 'Night on the Milky Way',
      pity: 68,
      result: 'lost',
      pulledAt: 500,
      createdAt: 500,
      updatedAt: 500,
    },
  ];

  const genshinSync = deriveSimulatorSyncDefaults('genshin', 'character', plans, history);
  assert.equal(genshinSync.pity, 42);
  assert.equal(genshinSync.guaranteed, true);
  assert.equal(genshinSync.availablePulls, 125); // 25 + 16000/160
  assert.equal(genshinSync.featuredName, 'Furina');

  const hsrWeaponSync = deriveSimulatorSyncDefaults('hsr', 'weapon', plans, history);
  assert.equal(hsrWeaponSync.guaranteed, true);
});
