'use client';

import { useCallback, useEffect, useState } from 'react';
import type { User } from 'firebase/auth';
import { isFirebaseConfigured } from '@/lib/firebase';
import {
  UserSyncCredentials,
  hasAnyUserSyncCredentials,
} from '@/lib/sync/userCredentials';
import {
  GameId,
  GameProfilesResponse,
  ManualGameProfile,
} from '@/types/event';

const LOCAL_PROFILES_CACHE_KEY = 'game-event-tracker-profiles-v1';
const LOCAL_MANUAL_PROFILES_KEY = 'game-event-tracker-manual-profiles-v1';
const CLIENT_PROFILE_TTL_MS = 30 * 60 * 1000;

export type ManualProfilesMap = Partial<Record<GameId, ManualGameProfile>>;

function readLocalProfileCache(): GameProfilesResponse | null {
  try {
    const raw = window.localStorage.getItem(LOCAL_PROFILES_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as GameProfilesResponse;
    if (!parsed || typeof parsed.syncedAt !== 'number' || !parsed.profiles) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

function writeLocalProfileCache(data: GameProfilesResponse): void {
  try {
    window.localStorage.setItem(LOCAL_PROFILES_CACHE_KEY, JSON.stringify(data));
  } catch {
    // ignore storage errors
  }
}

function readManualProfiles(): ManualProfilesMap {
  try {
    const raw = window.localStorage.getItem(LOCAL_MANUAL_PROFILES_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as ManualProfilesMap;
    if (!parsed || typeof parsed !== 'object') return {};
    return parsed;
  } catch {
    return {};
  }
}

function writeManualProfiles(map: ManualProfilesMap): void {
  try {
    window.localStorage.setItem(LOCAL_MANUAL_PROFILES_KEY, JSON.stringify(map));
  } catch {
    // ignore storage errors
  }
}

export interface UseGameProfilesOptions {
  user: User | null;
  canSyncCloud: boolean;
  userCredentials?: UserSyncCredentials;
}

export interface UseGameProfilesResult {
  profilesData: GameProfilesResponse | null;
  loadingProfiles: boolean;
  profilesError: string | null;
  canFetchProfiles: boolean;
  usingPersonalCredentials: boolean;
  refreshProfiles: (force?: boolean) => Promise<void>;
  clearCachedProfiles: () => void;
  manualProfiles: ManualProfilesMap;
  saveManualProfile: (gameId: GameId, profile: ManualGameProfile) => void;
  clearManualProfile: (gameId: GameId) => void;
}

export function useGameProfiles({
  user,
  canSyncCloud,
  userCredentials,
}: UseGameProfilesOptions): UseGameProfilesResult {
  const [profilesData, setProfilesData] = useState<GameProfilesResponse | null>(
    null
  );
  const [loadingProfiles, setLoadingProfiles] = useState(false);
  const [profilesError, setProfilesError] = useState<string | null>(null);
  const [manualProfiles, setManualProfiles] = useState<ManualProfilesMap>({});

  const usingPersonalCredentials = hasAnyUserSyncCredentials(userCredentials);
  const canUseOwnerServerSync = isFirebaseConfigured
    ? canSyncCloud && Boolean(user)
    : true;
  const canFetchProfiles = usingPersonalCredentials || canUseOwnerServerSync;

  const fetchProfiles = useCallback(
    async (force = false) => {
      if (!canFetchProfiles) return;
      setLoadingProfiles(true);
      setProfilesError(null);

      try {
        let res: Response;
        if (usingPersonalCredentials && userCredentials) {
          res = await fetch('/api/game-profiles', {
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
          const url = force ? '/api/game-profiles?force=1' : '/api/game-profiles';
          res = await fetch(url, { headers, cache: 'no-store' });
        }

        const json = (await res.json()) as GameProfilesResponse & {
          error?: string;
        };

        if (!res.ok) {
          throw new Error(
            json.error || `Gagal memuat profil akun (HTTP ${res.status})`
          );
        }

        setProfilesData(json);
        writeLocalProfileCache(json);
      } catch (err) {
        setProfilesError(
          err instanceof Error
            ? err.message
            : 'Gagal menghubungi server profil akun.'
        );
      } finally {
        setLoadingProfiles(false);
      }
    },
    [canFetchProfiles, user, usingPersonalCredentials, userCredentials]
  );

  const clearCachedProfiles = useCallback(() => {
    setProfilesData(null);
    setProfilesError(null);
    try {
      window.localStorage.removeItem(LOCAL_PROFILES_CACHE_KEY);
    } catch {
      // ignore
    }
  }, []);

  // Muat profil manual saat mount
  useEffect(() => {
    const timer = setTimeout(() => {
      setManualProfiles(readManualProfiles());
    }, 0);
    return () => clearTimeout(timer);
  }, []);

  // Muat cache profil lokal lalu sync otomatis bila cache kosong atau > 30 menit
  useEffect(() => {
    if (!canFetchProfiles) return;
    let cancelled = false;

    const timer = setTimeout(() => {
      if (cancelled) return;
      const cached = readLocalProfileCache();
      const now = Date.now();

      if (cached) {
        setProfilesData(cached);
      }

      if (!cached || now - cached.syncedAt >= CLIENT_PROFILE_TTL_MS) {
        void fetchProfiles(false);
      }
    }, 0);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [canFetchProfiles, fetchProfiles]);

  const saveManualProfile = useCallback(
    (gameId: GameId, profile: ManualGameProfile) => {
      setManualProfiles((prev) => {
        const next: ManualProfilesMap = {
          ...prev,
          [gameId]: {
            nickname: profile.nickname.trim(),
            uid: profile.uid.trim(),
            serverName: profile.serverName.trim(),
            level: profile.level.trim(),
            note: profile.note?.trim() || undefined,
          },
        };
        writeManualProfiles(next);
        return next;
      });
    },
    []
  );

  const clearManualProfile = useCallback((gameId: GameId) => {
    setManualProfiles((prev) => {
      const next: ManualProfilesMap = { ...prev };
      delete next[gameId];
      writeManualProfiles(next);
      return next;
    });
  }, []);

  return {
    profilesData,
    loadingProfiles,
    profilesError,
    canFetchProfiles,
    usingPersonalCredentials,
    refreshProfiles: fetchProfiles,
    clearCachedProfiles,
    manualProfiles,
    saveManualProfile,
    clearManualProfile,
  };
}
