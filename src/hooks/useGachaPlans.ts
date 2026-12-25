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
import { GachaPlan, GachaPlanFormValues } from '@/types/event';

const LOCAL_STORAGE_KEY = 'game-event-tracker-gacha-plans-v1';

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

export interface UseGachaPlansResult {
  plans: GachaPlan[];
  error: string | null;
  addPlan: (values: GachaPlanFormValues) => Promise<void>;
  updatePlan: (id: string, values: GachaPlanFormValues) => Promise<void>;
  deletePlan: (id: string) => Promise<void>;
  replaceAllLocal: (items: GachaPlan[]) => void;
}

export function useGachaPlans(canSyncCloud: boolean): UseGachaPlansResult {
  const [plans, setPlans] = useState<GachaPlan[]>([]);
  const [error, setError] = useState<string | null>(null);
  const mode: 'firestore' | 'local' = canSyncCloud && db ? 'firestore' : 'local';

  useEffect(() => {
    if (mode === 'firestore' && db) {
      const q = query(
        collection(db, 'gacha_plans'),
        orderBy('targetDate', 'asc')
      );
      const unsub = onSnapshot(
        q,
        (snapshot) => {
          const list: GachaPlan[] = [];
          snapshot.forEach((docSnap) => {
            const data = docSnap.data();
            list.push({
              id: docSnap.id,
              gameId: data.gameId,
              targetName: String(data.targetName ?? 'Target Banner'),
              targetDate: toEpochMs(data.targetDate),
              currentCurrency: Number(data.currentCurrency ?? 0),
              currentPulls: Number(data.currentPulls ?? 0),
              pityCount: Number(data.pityCount ?? 0),
              guaranteed: Boolean(data.guaranteed),
              targetPulls: Number(data.targetPulls ?? 160),
              monthlyPass: Boolean(data.monthlyPass),
              notes: typeof data.notes === 'string' ? data.notes : '',
              createdAt: toEpochMs(data.createdAt),
              updatedAt: toEpochMs(data.updatedAt),
            });
          });
          setPlans(list);
          setError(null);
        },
        (err) => {
          logFirestoreError(err, OperationType.LIST, 'gacha_plans');
          setError('Gagal memuat Gacha Planner dari Firestore.');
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
          const parsed = JSON.parse(raw) as GachaPlan[];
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

  const persistLocal = useCallback((next: GachaPlan[]) => {
    const sorted = [...next].sort((a, b) => a.targetDate - b.targetDate);
    setPlans(sorted);
    try {
      window.localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(sorted));
    } catch {
      // ignore storage quota errors
    }
  }, []);

  const addPlan = useCallback(
    async (values: GachaPlanFormValues) => {
      const now = Date.now();
      const targetName = values.targetName.trim().slice(0, 120);
      if (!targetName) {
        throw new Error('Nama target banner tidak boleh kosong.');
      }

      const payload = {
        gameId: values.gameId,
        targetName,
        targetDate: values.targetDate,
        currentCurrency: Math.max(0, Math.floor(values.currentCurrency)),
        currentPulls: Math.max(0, Math.floor(values.currentPulls)),
        pityCount: Math.max(0, Math.min(200, Math.floor(values.pityCount))),
        guaranteed: Boolean(values.guaranteed),
        targetPulls: Math.max(1, Math.min(2000, Math.floor(values.targetPulls))),
        monthlyPass: Boolean(values.monthlyPass),
        notes: (values.notes?.trim() ?? '').slice(0, 500),
      };

      if (mode === 'firestore' && db) {
        try {
          await addDoc(collection(db, 'gacha_plans'), {
            ...payload,
            targetDate: Timestamp.fromMillis(payload.targetDate),
            createdAt: Timestamp.fromMillis(now),
            updatedAt: Timestamp.fromMillis(now),
          });
        } catch (err) {
          logFirestoreError(err, OperationType.CREATE, 'gacha_plans');
          throw err;
        }
        return;
      }

      const newItem: GachaPlan = {
        id: `plan_${now}_${Math.random().toString(36).slice(2, 6)}`,
        ...payload,
        createdAt: now,
        updatedAt: now,
      };
      persistLocal([...plans, newItem]);
    },
    [mode, persistLocal, plans]
  );

  const updatePlan = useCallback(
    async (id: string, values: GachaPlanFormValues) => {
      const now = Date.now();
      const existing = plans.find((p) => p.id === id);
      const targetName = values.targetName.trim().slice(0, 120);
      if (!targetName) {
        throw new Error('Nama target banner tidak boleh kosong.');
      }

      const payload = {
        gameId: values.gameId,
        targetName,
        targetDate: values.targetDate,
        currentCurrency: Math.max(0, Math.floor(values.currentCurrency)),
        currentPulls: Math.max(0, Math.floor(values.currentPulls)),
        pityCount: Math.max(0, Math.min(200, Math.floor(values.pityCount))),
        guaranteed: Boolean(values.guaranteed),
        targetPulls: Math.max(1, Math.min(2000, Math.floor(values.targetPulls))),
        monthlyPass: Boolean(values.monthlyPass),
        notes: (values.notes?.trim() ?? '').slice(0, 500),
      };

      if (mode === 'firestore' && db) {
        try {
          await updateDoc(doc(db, 'gacha_plans', id), {
            ...payload,
            targetDate: Timestamp.fromMillis(payload.targetDate),
            createdAt: Timestamp.fromMillis(existing?.createdAt ?? now),
            updatedAt: Timestamp.fromMillis(now),
          });
        } catch (err) {
          logFirestoreError(err, OperationType.UPDATE, `gacha_plans/${id}`);
          throw err;
        }
        return;
      }

      persistLocal(
        plans.map((p) =>
          p.id === id ? { ...p, ...payload, updatedAt: now } : p
        )
      );
    },
    [mode, persistLocal, plans]
  );

  const deletePlan = useCallback(
    async (id: string) => {
      if (mode === 'firestore' && db) {
        try {
          await deleteDoc(doc(db, 'gacha_plans', id));
        } catch (err) {
          logFirestoreError(err, OperationType.DELETE, `gacha_plans/${id}`);
          setError('Gagal menghapus rencana gacha.');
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
    updatePlan,
    deletePlan,
    replaceAllLocal: persistLocal,
  };
}
