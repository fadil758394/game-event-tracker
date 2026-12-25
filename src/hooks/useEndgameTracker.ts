'use client';

import { useCallback, useEffect, useState } from 'react';
import {
  Timestamp,
  collection,
  doc,
  onSnapshot,
  setDoc,
} from 'firebase/firestore';
import { OperationType, db, logFirestoreError } from '@/lib/firebase';
import { EndgameProgress, GameId } from '@/types/event';

const LOCAL_STORAGE_KEY = 'game-event-tracker-endgame-v1';

export type EndgameProgressMap = Record<string, EndgameProgress>;

function toEpochMs(value: unknown, fallback = Date.now()): number {
  if (typeof value === 'number') return value;
  if (value instanceof Timestamp) return value.toMillis();
  if (
    value &&
    typeof value === 'object' &&
    'toMillis' in value &&
    typeof (value as { toMillis: () => number }).toMillis === 'function'
  ) {
    return (value as { toMillis: () => number }).toMillis();
  }
  return fallback;
}

export interface UseEndgameTrackerResult {
  progressMap: EndgameProgressMap;
  error: string | null;
  updateProgress: (params: {
    gameId: GameId;
    modeKey: string;
    cycleKey: string;
    stars: number;
    maxStars: number;
  }) => Promise<void>;
  replaceAllLocal: (map: EndgameProgressMap) => void;
}

export function useEndgameTracker(
  canSyncCloud: boolean
): UseEndgameTrackerResult {
  const [progressMap, setProgressMap] = useState<EndgameProgressMap>({});
  const [error, setError] = useState<string | null>(null);
  const mode: 'firestore' | 'local' = canSyncCloud && db ? 'firestore' : 'local';

  useEffect(() => {
    if (mode === 'firestore' && db) {
      const unsub = onSnapshot(
        collection(db, 'endgame_progress'),
        (snapshot) => {
          const next: EndgameProgressMap = {};
          snapshot.forEach((docSnap) => {
            const data = docSnap.data();
            next[docSnap.id] = {
              id: docSnap.id,
              gameId: data.gameId,
              modeKey: String(data.modeKey ?? docSnap.id),
              cycleKey: String(data.cycleKey ?? ''),
              stars: Number(data.stars ?? 0),
              maxStars: Number(data.maxStars ?? 0),
              cleared: Boolean(data.cleared),
              updatedAt: toEpochMs(data.updatedAt),
            };
          });
          setProgressMap(next);
          setError(null);
        },
        (err) => {
          logFirestoreError(err, OperationType.LIST, 'endgame_progress');
          setError('Gagal memuat progres endgame dari Firestore.');
        }
      );
      return () => unsub();
    }

    let cancelled = false;
    const timer = setTimeout(() => {
      if (cancelled) return;
      try {
        const raw = window.localStorage.getItem(LOCAL_STORAGE_KEY);
        if (raw) {
          const parsed = JSON.parse(raw) as EndgameProgressMap;
          if (parsed && typeof parsed === 'object') {
            setProgressMap(parsed);
            setError(null);
            return;
          }
        }
        setProgressMap({});
      } catch {
        setProgressMap({});
      }
    }, 0);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [mode]);

  const persistLocal = useCallback((next: EndgameProgressMap) => {
    setProgressMap(next);
    try {
      window.localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // ignore
    }
  }, []);

  const updateProgress = useCallback(
    async ({
      gameId,
      modeKey,
      cycleKey,
      stars,
      maxStars,
    }: {
      gameId: GameId;
      modeKey: string;
      cycleKey: string;
      stars: number;
      maxStars: number;
    }) => {
      const clampedStars = Math.max(0, Math.min(maxStars, Math.floor(stars)));
      const cleared = clampedStars >= maxStars;
      const now = Date.now();

      if (mode === 'firestore' && db) {
        try {
          await setDoc(doc(db, 'endgame_progress', modeKey), {
            gameId,
            modeKey,
            cycleKey,
            stars: clampedStars,
            maxStars,
            cleared,
            updatedAt: Timestamp.fromMillis(now),
          });
        } catch (err) {
          logFirestoreError(
            err,
            OperationType.WRITE,
            `endgame_progress/${modeKey}`
          );
          setError('Gagal menyimpan progres endgame.');
        }
        return;
      }

      persistLocal({
        ...progressMap,
        [modeKey]: {
          id: modeKey,
          gameId,
          modeKey,
          cycleKey,
          stars: clampedStars,
          maxStars,
          cleared,
          updatedAt: now,
        },
      });
    },
    [mode, persistLocal, progressMap]
  );

  return {
    progressMap,
    error,
    updateProgress,
    replaceAllLocal: persistLocal,
  };
}
