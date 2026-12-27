import { GAMES } from '@/lib/games';
import {
  GachaPlan,
  GameId,
  GameMetaGuide,
  PullBannerType,
  PullHistoryEntry,
} from '@/types/event';

export type SimBannerType = Exclude<PullBannerType, 'standard'>;

export interface GachaBannerRules {
  gameId: GameId;
  bannerType: SimBannerType;
  topRarity: 5 | 6;
  midRarity: 4 | 5;
  lowRarity: 3 | 4;
  baseTopRate: number;
  softPityStart: number;
  softPityStep: number;
  hardPity: number;
  baseMidRate: number;
  midHardPity: number;
  featuredWinRate: number;
  winRateLabel: string;
  hasCapturingRadiance?: boolean;
  ruleSummary: string;
}

export interface SimulatorState {
  pityTop: number;
  pityMid: number;
  guaranteed: boolean;
  /** Khusus Genshin Capturing Radiance: jumlah kekalahan 50/50 berturut-turut */
  consecutiveLosses: number;
  totalPulls: number;
  featuredWins: number;
  featuredLosses: number;
  featuredObtained: number;
  topDrops: SimulatedPullResult[];
}

export type SimPullOutcome =
  | 'won'
  | 'lost'
  | 'guaranteed'
  | 'radiance'
  | 'mid'
  | 'low';

export interface SimulatedPullResult {
  id: number;
  pullIndex: number;
  rarity: number;
  isTopRarity: boolean;
  isMidRarity: boolean;
  itemName: string;
  isFeatured: boolean;
  outcome: SimPullOutcome;
  pityAtDrop: number;
}

export interface SimulatorConfig {
  gameId: GameId;
  bannerType: SimBannerType;
  featuredName: string;
  standardPool: string[];
  midPool: string[];
  lowPool: string[];
  enableCapturingRadiance?: boolean;
}

export interface MonteCarloParams {
  rules: GachaBannerRules;
  initialPity: number;
  initialGuaranteed: boolean;
  availablePulls: number;
  targetCopies: number;
  trials?: number;
  enableCapturingRadiance?: boolean;
}

export interface MonteCarloResult {
  trials: number;
  availablePulls: number;
  targetCopies: number;
  successRate: number;
  averageCopies: number;
  medianPullsToTarget: number | null;
  p75PullsToTarget: number | null;
  p90PullsToTarget: number | null;
  copyDistribution: Array<{
    label: string;
    copies: number;
    percent: number;
  }>;
}

export interface SyncedSimulatorDefaults {
  pity: number;
  guaranteed: boolean;
  availablePulls: number;
  featuredName: string | null;
  sourceNote: string | null;
}

export const STANDARD_TOP_POOLS: Record<GameId, Record<SimBannerType, string[]>> = {
  genshin: {
    character: [
      'Diluc',
      'Jean',
      'Keqing',
      'Mona',
      'Qiqi',
      'Tighnari',
      'Dehya',
      'Yumemizuki Mizuki',
    ],
    weapon: [
      'Skyward Harp',
      'Skyward Blade',
      'Skyward Pride',
      'Skyward Spine',
      'Skyward Atlas',
      'Wolf\'s Gravestone',
      'Primordial Jade Winged-Spear',
      'Amos\' Bow',
      'Aquila Favonia',
      'Lost Prayer to the Sacred Winds',
    ],
  },
  hsr: {
    character: [
      'Himeko',
      'Welt',
      'Bronya',
      'Gepard',
      'Clara',
      'Yanqing',
      'Bailu',
      'Seele',
      'Blade',
      'Fu Xuan',
    ],
    weapon: [
      'Night on the Milky Way',
      'In the Name of the World',
      'But the Battle Isn\'t Over',
      'Moment of Victory',
      'Something Irreplaceable',
      'Sleep Like the Dead',
      'Time Waits for No One',
    ],
  },
  endfield: {
    character: ['Ember', 'Lifeng', 'Ardelia', 'Pogranichnik', 'Last Rite'],
    weapon: [
      'Thermite Cutter',
      'Sundered Prince',
      'Mountain Bearer',
      'Opus: Etch Figure',
      'Chivalric Virtues',
    ],
  },
  silver_palace: {
    character: [
      'Cinderella',
      'Alf',
      'Sinbad',
      'Argos',
      'Wendy',
    ],
    weapon: [
      'Gilded Rapier',
      'Silvered Flintlock',
      'Clockwork Halberd',
      'Moonlit Grimoire',
      'Royal Sabre',
    ],
  },
};

