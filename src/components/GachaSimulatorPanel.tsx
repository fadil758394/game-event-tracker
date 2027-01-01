'use client';

import { useMemo, useState } from 'react';
import {
  BarChart3,
  ChevronDown,
  ChevronUp,
  Dices,
  Flame,
  Infinity as InfinityIcon,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  Star,
  Swords,
  User,
  Wallet,
  Zap,
} from 'lucide-react';
import { GAMES, GAME_ORDER } from '@/lib/games';
import {
  MonteCarloResult,
  SimBannerType,
  SimulatedPullResult,
  SimulatorConfig,
  SimulatorState,
  buildSimulatorPools,
  createInitialSimulatorState,
  deriveSimulatorSyncDefaults,
  executeMultiPull,
  executeSinglePull,
  executeUntilTopRarity,
  getBannerRules,
  getTopRarityProbability,
  runMonteCarloSimulation,
} from '@/lib/gachaSimulator';
import { PullItemIconMap, resolvePullItemIconUrls } from '@/lib/pullIcons';
import {
  GachaPlan,
  GameId,
  GameMetaGuide,
  PullHistoryEntry,
} from '@/types/event';

interface GachaSimulatorPanelProps {
  selectedGames: GameId[];
  gachaPlans: GachaPlan[];
  pullHistory: PullHistoryEntry[];
  metaGuides: Record<GameId, GameMetaGuide>;
  itemIconMap?: PullItemIconMap;
}

type SimulatorTab = 'play' | 'odds';
type BudgetMode = 'budget' | 'unlimited';

