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
import { RedeemCode, RedeemCodeFormValues } from '@/types/event';

const LOCAL_STORAGE_KEY = 'game-event-tracker-redeem-codes-v1';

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

function createSampleRedeemCodes(): RedeemCode[] {
  const now = Date.now();
  return [
    {
      id: 'sample_genshingift',
      gameId: 'genshin',
      code: 'GENSHINGIFT',
      rewards: '50 Primogem + 3 Hero’s Wit (kode permanen akun baru)',
      expiresAt: null,
      claimed: false,
      claimedAt: null,
      sourceUrl: 'https://genshin.hoyoverse.com/en/gift?code=GENSHINGIFT',
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'sample_starrailgift',
      gameId: 'hsr',
      code: 'STARRAILGIFT',
      rewards: '50 Stellar Jade + 10.000 Credit (kode permanen akun baru)',
      expiresAt: null,
      claimed: false,
      claimedAt: null,
      sourceUrl: 'https://hsr.hoyoverse.com/gift?code=STARRAILGIFT',
      createdAt: now - 1000,
      updatedAt: now - 1000,
    },
  ];
}

export interface UseRedeemCodesResult {
  codes: RedeemCode[];
  error: string | null;
  addCode: (values: RedeemCodeFormValues) => Promise<void>;
  toggleClaimed: (item: RedeemCode) => Promise<void>;
  deleteCode: (id: string) => Promise<void>;
  replaceAllLocal: (items: RedeemCode[]) => void;
}

export function useRedeemCodes(canSyncCloud: boolean): UseRedeemCodesResult {
  const [codes, setCodes] = useState<RedeemCode[]>([]);
  const [error, setError] = useState<string | null>(null);
  const mode: 'firestore' | 'local' = canSyncCloud && db ? 'firestore' : 'local';

  useEffect(() => {
    if (mode === 'firestore' && db) {
      const q = query(
        collection(db, 'redeem_codes'),
        orderBy('createdAt', 'desc')
      );
      const unsub = onSnapshot(
        q,
        (snapshot) => {
          const list: RedeemCode[] = [];
          snapshot.forEach((docSnap) => {
            const data = docSnap.data();
            list.push({
              id: docSnap.id,
              gameId: data.gameId,
              code: String(data.code ?? '').trim(),
              rewards: String(data.rewards ?? ''),
              expiresAt: data.expiresAt ? toEpochMs(data.expiresAt) : null,
              claimed: Boolean(data.claimed),
              claimedAt: data.claimedAt ? toEpochMs(data.claimedAt) : null,
              sourceUrl: typeof data.sourceUrl === 'string' ? data.sourceUrl : '',
              createdAt: toEpochMs(data.createdAt),
              updatedAt: toEpochMs(data.updatedAt),
            });
          });
          setCodes(list);
          setError(null);
        },
        (err) => {
          logFirestoreError(err, OperationType.LIST, 'redeem_codes');
          setError('Gagal memuat daftar kode redeem dari Firestore.');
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
          const parsed = JSON.parse(raw) as RedeemCode[];
          if (Array.isArray(parsed)) {
            setCodes(parsed);
            setError(null);
            return;
          }
        }
        const initial = createSampleRedeemCodes();
        window.localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(initial));
        setCodes(initial);
      } catch {
        setCodes(createSampleRedeemCodes());
      }
    }, 0);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [mode]);

  const persistLocal = useCallback((next: RedeemCode[]) => {
    setCodes(next);
    try {
      window.localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // ignore storage quota errors
    }
  }, []);

  const addCode = useCallback(
    async (values: RedeemCodeFormValues) => {
      const now = Date.now();
      const normalizedCode = values.code.trim().toUpperCase().slice(0, 64);
      const rewards = values.rewards.trim().slice(0, 200);
      const sourceUrl = (values.sourceUrl?.trim() ?? '').slice(0, 500);

      if (!normalizedCode) {
        throw new Error('Kode redeem tidak boleh kosong.');
      }

      if (mode === 'firestore' && db) {
        try {
          await addDoc(collection(db, 'redeem_codes'), {
            gameId: values.gameId,
            code: normalizedCode,
            rewards,
            expiresAt: values.expiresAt
              ? Timestamp.fromMillis(values.expiresAt)
              : null,
            claimed: false,
            claimedAt: null,
            sourceUrl,
            createdAt: Timestamp.fromMillis(now),
            updatedAt: Timestamp.fromMillis(now),
          });
        } catch (err) {
          logFirestoreError(err, OperationType.CREATE, 'redeem_codes');
          throw err;
        }
        return;
      }

      const item: RedeemCode = {
        id: `code_${now}_${Math.random().toString(36).slice(2, 6)}`,
        gameId: values.gameId,
        code: normalizedCode,
        rewards,
        expiresAt: values.expiresAt,
        claimed: false,
        claimedAt: null,
        sourceUrl,
        createdAt: now,
        updatedAt: now,
      };
      persistLocal([item, ...codes]);
    },
    [codes, mode, persistLocal]
  );

  const toggleClaimed = useCallback(
    async (item: RedeemCode) => {
      const nextClaimed = !item.claimed;
      const now = Date.now();

      if (mode === 'firestore' && db) {
        try {
          await updateDoc(doc(db, 'redeem_codes', item.id), {
            claimed: nextClaimed,
            claimedAt: nextClaimed ? Timestamp.fromMillis(now) : null,
            updatedAt: Timestamp.fromMillis(now),
          });
        } catch (err) {
          logFirestoreError(err, OperationType.UPDATE, `redeem_codes/${item.id}`);
          setError('Gagal memperbarui status klaim kode redeem.');
        }
        return;
      }

      persistLocal(
        codes.map((c) =>
          c.id === item.id
            ? {
                ...c,
                claimed: nextClaimed,
                claimedAt: nextClaimed ? now : null,
                updatedAt: now,
              }
            : c
        )
      );
    },
    [codes, mode, persistLocal]
  );

  const deleteCode = useCallback(
    async (id: string) => {
      if (mode === 'firestore' && db) {
        try {
          await deleteDoc(doc(db, 'redeem_codes', id));
        } catch (err) {
          logFirestoreError(err, OperationType.DELETE, `redeem_codes/${id}`);
          setError('Gagal menghapus kode redeem.');
        }
        return;
      }
      persistLocal(codes.filter((c) => c.id !== id));
    },
    [codes, mode, persistLocal]
  );

  return {
    codes,
    error,
    addCode,
    toggleClaimed,
    deleteCode,
    replaceAllLocal: persistLocal,
  };
}
