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
  writeBatch,
} from 'firebase/firestore';
import { OperationType, db, logFirestoreError } from '@/lib/firebase';
import { createDummyEvents } from '@/lib/dummyData';
import { EventFormValues, EventSubtask, GameEvent } from '@/types/event';

const LOCAL_STORAGE_KEY = 'game-event-tracker-events-v1';

function parseSubtasks(raw: unknown): EventSubtask[] {
  if (!Array.isArray(raw)) return [];
  const result: EventSubtask[] = [];
  for (const item of raw) {
    if (
      item &&
      typeof item === 'object' &&
      typeof (item as EventSubtask).id === 'string' &&
      typeof (item as EventSubtask).label === 'string'
    ) {
      result.push({
        id: (item as EventSubtask).id.slice(0, 64),
        label: (item as EventSubtask).label.slice(0, 120),
        done: Boolean((item as EventSubtask).done),
      });
    }
    if (result.length >= 20) break;
  }
  return result;
}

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
  hiddenEvents: GameEvent[];
  loading: boolean;
  error: string | null;
  mode: 'firestore' | 'local';
  toggleComplete: (event: GameEvent) => Promise<void>;
  addEvent: (values: EventFormValues) => Promise<void>;
  updateEvent: (id: string, values: EventFormValues) => Promise<void>;
  savePersonalNote: (event: GameEvent, note: string) => Promise<void>;
  saveSubtasks: (event: GameEvent, subtasks: EventSubtask[]) => Promise<void>;
  deleteEvent: (event: GameEvent) => Promise<void>;
  restoreEvent: (event: GameEvent) => Promise<void>;
  seedDummyData: () => Promise<void>;
  replaceAllLocal: (items: GameEvent[]) => void;
}

