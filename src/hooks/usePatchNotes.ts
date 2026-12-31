'use client';

import { useCallback, useEffect, useState } from 'react';
import {
  Timestamp,
  addDoc,
  collection,
  deleteDoc,
  doc,
  onSnapshot,
  updateDoc,
} from 'firebase/firestore';
import { createDummyPatchNotes } from '@/lib/dummyData';
import { OperationType, db, logFirestoreError } from '@/lib/firebase';
import {
  GameId,
  PatchNote,
  PatchNoteFormValues,
  PatchNoteSection,
  PatchNoteSource,
} from '@/types/event';

const LOCAL_PATCH_NOTES_KEY = 'game-event-tracker-patch-notes-v1';

const VALID_GAME_IDS = new Set<GameId>([
  'genshin',
  'hsr',
  'endfield',
  'silver_palace',
]);

function toEpochMs(value: unknown, fallback: number): number {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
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

function sanitizeSections(raw: unknown): PatchNoteSection[] {
  if (!Array.isArray(raw)) return [];
  const out: PatchNoteSection[] = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const rec = item as Record<string, unknown>;
    const heading =
      typeof rec.heading === 'string' ? rec.heading.trim().slice(0, 140) : '';
    const body =
      typeof rec.body === 'string' ? rec.body.trim().slice(0, 1000) : '';
    const bullets = Array.isArray(rec.bullets)
      ? rec.bullets
          .filter((b): b is string => typeof b === 'string')
          .map((b) => b.trim().slice(0, 500))
          .filter(Boolean)
          .slice(0, 20)
      : [];
    if (!heading && !body && bullets.length === 0) continue;
    out.push({
      heading: heading || 'Detail',
      ...(body ? { body } : {}),
      bullets,
    });
    if (out.length >= 25) break;
  }
  return out;
}

function sanitizeHighlights(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((h): h is string => typeof h === 'string')
    .map((h) => h.trim().slice(0, 200))
    .filter(Boolean)
    .slice(0, 10);
}

function sanitizeUrl(raw: unknown, maxLen: number): string {
  if (typeof raw !== 'string') return '';
  const trimmed = raw.trim().slice(0, maxLen);
  if (!trimmed) return '';
  return /^https?:\/\//i.test(trimmed) ? trimmed : '';
}

function normalizePatchNote(
  id: string,
  raw: Record<string, unknown>
): PatchNote | null {
  const gameId = raw.gameId as GameId;
  const title = typeof raw.title === 'string' ? raw.title.trim() : '';
  if (!VALID_GAME_IDS.has(gameId) || !title) return null;

  const now = Date.now();
  const source: PatchNoteSource =
    raw.source === 'manual' ? 'manual' : 'scraper';
  const releaseDateText =
    typeof raw.releaseDateText === 'string' && raw.releaseDateText.trim()
      ? raw.releaseDateText.trim().slice(0, 60)
      : undefined;
  const imageUrl = sanitizeUrl(raw.imageUrl, 1000) || undefined;
  const personalNote =
    typeof raw.personalNote === 'string' && raw.personalNote.trim()
      ? raw.personalNote.trim().slice(0, 1000)
      : undefined;

  return {
    id,
    gameId,
    versionLabel:
      typeof raw.versionLabel === 'string' && raw.versionLabel.trim()
        ? raw.versionLabel.trim().slice(0, 40)
        : 'Update',
    title: title.slice(0, 200),
    summary:
      typeof raw.summary === 'string' ? raw.summary.trim().slice(0, 1000) : '',
    highlights: sanitizeHighlights(raw.highlights),
    sections: sanitizeSections(raw.sections),
    releaseDateText,
    publishedAt: toEpochMs(raw.publishedAt, now),
    sourceUrl: sanitizeUrl(raw.sourceUrl, 500),
    imageUrl,
    source,
    userEdited: Boolean(raw.userEdited),
    personalNote,
    createdAt: toEpochMs(raw.createdAt, now),
    updatedAt: toEpochMs(raw.updatedAt, now),
  };
}

function sortPatchNotesDesc(list: PatchNote[]): PatchNote[] {
  return list.toSorted((a, b) => b.publishedAt - a.publishedAt);
}

