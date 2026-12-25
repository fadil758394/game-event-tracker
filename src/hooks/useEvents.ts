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
const LOCAL_NOTES_KEY = 'game-event-tracker-notes-v1';

function readLocalNotes(): Record<string, string> {
  try {
    const raw = window.localStorage.getItem(LOCAL_NOTES_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, string>;
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function writeLocalNotes(notes: Record<string, string>): void {
  try {
    window.localStorage.setItem(LOCAL_NOTES_KEY, JSON.stringify(notes));
  } catch {
    // ignore storage errors
  }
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
  deleteEvent: (event: GameEvent) => Promise<void>;
  restoreEvent: (event: GameEvent) => Promise<void>;
  seedDummyData: () => Promise<void>;
}

export function useEvents(): UseEventsResult {
  const [allEvents, setAllEvents] = useState<GameEvent[]>([]);
  const [localNotes, setLocalNotes] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const mode: 'firestore' | 'local' =
    isFirebaseConfigured && db ? 'firestore' : 'local';

  // Load local personal notes cache on mount
  useEffect(() => {
    const timer = setTimeout(() => {
      setLocalNotes(readLocalNotes());
    }, 0);
    return () => clearTimeout(timer);
  }, []);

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
          console.error('Firestore subscription error:', err);
          setError(
            'Gagal terhubung ke Firestore. Periksa konfigurasi .env.local dan Security Rules.'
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
            setLoading(false);
            return;
          }
        }
        const initial = createDummyEvents();
        window.localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(initial));
        setAllEvents(initial);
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

  const persistNoteLocal = useCallback((eventId: string, note: string) => {
    setLocalNotes((prev) => {
      const next = { ...prev };
      if (note) {
        next[eventId] = note;
      } else {
        delete next[eventId];
      }
      writeLocalNotes(next);
      return next;
    });
  }, []);

  const mergedEvents = allEvents.map((ev) => ({
    ...ev,
    personalNote: ev.personalNote || localNotes[ev.id] || '',
  }));

  const events = mergedEvents.filter((ev) => !ev.isHidden);
  const hiddenEvents = mergedEvents.filter((ev) => Boolean(ev.isHidden));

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
        const basePayload: Record<string, unknown> = {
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
        };
        if (trimmedNote) {
          try {
            const ref = await addDoc(collection(db, 'events'), {
              ...basePayload,
              personalNote: trimmedNote,
            });
            persistNoteLocal(ref.id, trimmedNote);
            return;
          } catch {
            // Fallback bila Security Rules belum menyertakan personalNote
            const ref = await addDoc(collection(db, 'events'), basePayload);
            persistNoteLocal(ref.id, trimmedNote);
            return;
          }
        }
        await addDoc(collection(db, 'events'), basePayload);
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
    [allEvents, mode, persistLocal, persistNoteLocal]
  );

  const updateEvent = useCallback(
    async (id: string, values: EventFormValues) => {
      const now = Date.now();
      const trimmedNote =
        typeof values.personalNote === 'string'
          ? values.personalNote.trim().slice(0, 1000)
          : undefined;
      if (mode === 'firestore' && db) {
        const basePayload: Record<string, unknown> = {
          gameId: values.gameId,
          title: values.title.trim(),
          category: values.category,
          startTime: Timestamp.fromMillis(values.startTime),
          endTime: Timestamp.fromMillis(values.endTime),
          description: values.description?.trim() ?? '',
          sourceUrl: values.sourceUrl?.trim() ?? '',
          imageUrl: values.imageUrl?.trim() ?? '',
          updatedAt: Timestamp.fromMillis(now),
        };
        if (trimmedNote !== undefined) {
          persistNoteLocal(id, trimmedNote);
          try {
            await updateDoc(doc(db, 'events', id), {
              ...basePayload,
              personalNote: trimmedNote,
            });
            return;
          } catch {
            // Fallback bila Security Rules belum menyertakan personalNote
            await updateDoc(doc(db, 'events', id), basePayload);
            return;
          }
        }
        await updateDoc(doc(db, 'events', id), basePayload);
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
    [allEvents, mode, persistLocal, persistNoteLocal]
  );

  const savePersonalNote = useCallback(
    async (event: GameEvent, note: string) => {
      const trimmed = note.trim().slice(0, 1000);
      const now = Date.now();
      persistNoteLocal(event.id, trimmed);

      if (mode === 'firestore' && db) {
        try {
          await updateDoc(doc(db, 'events', event.id), {
            personalNote: trimmed,
            updatedAt: Timestamp.fromMillis(now),
          });
        } catch {
          // Tetap tersimpan di localStorage jika Security Rules belum di-deploy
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
    [allEvents, mode, persistLocal, persistNoteLocal]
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
        await updateDoc(doc(db, 'events', event.id), {
          isHidden: false,
          updatedAt: Timestamp.fromMillis(now),
        });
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
            completedAt: ev.completedAt
              ? Timestamp.fromMillis(ev.completedAt)
              : null,
            isHidden: false,
            lastScrapedAt: ev.lastScrapedAt
              ? Timestamp.fromMillis(ev.lastScrapedAt)
              : null,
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
    hiddenEvents,
    loading,
    error,
    mode,
    toggleComplete,
    addEvent,
    updateEvent,
    savePersonalNote,
    deleteEvent,
    restoreEvent,
    seedDummyData,
  };
}
