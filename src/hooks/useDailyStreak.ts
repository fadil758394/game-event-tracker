'use client';

import { useEffect, useState } from 'react';
import { getDailyResetWindow } from '@/lib/resets';
import { DAY_MS } from '@/lib/time';
import { ChecklistTimestamps, GameId } from '@/types/event';

const STREAK_STORAGE_KEY = 'game-event-tracker-daily-streak-v1';

interface StoredStreak {
  count: number;
  lastCompletedWindowMs: number;
}

export interface DailyStreakResult {
  streakCount: number;
  completedToday: boolean;
}

/**
 * Melacak daily streak (berapa hari berturut-turut seluruh checklist harian untuk game aktif selesai).
 */
export function useDailyStreak(
  now: number,
  activeGames: GameId[],
  checkedMap: ChecklistTimestamps
): DailyStreakResult {
  const [streak, setStreak] = useState<StoredStreak>({
    count: 0,
    lastCompletedWindowMs: 0,
  });

  const dailyWindow = now > 0 ? getDailyResetWindow(now) : null;
  const allDailyDoneToday =
    dailyWindow !== null &&
    activeGames.length > 0 &&
    activeGames.every((gameId) => {
      const checkedAt = checkedMap[`${gameId}_daily`];
      return Boolean(checkedAt && checkedAt >= dailyWindow.lastResetMs);
    });

  useEffect(() => {
    if (!dailyWindow) return;
    const timer = setTimeout(() => {
      let stored: StoredStreak = { count: 0, lastCompletedWindowMs: 0 };
      try {
        const raw = window.localStorage.getItem(STREAK_STORAGE_KEY);
        if (raw) {
          const parsed = JSON.parse(raw) as Partial<StoredStreak>;
          if (
            typeof parsed.count === 'number' &&
            typeof parsed.lastCompletedWindowMs === 'number'
          ) {
            stored = {
              count: Math.max(0, parsed.count),
              lastCompletedWindowMs: parsed.lastCompletedWindowMs,
            };
          }
        }
      } catch {
        // ignore
      }

      const prevWindowMs = dailyWindow.lastResetMs - DAY_MS;

      if (allDailyDoneToday) {
        if (stored.lastCompletedWindowMs === dailyWindow.lastResetMs) {
          setStreak(stored);
          return;
        }
        const nextCount =
          stored.lastCompletedWindowMs === prevWindowMs ? stored.count + 1 : 1;
        const next: StoredStreak = {
          count: nextCount,
          lastCompletedWindowMs: dailyWindow.lastResetMs,
        };
        setStreak(next);
        try {
          window.localStorage.setItem(STREAK_STORAGE_KEY, JSON.stringify(next));
        } catch {
          // ignore
        }
        return;
      }

      // Jika sudah lewat > 1 hari sejak terakhir selesai, reset tampilan streak ke 0
      if (
        stored.lastCompletedWindowMs > 0 &&
        stored.lastCompletedWindowMs < prevWindowMs
      ) {
        setStreak({ count: 0, lastCompletedWindowMs: stored.lastCompletedWindowMs });
      } else {
        setStreak(stored);
      }
    }, 0);

    return () => clearTimeout(timer);
  }, [allDailyDoneToday, dailyWindow]);

  return {
    streakCount: streak.count,
    completedToday: allDailyDoneToday,
  };
}
