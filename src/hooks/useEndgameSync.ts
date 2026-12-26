'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import type { User } from 'firebase/auth';
import { isFirebaseConfigured } from '@/lib/firebase';
import { UserSyncCredentials } from '@/lib/sync/userCredentials';
import { EndgameSyncItem, EndgameSyncResponse } from '@/types/event';

const LOCAL_ENDGAME_SYNC_CACHE_KEY = 'game-event-tracker-endgame-sync-v1';
const CLIENT_ENDGAME_TTL_MS = 15 * 60 * 1000;

function readLocalCache(): EndgameSyncResponse | null {
  try {
    const raw = window.localStorage.getItem(LOCAL_ENDGAME_SYNC_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as EndgameSyncResponse;
    if (!parsed || typeof parsed.syncedAt !== 'number' || !parsed.items) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

function writeLocalCache(data: EndgameSyncResponse): void {
  try {
    window.localStorage.setItem(
      LOCAL_ENDGAME_SYNC_CACHE_KEY,
      JSON.stringify(data)
    );
  } catch {
    // ignore storage errors
  }
}

export interface UseEndgameSyncOptions {
  user: User | null;
  canSyncCloud: boolean;
  userCredentials?: UserSyncCredentials;
  onEndgameSynced?: (items: Record<string, EndgameSyncItem>) => void;
}

export interface UseEndgameSyncResult {
  endgameSyncData: EndgameSyncResponse | null;
  syncingEndgame: boolean;
  endgameSyncError: string | null;
  canFetchEndgameSync: boolean;
  refreshEndgameSync: (force?: boolean) => Promise<void>;
  clearCachedEndgameSync: () => void;
}

export function useEndgameSync({
  user,
  canSyncCloud,
  userCredentials,
  onEndgameSynced,
}: UseEndgameSyncOptions): UseEndgameSyncResult {
  const [endgameSyncData, setEndgameSyncData] =
    useState<EndgameSyncResponse | null>(null);
  const [syncingEndgame, setSyncingEndgame] = useState(false);
  const [endgameSyncError, setEndgameSyncError] = useState<string | null>(null);

  const onSyncedRef = useRef(onEndgameSynced);
  useEffect(() => {
    onSyncedRef.current = onEndgameSynced;
  }, [onEndgameSynced]);

  const hasPersonalHoYo = Boolean(userCredentials?.hoyolabCookie?.trim());
  const canUseOwnerServerSync = isFirebaseConfigured
    ? canSyncCloud && Boolean(user)
    : true;
  const canFetchEndgameSync = hasPersonalHoYo || canUseOwnerServerSync;

  const fetchEndgame = useCallback(
    async (force = false) => {
      if (!canFetchEndgameSync) return;
      setSyncingEndgame(true);
      setEndgameSyncError(null);

      try {
        let res: Response;
        if (hasPersonalHoYo && userCredentials) {
          res = await fetch('/api/endgame-sync', {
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
          const url = force ? '/api/endgame-sync?force=1' : '/api/endgame-sync';
          res = await fetch(url, { headers, cache: 'no-store' });
        }

        const json = (await res.json()) as EndgameSyncResponse & {
          error?: string;
        };
        if (!res.ok) {
          throw new Error(
            json.error || `Gagal sinkronisasi Endgame (HTTP ${res.status})`
          );
        }

        setEndgameSyncData(json);
        writeLocalCache(json);

        if (onSyncedRef.current) {
          onSyncedRef.current(json.items);
        }
      } catch (err) {
        setEndgameSyncError(
          err instanceof Error
            ? err.message
            : 'Gagal menghubungi server sinkronisasi Endgame.'
        );
      } finally {
        setSyncingEndgame(false);
      }
    },
    [canFetchEndgameSync, hasPersonalHoYo, user, userCredentials]
  );

  const clearCachedEndgameSync = useCallback(() => {
    setEndgameSyncData(null);
    setEndgameSyncError(null);
    try {
      window.localStorage.removeItem(LOCAL_ENDGAME_SYNC_CACHE_KEY);
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    if (!canFetchEndgameSync) return;
    let cancelled = false;

    const timer = setTimeout(() => {
      if (cancelled) return;
      const cached = readLocalCache();
      const now = Date.now();
      if (cached) {
        setEndgameSyncData(cached);
        if (onSyncedRef.current) {
          onSyncedRef.current(cached.items);
        }
      }
      if (!cached || now - cached.syncedAt >= CLIENT_ENDGAME_TTL_MS) {
        void fetchEndgame(false);
      }
    }, 0);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [canFetchEndgameSync, fetchEndgame]);

  return {
    endgameSyncData,
    syncingEndgame,
    endgameSyncError,
    canFetchEndgameSync,
    refreshEndgameSync: fetchEndgame,
    clearCachedEndgameSync,
  };
}
