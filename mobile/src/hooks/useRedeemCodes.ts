import { useCallback, useEffect, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  Timestamp,
  collection,
  doc,
  onSnapshot,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import { createDemoRedeemCodes } from '../data/demoData';
import { db, isFirebaseConfigured } from '../lib/firebase';
import { GameId, RedeemCode } from '../types/event';

const STORAGE_KEY = 'game-event-tracker-mobile-redeem-v1';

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

export function useRedeemCodes(canSyncCloud: boolean) {
  const [codes, setCodes] = useState<RedeemCode[]>(() => createDemoRedeemCodes());
  const [syncMode, setSyncMode] = useState<'local' | 'cloud'>('local');

  const loadLocal = useCallback(async () => {
    try {
      const raw = await AsyncStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as RedeemCode[];
        if (Array.isArray(parsed) && parsed.length > 0) {
          setCodes(parsed);
          return;
        }
      }
      const seeded = createDemoRedeemCodes();
      setCodes(seeded);
      await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(seeded));
    } catch {
      setCodes(createDemoRedeemCodes());
    }
  }, []);

  useEffect(() => {
    let active = true;

    if (!canSyncCloud || !isFirebaseConfigured || !db) {
      loadLocal().finally(() => {
        if (active) setSyncMode('local');
      });
      return () => {
        active = false;
      };
    }

    const unsubscribe = onSnapshot(
      collection(db, 'redeem_codes'),
      (snapshot) => {
        if (!active) return;
        const now = Date.now();
        const next: RedeemCode[] = [];
        snapshot.forEach((docSnap) => {
          const d = docSnap.data();
          next.push({
            id: docSnap.id,
            gameId: (d.gameId as GameId) || 'genshin',
            code: String(d.code || docSnap.id),
            rewards: String(d.rewards || ''),
            expiresAt: toEpochMs(d.expiresAt),
            claimed: Boolean(d.claimed),
            claimedAt: toEpochMs(d.claimedAt),
            sourceUrl: d.sourceUrl ? String(d.sourceUrl) : undefined,
            createdAt: toEpochMs(d.createdAt) ?? now,
            updatedAt: toEpochMs(d.updatedAt) ?? now,
          });
        });
        next.sort((a, b) => b.createdAt - a.createdAt);
        setCodes(next);
        setSyncMode('cloud');
        AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(next)).catch(() => {});
      },
      () => {
        if (!active) return;
        loadLocal().finally(() => {
          if (active) setSyncMode('local');
        });
      }
    );

    return () => {
      active = false;
      unsubscribe();
    };
  }, [canSyncCloud, loadLocal]);

  const toggleClaimed = useCallback(
    async (codeId: string) => {
      const now = Date.now();
      let nextClaimed = false;
      setCodes((prev) => {
        const updated = prev.map((item) => {
          if (item.id !== codeId) return item;
          nextClaimed = !item.claimed;
          return {
            ...item,
            claimed: nextClaimed,
            claimedAt: nextClaimed ? now : null,
            updatedAt: now,
          };
        });
        AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(updated)).catch(() => {});
        return updated;
      });

      if (syncMode === 'cloud' && db) {
        try {
          await updateDoc(doc(db, 'redeem_codes', codeId), {
            claimed: nextClaimed,
            claimedAt: nextClaimed ? Timestamp.fromMillis(now) : null,
            updatedAt: Timestamp.fromMillis(now),
          });
        } catch {
          // Local state already updated
        }
      }
    },
    [syncMode]
  );

  const addCode = useCallback(
    async (gameId: GameId, rawCode: string, rewards: string) => {
      const normalized = rawCode.trim().toUpperCase();
      if (!normalized) return;
      const now = Date.now();
      const newCode: RedeemCode = {
        id: normalized,
        gameId,
        code: normalized,
        rewards: rewards.trim() || 'Hadiah in-game',
        expiresAt: null,
        claimed: false,
        claimedAt: null,
        createdAt: now,
        updatedAt: now,
      };

      setCodes((prev) => {
        const filtered = prev.filter((c) => c.id !== normalized);
        const updated = [newCode, ...filtered];
        AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(updated)).catch(() => {});
        return updated;
      });

      if (syncMode === 'cloud' && db) {
        try {
          await setDoc(doc(db, 'redeem_codes', normalized), {
            gameId,
            code: normalized,
            rewards: newCode.rewards,
            expiresAt: null,
            claimed: false,
            claimedAt: null,
            createdAt: Timestamp.fromMillis(now),
            updatedAt: Timestamp.fromMillis(now),
          });
        } catch {
          // Local state already updated
        }
      }
    },
    [syncMode]
  );

  return { codes, syncMode, toggleClaimed, addCode };
}
