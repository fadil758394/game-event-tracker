'use client';

import { useMemo } from 'react';
import { CheckCircle2, Flame, Trophy } from 'lucide-react';
import { EndgameProgressMap } from '@/hooks/useEndgameTracker';
import { ENDGAME_MODES, getEndgameCycleInfo } from '@/lib/endgame';
import { WIB_OFFSET_MS } from '@/lib/time';
import { GameEvent, GameId } from '@/types/event';

interface DailyStreakBarProps {
  now: number;
  selectedGames: GameId[];
  events: GameEvent[];
  streakCount: number;
  completedDailyToday: boolean;
  endgameProgressMap: EndgameProgressMap;
}

export function DailyStreakBar({
  now,
  selectedGames,
  events,
  streakCount,
  completedDailyToday,
  endgameProgressMap,
}: DailyStreakBarProps) {
  const completedThisMonth = useMemo(() => {
    const nowWib = new Date(now + WIB_OFFSET_MS);
    const curYear = nowWib.getUTCFullYear();
    const curMonth = nowWib.getUTCMonth();

    return events.filter((ev) => {
      if (!ev.completed || !ev.completedAt) return false;
      if (!selectedGames.includes(ev.gameId)) return false;
      const d = new Date(ev.completedAt + WIB_OFFSET_MS);
      return d.getUTCFullYear() === curYear && d.getUTCMonth() === curMonth;
    }).length;
  }, [events, now, selectedGames]);

  const endgameStats = useMemo(() => {
    const visibleModes = ENDGAME_MODES.filter((m) =>
      selectedGames.includes(m.gameId)
    );
    const cleared = visibleModes.filter((mode) => {
      const cycle = getEndgameCycleInfo(mode, now);
      const saved = endgameProgressMap[mode.modeKey];
      return saved && saved.cycleKey === cycle.cycleKey && saved.cleared;
    }).length;
    return { cleared, total: visibleModes.length };
  }, [endgameProgressMap, now, selectedGames]);

  return (
    <section
      aria-label="Daily Streak & Statistik Bulanan"
      className="flex flex-wrap items-center gap-2 rounded-2xl border border-slate-800/80 bg-[#11151f] px-3.5 py-2.5 sm:px-4"
    >
      <div
        className={`inline-flex items-center gap-1.5 rounded-xl border px-2.5 py-1 text-xs font-semibold ${
          completedDailyToday
            ? 'border-amber-500/40 bg-amber-500/15 text-amber-200'
            : 'border-slate-800 bg-slate-900/80 text-slate-300'
        }`}
        title="Jumlah hari berturut-turut seluruh checklist harian selesai"
      >
        <Flame
          className={`h-3.5 w-3.5 ${
            streakCount > 0 ? 'text-amber-400' : 'text-slate-500'
          }`}
        />
        <span>Daily Streak:</span>
        <span className="font-mono font-bold">{streakCount} hari</span>
      </div>

      <div
        className="inline-flex items-center gap-1.5 rounded-xl border border-slate-800 bg-slate-900/80 px-2.5 py-1 text-xs text-slate-300"
        title="Total event yang diselesaikan pada bulan WIB ini"
      >
        <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" />
        <span>Selesai Bulan Ini:</span>
        <span className="font-mono font-bold text-slate-100">
          {completedThisMonth} event
        </span>
      </div>

      <div
        className="inline-flex items-center gap-1.5 rounded-xl border border-slate-800 bg-slate-900/80 px-2.5 py-1 text-xs text-slate-300"
        title="Endgame cycle yang sudah full clear"
      >
        <Trophy className="h-3.5 w-3.5 text-rose-400" />
        <span>Endgame Clear:</span>
        <span className="font-mono font-bold text-slate-100">
          {endgameStats.cleared}/{endgameStats.total}
        </span>
      </div>
    </section>
  );
}
