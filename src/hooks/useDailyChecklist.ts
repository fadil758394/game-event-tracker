'use client';

import { useCallback, useEffect, useState } from 'react';
import {
  Timestamp,
  collection,
  doc,
  onSnapshot,
  setDoc,
} from 'firebase/firestore';
import { db, isFirebaseConfigured } from '@/lib/firebase';
import { RESET_TASKS } from '@/lib/resets';
import { ChecklistTimestamps } from '@/types/event';

const LOCAL_CHECKLIST_KEY = 'game-event-tracker-checklist-v1';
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

function readLocalChecklist(): ChecklistTimestamps {
  try {
    const raw = window.localStorage.getItem(LOCAL_CHECKLIST_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as ChecklistTimestamps;
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function writeLocalChecklist(next: ChecklistTimestamps): void {
  try {
    window.localStorage.setItem(LOCAL_CHECKLIST_KEY, JSON.stringify(next));
  } catch {
    // ignore storage errors
  }
}

export interface UseDailyChecklistResult {
  checkedMap: ChecklistTimestamps;
  toggleTask: (taskId: string, currentlyChecked: boolean) => Promise<void>;
}

export function useDailyChecklist(): UseDailyChecklistResult {
  const [checkedMap, setCheckedMap] = useState<ChecklistTimestamps>({});
  const [firestoreWritable, setFirestoreWritable] = useState(
    isFirebaseConfigured && Boolean(db)
  );

  useEffect(() => {
    if (!isFirebaseConfigured || !db) {
      const timer = setTimeout(() => {
        setCheckedMap(readLocalChecklist());
      }, 0);
      return () => clearTimeout(timer);
    }

    const unsubscribe = onSnapshot(
      collection(db, 'daily_checklist'),
      (snapshot) => {
        const next: ChecklistTimestamps = {};
        snapshot.forEach((docSnap) => {
          if (!VALID_TASK_IDS.has(docSnap.id)) return;
          const data = docSnap.data();
          const checkedAt = toEpochMs(data.checkedAt);
          if (checkedAt && checkedAt > 0) {
            next[docSnap.id] = checkedAt;
          }
        });
        setCheckedMap(next);
        setFirestoreWritable(true);
        writeLocalChecklist(next);
      },
      () => {
        // Fallback halus ke localStorage jika Security Rules belum diperbarui
        setFirestoreWritable(false);
        setCheckedMap(readLocalChecklist());
      }
    );

    return () => unsubscribe();
  }, []);

  const toggleTask = useCallback(
    async (taskId: string, currentlyChecked: boolean) => {
      if (!VALID_TASK_IDS.has(taskId)) return;
      const now = Date.now();
      const nextCheckedAt = currentlyChecked ? null : now;

      // Optimistic update + local cache
      const nextMap: ChecklistTimestamps = { ...checkedMap };
      if (nextCheckedAt) {
        nextMap[taskId] = nextCheckedAt;
      } else {
        delete nextMap[taskId];
      }
      setCheckedMap(nextMap);
      writeLocalChecklist(nextMap);

      if (firestoreWritable && db) {
        try {
          await setDoc(doc(db, 'daily_checklist', taskId), {
            taskId,
            checkedAt: nextCheckedAt
              ? Timestamp.fromMillis(nextCheckedAt)
              : null,
            updatedAt: Timestamp.fromMillis(now),
          });
        } catch {
          setFirestoreWritable(false);
        }
      }
    },
    [checkedMap, firestoreWritable]
  );

  return { checkedMap, toggleTask };
}
