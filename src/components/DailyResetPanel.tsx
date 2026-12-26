'use client';

import { useState } from 'react';
import {
  AlertTriangle,
  Check,
  ChevronDown,
  ChevronUp,
  ListChecks,
  RefreshCw,
  Sparkles,
  Zap,
} from 'lucide-react';
import { useLiveSecond } from '@/hooks/useClock';
import { computeLiveStamina } from '@/hooks/useDailySync';
import { GAMES, GAME_ORDER } from '@/lib/games';
import {
  RESET_TASKS,
  getDailyResetWindow,
  getWeeklyResetWindow,
} from '@/lib/resets';
import { formatWibTime, getCountdown } from '@/lib/time';
import {
  ChecklistTimestamps,
  DailySyncResponse,
  GameDailyAccountStatus,
  GameId,
} from '@/types/event';

interface DailyResetPanelProps {
  now: number;
  selectedGames: GameId[];
  checkedMap: ChecklistTimestamps;
  onToggleTask: (taskId: string, currentlyChecked: boolean) => void;
  syncData: DailySyncResponse | null;
  syncing: boolean;
  syncError: string | null;
  canFetchSync: boolean;
  onRefreshSync: (force?: boolean) => Promise<void>;
}

const STAMINA_FILL_CLASS: Record<GameId, string> = {
  genshin: 'bg-sky-400',
  hsr: 'bg-purple-400',
  endfield: 'bg-amber-400',
  silver_palace: 'bg-rose-400',
};

const ENV_HINT_BY_GAME: Record<GameId, string> = {
  genshin: 'HOYOLAB_COOKIE',
  hsr: 'HOYOLAB_COOKIE',
  endfield: 'SKPORT_ACCOUNT_TOKEN',
  silver_palace: '',
};

