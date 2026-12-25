'use client';

import { useEffect, useState } from 'react';
import { Timestamp, collection, onSnapshot } from 'firebase/firestore';
import { OperationType, db, logFirestoreError } from '@/lib/firebase';
import { GAME_ORDER } from '@/lib/games';
import { GameId, ScraperStatus } from '@/types/event';

function toEpochMs(value: unknown): number | null {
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
  return null;
}

export interface UseScraperStatusResult {
  statuses: Record<GameId, ScraperStatus | null>;
  loading: boolean;
}

const EMPTY_STATUSES: Record<GameId, ScraperStatus | null> = {
  genshin: null,
  hsr: null,
  endfield: null,
  silver_palace: null,
};

export function useScraperStatus(
  canSyncCloud: boolean
): UseScraperStatusResult {
  const [statuses, setStatuses] =
    useState<Record<GameId, ScraperStatus | null>>(EMPTY_STATUSES);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!canSyncCloud || !db) {
      const timer = setTimeout(() => {
        setStatuses(EMPTY_STATUSES);
        setLoading(false);
      }, 0);
      return () => clearTimeout(timer);
    }

    const unsubscribe = onSnapshot(
      collection(db, 'scraper_status'),
      (snapshot) => {
        const next: Record<GameId, ScraperStatus | null> = {
          ...EMPTY_STATUSES,
        };
        snapshot.forEach((docSnap) => {
          const data = docSnap.data();
          const gameId = (data.gameId ?? docSnap.id) as GameId;
          if (!GAME_ORDER.includes(gameId)) return;

          next[gameId] = {
            gameId,
            status: data.status === 'success' ? 'success' : 'error',
            lastRunAt: toEpochMs(data.lastRunAt) ?? 0,
            lastSuccessAt: toEpochMs(data.lastSuccessAt),
            eventsSynced:
              typeof data.eventsSynced === 'number' ? data.eventsSynced : 0,
            errorMessage:
              typeof data.errorMessage === 'string' ? data.errorMessage : null,
          };
        });
        setStatuses(next);
        setLoading(false);
      },
      (err) => {
        logFirestoreError(err, OperationType.LIST, 'scraper_status');
        setLoading(false);
      }
    );

    return () => unsubscribe();
  }, [canSyncCloud]);

  return { statuses, loading };
}