const FALLBACK_MID_POOLS: Record<GameId, Record<SimBannerType, string[]>> = {
  genshin: {
    character: ['Bennett', 'Xiangling', 'Xingqiu', 'Fischl', 'Sucrose', 'Chevreuse', 'Gaming', 'Ororon'],
    weapon: ['Favonius Sword', 'Favonius Lance', 'Favonius Warbow', 'Sacrificial Sword', 'The Widsith', 'Dragon\'s Bane'],
  },
  hsr: {
    character: ['Gallagher', 'Tingyun', 'Pela', 'Moze', 'Herta', 'Qingque', 'Lynx', 'March 7th'],
    weapon: ['Dance! Dance! Dance!', 'Resolution Shines As Pearls of Sweat', 'Memories of the Past', 'Good Night and Sleep Well', 'Planetary Rendezvous'],
  },
  endfield: {
    character: ['Perlica', 'Chen Qianyu', 'Wulfgard', 'Xaihi', 'Avywenna', 'Snowshine', 'Da Pan'],
    weapon: ['Prototype Blade', 'Industrial Lance', 'Tactical Repeater', 'Field Arts Unit'],
  },
  silver_palace: {
    character: ['Detective Aide', 'Clockwork Guard', 'Street Alchemist', 'Silver Courier', 'Palace Scout'],
    weapon: ['Tempered Blade', 'Brass Revolver', 'Guild Staff', 'Iron Pike'],
  },
};

const FALLBACK_LOW_POOLS: Record<GameId, string[]> = {
  genshin: [
    'Harbinger of Dawn',
    'Thrilling Tales of Dragon Slayers',
    'Black Tassel',
    'Cool Steel',
    'Slingshot',
    'Debate Club',
  ],
  hsr: [
    'Meshing Cogs',
    'Multiplication',
    'Passkey',
    'Adversarial',
    'Chorus',
    'Shattered Home',
  ],
  endfield: [
    'Standard Issue Edge',
    'Field Carbine',
    'Surveyor Rod',
    'Utility Capacitor',
  ],
  silver_palace: [
    'Weathered Dagger',
    'Apprentice Wand',
    'Old Flintlock',
    'Steel Buckler',
  ],
};

