import { useCallback, useEffect, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  Timestamp,
  collection,
  doc,
  onSnapshot,
  setDoc,
} from 'firebase/firestore';
import { db, isFirebaseConfigured } from '../lib/firebase';
import { RESET_TASKS } from '../lib/resets';
import { ChecklistTimestamps } from '../types/event';

const STORAGE_KEY = 'game-event-tracker-mobile-checklist-v1';
const VALID_TASK_IDS = new Set(RESET_TASKS.map((t) => t.id));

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

export function useChecklist(canSyncCloud: boolean) {
  const [checkedMap, setCheckedMap] = useState<ChecklistTimestamps>({});
  const [syncMode, setSyncMode] = useState<'local' | 'cloud'>('local');

  const loadLocal = useCallback(async () => {
    try {
      const raw = await AsyncStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as ChecklistTimestamps;
        if (parsed && typeof parsed === 'object') {
          setCheckedMap(parsed);
        }
      }
    } catch {
      // ignore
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
      collection(db, 'daily_checklist'),
      (snapshot) => {
        if (!active) return;
        const next: ChecklistTimestamps = {};
        snapshot.forEach((docSnap) => {
          if (!VALID_TASK_IDS.has(docSnap.id)) return;
          const checkedAt = toEpochMs(docSnap.data().checkedAt);
          if (checkedAt && checkedAt > 0) {
            next[docSnap.id] = checkedAt;
          }
        });
        setCheckedMap(next);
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

  const toggleTask = useCallback(
    async (taskId: string, currentlyChecked: boolean) => {
      const now = Date.now();
      setCheckedMap((prev) => {
        const next = { ...prev };
        if (currentlyChecked) {
          delete next[taskId];
        } else {
          next[taskId] = now;
        }
        AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(next)).catch(() => {});
        return next;
      });

      if (syncMode === 'cloud' && db) {
        try {
          await setDoc(doc(db, 'daily_checklist', taskId), {
            taskId,
            checkedAt: currentlyChecked ? null : Timestamp.fromMillis(now),
            updatedAt: Timestamp.fromMillis(now),
          });
        } catch {
          // Local state already updated
        }
      }
    },
    [syncMode]
  );

  return { checkedMap, syncMode, toggleTask };
}