export function useEvents(canSyncCloud: boolean): UseEventsResult {
  const [allEvents, setAllEvents] = useState<GameEvent[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const mode: 'firestore' | 'local' = canSyncCloud && db ? 'firestore' : 'local';

  // Load initial data or subscribe to Firestore (gated on verified owner auth)
  useEffect(() => {
    if (mode === 'firestore' && db) {
      const q = query(collection(db, 'events'), orderBy('endTime', 'asc'));
      const unsubscribe = onSnapshot(
        q,
        (snapshot) => {
          const list: GameEvent[] = [];
          snapshot.forEach((docSnap) => {
            const data = docSnap.data();
            list.push({
              id: docSnap.id,
              gameId: data.gameId,
              title: data.title ?? 'Tanpa Judul',
              category: data.category ?? 'event',
              startTime: toEpochMs(data.startTime),
              endTime: toEpochMs(data.endTime),
              description: data.description ?? '',
              personalNote:
                typeof data.personalNote === 'string' ? data.personalNote : '',
              subtasks: parseSubtasks(data.subtasks),
              sourceUrl: data.sourceUrl ?? '',
              imageUrl: data.imageUrl ?? '',
              source: data.source === 'scraper' ? 'scraper' : 'manual',
              completed: Boolean(data.completed),
              completedAt: data.completedAt ? toEpochMs(data.completedAt) : null,
              isHidden: Boolean(data.isHidden),
              lastScrapedAt: data.lastScrapedAt
                ? toEpochMs(data.lastScrapedAt)
                : null,
              createdAt: toEpochMs(data.createdAt),
              updatedAt: toEpochMs(data.updatedAt),
            });
          });
          setAllEvents(list);
          setLoading(false);
          setError(null);
        },
        (err) => {
          logFirestoreError(err, OperationType.LIST, 'events');
          setError(
            'Gagal terhubung ke Firestore. Pastikan akun Google owner sudah login dan Security Rules aktif.'
          );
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
            setAllEvents(parsed);
            setError(null);
            setLoading(false);
            return;
          }
        }
        const initial = createDummyEvents();
        window.localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(initial));
        setAllEvents(initial);
        setError(null);
      } catch {
        setAllEvents(createDummyEvents());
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
    setAllEvents(next);
    try {
      window.localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // ignore storage quota errors
    }
  }, []);

  const events = allEvents.filter((ev) => !ev.isHidden);
  const hiddenEvents = allEvents.filter((ev) => Boolean(ev.isHidden));

  const toggleComplete = useCallback(
    async (event: GameEvent) => {
      const nextCompleted = !event.completed;
      const now = Date.now();

      if (mode === 'firestore' && db) {
        try {
          await updateDoc(doc(db, 'events', event.id), {
            completed: nextCompleted,
            completedAt: nextCompleted ? Timestamp.fromMillis(now) : null,
            updatedAt: Timestamp.fromMillis(now),
          });
        } catch (err) {
          logFirestoreError(err, OperationType.UPDATE, `events/${event.id}`);
          setError('Gagal memperbarui status selesai di Firestore.');
        }
        return;
      }

      persistLocal(
        allEvents.map((item) =>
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
    [allEvents, mode, persistLocal]
  );

  const addEvent = useCallback(
    async (values: EventFormValues) => {
      const now = Date.now();
      const trimmedNote = values.personalNote?.trim().slice(0, 1000) ?? '';

      if (mode === 'firestore' && db) {
        const payload: Record<string, unknown> = {
          gameId: values.gameId,
          title: values.title.trim().slice(0, 200),
          category: values.category,
          startTime: Timestamp.fromMillis(values.startTime),
          endTime: Timestamp.fromMillis(values.endTime),
          description: (values.description?.trim() ?? '').slice(0, 2000),
          sourceUrl: (values.sourceUrl?.trim() ?? '').slice(0, 500),
          imageUrl: (values.imageUrl?.trim() ?? '').slice(0, 1000),
          source: 'manual',
          completed: false,
          completedAt: null,
          isHidden: false,
          lastScrapedAt: null,
          createdAt: Timestamp.fromMillis(now),
          updatedAt: Timestamp.fromMillis(now),
        };
        if (trimmedNote) {
          payload.personalNote = trimmedNote;
        }
        try {
          await addDoc(collection(db, 'events'), payload);
        } catch (err) {
          logFirestoreError(err, OperationType.CREATE, 'events');
          throw err;
        }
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
        personalNote: trimmedNote,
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
      persistLocal(
        [...allEvents, newEvent].sort((a, b) => a.endTime - b.endTime)
      );
    },
    [allEvents, mode, persistLocal]
  );

  const updateEvent = useCallback(
    async (id: string, values: EventFormValues) => {
      const now = Date.now();
      const trimmedNote =
        typeof values.personalNote === 'string'
          ? values.personalNote.trim().slice(0, 1000)
          : undefined;

      if (mode === 'firestore' && db) {
        const payload: Record<string, unknown> = {
          gameId: values.gameId,
          title: values.title.trim().slice(0, 200),
          category: values.category,
          startTime: Timestamp.fromMillis(values.startTime),
          endTime: Timestamp.fromMillis(values.endTime),
          description: (values.description?.trim() ?? '').slice(0, 2000),
          sourceUrl: (values.sourceUrl?.trim() ?? '').slice(0, 500),
          imageUrl: (values.imageUrl?.trim() ?? '').slice(0, 1000),
          updatedAt: Timestamp.fromMillis(now),
        };
        if (trimmedNote !== undefined) {
          payload.personalNote = trimmedNote;
        }
        try {
          await updateDoc(doc(db, 'events', id), payload);
        } catch (err) {
          logFirestoreError(err, OperationType.UPDATE, `events/${id}`);
          throw err;
        }
        return;
      }

      persistLocal(
        allEvents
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
                  personalNote:
                    trimmedNote !== undefined
                      ? trimmedNote
                      : item.personalNote ?? '',
                  sourceUrl: values.sourceUrl?.trim() ?? '',
                  imageUrl: values.imageUrl?.trim() ?? '',
                  updatedAt: now,
                }
              : item
          )
          .sort((a, b) => a.endTime - b.endTime)
      );
    },
    [allEvents, mode, persistLocal]
  );

  const savePersonalNote = useCallback(
    async (event: GameEvent, note: string) => {
      const trimmed = note.trim().slice(0, 1000);
      const now = Date.now();

      if (mode === 'firestore' && db) {
        try {
          await updateDoc(doc(db, 'events', event.id), {
            personalNote: trimmed,
            updatedAt: Timestamp.fromMillis(now),
          });
        } catch (err) {
          logFirestoreError(err, OperationType.UPDATE, `events/${event.id}`);
          setError('Gagal menyimpan catatan pribadi ke Firestore.');
        }
        return;
      }

      persistLocal(
        allEvents.map((item) =>
          item.id === event.id
            ? { ...item, personalNote: trimmed, updatedAt: now }
            : item
        )
      );
    },
    [allEvents, mode, persistLocal]
  );

  const saveSubtasks = useCallback(
    async (event: GameEvent, subtasks: EventSubtask[]) => {
      const sanitized = subtasks
        .slice(0, 20)
        .map((st) => ({
          id: st.id.slice(0, 64),
          label: st.label.trim().slice(0, 120),
          done: Boolean(st.done),
        }))
        .filter((st) => st.label.length > 0);
      const now = Date.now();

      if (mode === 'firestore' && db) {
        try {
          await updateDoc(doc(db, 'events', event.id), {
            subtasks: sanitized,
            updatedAt: Timestamp.fromMillis(now),
          });
        } catch (err) {
          logFirestoreError(err, OperationType.UPDATE, `events/${event.id}`);
          setError('Gagal menyimpan sub-checklist ke Firestore.');
        }
        return;
      }

      persistLocal(
        allEvents.map((item) =>
          item.id === event.id
            ? { ...item, subtasks: sanitized, updatedAt: now }
            : item
        )
      );
    },
    [allEvents, mode, persistLocal]
  );

  const deleteEvent = useCallback(
    async (event: GameEvent) => {
      const now = Date.now();
      if (mode === 'firestore' && db) {
        try {
          // Soft-delete untuk event hasil scraper agar tidak muncul lagi saat auto-scrape
          if (event.source === 'scraper') {
            await updateDoc(doc(db, 'events', event.id), {
              isHidden: true,
              updatedAt: Timestamp.fromMillis(now),
            });
          } else {
            await deleteDoc(doc(db, 'events', event.id));
          }
        } catch (err) {
          logFirestoreError(err, OperationType.DELETE, `events/${event.id}`);
          setError('Gagal menghapus/menyembunyikan event di Firestore.');
        }
        return;
      }

      if (event.source === 'scraper') {
        persistLocal(
          allEvents.map((item) =>
            item.id === event.id
              ? { ...item, isHidden: true, updatedAt: now }
              : item
          )
        );
      } else {
        persistLocal(allEvents.filter((item) => item.id !== event.id));
      }
    },
    [allEvents, mode, persistLocal]
  );

  const restoreEvent = useCallback(
    async (event: GameEvent) => {
      const now = Date.now();
      if (mode === 'firestore' && db) {
        try {
          await updateDoc(doc(db, 'events', event.id), {
            isHidden: false,
            updatedAt: Timestamp.fromMillis(now),
          });
        } catch (err) {
          logFirestoreError(err, OperationType.UPDATE, `events/${event.id}`);
          setError('Gagal memulihkan event di Firestore.');
        }
        return;
      }

      persistLocal(
        allEvents.map((item) =>
          item.id === event.id
            ? { ...item, isHidden: false, updatedAt: now }
            : item
        )
      );
    },
    [allEvents, mode, persistLocal]
  );

  const seedDummyData = useCallback(async () => {
    const dummies = createDummyEvents();
    if (mode === 'firestore' && db) {
      try {
        const batch = writeBatch(db);
        const now = Date.now();
        const existingById = new Map(allEvents.map((item) => [item.id, item]));
        for (const ev of dummies) {
          // Selalu pakai source: 'manual' & lastScrapedAt: null agar mematuhi Security Rules anti-spoofing
          const manualId = `demo_${ev.id}`;
          const existing = existingById.get(manualId);
          const preservedCreatedAt = existing?.createdAt ?? now;
          batch.set(doc(db, 'events', manualId), {
            gameId: ev.gameId,
            title: ev.title,
            category: ev.category,
            startTime: Timestamp.fromMillis(ev.startTime),
            endTime: Timestamp.fromMillis(ev.endTime),
            description: ev.description ?? '',
            sourceUrl: ev.sourceUrl ?? '',
            imageUrl: ev.imageUrl ?? '',
            source: 'manual',
            completed: ev.completed,
            completedAt: ev.completedAt
              ? Timestamp.fromMillis(ev.completedAt)
              : null,
            isHidden: false,
            lastScrapedAt: null,
            createdAt: Timestamp.fromMillis(preservedCreatedAt),
            updatedAt: Timestamp.fromMillis(now),
          });
        }
        await batch.commit();
      } catch (err) {
        logFirestoreError(err, OperationType.WRITE, 'events');
        setError('Gagal memuat data dummy ke Firestore.');
      }
      return;
    }

    persistLocal(dummies);
  }, [allEvents, mode, persistLocal]);

  return {
    events,
    hiddenEvents,
    loading,
    error,
    mode,
    toggleComplete,
    addEvent,
    updateEvent,
    savePersonalNote,
    saveSubtasks,
    deleteEvent,
    restoreEvent,
    seedDummyData,
    replaceAllLocal: persistLocal,
  };
}