export function getBannerRules(
  gameId: GameId,
  bannerType: SimBannerType
): GachaBannerRules {
  if (gameId === 'genshin') {
    if (bannerType === 'weapon') {
      return {
        gameId,
        bannerType,
        topRarity: 5,
        midRarity: 4,
        lowRarity: 3,
        baseTopRate: 0.007,
        softPityStart: 63,
        softPityStep: 0.07,
        hardPity: 80,
        baseMidRate: 0.06,
        midHardPity: 10,
        featuredWinRate: 0.375,
        winRateLabel: '37.5% (Fate Point 1/1)',
        ruleSummary: 'Base 0,7% • Soft pity 63 • Hard pity 80 • Fate Point 1/1',
      };
    }
    return {
      gameId,
      bannerType,
      topRarity: 5,
      midRarity: 4,
      lowRarity: 3,
      baseTopRate: 0.006,
      softPityStart: 74,
      softPityStep: 0.06,
      hardPity: 90,
      baseMidRate: 0.051,
      midHardPity: 10,
      featuredWinRate: 0.5,
      winRateLabel: '50/50',
      hasCapturingRadiance: true,
      ruleSummary: 'Base 0,6% • Soft pity 74 • Hard pity 90 • 50/50 (+Capturing Radiance)',
    };
  }

  if (gameId === 'hsr') {
    if (bannerType === 'weapon') {
      return {
        gameId,
        bannerType,
        topRarity: 5,
        midRarity: 4,
        lowRarity: 3,
        baseTopRate: 0.008,
        softPityStart: 66,
        softPityStep: 0.07,
        hardPity: 80,
        baseMidRate: 0.066,
        midHardPity: 10,
        featuredWinRate: 0.75,
        winRateLabel: '75/25',
        ruleSummary: 'Base 0,8% • Soft pity 66 • Hard pity 80 • 75/25 Light Cone',
      };
    }
    return {
      gameId,
      bannerType,
      topRarity: 5,
      midRarity: 4,
      lowRarity: 3,
      baseTopRate: 0.006,
      softPityStart: 74,
      softPityStep: 0.06,
      hardPity: 90,
      baseMidRate: 0.051,
      midHardPity: 10,
      featuredWinRate: 0.5,
      winRateLabel: '50/50',
      ruleSummary: 'Base 0,6% • Soft pity 74 • Hard pity 90 • 50/50 Character',
    };
  }

  if (gameId === 'endfield') {
    if (bannerType === 'weapon') {
      return {
        gameId,
        bannerType,
        topRarity: 6,
        midRarity: 5,
        lowRarity: 4,
        baseTopRate: 0.04,
        softPityStart: 40,
        softPityStep: 0.96,
        hardPity: 40,
        baseMidRate: 0.15,
        midHardPity: 10,
        featuredWinRate: 0.25,
        winRateLabel: '25/75 (Guarantee 80)',
        ruleSummary: 'Base 4% • Hard pity 40 • 25% Rate-Up Weapon',
      };
    }
    return {
      gameId,
      bannerType,
      topRarity: 6,
      midRarity: 5,
      lowRarity: 4,
      baseTopRate: 0.008,
      softPityStart: 66,
      softPityStep: 0.05,
      hardPity: 80,
      baseMidRate: 0.08,
      midHardPity: 10,
      featuredWinRate: 0.5,
      winRateLabel: '50/50',
      ruleSummary: 'Base 0,8% • Soft pity 66 • Hard pity 80 • 50/50 (6★)',
    };
  }

  // Silver Palace
  if (bannerType === 'weapon') {
    return {
      gameId,
      bannerType,
      topRarity: 5,
      midRarity: 4,
      lowRarity: 3,
      baseTopRate: 0.008,
      softPityStart: 66,
      softPityStep: 0.07,
      hardPity: 80,
      baseMidRate: 0.06,
      midHardPity: 10,
      featuredWinRate: 0.75,
      winRateLabel: '75/25',
      ruleSummary: 'Base 0,8% • Soft pity 66 • Hard pity 80 • 75/25 Weapon',
    };
  }
  return {
    gameId,
    bannerType,
    topRarity: 5,
    midRarity: 4,
    lowRarity: 3,
    baseTopRate: 0.006,
    softPityStart: 74,
    softPityStep: 0.06,
    hardPity: 90,
    baseMidRate: 0.051,
    midHardPity: 10,
    featuredWinRate: 0.5,
    winRateLabel: '50/50',
    ruleSummary: 'Base 0,6% • Soft pity 74 • Hard pity 90 • 50/50 Character',
  };
}

export function getTopRarityProbability(
  rules: GachaBannerRules,
  nextPity: number
): number {
  if (nextPity >= rules.hardPity) return 1;
  if (nextPity < rules.softPityStart) return rules.baseTopRate;
  const stepsIntoSoft = nextPity - rules.softPityStart + 1;
  return Math.min(1, rules.baseTopRate + stepsIntoSoft * rules.softPityStep);
}

export function createInitialSimulatorState(
  initialPity = 0,
  initialGuaranteed = false
): SimulatorState {
  return {
    pityTop: Math.max(0, Math.floor(initialPity)),
    pityMid: 0,
    guaranteed: initialGuaranteed,
    consecutiveLosses: initialGuaranteed ? 1 : 0,
    totalPulls: 0,
    featuredWins: 0,
    featuredLosses: 0,
    featuredObtained: 0,
    topDrops: [],
  };
}

function pickRandom<T>(arr: T[], rng: () => number): T {
  const idx = Math.min(arr.length - 1, Math.floor(rng() * arr.length));
  return arr[idx];
}

