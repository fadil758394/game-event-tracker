'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import type { User } from 'firebase/auth';
import { isFirebaseConfigured } from '@/lib/firebase';
import {
  UserSyncCredentials,
  hasAnyUserSyncCredentials,
} from '@/lib/sync/userCredentials';
import { DailySyncResponse, GameId, StaminaStatus } from '@/types/event';

const LOCAL_SYNC_CACHE_KEY = 'game-event-tracker-daily-sync-v1';
const CLIENT_CACHE_TTL_MS = 5 * 60 * 1000;

export interface LiveStaminaView {
  current: number;
  max: number;
  percent: number;
  isFull: boolean;
  remainingMs: number;
}

/**
 * Menghitung jumlah stamina saat ini secara real-time berdasarkan `fullAtMs` dan `regenIntervalSec`
 * sehingga bar Resin / Trailblaze Power / Sanity terus bertambah tanpa perlu polling API.
 */
export function computeLiveStamina(
  stamina: StaminaStatus,
  nowMs: number
): LiveStaminaView {
  const safeMax = Math.max(1, stamina.max);
  if (stamina.fullAtMs === null || nowMs <= 0) {
    const current = Math.min(safeMax, Math.max(0, stamina.current));
    return {
      current,
      max: safeMax,
      percent: Math.min(100, Math.round((current / safeMax) * 100)),
      isFull: current >= safeMax,
      remainingMs: 0,
    };
  }

  const remainingMs = Math.max(0, stamina.fullAtMs - nowMs);
  if (remainingMs === 0) {
    return {
      current: safeMax,
      max: safeMax,
      percent: 100,
      isFull: true,
      remainingMs: 0,
    };
  }

  const intervalMs = Math.max(60, stamina.regenIntervalSec) * 1000;
  const missingPoints = Math.ceil(remainingMs / intervalMs);
  const interpolated = Math.max(0, Math.min(safeMax, safeMax - missingPoints));
  const current = Math.max(stamina.current, interpolated);

  return {
    current,
    max: safeMax,
    percent: Math.min(100, Math.round((current / safeMax) * 100)),
    isFull: current >= safeMax,
    remainingMs,
  };
}

export function extractCompletedTaskIds(data: DailySyncResponse): string[] {
  const completed: string[] = [];
  const check = (gameId: GameId) => {
    const g = data.games[gameId];
    if (!g || g.status !== 'ok') return;
    if (g.dailyProgress?.completed) {
      completed.push(`${gameId}_daily`);
    }
    if (g.weeklyProgress?.completed) {
      completed.push(`${gameId}_weekly`);
    }
  };
  check('genshin');
  check('hsr');
  check('endfield');
  return completed;
}

function readLocalSyncCache(): DailySyncResponse | null {
  try {
    const raw = window.localStorage.getItem(LOCAL_SYNC_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as DailySyncResponse;
    if (!parsed || typeof parsed.syncedAt !== 'number' || !parsed.games) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

function writeLocalSyncCache(data: DailySyncResponse): void {
  try {
    window.localStorage.setItem(LOCAL_SYNC_CACHE_KEY, JSON.stringify(data));
  } catch {
    // ignore storage errors
  }
}

export interface UseDailySyncOptions {
  user: User | null;
  canSyncCloud: boolean;
  userCredentials?: UserSyncCredentials;
  onTasksAutoCompleted?: (taskIds: string[], syncedAt: number) => void;
}

export interface UseDailySyncResult {
  syncData: DailySyncResponse | null;
  syncing: boolean;
  syncError: string | null;
  canFetchSync: boolean;
  refreshSync: (force?: boolean) => Promise<void>;
  clearCachedSync: () => void;
}

export function useDailySync({
  user,
  canSyncCloud,
  userCredentials,
  onTasksAutoCompleted,
}: UseDailySyncOptions): UseDailySyncResult {
  const [syncData, setSyncData] = useState<DailySyncResponse | null>(null);
  const [syncing, setSyncing] = useState(false);
  const [syncError, setSyncError] = useState<string | null>(null);

  const onAutoCompleteRef = useRef(onTasksAutoCompleted);
  useEffect(() => {
    onAutoCompleteRef.current = onTasksAutoCompleted;
  }, [onTasksAutoCompleted]);

  const usingPersonalCredentials = hasAnyUserSyncCredentials(userCredentials);
  const canUseOwnerServerSync = isFirebaseConfigured
    ? canSyncCloud && Boolean(user)
    : true;
  const canFetchSync = usingPersonalCredentials || canUseOwnerServerSync;

  const fetchSync = useCallback(
    async (force = false) => {
      if (!canFetchSync) return;
      setSyncing(true);
      setSyncError(null);

      try {
        let res: Response;
        if (usingPersonalCredentials && userCredentials) {
          res = await fetch('/api/daily-sync', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Accept: 'application/json',
            },
            body: JSON.stringify(userCredentials),
            cache: 'no-store',
          });
        } else {
          const headers: Record<string, string> = {
            Accept: 'application/json',
          };
          if (isFirebaseConfigured && user) {
            const idToken = await user.getIdToken();
            headers.Authorization = `Bearer ${idToken}`;
          }

          const url = force ? '/api/daily-sync?force=1' : '/api/daily-sync';
          res = await fetch(url, { headers, cache: 'no-store' });
        }

        const json = (await res.json()) as DailySyncResponse & {
          error?: string;
        };

        if (!res.ok) {
          throw new Error(json.error || `Gagal sinkronisasi (HTTP ${res.status})`);
        }

        setSyncData(json);
        writeLocalSyncCache(json);

        const completedIds = extractCompletedTaskIds(json);
        if (completedIds.length > 0 && onAutoCompleteRef.current) {
          onAutoCompleteRef.current(completedIds, json.syncedAt);
        }
      } catch (err) {
        setSyncError(
          err instanceof Error
            ? err.message
            : 'Gagal menghubungi server sinkronisasi akun.'
        );
      } finally {
        setSyncing(false);
      }
    },
    [canFetchSync, user, usingPersonalCredentials, userCredentials]
  );

  const clearCachedSync = useCallback(() => {
    setSyncData(null);
    setSyncError(null);
    try {
      window.localStorage.removeItem(LOCAL_SYNC_CACHE_KEY);
    } catch {
      // ignore
    }
  }, []);

  // Muat cache lokal saat mount, lalu sync otomatis jika cache kosong atau > 5 menit
  useEffect(() => {
    if (!canFetchSync) return;
    let cancelled = false;

    const timer = setTimeout(() => {
      if (cancelled) return;
      const cached = readLocalSyncCache();
      const now = Date.now();

      if (cached) {
        setSyncData(cached);
        const completedIds = extractCompletedTaskIds(cached);
        if (completedIds.length > 0 && onAutoCompleteRef.current) {
          onAutoCompleteRef.current(completedIds, cached.syncedAt);
        }
      }

      if (!cached || now - cached.syncedAt >= CLIENT_CACHE_TTL_MS) {
        void fetchSync(false);
      }
    }, 0);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [canFetchSync, fetchSync]);

  return {
    syncData,
    syncing,
    syncError,
    canFetchSync,
    refreshSync: fetchSync,
    clearCachedSync,
  };
}
