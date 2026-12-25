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
  setDoc,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import { db, isFirebaseConfigured } from '@/lib/firebase';
import { createDummyEvents } from '@/lib/dummyData';
import { EventFormValues, GameEvent } from '@/types/event';

const LOCAL_STORAGE_KEY = 'game-event-tracker-events-v1';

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
  if (typeof value === 'string') {
    const parsed = Date.parse(value);
    if (!Number.isNaN(parsed)) return parsed;
  }
  return fallback;
}

export interface UseEventsResult {
  events: GameEvent[];
  loading: boolean;
  error: string | null;
  mode: 'firestore' | 'local';
  toggleComplete: (event: GameEvent) => Promise<void>;
  addEvent: (values: EventFormValues) => Promise<void>;
  updateEvent: (id: string, values: EventFormValues) => Promise<void>;
  deleteEvent: (event: GameEvent) => Promise<void>;
  seedDummyData: () => Promise<void>;
}

export function useEvents(): UseEventsResult {
  const [events, setEvents] = useState<GameEvent[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const mode: 'firestore' | 'local' = isFirebaseConfigured && db ? 'firestore' : 'local';

  // Load initial data or subscribe to Firestore
  useEffect(() => {
    if (mode === 'firestore' && db) {
      const q = query(collection(db, 'events'), orderBy('endTime', 'asc'));
      const unsubscribe = onSnapshot(
        q,
        (snapshot) => {
          const list: GameEvent[] = [];
          snapshot.forEach((docSnap) => {
            const data = docSnap.data();
            if (data.isHidden === true) return;
            list.push({
              id: docSnap.id,
              gameId: data.gameId,
              title: data.title ?? 'Tanpa Judul',
              category: data.category ?? 'event',
              startTime: toEpochMs(data.startTime),
              endTime: toEpochMs(data.endTime),
              description: data.description ?? '',
              sourceUrl: data.sourceUrl ?? '',
              imageUrl: data.imageUrl ?? '',
              source: data.source === 'scraper' ? 'scraper' : 'manual',
              completed: Boolean(data.completed),
              completedAt: data.completedAt ? toEpochMs(data.completedAt) : null,
              isHidden: Boolean(data.isHidden),
              lastScrapedAt: data.lastScrapedAt ? toEpochMs(data.lastScrapedAt) : null,
              createdAt: toEpochMs(data.createdAt),
              updatedAt: toEpochMs(data.updatedAt),
            });
          });
          setEvents(list);
          setLoading(false);
          setError(null);
        },
        (err) => {
          console.error('Firestore subscription error:', err);
          setError('Gagal terhubung ke Firestore. Periksa konfigurasi .env.local dan Security Rules.');
          setLoading(false);
        }
      );
      return () => unsubscribe();
    }

    // Local fallback mode (localStorage + dummy data)
    let cancelled = false;
    const timer = setTimeout(() => {
      if (cancelled) return;
      try {
        const raw = window.localStorage.getItem(LOCAL_STORAGE_KEY);
        if (raw) {
          const parsed = JSON.parse(raw) as GameEvent[];
          if (Array.isArray(parsed) && parsed.length > 0) {
            setEvents(parsed.filter((e) => !e.isHidden));
            setLoading(false);
            return;
          }
        }
        const initial = createDummyEvents();
        window.localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(initial));
        setEvents(initial);
      } catch {
        setEvents(createDummyEvents());
      } finally {
        setLoading(false);
      }
    }, 0);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [mode]);

  const persistLocal = useCallback((next: GameEvent[]) => {
    setEvents(next);
    try {
      window.localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // ignore storage quota errors
    }
  }, []);

  const toggleComplete = useCallback(
    async (event: GameEvent) => {
      const nextCompleted = !event.completed;
      const now = Date.now();

      if (mode === 'firestore' && db) {
        await updateDoc(doc(db, 'events', event.id), {
          completed: nextCompleted,
          completedAt: nextCompleted ? Timestamp.fromMillis(now) : null,
          updatedAt: Timestamp.fromMillis(now),
        });
        return;
      }

      persistLocal(
        events.map((item) =>
          item.id === event.id
            ? {
                ...item,
                completed: nextCompleted,
                completedAt: nextCompleted ? now : null,
                updatedAt: now,
              }
            : item
        )
      );
    },
    [events, mode, persistLocal]
  );

  const addEvent = useCallback(
    async (values: EventFormValues) => {
      const now = Date.now();
      if (mode === 'firestore' && db) {
        await addDoc(collection(db, 'events'), {
          gameId: values.gameId,
          title: values.title.trim(),
          category: values.category,
          startTime: Timestamp.fromMillis(values.startTime),
          endTime: Timestamp.fromMillis(values.endTime),
          description: values.description?.trim() ?? '',
          sourceUrl: values.sourceUrl?.trim() ?? '',
          imageUrl: values.imageUrl?.trim() ?? '',
          source: 'manual',
          completed: false,
          completedAt: null,
          isHidden: false,
          lastScrapedAt: null,
          createdAt: Timestamp.fromMillis(now),
          updatedAt: Timestamp.fromMillis(now),
        });
        return;
      }

      const newEvent: GameEvent = {
        id: `manual_${now}_${Math.random().toString(36).slice(2, 7)}`,
        gameId: values.gameId,
        title: values.title.trim(),
        category: values.category,
        startTime: values.startTime,
        endTime: values.endTime,
        description: values.description?.trim() ?? '',
        sourceUrl: values.sourceUrl?.trim() ?? '',
        imageUrl: values.imageUrl?.trim() ?? '',
        source: 'manual',
        completed: false,
        completedAt: null,
        isHidden: false,
        lastScrapedAt: null,
        createdAt: now,
        updatedAt: now,
      };
      persistLocal([...events, newEvent].sort((a, b) => a.endTime - b.endTime));
    },
    [events, mode, persistLocal]
  );

  const updateEvent = useCallback(
    async (id: string, values: EventFormValues) => {
      const now = Date.now();
      if (mode === 'firestore' && db) {
        await updateDoc(doc(db, 'events', id), {
          gameId: values.gameId,
          title: values.title.trim(),
          category: values.category,
          startTime: Timestamp.fromMillis(values.startTime),
          endTime: Timestamp.fromMillis(values.endTime),
          description: values.description?.trim() ?? '',
          sourceUrl: values.sourceUrl?.trim() ?? '',
          imageUrl: values.imageUrl?.trim() ?? '',
          updatedAt: Timestamp.fromMillis(now),
        });
        return;
      }

      persistLocal(
        events
          .map((item) =>
            item.id === id
              ? {
                  ...item,
                  gameId: values.gameId,
                  title: values.title.trim(),
                  category: values.category,
                  startTime: values.startTime,
                  endTime: values.endTime,
                  description: values.description?.trim() ?? '',
                  sourceUrl: values.sourceUrl?.trim() ?? '',
                  imageUrl: values.imageUrl?.trim() ?? '',
                  updatedAt: now,
                }
              : item
          )
          .sort((a, b) => a.endTime - b.endTime)
      );
    },
    [events, mode, persistLocal]
  );

  const deleteEvent = useCallback(
    async (event: GameEvent) => {
      const now = Date.now();
      if (mode === 'firestore' && db) {
        // Soft-delete untuk event hasil scraper agar tidak muncul lagi saat auto-scrape
        if (event.source === 'scraper') {
          await setDoc(
            doc(db, 'events', event.id),
            { isHidden: true, updatedAt: Timestamp.fromMillis(now) },
            { merge: true }
          );
        } else {
          await deleteDoc(doc(db, 'events', event.id));
        }
        return;
      }

      persistLocal(events.filter((item) => item.id !== event.id));
    },
    [events, mode, persistLocal]
  );

  const seedDummyData = useCallback(async () => {
    const dummies = createDummyEvents();
    if (mode === 'firestore' && db) {
      const batch = writeBatch(db);
      for (const ev of dummies) {
        batch.set(
          doc(db, 'events', ev.id),
          {
            gameId: ev.gameId,
            title: ev.title,
            category: ev.category,
            startTime: Timestamp.fromMillis(ev.startTime),
            endTime: Timestamp.fromMillis(ev.endTime),
            description: ev.description ?? '',
            sourceUrl: ev.sourceUrl ?? '',
            imageUrl: ev.imageUrl ?? '',
            source: ev.source,
            completed: ev.completed,
            completedAt: ev.completedAt ? Timestamp.fromMillis(ev.completedAt) : null,
            isHidden: false,
            lastScrapedAt: ev.lastScrapedAt ? Timestamp.fromMillis(ev.lastScrapedAt) : null,
            createdAt: Timestamp.fromMillis(ev.createdAt),
            updatedAt: Timestamp.fromMillis(ev.updatedAt),
          },
          { merge: true }
        );
      }
      await batch.commit();
      return;
    }

    persistLocal(dummies);
  }, [mode, persistLocal]);

  return {
    events,
    loading,
    error,
    mode,
    toggleComplete,
    addEvent,
    updateEvent,
    deleteEvent,
    seedDummyData,
  };
}