export function buildSimulatorPools(
  gameId: GameId,
  bannerType: SimBannerType,
  metaGuide?: GameMetaGuide
): {
  featuredOptions: string[];
  standardPool: string[];
  midPool: string[];
  lowPool: string[];
} {
  const rules = getBannerRules(gameId, bannerType);
  const standardPool = STANDARD_TOP_POOLS[gameId][bannerType];
  const standardLower = new Set(standardPool.map((n) => n.toLowerCase()));

  let featuredOptions: string[] = [];
  let midPool: string[] = FALLBACK_MID_POOLS[gameId][bannerType];

  if (bannerType === 'character' && metaGuide && metaGuide.characters.length > 0) {
    const topChars = metaGuide.characters
      .filter((c) => c.rarity >= rules.topRarity)
      .map((c) => c.name);
    const limitedFirst = [
      ...topChars.filter((name) => !standardLower.has(name.toLowerCase())),
      ...topChars.filter((name) => standardLower.has(name.toLowerCase())),
    ];
    featuredOptions = Array.from(new Set(limitedFirst));

    const midChars = metaGuide.characters
      .filter((c) => c.rarity === rules.midRarity)
      .map((c) => c.name);
    if (midChars.length >= 3) {
      midPool = Array.from(new Set(midChars));
    }
  } else if (bannerType === 'weapon' && metaGuide && metaGuide.characters.length > 0) {
    const sigWeapons: string[] = [];
    for (const c of metaGuide.characters) {
      if (c.rarity >= rules.topRarity && c.build?.weapons?.[0]) {
        const firstWeapon = c.build.weapons[0].trim();
        if (firstWeapon && !standardLower.has(firstWeapon.toLowerCase())) {
          sigWeapons.push(firstWeapon);
        }
      }
    }
    featuredOptions = Array.from(new Set(sigWeapons)).slice(0, 60);
  }

  if (featuredOptions.length === 0) {
    featuredOptions =
      bannerType === 'weapon'
        ? [`Signature ${GAMES[gameId].shortName} Weapon`]
        : [`Featured ${GAMES[gameId].shortName} ${rules.topRarity}★`];
  }

  return {
    featuredOptions,
    standardPool,
    midPool,
    lowPool: FALLBACK_LOW_POOLS[gameId],
  };
}

export function executeSinglePull(
  state: SimulatorState,
  config: SimulatorConfig,
  rng: () => number = Math.random
): { nextState: SimulatorState; result: SimulatedPullResult } {
  const rules = getBannerRules(config.gameId, config.bannerType);
  const nextPityTop = state.pityTop + 1;
  const nextPityMid = state.pityMid + 1;
  const nextPullIndex = state.totalPulls + 1;

  const topProb = getTopRarityProbability(rules, nextPityTop);
  const roll = rng();

  if (roll < topProb) {
    let isFeatured = false;
    let outcome: SimPullOutcome = 'won';
    let nextGuaranteed = false;
    let nextConsecutiveLosses = state.consecutiveLosses;
    let featuredWins = state.featuredWins;
    let featuredLosses = state.featuredLosses;

    if (state.guaranteed) {
      isFeatured = true;
      outcome = 'guaranteed';
      nextGuaranteed = false;
    } else {
      // Capturing Radiance (Genshin): setelah 2-3 kali kalah berturut-turut, peluang radiance naik
      const radianceEnabled =
        Boolean(rules.hasCapturingRadiance) &&
        config.enableCapturingRadiance !== false;
      const winRoll = rng();
      if (winRoll < rules.featuredWinRate) {
        isFeatured = true;
        outcome = 'won';
        nextGuaranteed = false;
        nextConsecutiveLosses = 0;
        featuredWins += 1;
      } else if (
        radianceEnabled &&
        (state.consecutiveLosses >= 3 ||
          (state.consecutiveLosses === 2 && rng() < 0.5) ||
          rng() < 0.1)
      ) {
        isFeatured = true;
        outcome = 'radiance';
        nextGuaranteed = false;
        nextConsecutiveLosses = 0;
        featuredWins += 1;
      } else {
        isFeatured = false;
        outcome = 'lost';
        nextGuaranteed = true;
        nextConsecutiveLosses = state.consecutiveLosses + 1;
        featuredLosses += 1;
      }
    }

    const itemName = isFeatured
      ? config.featuredName
      : pickRandom(config.standardPool, rng);

    const result: SimulatedPullResult = {
      id: nextPullIndex,
      pullIndex: nextPullIndex,
      rarity: rules.topRarity,
      isTopRarity: true,
      isMidRarity: false,
      itemName,
      isFeatured,
      outcome,
      pityAtDrop: nextPityTop,
    };

    const nextState: SimulatorState = {
      pityTop: 0,
      pityMid: 0,
      guaranteed: nextGuaranteed,
      consecutiveLosses: nextConsecutiveLosses,
      totalPulls: nextPullIndex,
      featuredWins,
      featuredLosses,
      featuredObtained: state.featuredObtained + (isFeatured ? 1 : 0),
      topDrops: [result, ...state.topDrops],
    };

    return { nextState, result };
  }

  // Cek mid rarity (4★ atau 5★ di Endfield)
  const midProb =
    nextPityMid >= rules.midHardPity
      ? 1
      : nextPityMid === rules.midHardPity - 1
        ? Math.min(1, rules.baseMidRate + 0.51)
        : rules.baseMidRate;

  if (rng() < midProb) {
    const result: SimulatedPullResult = {
      id: nextPullIndex,
      pullIndex: nextPullIndex,
      rarity: rules.midRarity,
      isTopRarity: false,
      isMidRarity: true,
      itemName: pickRandom(config.midPool, rng),
      isFeatured: false,
      outcome: 'mid',
      pityAtDrop: nextPityTop,
    };

    return {
      nextState: {
        ...state,
        pityTop: nextPityTop,
        pityMid: 0,
        totalPulls: nextPullIndex,
      },
      result,
    };
  }

  const result: SimulatedPullResult = {
    id: nextPullIndex,
    pullIndex: nextPullIndex,
    rarity: rules.lowRarity,
    isTopRarity: false,
    isMidRarity: false,
    itemName: pickRandom(config.lowPool, rng),
    isFeatured: false,
    outcome: 'low',
    pityAtDrop: nextPityTop,
  };

  return {
    nextState: {
      ...state,
      pityTop: nextPityTop,
      pityMid: nextPityMid,
      totalPulls: nextPullIndex,
    },
    result,
  };
}

