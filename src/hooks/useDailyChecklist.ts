'use client';

import { useCallback, useEffect, useState } from 'react';
import {
  Timestamp,
  collection,
  doc,
  onSnapshot,
  setDoc,
} from 'firebase/firestore';
import { OperationType, db, logFirestoreError } from '@/lib/firebase';
import {
  RESET_TASKS,
  getDailyResetWindow,
  getWeeklyResetWindow,
} from '@/lib/resets';
import { ChecklistTimestamps } from '@/types/event';

const LOCAL_CHECKLIST_KEY = 'game-event-tracker-checklist-v1';
const VALID_TASK_IDS = new Set(RESET_TASKS.map((t) => t.id));
const TASK_CADENCE_MAP = new Map(RESET_TASKS.map((t) => [t.id, t.cadence]));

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
  markTasksDone: (taskIds: string[], timestampMs?: number) => Promise<void>;
}

export function useDailyChecklist(
  canSyncCloud: boolean
): UseDailyChecklistResult {
  const [checkedMap, setCheckedMap] = useState<ChecklistTimestamps>({});

  useEffect(() => {
    if (!canSyncCloud || !db) {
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
        writeLocalChecklist(next);
      },
      (err) => {
        logFirestoreError(err, OperationType.LIST, 'daily_checklist');
        setCheckedMap(readLocalChecklist());
      }
    );

    return () => unsubscribe();
  }, [canSyncCloud]);

  const toggleTask = useCallback(
    async (taskId: string, currentlyChecked: boolean) => {
      if (!VALID_TASK_IDS.has(taskId)) return;
      const now = Date.now();
      const nextCheckedAt = currentlyChecked ? null : now;

      const nextMap: ChecklistTimestamps = { ...checkedMap };
      if (nextCheckedAt) {
        nextMap[taskId] = nextCheckedAt;
      } else {
        delete nextMap[taskId];
      }
      setCheckedMap(nextMap);
      writeLocalChecklist(nextMap);

      if (canSyncCloud && db) {
        try {
          await setDoc(doc(db, 'daily_checklist', taskId), {
            taskId,
            checkedAt: nextCheckedAt
              ? Timestamp.fromMillis(nextCheckedAt)
              : null,
            updatedAt: Timestamp.fromMillis(now),
          });
        } catch (err) {
          logFirestoreError(
            err,
            OperationType.WRITE,
            `daily_checklist/${taskId}`
          );
        }
      }
    },
    [canSyncCloud, checkedMap]
  );

  const markTasksDone = useCallback(
    async (taskIds: string[], timestampMs?: number) => {
      if (taskIds.length === 0) return;
      const now = timestampMs && timestampMs > 0 ? timestampMs : Date.now();
      const dailyBoundary = getDailyResetWindow(now).lastResetMs;
      const weeklyBoundary = getWeeklyResetWindow(now).lastResetMs;

      const toUpdate: string[] = [];
      for (const taskId of taskIds) {
        if (!VALID_TASK_IDS.has(taskId)) continue;
        const cadence = TASK_CADENCE_MAP.get(taskId);
        const boundary =
          cadence === 'weekly' ? weeklyBoundary : dailyBoundary;
        const existingTs = checkedMap[taskId];
        if (!existingTs || existingTs < boundary) {
          toUpdate.push(taskId);
        }
      }

      if (toUpdate.length === 0) return;

      const nextMap: ChecklistTimestamps = { ...checkedMap };
      for (const taskId of toUpdate) {
        nextMap[taskId] = now;
      }
      setCheckedMap(nextMap);
      writeLocalChecklist(nextMap);

      if (canSyncCloud && db) {
        const firestore = db;
        await Promise.allSettled(
          toUpdate.map(async (taskId) => {
            try {
              await setDoc(doc(firestore, 'daily_checklist', taskId), {
                taskId,
                checkedAt: Timestamp.fromMillis(now),
                updatedAt: Timestamp.fromMillis(now),
              });
            } catch (err) {
              logFirestoreError(
                err,
                OperationType.WRITE,
                `daily_checklist/${taskId}`
              );
            }
          })
        );
      }
    },
    [canSyncCloud, checkedMap]
  );

  return { checkedMap, toggleTask, markTasksDone };
}
