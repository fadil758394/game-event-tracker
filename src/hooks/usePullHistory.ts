'use client';

import { useCallback, useEffect, useState } from 'react';
import {
  Timestamp,
  addDoc,
  collection,
  deleteDoc,
  doc,
  onSnapshot,
  orderBy,
  query,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import { OperationType, db, logFirestoreError } from '@/lib/firebase';
import { PullHistoryEntry, PullHistoryFormValues } from '@/types/event';

const LOCAL_STORAGE_KEY = 'game-event-tracker-pull-history-v1';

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

export interface UsePullHistoryResult {
  entries: PullHistoryEntry[];
  error: string | null;
  addEntry: (values: PullHistoryFormValues) => Promise<void>;
  updateEntry: (id: string, values: PullHistoryFormValues) => Promise<void>;
  addEntriesBatch: (items: PullHistoryFormValues[]) => Promise<number>;
  deleteEntry: (id: string) => Promise<void>;
  replaceAllLocal: (items: PullHistoryEntry[]) => void;
}

export function usePullHistory(canSyncCloud: boolean): UsePullHistoryResult {
  const [entries, setEntries] = useState<PullHistoryEntry[]>([]);
  const [error, setError] = useState<string | null>(null);
  const mode: 'firestore' | 'local' = canSyncCloud && db ? 'firestore' : 'local';

  useEffect(() => {
    if (mode === 'firestore' && db) {
      const q = query(
        collection(db, 'pull_history'),
        orderBy('pulledAt', 'desc')
      );
      const unsub = onSnapshot(
        q,
        (snapshot) => {
          const list: PullHistoryEntry[] = [];
          snapshot.forEach((docSnap) => {
            const data = docSnap.data();
            list.push({
              id: docSnap.id,
              gameId: data.gameId,
              bannerType: data.bannerType ?? 'character',
              itemName: String(data.itemName ?? 'B5 Item'),
              pity: Number(data.pity ?? 1),
              result: data.result ?? 'won',
              pulledAt: toEpochMs(data.pulledAt),
              notes: typeof data.notes === 'string' ? data.notes : '',
              createdAt: toEpochMs(data.createdAt),
              updatedAt: toEpochMs(data.updatedAt),
            });
          });
          setEntries(list);
          setError(null);
        },
        (err) => {
          logFirestoreError(err, OperationType.LIST, 'pull_history');
          setError('Gagal memuat Riwayat Pull B5 dari Firestore.');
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
          const parsed = JSON.parse(raw) as PullHistoryEntry[];
          if (Array.isArray(parsed)) {
            setEntries(parsed);
            setError(null);
            return;
          }
        }
        setEntries([]);
      } catch {
        setEntries([]);
      }
    }, 0);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [mode]);

  const persistLocal = useCallback((next: PullHistoryEntry[]) => {
    const sorted = [...next].sort((a, b) => b.pulledAt - a.pulledAt);
    setEntries(sorted);
    try {
      window.localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(sorted));
    } catch {
      // ignore
    }
  }, []);

  const addEntry = useCallback(
    async (values: PullHistoryFormValues) => {
      const now = Date.now();
      const itemName = values.itemName.trim().slice(0, 100);
      if (!itemName) {
        throw new Error('Nama karakter/senjata B5 wajib diisi.');
      }
      const pity = Math.max(1, Math.min(200, Math.floor(values.pity)));
      const notes = (values.notes?.trim() ?? '').slice(0, 300);

      if (mode === 'firestore' && db) {
        try {
          await addDoc(collection(db, 'pull_history'), {
            gameId: values.gameId,
            bannerType: values.bannerType,
            itemName,
            pity,
            result: values.result,
            pulledAt: Timestamp.fromMillis(values.pulledAt),
            notes,
            createdAt: Timestamp.fromMillis(now),
            updatedAt: Timestamp.fromMillis(now),
          });
        } catch (err) {
          logFirestoreError(err, OperationType.CREATE, 'pull_history');
          throw err;
        }
        return;
      }

      const item: PullHistoryEntry = {
        id: `pull_${now}_${Math.random().toString(36).slice(2, 6)}`,
        gameId: values.gameId,
        bannerType: values.bannerType,
        itemName,
        pity,
        result: values.result,
        pulledAt: values.pulledAt,
        notes,
        createdAt: now,
        updatedAt: now,
      };
      persistLocal([item, ...entries]);
    },
    [entries, mode, persistLocal]
  );

  const addEntriesBatch = useCallback(
    async (items: PullHistoryFormValues[]): Promise<number> => {
      if (items.length === 0) return 0;
      const now = Date.now();
      const cleaned = items
        .map((values) => ({
          gameId: values.gameId,
          bannerType: values.bannerType,
          itemName: values.itemName.trim().slice(0, 100),
          pity: Math.max(1, Math.min(200, Math.floor(values.pity))),
          result: values.result,
          pulledAt: values.pulledAt,
          notes: (values.notes?.trim() ?? '').slice(0, 300),
        }))
        .filter((v) => v.itemName.length > 0);

      if (cleaned.length === 0) return 0;

      if (mode === 'firestore' && db) {
        const CHUNK_SIZE = 400;
        try {
          for (let i = 0; i < cleaned.length; i += CHUNK_SIZE) {
            const slice = cleaned.slice(i, i + CHUNK_SIZE);
            const batch = writeBatch(db);
            for (const item of slice) {
              const ref = doc(collection(db, 'pull_history'));
              batch.set(ref, {
                gameId: item.gameId,
                bannerType: item.bannerType,
                itemName: item.itemName,
                pity: item.pity,
                result: item.result,
                pulledAt: Timestamp.fromMillis(item.pulledAt),
                notes: item.notes,
                createdAt: Timestamp.fromMillis(now),
                updatedAt: Timestamp.fromMillis(now),
              });
            }
            await batch.commit();
          }
          return cleaned.length;
        } catch (err) {
          logFirestoreError(err, OperationType.WRITE, 'pull_history');
          throw err;
        }
      }

      const localItems: PullHistoryEntry[] = cleaned.map((item, idx) => ({
        id: `pull_${now}_${idx}_${Math.random().toString(36).slice(2, 6)}`,
        gameId: item.gameId,
        bannerType: item.bannerType,
        itemName: item.itemName,
        pity: item.pity,
        result: item.result,
        pulledAt: item.pulledAt,
        notes: item.notes,
        createdAt: now,
        updatedAt: now,
      }));
      persistLocal([...localItems, ...entries]);
      return localItems.length;
    },
    [entries, mode, persistLocal]
  );

  const updateEntry = useCallback(
    async (id: string, values: PullHistoryFormValues) => {
      const now = Date.now();
      const itemName = values.itemName.trim().slice(0, 100);
      if (!itemName) {
        throw new Error('Nama karakter/senjata B5 wajib diisi.');
      }
      const pity = Math.max(1, Math.min(200, Math.floor(values.pity)));
      const notes = (values.notes?.trim() ?? '').slice(0, 300);

      if (mode === 'firestore' && db) {
        try {
          await updateDoc(doc(db, 'pull_history', id), {
            gameId: values.gameId,
            bannerType: values.bannerType,
            itemName,
            pity,
            result: values.result,
            pulledAt: Timestamp.fromMillis(values.pulledAt),
            notes,
            updatedAt: Timestamp.fromMillis(now),
          });
        } catch (err) {
          logFirestoreError(err, OperationType.UPDATE, `pull_history/${id}`);
          throw err;
        }
        return;
      }

      persistLocal(
        entries.map((entry) =>
          entry.id === id
            ? {
                ...entry,
                gameId: values.gameId,
                bannerType: values.bannerType,
                itemName,
                pity,
                result: values.result,
                pulledAt: values.pulledAt,
                notes,
                updatedAt: now,
              }
            : entry
        )
      );
    },
    [entries, mode, persistLocal]
  );

  const deleteEntry = useCallback(
    async (id: string) => {
      if (mode === 'firestore' && db) {
        try {
          await deleteDoc(doc(db, 'pull_history', id));
        } catch (err) {
          logFirestoreError(err, OperationType.DELETE, `pull_history/${id}`);
          setError('Gagal menghapus riwayat pull.');
        }
        return;
      }
      persistLocal(entries.filter((e) => e.id !== id));
    },
    [entries, mode, persistLocal]
  );

  return {
    entries,
    error,
    addEntry,
    updateEntry,
    addEntriesBatch,
    deleteEntry,
    replaceAllLocal: persistLocal,
  };
}