export function executeMultiPull(
  state: SimulatorState,
  config: SimulatorConfig,
  count: number,
  rng: () => number = Math.random
): { nextState: SimulatorState; results: SimulatedPullResult[] } {
  const safeCount = Math.max(0, Math.min(200, Math.floor(count)));
  let current = state;
  const results: SimulatedPullResult[] = [];
  for (let i = 0; i < safeCount; i++) {
    const step = executeSinglePull(current, config, rng);
    current = step.nextState;
    results.push(step.result);
  }
  return { nextState: current, results };
}

export function executeUntilTopRarity(
  state: SimulatorState,
  config: SimulatorConfig,
  maxPulls: number,
  rng: () => number = Math.random
): { nextState: SimulatorState; results: SimulatedPullResult[] } {
  const rules = getBannerRules(config.gameId, config.bannerType);
  const limit = Math.max(0, Math.min(rules.hardPity, Math.floor(maxPulls)));
  let current = state;
  const results: SimulatedPullResult[] = [];
  for (let i = 0; i < limit; i++) {
    const step = executeSinglePull(current, config, rng);
    current = step.nextState;
    results.push(step.result);
    if (step.result.isTopRarity) break;
  }
  return { nextState: current, results };
}

function percentile(sorted: number[], p: number): number | null {
  if (sorted.length === 0) return null;
  const idx = Math.min(
    sorted.length - 1,
    Math.max(0, Math.floor((p / 100) * sorted.length))
  );
  return sorted[idx];
}