function SimCardAvatar({
  gameId,
  bannerType,
  itemName,
  isTopRarity,
  isMidRarity,
  iconMap,
}: {
  gameId: GameId;
  bannerType: SimBannerType;
  itemName: string;
  isTopRarity: boolean;
  isMidRarity: boolean;
  iconMap?: PullItemIconMap;
}) {
  const candidates = useMemo(
    () => resolvePullItemIconUrls(gameId, bannerType, itemName, iconMap),
    [bannerType, gameId, iconMap, itemName]
  );
  const candidateKey = `${gameId}|${bannerType}|${itemName}|${candidates[0] ?? ''}`;
  const [errState, setErrState] = useState<{ key: string; idx: number }>({
    key: candidateKey,
    idx: 0,
  });
  const activeIdx = errState.key === candidateKey ? errState.idx : 0;
  const activeUrl = candidates[activeIdx] ?? null;

  const fallbackClass = isTopRarity
    ? 'bg-amber-500/20 text-amber-200 border-amber-400/50'
    : isMidRarity
      ? 'bg-purple-500/20 text-purple-200 border-purple-400/40'
      : 'bg-slate-800 text-slate-400 border-slate-700';

  if (!activeUrl) {
    return (
      <div
        className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border text-sm font-bold ${fallbackClass}`}
      >
        {bannerType === 'weapon' ? (
          <Swords className="h-4 w-4" />
        ) : (
          itemName.trim().charAt(0).toUpperCase() || '?'
        )}
      </div>
    );
  }

  return (
    <div
      className={`h-11 w-11 shrink-0 overflow-hidden rounded-xl border ${fallbackClass}`}
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={activeUrl}
        alt={itemName}
        loading="lazy"
        referrerPolicy="no-referrer"
        onError={() =>
          setErrState({ key: candidateKey, idx: activeIdx + 1 })
        }
        className="h-full w-full object-cover"
      />
    </div>
  );
}

function getOutcomeBadge(result: SimulatedPullResult): {
  label: string;
  cls: string;
} | null {
  if (result.outcome === 'radiance') {
    return {
      label: 'RADIANCE',
      cls: 'bg-fuchsia-500/25 text-fuchsia-200 border-fuchsia-400/50',
    };
  }
  if (result.outcome === 'guaranteed') {
    return {
      label: 'GUARANTEED',
      cls: 'bg-sky-500/20 text-sky-200 border-sky-400/45',
    };
  }
  if (result.outcome === 'won') {
    return {
      label: 'RATE-UP',
      cls: 'bg-emerald-500/20 text-emerald-200 border-emerald-400/45',
    };
  }
  if (result.outcome === 'lost') {
    return {
      label: 'OFF-BANNER',
      cls: 'bg-rose-500/20 text-rose-200 border-rose-400/45',
    };
  }
  return null;
}

export function GachaSimulatorPanel({
  selectedGames,
  gachaPlans,
  pullHistory,
  metaGuides,
  itemIconMap,
}: GachaSimulatorPanelProps) {
  const [expanded, setExpanded] = useState(false);
  const initialGame: GameId = selectedGames[0] ?? 'hsr';
  const [activeGame, setActiveGame] = useState<GameId>(initialGame);
  const [bannerType, setBannerType] = useState<SimBannerType>('character');
  const [activeTab, setActiveTab] = useState<SimulatorTab>('play');
  const [budgetMode, setBudgetMode] = useState<BudgetMode>('unlimited');

  const [customFeatured, setCustomFeatured] = useState<string>('');
  const [selectedFeatured, setSelectedFeatured] = useState<string>('');
  const [enableCapturingRadiance, setEnableCapturingRadiance] = useState(true);

  const [budgetPulls, setBudgetPulls] = useState<number>(160);
  const [simState, setSimState] = useState<SimulatorState>(() =>
    createInitialSimulatorState(0, false)
  );
  const [lastBatch, setLastBatch] = useState<SimulatedPullResult[]>([]);
  const [batchPulseId, setBatchPulseId] = useState<number>(0);
  const [syncNotice, setSyncNotice] = useState<string | null>(null);

  // Monte Carlo Odds Lab state
  const [mcTargetCopies, setMcTargetCopies] = useState<number>(1);
  const [mcTrials, setMcTrials] = useState<number>(1000);
  const [mcResult, setMcResult] = useState<MonteCarloResult | null>(null);

  const gameConfig = GAMES[activeGame];
  const rules = useMemo(
    () => getBannerRules(activeGame, bannerType),
    [activeGame, bannerType]
  );
  const pools = useMemo(
    () => buildSimulatorPools(activeGame, bannerType, metaGuides[activeGame]),
    [activeGame, bannerType, metaGuides]
  );

  const activeFeaturedName = useMemo(() => {
    if (customFeatured.trim()) return customFeatured.trim();
    if (selectedFeatured && pools.featuredOptions.includes(selectedFeatured)) {
      return selectedFeatured;
    }
    return pools.featuredOptions[0] ?? `Featured ${gameConfig.shortName}`;
  }, [customFeatured, gameConfig.shortName, pools.featuredOptions, selectedFeatured]);

  const simConfig: SimulatorConfig = useMemo(
    () => ({
      gameId: activeGame,
      bannerType,
      featuredName: activeFeaturedName,
      standardPool: pools.standardPool,
      midPool: pools.midPool,
      lowPool: pools.lowPool,
      enableCapturingRadiance,
    }),
    [
      activeFeaturedName,
      activeGame,
      bannerType,
      enableCapturingRadiance,
      pools.lowPool,
      pools.midPool,
      pools.standardPool,
    ]
  );

  const nextPullProb = useMemo(
    () => getTopRarityProbability(rules, simState.pityTop + 1),
    [rules, simState.pityTop]
  );

  const inSoftPity = simState.pityTop + 1 >= rules.softPityStart;
  const currencySpent = simState.totalPulls * gameConfig.pullCost;

  const highestRarityInBatch = useMemo(() => {
    if (lastBatch.length === 0) return null;
    if (lastBatch.some((r) => r.isTopRarity)) return 'top';
    if (lastBatch.some((r) => r.isMidRarity)) return 'mid';
    return 'low';
  }, [lastBatch]);

  const handleSelectGame = (nextGame: GameId) => {
    setActiveGame(nextGame);
    setSelectedFeatured('');
    setCustomFeatured('');
    setSimState(createInitialSimulatorState(0, false));
    setLastBatch([]);
    setSyncNotice(null);
    setMcResult(null);
  };

  const handleSelectBanner = (nextBanner: SimBannerType) => {
    setBannerType(nextBanner);
    setSelectedFeatured('');
    setCustomFeatured('');
    setSimState(createInitialSimulatorState(0, false));
    setLastBatch([]);
    setSyncNotice(null);
    setMcResult(null);
  };

  const handleSyncFromAccount = () => {
    const synced = deriveSimulatorSyncDefaults(
      activeGame,
      bannerType,
      gachaPlans,
      pullHistory
    );
    setSimState(createInitialSimulatorState(synced.pity, synced.guaranteed));
    setBudgetPulls(synced.availablePulls);
    setBudgetMode('budget');
    setLastBatch([]);
    setMcResult(null);

    if (synced.featuredName) {
      if (pools.featuredOptions.includes(synced.featuredName)) {
        setSelectedFeatured(synced.featuredName);
        setCustomFeatured('');
      } else {
        setCustomFeatured(synced.featuredName);
      }
    }

    setSyncNotice(
      synced.sourceNote
        ? `Disinkronkan dari ${synced.sourceNote} (${synced.availablePulls} pull, pity ${synced.pity}, ${synced.guaranteed ? 'Guaranteed' : rules.winRateLabel}).`
        : `Belum ada data Gacha Planner / Riwayat Pull untuk ${gameConfig.shortName}. Menggunakan nilai default.`
    );
  };

  const handleResetSession = () => {
    setSimState(createInitialSimulatorState(0, false));
    setLastBatch([]);
    setSyncNotice(null);
  };

  const handlePullSingle = () => {
    if (budgetMode === 'budget' && budgetPulls < 1) return;
    const { nextState, result } = executeSinglePull(simState, simConfig);
    setSimState(nextState);
    setLastBatch([result]);
    setBatchPulseId((v) => v + 1);
    if (budgetMode === 'budget') {
      setBudgetPulls((prev) => Math.max(0, prev - 1));
    }
  };

  const handlePullTen = () => {
    const count =
      budgetMode === 'budget' ? Math.min(10, budgetPulls) : 10;
    if (count <= 0) return;
    const { nextState, results } = executeMultiPull(simState, simConfig, count);
    setSimState(nextState);
    setLastBatch(results);
    setBatchPulseId((v) => v + 1);
    if (budgetMode === 'budget') {
      setBudgetPulls((prev) => Math.max(0, prev - results.length));
    }
  };

  const handlePullUntilTop = () => {
    const maxPulls =
      budgetMode === 'budget'
        ? Math.min(rules.hardPity, budgetPulls)
        : rules.hardPity;
    if (maxPulls <= 0) return;
    const { nextState, results } = executeUntilTopRarity(
      simState,
      simConfig,
      maxPulls
    );
    setSimState(nextState);
    // Tampilkan maksimal 10 kartu terakhir (memastikan 5*/6* yang baru jatuh ikut tampil)
    setLastBatch(results.slice(-10));
    setBatchPulseId((v) => v + 1);
    if (budgetMode === 'budget') {
      setBudgetPulls((prev) => Math.max(0, prev - results.length));
    }
  };

  const handleRunMonteCarlo = () => {
    const result = runMonteCarloSimulation({
      rules,
      initialPity: simState.pityTop,
      initialGuaranteed: simState.guaranteed,
      availablePulls: Math.max(1, budgetPulls),
      targetCopies: mcTargetCopies,
      trials: mcTrials,
      enableCapturingRadiance,
    });
    setMcResult(result);
  };

  const canPull = budgetMode === 'unlimited' || budgetPulls > 0;
  const decidedFiftyFifties = simState.featuredWins + simState.featuredLosses;
  const sessionWinRate =
    decidedFiftyFifties > 0
      ? Math.round((simState.featuredWins / decidedFiftyFifties) * 100)
      : null;

  return (
    <section
      id="gacha-simulator"
      className="rounded-2xl border border-slate-800 bg-slate-900/75 p-4 shadow-lg shadow-black/20 sm:p-5"
    >
      {/* Header */}
      <div
        className={`flex flex-col gap-3 ${expanded ? 'border-b border-slate-800/80 pb-4 ' : ''}sm:flex-row sm:items-center sm:justify-between`}
      >
        <button
          type="button"
          onClick={() => setExpanded((v) => !v)}
          aria-expanded={expanded}
          className="flex flex-1 items-start gap-3 text-left"
        >
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-amber-500/35 bg-amber-500/15 text-amber-300">
            <Dices className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-base font-bold text-slate-100 sm:text-lg">
                Gacha Pull Simulator
              </h2>
              <span className="rounded-full border border-amber-500/35 bg-amber-500/10 px-2 py-0.5 text-[11px] font-semibold text-amber-300">
                Sandbox Lokal
              </span>
            </div>
            <p className="mt-0.5 text-xs text-slate-400">
              Simulasi pull 1×/10× dengan soft pity asli & kalkulator peluang Monte Carlo—aman, tidak mengubah data Firestore.
            </p>
          </div>
          <span className="ml-auto self-center rounded-lg p-1 text-slate-400 hover:bg-slate-800 hover:text-white">
            {expanded ? (
              <ChevronUp className="h-4 w-4" />
            ) : (
              <ChevronDown className="h-4 w-4" />
            )}
          </span>
        </button>

        {expanded && (
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleSyncFromAccount}
              className="inline-flex items-center gap-1.5 rounded-xl border border-sky-500/35 bg-sky-500/15 px-3 py-1.5 text-xs font-semibold text-sky-200 transition hover:bg-sky-500/25"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Tarik Pity & Tabungan Asli
            </button>
            <button
              type="button"
              onClick={handleResetSession}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-800/80 px-3 py-1.5 text-xs font-semibold text-slate-300 transition hover:bg-slate-700/80"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Reset
            </button>
          </div>
        )}
      </div>

      {expanded && (
        <>

      {/* Game & Banner & Mode Bar */}
      <div className="mt-4 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap items-center gap-1.5">
          {GAME_ORDER.map((gid) => {
            const g = GAMES[gid];
            const isActive = activeGame === gid;
            return (
              <button
                key={gid}
                type="button"
                onClick={() => handleSelectGame(gid)}
                className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold transition ${
                  isActive
                    ? g.pillActiveClass
                    : 'border-slate-800 bg-slate-950/60 text-slate-400 hover:border-slate-700 hover:text-slate-200'
                }`}
              >
                <span className={`h-2 w-2 rounded-full ${g.dotClass}`} />
                {g.shortName}
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Banner type */}
          <div className="inline-flex rounded-xl border border-slate-800 bg-slate-950/70 p-0.5">
            <button
              type="button"
              onClick={() => handleSelectBanner('character')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-semibold transition ${
                bannerType === 'character'
                  ? 'bg-slate-800 text-slate-100'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <User className="h-3.5 w-3.5" />
              Karakter
            </button>
            <button
              type="button"
              onClick={() => handleSelectBanner('weapon')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-semibold transition ${
                bannerType === 'weapon'
                  ? 'bg-slate-800 text-slate-100'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <Swords className="h-3.5 w-3.5" />
              Weapon / LC
            </button>
          </div>

          {/* Simulator vs Monte Carlo Tab */}
          <div className="inline-flex rounded-xl border border-slate-800 bg-slate-950/70 p-0.5">
            <button
              type="button"
              onClick={() => setActiveTab('play')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-semibold transition ${
                activeTab === 'play'
                  ? 'bg-amber-500/20 text-amber-200'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <Sparkles className="h-3.5 w-3.5" />
              Gacha Interaktif
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('odds')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-semibold transition ${
                activeTab === 'odds'
                  ? 'bg-amber-500/20 text-amber-200'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <BarChart3 className="h-3.5 w-3.5" />
              Simulasi Peluang
            </button>
          </div>
        </div>
      </div>

      {syncNotice && (
        <div className="mt-3 rounded-xl border border-sky-500/25 bg-sky-500/10 px-3 py-2 text-xs text-sky-200">
          {syncNotice}
        </div>
      )}

      {/* Setup Controls */}
      <div className="mt-4 grid grid-cols-1 gap-3 rounded-xl border border-slate-800/90 bg-slate-950/60 p-3.5 md:grid-cols-2 xl:grid-cols-4">
        {/* Target Rate-Up */}
        <div>
          <label className="mb-1 block text-[11px] font-semibold uppercase tracking-wide text-slate-400">
            Target Rate-Up ({rules.topRarity}★)
          </label>
          <select
            value={
              pools.featuredOptions.includes(activeFeaturedName)
                ? activeFeaturedName
                : pools.featuredOptions[0] ?? ''
            }
            onChange={(e) => {
              setSelectedFeatured(e.target.value);
              setCustomFeatured('');
            }}
            className="w-full rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs text-slate-100 focus:border-amber-400/60 focus:outline-none"
          >
            {pools.featuredOptions.map((name) => (
              <option key={name} value={name}>
                {name}
              </option>
            ))}
          </select>
          <input
            type="text"
            value={customFeatured}
            onChange={(e) => setCustomFeatured(e.target.value)}
            placeholder="Atau ketik nama banner custom..."
            className="mt-1.5 w-full rounded-lg border border-slate-800 bg-slate-900/80 px-2.5 py-1 text-xs text-slate-200 placeholder:text-slate-500 focus:border-amber-400/50 focus:outline-none"
          />
        </div>

        {/* Pity & Guarantee */}
        <div>
          <label className="mb-1 block text-[11px] font-semibold uppercase tracking-wide text-slate-400">
            Pity Saat Ini (Max {rules.hardPity})
          </label>
          <div className="flex items-center gap-2">
            <input
              type="number"
              min={0}
              max={rules.hardPity - 1}
              value={simState.pityTop}
              onChange={(e) => {
                const val = Math.max(
                  0,
                  Math.min(rules.hardPity - 1, Number(e.target.value) || 0)
                );
                setSimState((prev) => ({ ...prev, pityTop: val }));
              }}
              className="w-20 rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 font-mono text-xs text-slate-100 focus:border-amber-400/60 focus:outline-none"
            />
            <button
              type="button"
              onClick={() =>
                setSimState((prev) => ({
                  ...prev,
                  guaranteed: !prev.guaranteed,
                }))
              }
              className={`flex-1 rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition ${
                simState.guaranteed
                  ? 'border-sky-400/50 bg-sky-500/20 text-sky-200'
                  : 'border-slate-700 bg-slate-900 text-slate-300 hover:border-slate-600'
              }`}
            >
              {simState.guaranteed ? 'Guaranteed ✓' : rules.winRateLabel}
            </button>
          </div>
          {rules.hasCapturingRadiance && (
            <label className="mt-1.5 inline-flex cursor-pointer items-center gap-1.5 text-[11px] text-slate-400">
              <input
                type="checkbox"
                checked={enableCapturingRadiance}
                onChange={(e) => setEnableCapturingRadiance(e.target.checked)}
                className="h-3.5 w-3.5 rounded border-slate-600 bg-slate-900 accent-fuchsia-500"
              />
              Aktifkan Capturing Radiance
            </label>
          )}
        </div>

        {/* Mode Saldo / Unlimited */}
        <div>
          <label className="mb-1 block text-[11px] font-semibold uppercase tracking-wide text-slate-400">
            Mode & Saldo Pull
          </label>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setBudgetMode('unlimited')}
              className={`inline-flex flex-1 items-center justify-center gap-1 rounded-lg border px-2 py-1.5 text-xs font-semibold transition ${
                budgetMode === 'unlimited'
                  ? 'border-amber-400/50 bg-amber-500/20 text-amber-200'
                  : 'border-slate-800 bg-slate-900 text-slate-400 hover:text-slate-200'
              }`}
            >
              <InfinityIcon className="h-3.5 w-3.5" />
              Unlimited
            </button>
            <button
              type="button"
              onClick={() => setBudgetMode('budget')}
              className={`inline-flex flex-1 items-center justify-center gap-1 rounded-lg border px-2 py-1.5 text-xs font-semibold transition ${
                budgetMode === 'budget'
                  ? 'border-emerald-400/50 bg-emerald-500/20 text-emerald-200'
                  : 'border-slate-800 bg-slate-900 text-slate-400 hover:text-slate-200'
              }`}
            >
              <Wallet className="h-3.5 w-3.5" />
              Saldo
            </button>
          </div>
          <div className="mt-1.5 flex items-center gap-1.5">
            <input
              type="number"
              min={0}
              max={2000}
              value={budgetPulls}
              onChange={(e) =>
                setBudgetPulls(
                  Math.max(0, Math.min(2000, Number(e.target.value) || 0))
                )
              }
              className="w-24 rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1 font-mono text-xs text-slate-100 focus:border-amber-400/60 focus:outline-none"
            />
            <span className="text-[11px] text-slate-400">
              pull ({(budgetPulls * gameConfig.pullCost).toLocaleString('id-ID')}{' '}
              {gameConfig.currencyName})
            </span>
          </div>
        </div>

        {/* Live Pity Meter */}
        <div className="flex flex-col justify-between rounded-lg border border-slate-800 bg-slate-900/70 p-2.5">
          <div className="flex items-center justify-between text-xs">
            <span className="font-medium text-slate-400">
              Peluang Next Pull ({rules.topRarity}★)
            </span>
            <span
              className={`font-mono font-bold ${
                inSoftPity ? 'text-amber-300' : 'text-slate-200'
              }`}
            >
              {(nextPullProb * 100).toFixed(1)}%
            </span>
          </div>
          <div className="my-2 h-2 w-full overflow-hidden rounded-full bg-slate-800">
            <div
              className={`h-full rounded-full transition-all duration-300 ${
                inSoftPity
                  ? 'bg-gradient-to-r from-amber-500 to-yellow-300'
                  : 'bg-sky-500/80'
              }`}
              style={{
                width: `${Math.min(100, Math.round((simState.pityTop / rules.hardPity) * 100))}%`,
              }}
            />
          </div>
          <div className="flex items-center justify-between text-[11px] text-slate-400">
            <span>
              {inSoftPity ? '🔥 Zona Soft Pity!' : `Soft pity di #${rules.softPityStart}`}
            </span>
            <span className="font-mono">
              {simState.pityTop}/{rules.hardPity}
            </span>
          </div>
        </div>
      </div>

      <p className="mt-2 text-[11px] text-slate-500">{rules.ruleSummary}</p>

      {/* TAB 1: INTERACTIVE PULL SANDBOX */}
      {activeTab === 'play' ? (
        <div className="mt-4 space-y-4">
          {/* Action Buttons */}
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              disabled={!canPull}
              onClick={handlePullSingle}
              className="inline-flex items-center gap-2 rounded-xl border border-slate-700 bg-slate-800 px-4 py-2.5 text-sm font-bold text-slate-100 transition hover:border-slate-500 hover:bg-slate-700 disabled:cursor-not-allowed disabled:opacity-40"
            >
              <Sparkles className="h-4 w-4 text-sky-300" />
              Pull 1×
            </button>

            <button
              type="button"
              disabled={!canPull}
              onClick={handlePullTen}
              className="inline-flex items-center gap-2 rounded-xl border border-amber-400/60 bg-gradient-to-r from-amber-500/25 via-yellow-500/20 to-amber-500/25 px-5 py-2.5 text-sm font-bold text-amber-100 shadow-md shadow-amber-500/10 transition hover:from-amber-500/35 hover:to-amber-500/35 disabled:cursor-not-allowed disabled:opacity-40"
            >
              <Star className="h-4 w-4 fill-amber-300 text-amber-300" />
              Pull {budgetMode === 'budget' ? Math.min(10, budgetPulls) : 10}×
            </button>

            <button
              type="button"
              disabled={!canPull}
              onClick={handlePullUntilTop}
              className="inline-flex items-center gap-2 rounded-xl border border-purple-400/45 bg-purple-500/15 px-4 py-2.5 text-xs font-bold text-purple-200 transition hover:bg-purple-500/25 disabled:cursor-not-allowed disabled:opacity-40"
            >
              <Zap className="h-4 w-4 text-purple-300" />
              Sampai Dapat {rules.topRarity}★
            </button>

            {budgetMode === 'budget' && budgetPulls === 0 && (
              <button
                type="button"
                onClick={() => setBudgetPulls(80)}
                className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-500/40 bg-emerald-500/15 px-3 py-2 text-xs font-semibold text-emerald-200 transition hover:bg-emerald-500/25"
              >
                +80 Pull Isi Ulang
              </button>
            )}
          </div>

          {/* Reveal Stage */}
          <div
            key={batchPulseId}
            className={`rounded-2xl border p-4 transition-all duration-300 ${
              highestRarityInBatch === 'top'
                ? 'border-amber-400/70 bg-gradient-to-br from-amber-500/15 via-slate-950/90 to-yellow-500/10 shadow-lg shadow-amber-500/15'
                : highestRarityInBatch === 'mid'
                  ? 'border-purple-400/45 bg-gradient-to-br from-purple-500/10 via-slate-950/90 to-slate-950/95'
                  : 'border-slate-800 bg-slate-950/75'
            }`}
          >
            {lastBatch.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-8 text-center">
                <Sparkles className="mb-2 h-7 w-7 text-amber-300/70" />
                <p className="text-sm font-semibold text-slate-200">
                  Siap uji hoki di banner {activeFeaturedName}
                </p>
                <p className="mt-1 text-xs text-slate-400">
                  Tekan <strong>Pull 10×</strong> atau <strong>Sampai Dapat {rules.topRarity}★</strong> di atas untuk melihat hasil gacha.
                </p>
              </div>
            ) : (
              <>
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    {highestRarityInBatch === 'top' ? (
                      <span className="inline-flex items-center gap-1 rounded-full border border-amber-400/60 bg-amber-500/20 px-2.5 py-0.5 text-xs font-bold text-amber-200">
                        <Flame className="h-3.5 w-3.5" />
                        EMAS! {rules.topRarity}★ Keluar
                      </span>
                    ) : highestRarityInBatch === 'mid' ? (
                      <span className="inline-flex items-center gap-1 rounded-full border border-purple-400/45 bg-purple-500/15 px-2.5 py-0.5 text-xs font-semibold text-purple-200">
                        <Sparkles className="h-3.5 w-3.5" />
                        Ungu ({rules.midRarity}★)
                      </span>
                    ) : (
                      <span className="rounded-full border border-slate-700 bg-slate-800 px-2.5 py-0.5 text-xs font-medium text-slate-300">
                        {rules.lowRarity}★ Drop
                      </span>
                    )}
                    <span className="text-xs text-slate-400">
                      Menampilkan {lastBatch.length} pull terakhir (total sesi:{' '}
                      <strong className="font-mono text-slate-200">
                        {simState.totalPulls}
                      </strong>
                      )
                    </span>
                  </div>
                </div>

                <div
                  className={`grid gap-2.5 ${
                    lastBatch.length === 1
                      ? 'mx-auto max-w-sm grid-cols-1'
                      : 'grid-cols-2 sm:grid-cols-3 md:grid-cols-5'
                  }`}
                >
                  {lastBatch.map((item) => {
                    const badge = getOutcomeBadge(item);
                    const cardCls = item.isTopRarity
                      ? 'border-amber-400/75 bg-gradient-to-b from-amber-500/20 to-slate-900/95 shadow-md shadow-amber-500/15 ring-1 ring-amber-400/30'
                      : item.isMidRarity
                        ? 'border-purple-500/45 bg-gradient-to-b from-purple-500/15 to-slate-900/95'
                        : 'border-slate-800 bg-slate-900/80';
                    return (
                      <div
                        key={item.id}
                        className={`flex flex-col justify-between rounded-xl border p-2.5 transition ${cardCls}`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <SimCardAvatar
                            gameId={activeGame}
                            bannerType={bannerType}
                            itemName={item.itemName}
                            isTopRarity={item.isTopRarity}
                            isMidRarity={item.isMidRarity}
                            iconMap={itemIconMap}
                          />
                          <span
                            className={`font-mono text-[11px] font-bold ${
                              item.isTopRarity
                                ? 'text-amber-300'
                                : item.isMidRarity
                                  ? 'text-purple-300'
                                  : 'text-slate-500'
                            }`}
                          >
                            {item.rarity}★
                          </span>
                        </div>
                        <div className="mt-2">
                          <p
                            className={`line-clamp-2 text-xs font-bold leading-snug ${
                              item.isTopRarity
                                ? 'text-amber-100'
                                : item.isMidRarity
                                  ? 'text-purple-100'
                                  : 'text-slate-300'
                            }`}
                            title={item.itemName}
                          >
                            {item.itemName}
                          </p>
                          <div className="mt-1.5 flex flex-wrap items-center gap-1">
                            {badge && (
                              <span
                                className={`rounded border px-1.5 py-0.5 text-[10px] font-bold ${badge.cls}`}
                              >
                                {badge.label}
                              </span>
                            )}
                            {item.isTopRarity && (
                              <span className="rounded bg-slate-950/70 px-1.5 py-0.5 font-mono text-[10px] text-amber-200">
                                Pity {item.pityAtDrop}
                              </span>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </>
            )}
          </div>

          {/* Session Stats & Top Drops Log */}
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
            <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-3">
              <p className="text-[11px] text-slate-400">Total Pull Sesi</p>
              <p className="mt-0.5 font-mono text-lg font-bold text-slate-100">
                {simState.totalPulls}
              </p>
              <p className="text-[11px] text-slate-500">
                {currencySpent.toLocaleString('id-ID')} {gameConfig.currencyName}
              </p>
            </div>

            <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-3">
              <p className="text-[11px] text-slate-400">Rate-Up Didapat</p>
              <p className="mt-0.5 font-mono text-lg font-bold text-amber-300">
                {simState.featuredObtained}×
              </p>
              <p className="truncate text-[11px] text-slate-500">
                {activeFeaturedName}
              </p>
            </div>

            <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-3">
              <p className="text-[11px] text-slate-400">Status Next {rules.topRarity}★</p>
              <p
                className={`mt-0.5 text-sm font-bold ${
                  simState.guaranteed ? 'text-sky-300' : 'text-slate-200'
                }`}
              >
                {simState.guaranteed ? 'Guaranteed' : rules.winRateLabel}
              </p>
              <p className="text-[11px] text-slate-500">
                Pity saat ini: {simState.pityTop}/{rules.hardPity}
              </p>
            </div>

            <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-3">
              <p className="text-[11px] text-slate-400">Win Rate 50/50 Sesi</p>
              <p className="mt-0.5 font-mono text-lg font-bold text-emerald-300">
                {sessionWinRate !== null ? `${sessionWinRate}%` : '—'}
              </p>
              <p className="text-[11px] text-slate-500">
                {simState.featuredWins} menang • {simState.featuredLosses} kalah
              </p>
            </div>
          </div>

          {simState.topDrops.length > 0 && (
            <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-3">
              <p className="mb-2 text-xs font-semibold text-slate-300">
                Log {rules.topRarity}★ Sesi Ini ({simState.topDrops.length})
              </p>
              <div className="flex flex-wrap gap-1.5">
                {simState.topDrops.map((drop) => (
                  <span
                    key={drop.id}
                    className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-medium ${
                      drop.isFeatured
                        ? 'border-amber-400/45 bg-amber-500/15 text-amber-100'
                        : 'border-rose-400/40 bg-rose-500/15 text-rose-200'
                    }`}
                  >
                    <span>{drop.itemName}</span>
                    <span className="font-mono text-[11px] opacity-80">
                      #{drop.pityAtDrop}
                    </span>
                  </span>
                ))}
              </div>
            </div>
          )}
        </div>
      ) : (
        /* TAB 2: MONTE CARLO ODDS LAB */
        <div className="mt-4 space-y-4">
          <div className="flex flex-wrap items-end gap-3 rounded-xl border border-slate-800 bg-slate-950/60 p-3.5">
            <div>
              <label className="mb-1 block text-[11px] font-semibold uppercase tracking-wide text-slate-400">
                Target Copy Rate-Up
              </label>
              <select
                value={mcTargetCopies}
                onChange={(e) => setMcTargetCopies(Number(e.target.value) || 1)}
                className="rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs font-semibold text-slate-100 focus:border-amber-400/60 focus:outline-none"
              >
                {[1, 2, 3, 4, 5, 6, 7].map((n) => (
                  <option key={n} value={n}>
                    {n}× Copy ({bannerType === 'weapon' ? `R${n}/S${n}` : `C${n - 1}/E${n - 1}`})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-[11px] font-semibold uppercase tracking-wide text-slate-400">
                Jumlah Skenario
              </label>
              <select
                value={mcTrials}
                onChange={(e) => setMcTrials(Number(e.target.value) || 1000)}
                className="rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs font-semibold text-slate-100 focus:border-amber-400/60 focus:outline-none"
              >
                <option value={500}>500× Skenario</option>
                <option value={1000}>1.000× Skenario</option>
                <option value={3000}>3.000× Skenario</option>
              </select>
            </div>

            <button
              type="button"
              onClick={handleRunMonteCarlo}
              className="inline-flex items-center gap-2 rounded-xl border border-amber-400/60 bg-amber-500/20 px-4 py-2 text-xs font-bold text-amber-100 transition hover:bg-amber-500/30"
            >
              <ShieldCheck className="h-4 w-4 text-amber-300" />
              Hitung Peluang ({budgetPulls} Pull)
            </button>
          </div>

          {mcResult ? (
            <div className="space-y-3 rounded-2xl border border-slate-800 bg-slate-950/75 p-4">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <p className="text-xs text-slate-400">
                    Peluang dapat <strong>{mcResult.targetCopies}× {activeFeaturedName}</strong> dengan{' '}
                    <strong className="text-slate-200">{mcResult.availablePulls} pull</strong> (pity awal{' '}
                    {simState.pityTop}, {simState.guaranteed ? 'Guaranteed' : rules.winRateLabel})
                  </p>
                  <div className="mt-1 flex items-baseline gap-2.5">
                    <span
                      className={`font-mono text-3xl font-extrabold ${
                        mcResult.successRate >= 80
                          ? 'text-emerald-300'
                          : mcResult.successRate >= 50
                            ? 'text-amber-300'
                            : 'text-rose-300'
                      }`}
                    >
                      {mcResult.successRate.toFixed(1)}%
                    </span>
                    <span className="text-xs font-semibold text-slate-400">
                      {mcResult.successRate >= 85
                        ? 'Sangat Aman'
                        : mcResult.successRate >= 60
                          ? 'Cukup Aman'
                          : mcResult.successRate >= 35
                            ? 'Gacha Tipis'
                            : 'Berisiko Tinggi'}
                    </span>
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-2 text-center">
                  <div className="rounded-lg border border-slate-800 bg-slate-900/80 px-3 py-2">
                    <p className="text-[10px] text-slate-400">Median Pull</p>
                    <p className="font-mono text-sm font-bold text-slate-100">
                      {mcResult.medianPullsToTarget ?? '—'}
                    </p>
                  </div>
                  <div className="rounded-lg border border-slate-800 bg-slate-900/80 px-3 py-2">
                    <p className="text-[10px] text-slate-400">P75 (Aman)</p>
                    <p className="font-mono text-sm font-bold text-amber-200">
                      {mcResult.p75PullsToTarget ?? '—'}
                    </p>
                  </div>
                  <div className="rounded-lg border border-slate-800 bg-slate-900/80 px-3 py-2">
                    <p className="text-[10px] text-slate-400">P90 (Sial)</p>
                    <p className="font-mono text-sm font-bold text-rose-200">
                      {mcResult.p90PullsToTarget ?? '—'}
                    </p>
                  </div>
                </div>
              </div>

              <div className="space-y-1.5 pt-2">
                <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">
                  Distribusi Hasil ({mcResult.trials.toLocaleString('id-ID')}× simulasi • rata-rata {mcResult.averageCopies} copy)
                </p>
                {mcResult.copyDistribution.map((row) => (
                  <div key={row.copies} className="flex items-center gap-2.5 text-xs">
                    <span className="w-28 shrink-0 text-slate-300">
                      {row.label}
                    </span>
                    <div className="h-2.5 flex-1 overflow-hidden rounded-full bg-slate-800">
                      <div
                        className={`h-full rounded-full ${
                          row.copies >= mcResult.targetCopies
                            ? 'bg-emerald-400/85'
                            : 'bg-rose-400/70'
                        }`}
                        style={{ width: `${Math.min(100, row.percent)}%` }}
                      />
                    </div>
                    <span className="w-12 text-right font-mono text-slate-300">
                      {row.percent.toFixed(1)}%
                    </span>
                  </div>
                ))}
              </div>
            </div>
          ) : (
            <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-6 text-center text-xs text-slate-400">
              Atur <strong>Saldo Pull</strong> dan <strong>Pity</strong> di atas (atau klik <em>Tarik Pity & Tabungan Asli</em>), lalu tekan <strong>Hitung Peluang</strong> untuk mensimulasikan ribuan skenario gacha.
            </div>
          )}
        </div>
      )}
        </>
      )}
    </section>
  );
}