function readLocalPatchNotes(): PatchNote[] {
  try {
    const raw = window.localStorage.getItem(LOCAL_PATCH_NOTES_KEY);
    if (!raw) return sortPatchNotesDesc(createDummyPatchNotes());
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return sortPatchNotesDesc(createDummyPatchNotes());
    const normalized: PatchNote[] = [];
    for (const item of parsed) {
      if (item && typeof item === 'object') {
        const rec = item as Record<string, unknown>;
        const id = typeof rec.id === 'string' ? rec.id : '';
        if (!id) continue;
        const note = normalizePatchNote(id, rec);
        if (note) normalized.push(note);
      }
    }
    return normalized.length > 0
      ? sortPatchNotesDesc(normalized)
      : sortPatchNotesDesc(createDummyPatchNotes());
  } catch {
    return sortPatchNotesDesc(createDummyPatchNotes());
  }
}

function writeLocalPatchNotes(notes: PatchNote[]): void {
  try {
    window.localStorage.setItem(LOCAL_PATCH_NOTES_KEY, JSON.stringify(notes));
  } catch {
    // ignore storage errors
  }
}

function buildFirestorePayload(
  values: PatchNoteFormValues,
  source: PatchNoteSource,
  createdAtMs: number,
  updatedAtMs: number
) {
  return {
    gameId: values.gameId,
    versionLabel: values.versionLabel.trim().slice(0, 40) || 'Update',
    title: values.title.trim().slice(0, 200),
    summary: values.summary.trim().slice(0, 1000),
    highlights: sanitizeHighlights(values.highlights),
    sections: sanitizeSections(values.sections).map((s) => ({
      heading: s.heading,
      body: s.body ?? '',
      bullets: s.bullets,
    })),
    releaseDateText: (values.releaseDateText ?? '').trim().slice(0, 60),
    publishedAt: Timestamp.fromMillis(
      Number.isFinite(values.publishedAt) && values.publishedAt > 0
        ? values.publishedAt
        : updatedAtMs
    ),
    sourceUrl: sanitizeUrl(values.sourceUrl, 500),
    imageUrl: sanitizeUrl(values.imageUrl ?? '', 1000),
    source,
    userEdited: true,
    personalNote: (values.personalNote ?? '').trim().slice(0, 1000),
    createdAt: Timestamp.fromMillis(createdAtMs),
    updatedAt: Timestamp.fromMillis(updatedAtMs),
  };
}

export interface UsePatchNotesResult {
  patchNotes: PatchNote[];
  loading: boolean;
  error: string | null;
  addPatchNote: (values: PatchNoteFormValues) => Promise<void>;
  updatePatchNote: (note: PatchNote, values: PatchNoteFormValues) => Promise<void>;
  savePersonalNote: (noteId: string, personalNote: string) => Promise<void>;
  deletePatchNote: (noteId: string) => Promise<void>;
}

