'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Timestamp,
  collection,
  doc,
  getDoc,
  onSnapshot,
} from 'firebase/firestore';
import { OperationType, db, logFirestoreError } from '@/lib/firebase';
import {
  GameId,
  PrefarmCharacterDetail,
  PrefarmCharacterSummary,
  PrefarmGameCatalog,
} from '@/types/event';

function toEpochMs(value: unknown, fallback = 0): number {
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

export interface UsePrefarmCatalogResult {
  catalogs: Partial<Record<GameId, PrefarmGameCatalog>>;
  loading: boolean;
  error: string | null;
  getCharacterDetail: (
    gameId: GameId,
    charId: string
  ) => Promise<PrefarmCharacterDetail | null>;
}

/**
 * Membaca index katalog karakter pre-farm (`prefarm_catalog/{gameId}`) secara real-time
 * dan menyediakan lazy-loader ber-cache untuk detail material per karakter
 * (`prefarm_catalog/{gameId}/characters/{charId}`).
 */
export function usePrefarmCatalog(): UsePrefarmCatalogResult {
  const [catalogs, setCatalogs] = useState<
    Partial<Record<GameId, PrefarmGameCatalog>>
  >({});
  const [loading, setLoading] = useState<boolean>(Boolean(db));
  const [error, setError] = useState<string | null>(null);

  const detailCacheRef = useRef<Map<string, PrefarmCharacterDetail>>(new Map());

  useEffect(() => {
    if (!db) {
      return;
    }

    const unsub = onSnapshot(
      collection(db, 'prefarm_catalog'),
      (snapshot) => {
        const next: Partial<Record<GameId, PrefarmGameCatalog>> = {};
        snapshot.forEach((docSnap) => {
          const data = docSnap.data();
          const gameId = (data.gameId ?? docSnap.id) as GameId;
          if (
            gameId !== 'genshin' &&
            gameId !== 'hsr' &&
            gameId !== 'endfield' &&
            gameId !== 'silver_palace'
          ) {
            return;
          }
          const chars: PrefarmCharacterSummary[] = Array.isArray(data.characters)
            ? (data.characters as PrefarmCharacterSummary[])
            : [];

          next[gameId] = {
            gameId,
            sourceLabel:
              typeof data.sourceLabel === 'string'
                ? data.sourceLabel
                : 'Auto-Scraper',
            status: data.status === 'error' ? 'error' : 'success',
            lastRunAt: toEpochMs(data.lastRunAt),
            lastSuccessAt: data.lastSuccessAt
              ? toEpochMs(data.lastSuccessAt)
              : null,
            totalCharacters: Number(data.totalCharacters ?? chars.length),
            updatedCount: Number(data.updatedCount ?? 0),
            errorMessage:
              typeof data.errorMessage === 'string' ? data.errorMessage : null,
            characters: chars,
          };
        });
        setCatalogs(next);
        setLoading(false);
        setError(null);
      },
      (err) => {
        logFirestoreError(err, OperationType.LIST, 'prefarm_catalog');
        setLoading(false);
        setError('Gagal memuat katalog material pre-farm dari Firestore.');
      }
    );

    return () => unsub();
  }, []);

  const getCharacterDetail = useCallback(
    async (
      gameId: GameId,
      charId: string
    ): Promise<PrefarmCharacterDetail | null> => {
      if (!db || !charId) return null;
      const cacheKey = `${gameId}::${charId}`;
      const cached = detailCacheRef.current.get(cacheKey);
      if (cached) return cached;

      try {
        const ref = doc(db, 'prefarm_catalog', gameId, 'characters', charId);
        const snap = await getDoc(ref);
        if (!snap.exists()) return null;
        const data = snap.data();
        const detail: PrefarmCharacterDetail = {
          id: String(data.id ?? snap.id),
          gameId,
          name: String(data.name ?? charId),
          rarity: Number(data.rarity ?? 5),
          element: typeof data.element === 'string' ? data.element : undefined,
          role: typeof data.role === 'string' ? data.role : undefined,
          iconUrl: typeof data.iconUrl === 'string' ? data.iconUrl : undefined,
          domainDays: Array.isArray(data.domainDays)
            ? (data.domainDays as number[])
            : [],
          domainLabel:
            typeof data.domainLabel === 'string' ? data.domainLabel : undefined,
          isBeta: Boolean(data.isBeta),
          releaseAt:
            typeof data.releaseAt === 'number' ? data.releaseAt : null,
          hasCompleteMaterials: Boolean(data.hasCompleteMaterials),
          sourceUrl:
            typeof data.sourceUrl === 'string' ? data.sourceUrl : undefined,
          contentHash:
            typeof data.contentHash === 'string' ? data.contentHash : undefined,
          updatedAt: toEpochMs(data.updatedAt),
          ascensionCosts:
            data.ascensionCosts && typeof data.ascensionCosts === 'object'
              ? (data.ascensionCosts as PrefarmCharacterDetail['ascensionCosts'])
              : {},
          skillTracks: Array.isArray(data.skillTracks)
            ? (data.skillTracks as PrefarmCharacterDetail['skillTracks'])
            : [],
          extraCosts: Array.isArray(data.extraCosts)
            ? (data.extraCosts as PrefarmCharacterDetail['extraCosts'])
            : [],
          materials:
            data.materials && typeof data.materials === 'object'
              ? (data.materials as PrefarmCharacterDetail['materials'])
              : {},
          defaultMaxTotals: Array.isArray(data.defaultMaxTotals)
            ? (data.defaultMaxTotals as PrefarmCharacterDetail['defaultMaxTotals'])
            : [],
        };
        detailCacheRef.current.set(cacheKey, detail);
        return detail;
      } catch (err) {
        logFirestoreError(
          err,
          OperationType.GET,
          `prefarm_catalog/${gameId}/characters/${charId}`
        );
        return null;
      }
    },
    []
  );

  return {
    catalogs,
    loading,
    error,
    getCharacterDetail,
  };
}