export function runMonteCarloSimulation(
  params: MonteCarloParams,
  rng: () => number = Math.random
): MonteCarloResult {
  const trials = Math.max(100, Math.min(5000, Math.floor(params.trials ?? 1000)));
  const availablePulls = Math.max(1, Math.min(2000, Math.floor(params.availablePulls)));
  const targetCopies = Math.max(1, Math.min(7, Math.floor(params.targetCopies)));
  const rules = params.rules;
  const radianceEnabled =
    Boolean(rules.hasCapturingRadiance) &&
    params.enableCapturingRadiance !== false;

  let successCount = 0;
  let totalCopiesAcrossTrials = 0;
  const pullsToReachTarget: number[] = [];
  const copyCounts = new Map<number, number>();

  for (let t = 0; t < trials; t++) {
    let pity = Math.max(0, Math.floor(params.initialPity));
    let guaranteed = params.initialGuaranteed;
    let consecutiveLosses = guaranteed ? 1 : 0;
    let copies = 0;
    let reachedAt: number | null = null;

    // Jalankan sampai maksimal max(availablePulls, worst-case untuk target) agar median tetap terhitung akurat
    const maxSimSteps = Math.max(
      availablePulls,
      targetCopies * rules.hardPity * 2
    );

    let copiesWithinBudget = 0;

    for (let pull = 1; pull <= maxSimSteps; pull++) {
      pity += 1;
      const topProb = getTopRarityProbability(rules, pity);
      if (rng() < topProb) {
        pity = 0;
        if (guaranteed) {
          copies += 1;
          guaranteed = false;
        } else if (rng() < rules.featuredWinRate) {
          copies += 1;
          guaranteed = false;
          consecutiveLosses = 0;
        } else if (
          radianceEnabled &&
          (consecutiveLosses >= 3 ||
            (consecutiveLosses === 2 && rng() < 0.5) ||
            rng() < 0.1)
        ) {
          copies += 1;
          guaranteed = false;
          consecutiveLosses = 0;
        } else {
          guaranteed = true;
          consecutiveLosses += 1;
        }

        if (copies >= targetCopies && reachedAt === null) {
          reachedAt = pull;
        }
      }

      if (pull === availablePulls) {
        copiesWithinBudget = copies;
      }

      if (pull >= availablePulls && reachedAt !== null) {
        break;
      }
    }

    if (copiesWithinBudget >= targetCopies) {
      successCount += 1;
    }
    totalCopiesAcrossTrials += copiesWithinBudget;
    if (reachedAt !== null) {
      pullsToReachTarget.push(reachedAt);
    }

    const bucketKey = Math.min(copiesWithinBudget, targetCopies + 1);
    copyCounts.set(bucketKey, (copyCounts.get(bucketKey) ?? 0) + 1);
  }

  pullsToReachTarget.sort((a, b) => a - b);

  const copyDistribution: MonteCarloResult['copyDistribution'] = [];
  for (let c = 0; c <= targetCopies + 1; c++) {
    const count = copyCounts.get(c) ?? 0;
    if (count === 0 && c > targetCopies) continue;
    copyDistribution.push({
      copies: c,
      label:
        c === 0
          ? '0 Copy (Gagal)'
          : c > targetCopies
            ? `${targetCopies + 1}+ Copy`
            : `${c} Copy`,
      percent: Math.round((count / trials) * 1000) / 10,
    });
  }

  return {
    trials,
    availablePulls,
    targetCopies,
    successRate: Math.round((successCount / trials) * 1000) / 10,
    averageCopies: Math.round((totalCopiesAcrossTrials / trials) * 100) / 100,
    medianPullsToTarget: percentile(pullsToReachTarget, 50),
    p75PullsToTarget: percentile(pullsToReachTarget, 75),
    p90PullsToTarget: percentile(pullsToReachTarget, 90),
    copyDistribution,
  };
}

export function deriveSimulatorSyncDefaults(
  gameId: GameId,
  bannerType: SimBannerType,
  gachaPlans: GachaPlan[],
  pullHistory: PullHistoryEntry[]
): SyncedSimulatorDefaults {
  const game = GAMES[gameId];
  const plansForGame = gachaPlans
    .filter((p) => p.gameId === gameId)
    .sort((a, b) => b.updatedAt - a.updatedAt);
  const latestPlan = plansForGame[0] ?? null;

  const historyForBanner = pullHistory
    .filter((e) => e.gameId === gameId && e.bannerType === bannerType)
    .sort((a, b) => b.pulledAt - a.pulledAt);
  const latestDrop = historyForBanner[0] ?? null;

  let pity = 0;
  let guaranteed = false;
  let availablePulls = 90;
  let featuredName: string | null = null;
  const sources: string[] = [];

  if (latestPlan) {
    const pullCost = Math.max(1, game.pullCost);
    availablePulls =
      Math.max(0, latestPlan.currentPulls) +
      Math.floor(Math.max(0, latestPlan.currentCurrency) / pullCost);
    if (bannerType === 'character') {
      pity = Math.max(0, latestPlan.pityCount);
      guaranteed = latestPlan.guaranteed;
      if (latestPlan.targetName.trim()) {
        featuredName = latestPlan.targetName.trim();
      }
    }
    sources.push(`Gacha Planner (${latestPlan.targetName})`);
  }

  if (latestDrop && (!latestPlan || bannerType === 'weapon')) {
    guaranteed = latestDrop.result === 'lost';
    sources.push(
      `Riwayat Pull terakhir (${latestDrop.itemName}${latestDrop.result === 'lost' ? ' — kalah 50/50' : ''})`
    );
  }

  return {
    pity,
    guaranteed,
    availablePulls: Math.max(0, availablePulls),
    featuredName,
    sourceNote: sources.length > 0 ? sources.join(' + ') : null,
  };
}
