'use client';

import { useState } from 'react';
import {
  Check,
  ChevronDown,
  ChevronUp,
  ListChecks,
  RefreshCw,
} from 'lucide-react';
import { GAMES } from '@/lib/games';
import {
  RESET_TASKS,
  getDailyResetWindow,
  getWeeklyResetWindow,
} from '@/lib/resets';
import { getCountdown } from '@/lib/time';
import { ChecklistTimestamps, GameId } from '@/types/event';

interface DailyResetPanelProps {
  now: number;
  selectedGames: GameId[];
  checkedMap: ChecklistTimestamps;
  onToggleTask: (taskId: string, currentlyChecked: boolean) => void;
}

export function DailyResetPanel({
  now,
  selectedGames,
  checkedMap,
  onToggleTask,
}: DailyResetPanelProps) {
  const [expanded, setExpanded] = useState(false);

  const dailyWindow = getDailyResetWindow(now);
  const weeklyWindow = getWeeklyResetWindow(now);
  const dailyCountdown = getCountdown(dailyWindow.nextResetMs, now);
  const weeklyCountdown = getCountdown(weeklyWindow.nextResetMs, now);

  const visibleTasks = RESET_TASKS.filter((task) =>
    selectedGames.includes(task.gameId)
  );
  const dailyTasks = visibleTasks.filter((t) => t.cadence === 'daily');
  const weeklyTasks = visibleTasks.filter((t) => t.cadence === 'weekly');

  const isTaskDone = (taskId: string, cadence: 'daily' | 'weekly'): boolean => {
    const checkedAt = checkedMap[taskId];
    if (!checkedAt) return false;
    const boundary =
      cadence === 'daily' ? dailyWindow.lastResetMs : weeklyWindow.lastResetMs;
    return checkedAt >= boundary;
  };

  const dailyDoneCount = dailyTasks.filter((t) =>
    isTaskDone(t.id, 'daily')
  ).length;
  const weeklyDoneCount = weeklyTasks.filter((t) =>
    isTaskDone(t.id, 'weekly')
  ).length;

  return (
    <section
      aria-labelledby="reset-checklist-heading"
      className="rounded-2xl border border-slate-800/80 bg-[#11151f] p-4 sm:p-5"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          id="btn-toggle-reset-panel"
          type="button"
          onClick={() => setExpanded((v) => !v)}
          className="flex flex-1 items-center gap-2.5 text-left"
          aria-expanded={expanded}
        >
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-emerald-500/15 text-emerald-400">
            <ListChecks className="h-4 w-4" />
          </div>
          <div className="min-w-0">
            <h2
              id="reset-checklist-heading"
              className="text-sm font-bold tracking-tight text-slate-100 sm:text-base"
            >
              Daily &amp; Weekly Reset Checklist
            </h2>
            <p className="text-xs text-slate-400">
              Otomatis reset tiap 03:00 WIB (harian) &amp; Senin 03:00 WIB (mingguan)
            </p>
          </div>
        </button>

        <div className="flex flex-wrap items-center gap-2">
          <div
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-800 bg-slate-950/70 px-2.5 py-1 text-[11px]"
            title="Sisa waktu menuju reset harian server Asia (03:00 WIB)"
          >
            <RefreshCw className="h-3 w-3 text-sky-400" />
            <span className="text-slate-400">Harian</span>
            <span
              className="font-mono font-semibold text-sky-300"
              suppressHydrationWarning
            >
              {dailyCountdown.label}
            </span>
            <span className="rounded bg-slate-800 px-1.5 py-0.5 font-mono text-[10px] text-slate-300">
              {dailyDoneCount}/{dailyTasks.length}
            </span>
          </div>

          <div
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-800 bg-slate-950/70 px-2.5 py-1 text-[11px]"
            title="Sisa waktu menuju reset mingguan server Asia (Senin 03:00 WIB)"
          >
            <RefreshCw className="h-3 w-3 text-purple-400" />
            <span className="text-slate-400">Mingguan</span>
            <span
              className="font-mono font-semibold text-purple-300"
              suppressHydrationWarning
            >
              {weeklyCountdown.label}
            </span>
            <span className="rounded bg-slate-800 px-1.5 py-0.5 font-mono text-[10px] text-slate-300">
              {weeklyDoneCount}/{weeklyTasks.length}
            </span>
          </div>

          <button
            type="button"
            onClick={() => setExpanded((v) => !v)}
            className="inline-flex items-center gap-1 rounded-lg border border-slate-800 bg-slate-900 px-2.5 py-1.5 text-xs font-medium text-slate-300 transition hover:border-slate-700 hover:text-white"
          >
            <span>{expanded ? 'Tutup' : 'Checklist'}</span>
            {expanded ? (
              <ChevronUp className="h-3.5 w-3.5" />
            ) : (
              <ChevronDown className="h-3.5 w-3.5" />
            )}
          </button>
        </div>
      </div>

      {expanded && (
        <div className="mt-4 grid grid-cols-1 gap-4 border-t border-slate-800/80 pt-4 md:grid-cols-2">
          {/* Daily Tasks */}
          <div>
            <div className="mb-2.5 flex items-center justify-between">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-sky-300">
                Harian • Reset 03:00 WIB
              </h3>
              <span className="font-mono text-[11px] text-slate-400">
                {dailyDoneCount}/{dailyTasks.length} selesai
              </span>
            </div>
            <div className="space-y-2">
              {dailyTasks.map((task) => {
                const game = GAMES[task.gameId];
                const done = isTaskDone(task.id, 'daily');
                return (
                  <button
                    key={task.id}
                    type="button"
                    onClick={() => onToggleTask(task.id, done)}
                    className={`flex w-full items-start gap-3 rounded-xl border p-3 text-left transition ${
                      done
                        ? 'border-emerald-500/30 bg-emerald-500/[0.07] opacity-75'
                        : 'border-slate-800/90 bg-[#171c29] hover:border-slate-700'
                    }`}
                  >
                    <span
                      className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-md border transition ${
                        done
                          ? 'border-emerald-500 bg-emerald-500 text-slate-950'
                          : 'border-slate-600 bg-slate-900 text-transparent'
                      }`}
                    >
                      <Check className="h-3.5 w-3.5 stroke-[3]" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span
                          className={`inline-flex items-center gap-1 rounded border px-1.5 py-0.5 text-[10px] font-semibold ${game.badgeClass}`}
                        >
                          <span
                            className={`h-1.5 w-1.5 rounded-full ${game.dotClass}`}
                          />
                          {game.shortName}
                        </span>
                        <span
                          className={`text-xs font-semibold ${
                            done
                              ? 'text-slate-400 line-through'
                              : 'text-slate-100'
                          }`}
                        >
                          {task.label}
                        </span>
                      </div>
                      <p className="mt-1 text-[11px] text-slate-400">
                        {task.hint}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Weekly Tasks */}
          <div>
            <div className="mb-2.5 flex items-center justify-between">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-purple-300">
                Mingguan • Reset Senin 03:00 WIB
              </h3>
              <span className="font-mono text-[11px] text-slate-400">
                {weeklyDoneCount}/{weeklyTasks.length} selesai
              </span>
            </div>
            <div className="space-y-2">
              {weeklyTasks.map((task) => {
                const game = GAMES[task.gameId];
                const done = isTaskDone(task.id, 'weekly');
                return (
                  <button
                    key={task.id}
                    type="button"
                    onClick={() => onToggleTask(task.id, done)}
                    className={`flex w-full items-start gap-3 rounded-xl border p-3 text-left transition ${
                      done
                        ? 'border-emerald-500/30 bg-emerald-500/[0.07] opacity-75'
                        : 'border-slate-800/90 bg-[#171c29] hover:border-slate-700'
                    }`}
                  >
                    <span
                      className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-md border transition ${
                        done
                          ? 'border-emerald-500 bg-emerald-500 text-slate-950'
                          : 'border-slate-600 bg-slate-900 text-transparent'
                      }`}
                    >
                      <Check className="h-3.5 w-3.5 stroke-[3]" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span
                          className={`inline-flex items-center gap-1 rounded border px-1.5 py-0.5 text-[10px] font-semibold ${game.badgeClass}`}
                        >
                          <span
                            className={`h-1.5 w-1.5 rounded-full ${game.dotClass}`}
                          />
                          {game.shortName}
                        </span>
                        <span
                          className={`text-xs font-semibold ${
                            done
                              ? 'text-slate-400 line-through'
                              : 'text-slate-100'
                          }`}
                        >
                          {task.label}
                        </span>
                      </div>
                      <p className="mt-1 text-[11px] text-slate-400">
                        {task.hint}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
