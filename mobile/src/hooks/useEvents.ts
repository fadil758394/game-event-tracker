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
import { createDemoEvents } from '../data/demoData';
import { db, isFirebaseConfigured } from '../lib/firebase';
import { EventCategory, GameEvent, GameId } from '../types/event';

const STORAGE_KEY = 'game-event-tracker-mobile-events-v1';

function toEpochMs(value: unknown, fallback: number): number {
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

export interface AddEventInput {
  gameId: GameId;
  title: string;
  category: EventCategory;
  durationDays: number;
  description?: string;
}

export function useEvents(canSyncCloud: boolean) {
  const [events, setEvents] = useState<GameEvent[]>(() => createDemoEvents());
  const [loading, setLoading] = useState<boolean>(true);
  const [syncMode, setSyncMode] = useState<'local' | 'cloud'>('local');

  const loadLocal = useCallback(async () => {
    try {
      const raw = await AsyncStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as GameEvent[];
        if (Array.isArray(parsed) && parsed.length > 0) {
          setEvents(parsed);
          return;
        }
      }
      const seeded = createDemoEvents();
      setEvents(seeded);
      await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(seeded));
    } catch {
      setEvents(createDemoEvents());
    }
  }, []);

  useEffect(() => {
    let active = true;

    if (!canSyncCloud || !isFirebaseConfigured || !db) {
      loadLocal().finally(() => {
        if (active) {
          setSyncMode('local');
          setLoading(false);
        }
      });
      return () => {
        active = false;
      };
    }

    const unsubscribe = onSnapshot(
      collection(db, 'events'),
      (snapshot) => {
        if (!active) return;
        const now = Date.now();
        const next: GameEvent[] = [];
        snapshot.forEach((docSnap) => {
          const d = docSnap.data();
          if (d.isHidden) return;
          next.push({
            id: docSnap.id,
            gameId: (d.gameId as GameId) || 'genshin',
            title: String(d.title || 'Untitled Event'),
            category: (d.category as EventCategory) || 'event',
            startTime: toEpochMs(d.startTime, now),
            endTime: toEpochMs(d.endTime, now),
            description: d.description ? String(d.description) : undefined,
            personalNote: d.personalNote ? String(d.personalNote) : undefined,
            sourceUrl: d.sourceUrl ? String(d.sourceUrl) : undefined,
            imageUrl: d.imageUrl ? String(d.imageUrl) : undefined,
            source: d.source === 'scraper' ? 'scraper' : 'manual',
            completed: Boolean(d.completed),
            completedAt: d.completedAt ? toEpochMs(d.completedAt, now) : null,
            isHidden: Boolean(d.isHidden),
            createdAt: toEpochMs(d.createdAt, now),
            updatedAt: toEpochMs(d.updatedAt, now),
          });
        });
        setEvents(next);
        setSyncMode('cloud');
        setLoading(false);
        AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(next)).catch(() => {});
      },
      () => {
        if (!active) return;
        loadLocal().finally(() => {
          if (active) {
            setSyncMode('local');
            setLoading(false);
          }
        });
      }
    );

    return () => {
      active = false;
      unsubscribe();
    };
  }, [canSyncCloud, loadLocal]);

  const toggleCompleted = useCallback(
    async (eventId: string) => {
      const now = Date.now();
      let nextCompleted = false;
      setEvents((prev) => {
        const updated = prev.map((ev) => {
          if (ev.id !== eventId) return ev;
          nextCompleted = !ev.completed;
          return {
            ...ev,
            completed: nextCompleted,
            completedAt: nextCompleted ? now : null,
            updatedAt: now,
          };
        });
        AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(updated)).catch(() => {});
        return updated;
      });

      if (syncMode === 'cloud' && db) {
        try {
          await updateDoc(doc(db, 'events', eventId), {
            completed: nextCompleted,
            completedAt: nextCompleted ? Timestamp.fromMillis(now) : null,
            updatedAt: Timestamp.fromMillis(now),
          });
        } catch {
          // Local state already updated
        }
      }
    },
    [syncMode]
  );

  const addQuickEvent = useCallback(
    async (input: AddEventInput) => {
      const now = Date.now();
      const id = `manual-${input.gameId}-${now}`;
      const endTime = now + Math.max(1, input.durationDays) * 24 * 60 * 60 * 1000;
      const newEvent: GameEvent = {
        id,
        gameId: input.gameId,
        title: input.title.trim(),
        category: input.category,
        startTime: now,
        endTime,
        description: input.description?.trim() || undefined,
        source: 'manual',
        completed: false,
        completedAt: null,
        isHidden: false,
        createdAt: now,
        updatedAt: now,
      };

      setEvents((prev) => {
        const updated = [newEvent, ...prev];
        AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(updated)).catch(() => {});
        return updated;
      });

      if (syncMode === 'cloud' && db) {
        try {
          await setDoc(doc(db, 'events', id), {
            gameId: newEvent.gameId,
            title: newEvent.title,
            category: newEvent.category,
            startTime: Timestamp.fromMillis(newEvent.startTime),
            endTime: Timestamp.fromMillis(newEvent.endTime),
            description: newEvent.description ?? '',
            sourceUrl: '',
            source: 'manual',
            completed: false,
            completedAt: null,
            isHidden: false,
            lastScrapedAt: null,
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

  const resetDemoData = useCallback(async () => {
    const seeded = createDemoEvents();
    setEvents(seeded);
    await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(seeded));
  }, []);

  return {
    events,
    loading,
    syncMode,
    toggleCompleted,
    addQuickEvent,
    resetDemoData,
  };
}
