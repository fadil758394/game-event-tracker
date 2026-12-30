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
import { mergePrefarmProgress } from '@/lib/prefarm';
import {
  PrefarmItem,
  PrefarmMaterialCategory,
  PrefarmPlan,
  PrefarmPlanFormValues,
} from '@/types/event';

const LOCAL_STORAGE_KEY = 'game-event-tracker-prefarm-v1';
const MAX_PREFARM_ITEMS = 40;

const VALID_CATEGORIES = new Set<PrefarmMaterialCategory>([
  'boss',
  'specialty',
  'talent',
  'weekly',
  'common',
  'gem',
  'exp',
  'currency',
  'other',
]);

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

function sanitizeOptionalUrl(raw: unknown, maxLen = 1000): string | undefined {
  if (typeof raw !== 'string') return undefined;
  const trimmed = raw.trim().slice(0, maxLen);
  if (!trimmed) return undefined;
  return /^https?:\/\//i.test(trimmed) ? trimmed : undefined;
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
      const typed = item as PrefarmItem;
      const target = Math.max(
        1,
        Math.min(99_999_999, Math.floor(Number(typed.target) || 1))
      );
      const current = Math.max(
        0,
        Math.min(target, Math.floor(Number(typed.current) || 0))
      );
      const iconUrl = sanitizeOptionalUrl(typed.iconUrl, 1000);
      const rarity =
        typeof typed.rarity === 'number' &&
        Number.isFinite(typed.rarity) &&
        typed.rarity >= 1 &&
        typed.rarity <= 6
          ? Math.floor(typed.rarity)
          : undefined;
      const category =
        typeof typed.category === 'string' &&
        VALID_CATEGORIES.has(typed.category as PrefarmMaterialCategory)
          ? (typed.category as PrefarmMaterialCategory)
          : undefined;
      const sourceLabel =
        typeof typed.sourceLabel === 'string' && typed.sourceLabel.trim()
          ? typed.sourceLabel.trim().slice(0, 120)
          : undefined;

      const cleanItem: PrefarmItem = {
        id: typed.id.slice(0, 64),
        label: typed.label.trim().slice(0, 100),
        current,
        target,
        ...(iconUrl ? { iconUrl } : {}),
        ...(rarity ? { rarity } : {}),
        ...(category ? { category } : {}),
        ...(sourceLabel ? { sourceLabel } : {}),
      };
      list.push(cleanItem);
    }
    if (list.length >= MAX_PREFARM_ITEMS) break;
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
  refreshPlanMaterials: (
    plan: PrefarmPlan,
    nextItems: PrefarmItem[],
    nextDomainDays: number[],
    targetSummary?: string,
    characterIconUrl?: string
  ) => Promise<void>;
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
              characterId:
                typeof data.characterId === 'string' && data.characterId
                  ? data.characterId
                  : undefined,
              characterIconUrl: sanitizeOptionalUrl(data.characterIconUrl),
              targetSummary:
                typeof data.targetSummary === 'string' && data.targetSummary
                  ? data.targetSummary
                  : undefined,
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
      const characterId = values.characterId?.trim().slice(0, 128) || undefined;
      const characterIconUrl = sanitizeOptionalUrl(values.characterIconUrl);
      const targetSummary =
        values.targetSummary?.trim().slice(0, 120) || undefined;

      if (mode === 'firestore' && db) {
        try {
          const payload: Record<string, unknown> = {
            gameId: values.gameId,
            characterName,
            domainDays,
            items,
            notes,
            createdAt: Timestamp.fromMillis(now),
            updatedAt: Timestamp.fromMillis(now),
          };
          if (characterId) payload.characterId = characterId;
          if (characterIconUrl) payload.characterIconUrl = characterIconUrl;
          if (targetSummary) payload.targetSummary = targetSummary;

          await addDoc(collection(db, 'prefarm_plans'), payload);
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
        ...(characterId ? { characterId } : {}),
        ...(characterIconUrl ? { characterIconUrl } : {}),
        ...(targetSummary ? { targetSummary } : {}),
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

  const refreshPlanMaterials = useCallback(
    async (
      plan: PrefarmPlan,
      nextItems: PrefarmItem[],
      nextDomainDays: number[],
      targetSummary?: string,
      characterIconUrl?: string
    ) => {
      const merged = sanitizeItems(mergePrefarmProgress(plan.items, nextItems));
      const cleanDays = sanitizeDomainDays(nextDomainDays);
      const cleanSummary = targetSummary?.trim().slice(0, 120);
      const cleanIcon = sanitizeOptionalUrl(characterIconUrl);
      const now = Date.now();

      if (mode === 'firestore' && db) {
        try {
          const patch: Record<string, unknown> = {
            items: merged,
            domainDays: cleanDays,
            updatedAt: Timestamp.fromMillis(now),
          };
          if (cleanSummary) patch.targetSummary = cleanSummary;
          if (cleanIcon) patch.characterIconUrl = cleanIcon;

          await updateDoc(doc(db, 'prefarm_plans', plan.id), patch);
        } catch (err) {
          logFirestoreError(
            err,
            OperationType.UPDATE,
            `prefarm_plans/${plan.id}`
          );
          setError('Gagal menyegarkan data material karakter.');
        }
        return;
      }

      persistLocal(
        plans.map((p) =>
          p.id === plan.id
            ? {
                ...p,
                items: merged,
                domainDays: cleanDays,
                ...(cleanSummary ? { targetSummary: cleanSummary } : {}),
                ...(cleanIcon ? { characterIconUrl: cleanIcon } : {}),
                updatedAt: now,
              }
            : p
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
    refreshPlanMaterials,
    deletePlan,
    replaceAllLocal: persistLocal,
  };
}