export function usePatchNotes(canSyncCloud: boolean): UsePatchNotesResult {
  const [patchNotes, setPatchNotes] = useState<PatchNote[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!canSyncCloud || !db) {
      const timer = setTimeout(() => {
        setPatchNotes(readLocalPatchNotes());
        setLoading(false);
        setError(null);
      }, 0);
      return () => clearTimeout(timer);
    }

    const unsubscribe = onSnapshot(
      collection(db, 'patch_notes'),
      (snapshot) => {
        const next: PatchNote[] = [];
        snapshot.forEach((docSnap) => {
          const normalized = normalizePatchNote(
            docSnap.id,
            docSnap.data() as Record<string, unknown>
          );
          if (normalized) next.push(normalized);
        });
        const sorted = sortPatchNotesDesc(next);
        setPatchNotes(sorted);
        if (sorted.length > 0) {
          writeLocalPatchNotes(sorted);
        }
        setLoading(false);
        setError(null);
      },
      (err) => {
        logFirestoreError(err, OperationType.LIST, 'patch_notes');
        setPatchNotes(readLocalPatchNotes());
        setLoading(false);
        setError(
          'Gagal memuat rangkuman update dari Cloud Firestore (menampilkan cache lokal).'
        );
      }
    );

    return () => unsubscribe();
  }, [canSyncCloud]);

  const addPatchNote = useCallback(
    async (values: PatchNoteFormValues) => {
      const now = Date.now();
      const title = values.title.trim().slice(0, 200);
      if (!title) {
        throw new Error('Judul rangkuman update wajib diisi.');
      }

      if (canSyncCloud && db) {
        try {
          await addDoc(
            collection(db, 'patch_notes'),
            buildFirestorePayload(values, 'manual', now, now)
          );
          setError(null);
        } catch (err) {
          logFirestoreError(err, OperationType.CREATE, 'patch_notes');
          throw new Error('Gagal menyimpan rangkuman update ke Cloud Firestore.');
        }
      } else {
        const newNote: PatchNote = {
          id: `manual_${now}`,
          gameId: values.gameId,
          versionLabel: values.versionLabel.trim().slice(0, 40) || 'Update',
          title,
          summary: values.summary.trim().slice(0, 1000),
          highlights: sanitizeHighlights(values.highlights),
          sections: sanitizeSections(values.sections),
          releaseDateText: values.releaseDateText?.trim().slice(0, 60) || undefined,
          publishedAt: values.publishedAt || now,
          sourceUrl: sanitizeUrl(values.sourceUrl, 500),
          imageUrl: sanitizeUrl(values.imageUrl ?? '', 1000) || undefined,
          source: 'manual',
          userEdited: true,
          personalNote: values.personalNote?.trim().slice(0, 1000) || undefined,
          createdAt: now,
          updatedAt: now,
        };
        const next = sortPatchNotesDesc([newNote, ...patchNotes]);
        setPatchNotes(next);
        writeLocalPatchNotes(next);
      }
    },
    [canSyncCloud, patchNotes]
  );

  const updatePatchNote = useCallback(
    async (note: PatchNote, values: PatchNoteFormValues) => {
      const now = Date.now();
      const title = values.title.trim().slice(0, 200);
      if (!title) {
        throw new Error('Judul rangkuman update wajib diisi.');
      }

      if (canSyncCloud && db) {
        try {
          await updateDoc(
            doc(db, 'patch_notes', note.id),
            buildFirestorePayload(values, note.source, note.createdAt, now)
          );
          setError(null);
        } catch (err) {
          logFirestoreError(err, OperationType.UPDATE, `patch_notes/${note.id}`);
          throw new Error('Gagal memperbarui rangkuman update di Cloud Firestore.');
        }
      } else {
        const updated: PatchNote = {
          ...note,
          gameId: values.gameId,
          versionLabel: values.versionLabel.trim().slice(0, 40) || 'Update',
          title,
          summary: values.summary.trim().slice(0, 1000),
          highlights: sanitizeHighlights(values.highlights),
          sections: sanitizeSections(values.sections),
          releaseDateText: values.releaseDateText?.trim().slice(0, 60) || undefined,
          publishedAt: values.publishedAt || note.publishedAt,
          sourceUrl: sanitizeUrl(values.sourceUrl, 500),
          imageUrl: sanitizeUrl(values.imageUrl ?? '', 1000) || undefined,
          userEdited: true,
          personalNote: values.personalNote?.trim().slice(0, 1000) || undefined,
          updatedAt: now,
        };
        const next = sortPatchNotesDesc(
          patchNotes.map((item) => (item.id === note.id ? updated : item))
        );
        setPatchNotes(next);
        writeLocalPatchNotes(next);
      }
    },
    [canSyncCloud, patchNotes]
  );

  const savePersonalNote = useCallback(
    async (noteId: string, personalNote: string) => {
      const now = Date.now();
      const cleanNote = personalNote.trim().slice(0, 1000);

      if (canSyncCloud && db) {
        try {
          await updateDoc(doc(db, 'patch_notes', noteId), {
            personalNote: cleanNote,
            updatedAt: Timestamp.fromMillis(now),
          });
          setError(null);
        } catch (err) {
          logFirestoreError(err, OperationType.UPDATE, `patch_notes/${noteId}`);
          throw new Error('Gagal menyimpan catatan pribadi ke Cloud Firestore.');
        }
      } else {
        const next = patchNotes.map((item) =>
          item.id === noteId
            ? { ...item, personalNote: cleanNote || undefined, updatedAt: now }
            : item
        );
        setPatchNotes(next);
        writeLocalPatchNotes(next);
      }
    },
    [canSyncCloud, patchNotes]
  );

  const deletePatchNote = useCallback(
    async (noteId: string) => {
      if (canSyncCloud && db) {
        try {
          await deleteDoc(doc(db, 'patch_notes', noteId));
          setError(null);
        } catch (err) {
          logFirestoreError(err, OperationType.DELETE, `patch_notes/${noteId}`);
          setError('Gagal menghapus rangkuman update dari Cloud Firestore.');
        }
      } else {
        const next = patchNotes.filter((item) => item.id !== noteId);
        setPatchNotes(next);
        writeLocalPatchNotes(next);
      }
    },
    [canSyncCloud, patchNotes]
  );

  return {
    patchNotes,
    loading,
    error,
    addPatchNote,
    updatePatchNote,
    savePersonalNote,
    deletePatchNote,
  };
}
