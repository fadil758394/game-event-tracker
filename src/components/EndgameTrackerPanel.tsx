'use client';

import { useState } from 'react';
import {
  Check,
  ChevronDown,
  ChevronUp,
  Minus,
  Plus,
  Swords,
  Trophy,
} from 'lucide-react';
import { EndgameProgressMap } from '@/hooks/useEndgameTracker';
import { ENDGAME_MODES, getEndgameCycleInfo } from '@/lib/endgame';
import { GAMES } from '@/lib/games';
import { formatWibShortDate, getCountdown } from '@/lib/time';
import { GameId } from '@/types/event';

interface EndgameTrackerPanelProps {
  now: number;
  selectedGames: GameId[];
  progressMap: EndgameProgressMap;
  error: string | null;
  onUpdateProgress: (params: {
    gameId: GameId;
    modeKey: string;
    cycleKey: string;
    stars: number;
    maxStars: number;
  }) => Promise<void>;
}

export function EndgameTrackerPanel({
  now,
  selectedGames,
  progressMap,
  error,
  onUpdateProgress,
}: EndgameTrackerPanelProps) {
  const [expanded, setExpanded] = useState(true);

  const visibleModes = ENDGAME_MODES.filter((m) =>
    selectedGames.includes(m.gameId)
  );

  const cycles = visibleModes.map((mode) => getEndgameCycleInfo(mode, now));
  const clearedCount = cycles.filter((c) => {
    const saved = progressMap[c.mode.modeKey];
    return saved && saved.cycleKey === c.cycleKey && saved.cleared;
  }).length;

  return (
    <section
      aria-labelledby="endgame-tracker-heading"
      className="rounded-2xl border border-slate-800/80 bg-[#11151f] p-4 sm:p-5"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={() => setExpanded((v) => !v)}
          aria-expanded={expanded}
          className="flex flex-1 items-center gap-2.5 text-left"
        >
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-rose-500/15 text-rose-300">
            <Swords className="h-4 w-4" />
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h2
                id="endgame-tracker-heading"
                className="text-sm font-bold tracking-tight text-slate-100 sm:text-base"
              >
                Endgame Cycle Tracker
              </h2>
              <span className="rounded-full bg-slate-800 px-2 py-0.5 font-mono text-[10px] font-semibold text-slate-300">
                {clearedCount}/{cycles.length} Full Clear
              </span>
            </div>
            <p className="text-xs text-slate-400">
              Rotasi Abyss, Theater, MoC, Pure Fiction, Apocalyptic Shadow &amp; reset otomatis WIB
            </p>
          </div>
          <span className="ml-auto rounded-lg p-1 text-slate-400 hover:bg-slate-800 hover:text-white">
            {expanded ? (
              <ChevronUp className="h-4 w-4" />
            ) : (
              <ChevronDown className="h-4 w-4" />
            )}
          </span>
        </button>
      </div>

      {error && (
        <div
          role="alert"
          className="mt-3 rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-200"
        >
          {error}
        </div>
      )}

      {expanded && (
        <div className="mt-4 grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
          {cycles.map(({ mode, cycleKey, endMs }) => {
            const game = GAMES[mode.gameId];
            const saved = progressMap[mode.modeKey];
            const isSameCycle = saved && saved.cycleKey === cycleKey;
            const currentStars = isSameCycle ? saved.stars : 0;
            const isCleared = currentStars >= mode.maxStars;
            const pct = Math.min(
              100,
              Math.round((currentStars / Math.max(1, mode.maxStars)) * 100)
            );
            const countdown = getCountdown(endMs, now);
            const step = mode.maxStars >= 30 ? 3 : 1;

            return (
              <div
                key={mode.modeKey}
                className={`flex flex-col justify-between gap-2.5 rounded-xl border p-3.5 transition ${
                  isCleared
                    ? 'border-emerald-500/30 bg-emerald-500/[0.06]'
                    : 'border-slate-800/90 bg-[#151a26]'
                }`}
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className={`inline-flex items-center gap-1 rounded border px-1.5 py-0.5 text-[10px] font-semibold ${game.badgeClass}`}
                    >
                      <span className={`h-1.5 w-1.5 rounded-full ${game.dotClass}`} />
                      {game.shortName}
                    </span>

                    <span
                      className={`rounded px-1.5 py-0.5 font-mono text-[10px] font-medium ${
                        !isCleared && countdown.urgency === 'critical'
                          ? 'bg-rose-500/20 text-rose-300'
                          : !isCleared && countdown.urgency === 'warning'
                            ? 'bg-amber-500/20 text-amber-300'
                            : 'bg-slate-800 text-slate-300'
                      }`}
                      title={`Reset ${formatWibShortDate(endMs)} 03:00 WIB`}
                      suppressHydrationWarning
                    >
                      Reset {countdown.label}
                    </span>
                  </div>

                  <div className="mt-2 flex items-center justify-between gap-2">
                    <h3 className="text-xs font-bold text-slate-100 sm:text-sm">
                      {mode.name}
                    </h3>
                    <span className="font-mono text-xs font-bold text-slate-200">
                      {currentStars}
                      <span className="text-slate-500">/{mode.maxStars}</span>
                    </span>
                  </div>
                  <p className="mt-0.5 text-[11px] text-slate-400">
                    {mode.rewardHint}
                  </p>
                </div>

                <div className="space-y-2">
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
                    <div
                      className={`h-full rounded-full transition-all duration-300 ${
                        isCleared ? 'bg-emerald-400' : 'bg-rose-400'
                      }`}
                      style={{ width: `${pct}%` }}
                    />
                  </div>

                  <div className="flex items-center justify-between gap-1.5">
                    <div className="inline-flex items-center gap-1">
                      <button
                        type="button"
                        disabled={currentStars <= 0}
                        onClick={() =>
                          void onUpdateProgress({
                            gameId: mode.gameId,
                            modeKey: mode.modeKey,
                            cycleKey,
                            stars: Math.max(0, currentStars - step),
                            maxStars: mode.maxStars,
                          })
                        }
                        aria-label={`Kurangi ${mode.unitLabel} ${mode.name}`}
                        className="rounded-md border border-slate-700 bg-slate-900 p-1 text-slate-300 transition hover:bg-slate-800 disabled:opacity-35"
                      >
                        <Minus className="h-3 w-3" />
                      </button>
                      <button
                        type="button"
                        disabled={currentStars >= mode.maxStars}
                        onClick={() =>
                          void onUpdateProgress({
                            gameId: mode.gameId,
                            modeKey: mode.modeKey,
                            cycleKey,
                            stars: Math.min(mode.maxStars, currentStars + step),
                            maxStars: mode.maxStars,
                          })
                        }
                        aria-label={`Tambah ${mode.unitLabel} ${mode.name}`}
                        className="rounded-md border border-slate-700 bg-slate-900 p-1 text-slate-300 transition hover:bg-slate-800 disabled:opacity-35"
                      >
                        <Plus className="h-3 w-3" />
                      </button>
                    </div>

                    <button
                      type="button"
                      onClick={() =>
                        void onUpdateProgress({
                          gameId: mode.gameId,
                          modeKey: mode.modeKey,
                          cycleKey,
                          stars: isCleared ? 0 : mode.maxStars,
                          maxStars: mode.maxStars,
                        })
                      }
                      className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-[11px] font-semibold transition ${
                        isCleared
                          ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300 hover:bg-emerald-500/25'
                          : 'border-slate-700 bg-slate-900 text-slate-300 hover:border-emerald-500/40 hover:text-emerald-200'
                      }`}
                    >
                      {isCleared ? (
                        <>
                          <Trophy className="h-3 w-3" />
                          <span>Full Clear</span>
                        </>
                      ) : (
                        <>
                          <Check className="h-3 w-3" />
                          <span>Tandai Full</span>
                        </>
                      )}
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
