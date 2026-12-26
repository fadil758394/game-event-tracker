'use client';

import { useCallback, useEffect, useState } from 'react';
import {
  Timestamp,
  collection,
  deleteDoc,
  doc,
  onSnapshot,
  setDoc,
} from 'firebase/firestore';
import { OperationType, db, logFirestoreError } from '@/lib/firebase';
import { GAME_ORDER } from '@/lib/games';
import {
  ParsedMetaImport,
  STARTER_META_GUIDES,
  mergeGameMetaGuide,
  sanitizeGameMetaGuide,
  sanitizeMetaCharacter,
  sanitizeMetaTeam,
} from '@/lib/metaGuides';
import {
  GameId,
  GameMetaGuide,
  MetaCharacterEntry,
  MetaTeamEntry,
} from '@/types/event';

const LOCAL_STORAGE_KEY = 'game-event-tracker-meta-guides-v1';

function toEpochMs(value: unknown, fallback = 0): number {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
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

function buildStarterMap(): Record<GameId, GameMetaGuide> {
  return {
    genshin: { ...STARTER_META_GUIDES.genshin },
    hsr: { ...STARTER_META_GUIDES.hsr },
    endfield: { ...STARTER_META_GUIDES.endfield },
    silver_palace: { ...STARTER_META_GUIDES.silver_palace },
  };
}

function readLocalOverrides(): Partial<Record<GameId, GameMetaGuide>> {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem(LOCAL_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    if (!parsed || typeof parsed !== 'object') return {};
    const out: Partial<Record<GameId, GameMetaGuide>> = {};
    for (const gameId of GAME_ORDER) {
      if (parsed[gameId] && typeof parsed[gameId] === 'object') {
        out[gameId] = sanitizeGameMetaGuide(gameId, parsed[gameId]);
      }
    }
    return out;
  } catch {
    return {};
  }
}

function writeLocalOverrides(map: Partial<Record<GameId, GameMetaGuide>>): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(map));
  } catch {
    // Abaikan jika kuota localStorage penuh
  }
}

export interface UseMetaGuidesResult {
  guides: Record<GameId, GameMetaGuide>;
  customGames: GameId[];
  error: string | null;
  upsertCharacter: (
    gameId: GameId,
    character: MetaCharacterEntry
  ) => Promise<void>;
  deleteCharacter: (gameId: GameId, characterId: string) => Promise<void>;
  upsertTeam: (gameId: GameId, team: MetaTeamEntry) => Promise<void>;
  deleteTeam: (gameId: GameId, teamId: string) => Promise<void>;
  importGuide: (
    gameId: GameId,
    incoming: ParsedMetaImport,
    mode: 'merge' | 'replace'
  ) => Promise<void>;
  resetGameToStarter: (gameId: GameId) => Promise<void>;
}

