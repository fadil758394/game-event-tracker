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
} from 'firebase/firestore';
import { OperationType, db, logFirestoreError } from '@/lib/firebase';
import {
  PrefarmItem,
  PrefarmPlan,
  PrefarmPlanFormValues,
} from '@/types/event';

const LOCAL_STORAGE_KEY = 'game-event-tracker-prefarm-v1';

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

function sanitizeItems(raw: unknown): PrefarmItem[] {
  if (!Array.isArray(raw)) return [];
  const list: PrefarmItem[] = [];
  for (const item of raw) {
    if (
      item &&
      typeof item === 'object' &&
      typeof (item as PrefarmItem).id === 'string' &&
      typeof (item as PrefarmItem).label === 'string'
    ) {
      const target = Math.max(
        1,
        Math.min(99999, Math.floor(Number((item as PrefarmItem).target) || 1))
      );
      const current = Math.max(
        0,
        Math.min(target, Math.floor(Number((item as PrefarmItem).current) || 0))
      );
      list.push({
        id: (item as PrefarmItem).id.slice(0, 64),
        label: (item as PrefarmItem).label.trim().slice(0, 100),
        current,
        target,
      });
    }
    if (list.length >= 15) break;
  }
  return list.filter((i) => i.label.length > 0);
}

function sanitizeDomainDays(raw: unknown): number[] {
  if (!Array.isArray(raw)) return [];
  return Array.from(
    new Set(
      raw
        .map((n) => Number(n))
        .filter((n) => Number.isInteger(n) && n >= 1 && n <= 6)
    )
  ).sort((a, b) => a - b);
}

export interface UsePrefarmPlansResult {
  plans: PrefarmPlan[];
  error: string | null;
  addPlan: (values: PrefarmPlanFormValues) => Promise<void>;
  updateItems: (plan: PrefarmPlan, items: PrefarmItem[]) => Promise<void>;
  deletePlan: (id: string) => Promise<void>;
  replaceAllLocal: (items: PrefarmPlan[]) => void;
}

export function usePrefarmPlans(canSyncCloud: boolean): UsePrefarmPlansResult {
  const [plans, setPlans] = useState<PrefarmPlan[]>([]);
  const [error, setError] = useState<string | null>(null);
  const mode: 'firestore' | 'local' = canSyncCloud && db ? 'firestore' : 'local';

  useEffect(() => {
    if (mode === 'firestore' && db) {
      const q = query(
        collection(db, 'prefarm_plans'),
        orderBy('createdAt', 'desc')
      );
      const unsub = onSnapshot(
        q,
        (snapshot) => {
          const list: PrefarmPlan[] = [];
          snapshot.forEach((docSnap) => {
            const data = docSnap.data();
            list.push({
              id: docSnap.id,
              gameId: data.gameId,
              characterName: String(data.characterName ?? 'Karakter'),
              domainDays: sanitizeDomainDays(data.domainDays),
              items: sanitizeItems(data.items),
              notes: typeof data.notes === 'string' ? data.notes : '',
              createdAt: toEpochMs(data.createdAt),
              updatedAt: toEpochMs(data.updatedAt),
            });
          });
          setPlans(list);
          setError(null);
        },
        (err) => {
          logFirestoreError(err, OperationType.LIST, 'prefarm_plans');
          setError('Gagal memuat Pre-Farm Tracker dari Firestore.');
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
          const parsed = JSON.parse(raw) as PrefarmPlan[];
          if (Array.isArray(parsed)) {
            setPlans(parsed);
            setError(null);
            return;
          }
        }
        setPlans([]);
      } catch {
        setPlans([]);
      }
    }, 0);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [mode]);

  const persistLocal = useCallback((next: PrefarmPlan[]) => {
    setPlans(next);
    try {
      window.localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // ignore
    }
  }, []);

  const addPlan = useCallback(
    async (values: PrefarmPlanFormValues) => {
      const now = Date.now();
      const characterName = values.characterName.trim().slice(0, 100);
      if (!characterName) {
        throw new Error('Nama karakter wajib diisi.');
      }
      const domainDays = sanitizeDomainDays(values.domainDays);
      const items = sanitizeItems(values.items);
      const notes = (values.notes?.trim() ?? '').slice(0, 500);

      if (mode === 'firestore' && db) {
        try {
          await addDoc(collection(db, 'prefarm_plans'), {
            gameId: values.gameId,
            characterName,
            domainDays,
            items,
            notes,
            createdAt: Timestamp.fromMillis(now),
            updatedAt: Timestamp.fromMillis(now),
          });
        } catch (err) {
          logFirestoreError(err, OperationType.CREATE, 'prefarm_plans');
          throw err;
        }
        return;
      }

      const created: PrefarmPlan = {
        id: `prefarm_${now}_${Math.random().toString(36).slice(2, 6)}`,
        gameId: values.gameId,
        characterName,
        domainDays,
        items,
        notes,
        createdAt: now,
        updatedAt: now,
      };
      persistLocal([created, ...plans]);
    },
    [mode, persistLocal, plans]
  );

  const updateItems = useCallback(
    async (plan: PrefarmPlan, items: PrefarmItem[]) => {
      const sanitized = sanitizeItems(items);
      const now = Date.now();

      if (mode === 'firestore' && db) {
        try {
          await updateDoc(doc(db, 'prefarm_plans', plan.id), {
            items: sanitized,
            updatedAt: Timestamp.fromMillis(now),
          });
        } catch (err) {
          logFirestoreError(
            err,
            OperationType.UPDATE,
            `prefarm_plans/${plan.id}`
          );
          setError('Gagal memperbarui progres material pre-farm.');
        }
        return;
      }

      persistLocal(
        plans.map((p) =>
          p.id === plan.id ? { ...p, items: sanitized, updatedAt: now } : p
        )
      );
    },
    [mode, persistLocal, plans]
  );

  const deletePlan = useCallback(
    async (id: string) => {
      if (mode === 'firestore' && db) {
        try {
          await deleteDoc(doc(db, 'prefarm_plans', id));
        } catch (err) {
          logFirestoreError(err, OperationType.DELETE, `prefarm_plans/${id}`);
          setError('Gagal menghapus rencana pre-farm.');
        }
        return;
      }
      persistLocal(plans.filter((p) => p.id !== id));
    },
    [mode, persistLocal, plans]
  );

  return {
    plans,
    error,
    addPlan,
    updateItems,
    deletePlan,
    replaceAllLocal: persistLocal,
  };
}
