'use client';

import {
  AlertTriangle,
  Bell,
  BellOff,
  CheckCircle2,
  Flame,
  Gift,
  Zap,
} from 'lucide-react';
import { BrowserAlertPermission } from '@/hooks/useBrowserAlerts';
import { computeLiveStamina } from '@/hooks/useDailySync';
import { GAME_ORDER, GAMES } from '@/lib/games';
import { RESET_TASKS, getDailyResetWindow } from '@/lib/resets';
import { DAY_MS, formatWibTime, getCountdown } from '@/lib/time';
import {
  ChecklistTimestamps,
  DailySyncResponse,
  DashboardTab,
  GameEvent,
  GameId,
  RedeemCode,
} from '@/types/event';

interface TodayFocusStripProps {
  now: number;
  selectedGames: GameId[];
  events: GameEvent[];
  redeemCodes: RedeemCode[];
  checkedMap: ChecklistTimestamps;
  syncData: DailySyncResponse | null;
  alertEnabled: boolean;
  alertPermission: BrowserAlertPermission;
  onToggleAlert: () => Promise<boolean>;
  onNavigateTab: (tab: DashboardTab) => void;
}

export function TodayFocusStrip({
  now,
  selectedGames,
  events,
  redeemCodes,
  checkedMap,
  syncData,
  alertEnabled,
  alertPermission,
  onToggleAlert,
  onNavigateTab,
}: TodayFocusStripProps) {
  if (now <= 0) return null;

  // 1. Stamina paling dekat penuh / sudah penuh
  let soonestStamina: {
    gameId: GameId;
    label: string;
    current: number;
    max: number;
    isFull: boolean;
    remainingMs: number;
    fullAtMs: number | null;
  } | null = null;

  if (syncData) {
    for (const gameId of GAME_ORDER) {
      if (!selectedGames.includes(gameId)) continue;
      const g = syncData.games[gameId];
      if (!g || g.status !== 'ok' || !g.stamina) continue;
      const live = computeLiveStamina(g.stamina, now);
      if (
        !soonestStamina ||
        (live.isFull && !soonestStamina.isFull) ||
        (!soonestStamina.isFull && live.remainingMs < soonestStamina.remainingMs)
      ) {
        soonestStamina = {
          gameId,
          label: g.stamina.label,
          current: live.current,
          max: live.max,
          isFull: live.isFull,
          remainingMs: live.remainingMs,
          fullAtMs: g.stamina.fullAtMs,
        };
      }
    }
  }

  const staminaUrgent = Boolean(
    soonestStamina &&
      (soonestStamina.isFull || soonestStamina.remainingMs <= 2 * 60 * 60 * 1000)
  );

  // 2. Daily checklist hari ini
  const dailyWindow = getDailyResetWindow(now);
  const dailyCountdown = getCountdown(dailyWindow.nextResetMs, now);
  const dailyTasks = RESET_TASKS.filter(
    (t) => t.cadence === 'daily' && selectedGames.includes(t.gameId)
  );
  const dailyDone = dailyTasks.filter((t) => {
    const checkedAt = checkedMap[t.id];
    const syncedDone = Boolean(
      syncData?.games[t.gameId]?.status === 'ok' &&
        syncData?.games[t.gameId]?.dailyProgress?.completed
    );
    return (
      syncedDone || (typeof checkedAt === 'number' && checkedAt >= dailyWindow.lastResetMs)
    );
  }).length;
  const allDailyDone = dailyTasks.length > 0 && dailyDone >= dailyTasks.length;

  // 3. Event mendesak (< 24 jam & < 3 hari), tidak termasuk banner gacha
  const urgentEvents = events
    .filter(
      (ev) =>
        selectedGames.includes(ev.gameId) &&
        ev.category !== 'banner' &&
        !ev.completed &&
        ev.endTime > now &&
        ev.endTime - now <= 3 * DAY_MS
    )
    .sort((a, b) => a.endTime - b.endTime);

  const criticalCount = urgentEvents.filter(
    (ev) => ev.endTime - now <= DAY_MS
  ).length;
  const soonestEvent = urgentEvents[0] ?? null;

  // 4. Kode redeem aktif belum diklaim
  const unclaimedCodes = redeemCodes.filter(
    (c) =>
      selectedGames.includes(c.gameId) &&
      !c.claimed &&
      (!c.expiresAt || c.expiresAt > now)
  );

  return (
    <section
      aria-label="Fokus Hari Ini"
      className="rounded-2xl border border-slate-800/80 bg-[#11151f] p-3.5 sm:p-4"
    >
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="inline-flex h-6 w-6 items-center justify-center rounded-lg bg-sky-500/15 text-sky-300">
            <Flame className="h-3.5 w-3.5" />
          </span>
          <h2 className="text-xs font-bold uppercase tracking-wider text-slate-200">
            Fokus Hari Ini
          </h2>
        </div>

        {alertPermission !== 'unsupported' && (
          <button
            type="button"
            onClick={() => void onToggleAlert()}
            title={
              alertPermission === 'denied'
                ? 'Izin notifikasi diblokir browser. Aktifkan di pengaturan situs browser.'
                : 'Aktifkan pengingat browser saat stamina hampir penuh atau event hampir habis'
            }
            className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[11px] font-semibold transition ${
              alertEnabled && alertPermission === 'granted'
                ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300 hover:bg-emerald-500/20'
                : alertPermission === 'denied'
                  ? 'border-rose-500/35 bg-rose-500/10 text-rose-300'
                  : 'border-slate-700/80 bg-slate-900/90 text-slate-300 hover:border-slate-600 hover:text-white'
            }`}
          >
            {alertEnabled && alertPermission === 'granted' ? (
              <>
                <Bell className="h-3 w-3" />
                <span>Notif Stamina Aktif</span>
              </>
            ) : (
              <>
                <BellOff className="h-3 w-3" />
                <span>
                  {alertPermission === 'denied'
                    ? 'Notif Diblokir'
                    : 'Aktifkan Notif Stamina'}
                </span>
              </>
            )}
          </button>
        )}
      </div>

      <div className="grid grid-cols-2 gap-2.5 lg:grid-cols-4">
        {/* Card 1: Stamina */}
        <button
          type="button"
          onClick={() => onNavigateTab('overview')}
          className={`flex flex-col justify-between rounded-xl border p-3 text-left transition hover:brightness-110 ${
            staminaUrgent
              ? 'border-amber-500/45 bg-amber-500/10'
              : 'border-slate-800/80 bg-[#151a26]'
          }`}
        >
          <div className="flex items-center justify-between gap-1">
            <span className="text-[11px] font-medium text-slate-400">
              Stamina Terdekat
            </span>
            <Zap
              className={`h-3.5 w-3.5 ${
                staminaUrgent ? 'text-amber-300' : 'text-sky-400'
              }`}
            />
          </div>
          {soonestStamina ? (
            <div className="mt-1.5">
              <div className="flex items-baseline gap-1.5">
                <span className="font-mono text-sm font-bold text-slate-100">
                  {soonestStamina.current}/{soonestStamina.max}
                </span>
                <span className="truncate text-[11px] font-semibold text-slate-300">
                  {GAMES[soonestStamina.gameId].shortName}
                </span>
              </div>
              <p
                className={`mt-0.5 truncate text-[11px] ${
                  soonestStamina.isFull
                    ? 'font-semibold text-rose-300'
                    : staminaUrgent
                      ? 'text-amber-300'
                      : 'text-slate-400'
                }`}
              >
                {soonestStamina.isFull
                  ? 'Sudah PENUH — segera pakai!'
                  : soonestStamina.fullAtMs
                    ? `Penuh ${formatWibTime(soonestStamina.fullAtMs)} WIB`
                    : soonestStamina.label}
              </p>
            </div>
          ) : (
            <div className="mt-1.5">
              <p className="text-xs font-semibold text-slate-300">Belum Sync</p>
              <p className="mt-0.5 text-[11px] text-slate-500">
                Buka Daily Reset untuk cek
              </p>
            </div>
          )}
        </button>

        {/* Card 2: Daily Reset */}
        <button
          type="button"
          onClick={() => onNavigateTab('overview')}
          className={`flex flex-col justify-between rounded-xl border p-3 text-left transition hover:brightness-110 ${
            allDailyDone
              ? 'border-emerald-500/35 bg-emerald-500/10'
              : 'border-slate-800/80 bg-[#151a26]'
          }`}
        >
          <div className="flex items-center justify-between gap-1">
            <span className="text-[11px] font-medium text-slate-400">
              Daily Hari Ini
            </span>
            <CheckCircle2
              className={`h-3.5 w-3.5 ${
                allDailyDone ? 'text-emerald-400' : 'text-slate-400'
              }`}
            />
          </div>
          <div className="mt-1.5">
            <p className="font-mono text-sm font-bold text-slate-100">
              {dailyDone}/{dailyTasks.length}{' '}
              <span className="font-sans text-[11px] font-normal text-slate-400">
                selesai
              </span>
            </p>
            <p
              className="mt-0.5 truncate text-[11px] text-slate-400"
              suppressHydrationWarning
            >
              Reset: {dailyCountdown.label}
            </p>
          </div>
        </button>

        {/* Card 3: Event Mendesak */}
        <button
          type="button"
          onClick={() => onNavigateTab('overview')}
          className={`flex flex-col justify-between rounded-xl border p-3 text-left transition hover:brightness-110 ${
            criticalCount > 0
              ? 'border-rose-500/45 bg-rose-500/10'
              : urgentEvents.length > 0
                ? 'border-amber-500/35 bg-amber-500/10'
                : 'border-slate-800/80 bg-[#151a26]'
          }`}
        >
          <div className="flex items-center justify-between gap-1">
            <span className="text-[11px] font-medium text-slate-400">
              Event &lt; 3 Hari
            </span>
            <AlertTriangle
              className={`h-3.5 w-3.5 ${
                criticalCount > 0
                  ? 'text-rose-400'
                  : urgentEvents.length > 0
                    ? 'text-amber-300'
                    : 'text-slate-500'
              }`}
            />
          </div>
          <div className="mt-1.5">
            <p className="font-mono text-sm font-bold text-slate-100">
              {urgentEvents.length}{' '}
              <span className="font-sans text-[11px] font-normal text-slate-400">
                {criticalCount > 0 ? `(${criticalCount} < 24j)` : 'event'}
              </span>
            </p>
            <p className="mt-0.5 truncate text-[11px] text-slate-400">
              {soonestEvent ? soonestEvent.title : 'Semua aman untuk sekarang'}
            </p>
          </div>
        </button>

        {/* Card 4: Redeem Codes */}
        <button
          type="button"
          onClick={() => onNavigateTab('planner')}
          className={`flex flex-col justify-between rounded-xl border p-3 text-left transition hover:brightness-110 ${
            unclaimedCodes.length > 0
              ? 'border-emerald-500/35 bg-emerald-500/10'
              : 'border-slate-800/80 bg-[#151a26]'
          }`}
        >
          <div className="flex items-center justify-between gap-1">
            <span className="text-[11px] font-medium text-slate-400">
              Kode Redeem
            </span>
            <Gift
              className={`h-3.5 w-3.5 ${
                unclaimedCodes.length > 0 ? 'text-emerald-400' : 'text-slate-500'
              }`}
            />
          </div>
          <div className="mt-1.5">
            <p className="font-mono text-sm font-bold text-slate-100">
              {unclaimedCodes.length}{' '}
              <span className="font-sans text-[11px] font-normal text-slate-400">
                belum diklaim
              </span>
            </p>
            <p className="mt-0.5 truncate text-[11px] text-slate-400">
              {unclaimedCodes.length > 0
                ? `${GAMES[unclaimedCodes[0].gameId].shortName}: ${unclaimedCodes[0].code}`
                : 'Semua kode sudah diklaim'}
            </p>
          </div>
        </button>
      </div>
    </section>
  );
}