export function DailyResetPanel({
  now,
  selectedGames,
  checkedMap,
  onToggleTask,
  syncData,
  syncing,
  syncError,
  canFetchSync,
  onRefreshSync,
}: DailyResetPanelProps) {
  const [expanded, setExpanded] = useState(false);
  const liveNow = useLiveSecond(now, now > 0);

  const dailyWindow = getDailyResetWindow(liveNow);
  const weeklyWindow = getWeeklyResetWindow(liveNow);
  const dailyCountdown = getCountdown(dailyWindow.nextResetMs, liveNow);
  const weeklyCountdown = getCountdown(weeklyWindow.nextResetMs, liveNow);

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

  const isTaskApiSynced = (
    gameId: GameId,
    cadence: 'daily' | 'weekly'
  ): boolean => {
    const status = syncData?.games[gameId];
    if (!status || status.status !== 'ok') return false;
    return cadence === 'daily'
      ? Boolean(status.dailyProgress?.completed)
      : Boolean(status.weeklyProgress?.completed);
  };

  const dailyDoneCount = dailyTasks.filter((t) =>
    isTaskDone(t.id, 'daily')
  ).length;
  const weeklyDoneCount = weeklyTasks.filter((t) =>
    isTaskDone(t.id, 'weekly')
  ).length;

  const visibleGameIds = GAME_ORDER.filter((id) => selectedGames.includes(id));

  const cooldownRemainingMs =
    syncData && liveNow > 0
      ? Math.max(0, syncData.nextAllowedSyncAt - liveNow)
      : 0;
  const inCooldown = cooldownRemainingMs > 0;
  const cooldownMin = Math.ceil(cooldownRemainingMs / 60000);

  const renderGameSyncCard = (gameId: GameId) => {
    const game = GAMES[gameId];
    const info: GameDailyAccountStatus | undefined = syncData?.games[gameId];

    return (
      <div
        key={gameId}
        className="flex flex-col justify-between gap-2 rounded-xl border border-slate-800/80 bg-[#151a26] p-3"
      >
        <div className="flex items-center justify-between gap-2">
          <span
            className={`inline-flex items-center gap-1.5 rounded border px-1.5 py-0.5 text-[10px] font-semibold ${game.badgeClass}`}
          >
            <span className={`h-1.5 w-1.5 rounded-full ${game.dotClass}`} />
            {game.shortName}
          </span>

          {info?.status === 'ok' && info.dailyProgress && (
            <span
              className={`inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[10px] font-semibold ${
                info.dailyProgress.completed
                  ? 'bg-emerald-500/15 text-emerald-300'
                  : 'bg-slate-800 text-slate-300'
              }`}
            >
              {info.dailyProgress.completed && <Check className="h-2.5 w-2.5" />}
              {info.dailyProgress.label} {info.dailyProgress.current}/
              {info.dailyProgress.max}
            </span>
          )}

          {info?.status === 'unconfigured' && (
            <span className="rounded bg-slate-800/90 px-1.5 py-0.5 text-[10px] text-slate-400">
              Belum terhubung
            </span>
          )}

          {info?.status === 'unsupported' && (
            <span className="rounded bg-slate-800/90 px-1.5 py-0.5 text-[10px] text-slate-400">
              Manual
            </span>
          )}

          {info?.status === 'error' && (
            <span className="inline-flex items-center gap-1 rounded bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-medium text-amber-300">
              <AlertTriangle className="h-2.5 w-2.5" />
              Gagal sync
            </span>
          )}
        </div>

        {info?.status === 'ok' && info.stamina ? (
          (() => {
            const live = computeLiveStamina(info.stamina, liveNow);
            const isNearCap = live.percent >= 90;
            return (
              <div className="space-y-1.5">
                <div className="flex items-baseline justify-between gap-2">
                  <span className="inline-flex items-center gap-1 text-[11px] text-slate-400">
                    <Zap className="h-3 w-3 text-slate-400" />
                    {info.stamina.label}
                  </span>
                  <span
                    className={`font-mono text-xs font-bold ${
                      isNearCap ? 'text-amber-300' : 'text-slate-100'
                    }`}
                    suppressHydrationWarning
                  >
                    {live.current}
                    <span className="text-slate-500">/{live.max}</span>
                  </span>
                </div>

                <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
                  <div
                    className={`h-full rounded-full transition-all duration-500 ${
                      isNearCap ? 'bg-amber-400' : STAMINA_FILL_CLASS[gameId]
                    }`}
                    style={{ width: `${live.percent}%` }}
                  />
                </div>

                <div className="flex flex-wrap items-center justify-between gap-1 text-[10px] text-slate-400">
                  <span
                    className={
                      live.isFull || isNearCap
                        ? 'font-semibold text-amber-300'
                        : undefined
                    }
                    suppressHydrationWarning
                  >
                    {live.isFull || !info.stamina.fullAtMs
                      ? '⚠️ Sudah penuh (Overcap)!'
                      : `Penuh ${formatWibTime(info.stamina.fullAtMs, liveNow)} (${getCountdown(info.stamina.fullAtMs, liveNow).label})`}
                  </span>
                  {info.stamina.reserve && info.stamina.reserve.current > 0 && (
                    <span className="font-mono text-purple-300">
                      +{info.stamina.reserve.current} {info.stamina.reserve.label}
                    </span>
                  )}
                </div>

                {info.weeklyProgress && (
                  <p className="truncate text-[10px] text-slate-500">
                    {info.weeklyProgress.summary}
                  </p>
                )}
              </div>
            );
          })()
        ) : info?.status === 'error' ? (
          <p className="line-clamp-2 text-[11px] text-amber-200/85">
            {info.errorMessage || 'Tidak dapat memuat status akun.'}
          </p>
        ) : info?.status === 'unconfigured' ? (
          <p className="text-[11px] text-slate-500">
            Isi env <code className="font-mono text-slate-400">{ENV_HINT_BY_GAME[gameId]}</code> di Vercel untuk sinkron otomatis.
          </p>
        ) : info?.status === 'unsupported' ? (
          <p className="text-[11px] text-slate-500">
            Belum ada API resmi dari Elementa. Gunakan checklist manual di bawah.
          </p>
        ) : (
          <div className="h-9 animate-pulse rounded-lg bg-slate-800/60" />
        )}
      </div>
    );
  };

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
              Reset 03:00 WIB (harian) &amp; Senin 03:00 WIB (mingguan)
              {syncData && (
                <span className="ml-1.5 text-slate-500" suppressHydrationWarning>
                  • Sinkron {formatWibTime(syncData.syncedAt)}
                </span>
              )}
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

          {canFetchSync && (
            <button
              id="btn-sync-daily-accounts"
              type="button"
              disabled={syncing || inCooldown}
              onClick={() => void onRefreshSync(true)}
              title={
                inCooldown
                  ? `Cooldown cache aktif (${cooldownMin} mnt lagi) agar aman dari CAPTCHA HoYoLAB`
                  : 'Sinkronkan status Resin, Trailblaze Power, Sanity, dan Daily dari HoYoLAB & SKPORT'
              }
              className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-500/35 bg-emerald-500/10 px-2.5 py-1.5 text-xs font-medium text-emerald-300 transition hover:bg-emerald-500/20 disabled:cursor-not-allowed disabled:opacity-55"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${syncing ? 'animate-spin' : ''}`}
              />
              <span>
                {syncing
                  ? 'Menyinkronkan...'
                  : inCooldown
                    ? `Sync (${cooldownMin}m)`
                    : 'Sync Akun'}
              </span>
            </button>
          )}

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

      {syncError && (
        <div
          role="alert"
          className="mt-3 flex items-center gap-2 rounded-xl border border-amber-500/35 bg-amber-500/10 px-3 py-2 text-xs text-amber-200"
        >
          <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-amber-300" />
          <span>{syncError}</span>
        </div>
      )}

      {/* Live Stamina & Daily Account Sync Strip */}
      {canFetchSync && (syncData || syncing) && visibleGameIds.length > 0 && (
        <div className="mt-3.5 grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
          {visibleGameIds.map(renderGameSyncCard)}
        </div>
      )}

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
                const apiSynced = isTaskApiSynced(task.gameId, 'daily');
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
                        {apiSynced && (
                          <span className="inline-flex items-center gap-0.5 rounded bg-emerald-500/15 px-1.5 py-0.5 text-[10px] font-medium text-emerald-300">
                            <Sparkles className="h-2.5 w-2.5" />
                            Sinkron
                          </span>
                        )}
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
                const apiSynced = isTaskApiSynced(task.gameId, 'weekly');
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
                        {apiSynced && (
                          <span className="inline-flex items-center gap-0.5 rounded bg-emerald-500/15 px-1.5 py-0.5 text-[10px] font-medium text-emerald-300">
                            <Sparkles className="h-2.5 w-2.5" />
                            Sinkron
                          </span>
                        )}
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