export function useMetaGuides(canSyncCloud: boolean): UseMetaGuidesResult {
  const [overrides, setOverrides] = useState<
    Partial<Record<GameId, GameMetaGuide>>
  >({});
  const [error, setError] = useState<string | null>(null);

  const mode: 'firestore' | 'local' = canSyncCloud && db ? 'firestore' : 'local';

  useEffect(() => {
    if (mode === 'firestore' && db) {
      const colRef = collection(db, 'meta_guides');
      const unsub = onSnapshot(
        colRef,
        (snapshot) => {
          const next: Partial<Record<GameId, GameMetaGuide>> = {};
          snapshot.forEach((docSnap) => {
            const gameId = docSnap.id as GameId;
            if (!GAME_ORDER.includes(gameId)) return;
            const data = docSnap.data();
            next[gameId] = sanitizeGameMetaGuide(
              gameId,
              {
                ...data,
                updatedAt: toEpochMs(data.updatedAt),
              },
              toEpochMs(data.updatedAt)
            );
          });
          setOverrides(next);
          setError(null);
        },
        (err) => {
          logFirestoreError(err, OperationType.LIST, 'meta_guides');
          setError('Gagal memuat data Meta & Build dari Firestore.');
        }
      );
      return () => unsub();
    }

    let cancelled = false;
    Promise.resolve().then(() => {
      if (cancelled) return;
      setOverrides(readLocalOverrides());
      setError(null);
    });
    return () => {
      cancelled = true;
    };
  }, [mode]);

  const guides: Record<GameId, GameMetaGuide> = {
    ...buildStarterMap(),
    ...overrides,
  };

  const customGames = GAME_ORDER.filter((g) => Boolean(overrides[g]));

  const persistGuide = useCallback(
    async (gameId: GameId, nextGuide: GameMetaGuide) => {
      const clean = sanitizeGameMetaGuide(gameId, nextGuide, Date.now());
      clean.updatedAt = Date.now();

      if (mode === 'firestore' && db) {
        try {
          const docRef = doc(db, 'meta_guides', gameId);
          await setDoc(docRef, {
            gameId,
            sourceLabel: clean.sourceLabel,
            sourceVersion: clean.sourceVersion,
            characters: clean.characters,
            teams: clean.teams,
            updatedAt: Timestamp.fromMillis(clean.updatedAt),
          });
          setError(null);
        } catch (err) {
          logFirestoreError(err, OperationType.WRITE, `meta_guides/${gameId}`);
          setError('Gagal menyimpan data Meta & Build ke Firestore.');
          throw err;
        }
        return;
      }

      setOverrides((prev) => {
        const next = { ...prev, [gameId]: clean };
        writeLocalOverrides(next);
        return next;
      });
    },
    [mode]
  );

  const upsertCharacter = useCallback(
    async (gameId: GameId, rawChar: MetaCharacterEntry) => {
      const cleanChar = sanitizeMetaCharacter(rawChar);
      if (!cleanChar) return;
      const current = overrides[gameId] ?? STARTER_META_GUIDES[gameId];
      const idx = current.characters.findIndex((c) => c.id === cleanChar.id);
      const nextChars =
        idx >= 0
          ? current.characters.map((c, i) => (i === idx ? cleanChar : c))
          : [cleanChar, ...current.characters].slice(0, 250);
      await persistGuide(gameId, {
        ...current,
        characters: nextChars,
      });
    },
    [overrides, persistGuide]
  );

  const deleteCharacter = useCallback(
    async (gameId: GameId, characterId: string) => {
      const current = overrides[gameId] ?? STARTER_META_GUIDES[gameId];
      await persistGuide(gameId, {
        ...current,
        characters: current.characters.filter((c) => c.id !== characterId),
      });
    },
    [overrides, persistGuide]
  );

  const upsertTeam = useCallback(
    async (gameId: GameId, rawTeam: MetaTeamEntry) => {
      const cleanTeam = sanitizeMetaTeam(rawTeam);
      if (!cleanTeam) return;
      const current = overrides[gameId] ?? STARTER_META_GUIDES[gameId];
      const idx = current.teams.findIndex((t) => t.id === cleanTeam.id);
      const nextTeams =
        idx >= 0
          ? current.teams.map((t, i) => (i === idx ? cleanTeam : t))
          : [cleanTeam, ...current.teams].slice(0, 100);
      await persistGuide(gameId, {
        ...current,
        teams: nextTeams,
      });
    },
    [overrides, persistGuide]
  );

  const deleteTeam = useCallback(
    async (gameId: GameId, teamId: string) => {
      const current = overrides[gameId] ?? STARTER_META_GUIDES[gameId];
      await persistGuide(gameId, {
        ...current,
        teams: current.teams.filter((t) => t.id !== teamId),
      });
    },
    [overrides, persistGuide]
  );

  const importGuide = useCallback(
    async (
      gameId: GameId,
      incoming: ParsedMetaImport,
      importMode: 'merge' | 'replace'
    ) => {
      const current = overrides[gameId] ?? STARTER_META_GUIDES[gameId];
      const merged = mergeGameMetaGuide(current, incoming, importMode, Date.now());
      await persistGuide(gameId, merged);
    },
    [overrides, persistGuide]
  );

  const resetGameToStarter = useCallback(
    async (gameId: GameId) => {
      if (mode === 'firestore' && db) {
        try {
          await deleteDoc(doc(db, 'meta_guides', gameId));
          setError(null);
        } catch (err) {
          logFirestoreError(err, OperationType.DELETE, `meta_guides/${gameId}`);
          setError('Gagal mereset data Meta & Build di Firestore.');
          throw err;
        }
        return;
      }

      setOverrides((prev) => {
        const next = { ...prev };
        delete next[gameId];
        writeLocalOverrides(next);
        return next;
      });
    },
    [mode]
  );

  return {
    guides,
    customGames,
    error,
    upsertCharacter,
    deleteCharacter,
    upsertTeam,
    deleteTeam,
    importGuide,
    resetGameToStarter,
  };
}
