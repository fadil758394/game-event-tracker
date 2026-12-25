'use client';

import { useCallback, useEffect, useState } from 'react';
import {
  Timestamp,
  collection,
  deleteDoc,
  doc,
  onSnapshot,
  setDoc,
} from 'firebase/firestore';
import { OperationType, db, logFirestoreError } from '@/lib/firebase';
import {
  GameId,
  PinnedXPost,
  PinnedXPostFormValues,
  XPostTag,
} from '@/types/event';

const LOCAL_PINNED_X_KEY = 'game-event-tracker-pinned-x-v1';

const VALID_GAME_IDS = new Set<GameId>([
  'genshin',
  'hsr',
  'endfield',
  'silver_palace',
]);

const VALID_TAGS = new Set<XPostTag>([
  'redeem_code',
  'livestream',
  'announcement',
  'guide',
  'other',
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

function normalizePost(id: string, raw: Record<string, unknown>): PinnedXPost | null {
  const gameId = raw.gameId as GameId;
  const tag = (raw.tag as XPostTag) ?? 'other';
  const tweetId = typeof raw.tweetId === 'string' ? raw.tweetId.trim() : id;
  const url = typeof raw.url === 'string' ? raw.url.trim() : '';

  if (!VALID_GAME_IDS.has(gameId)) return null;
  if (!/^[0-9]{1,25}$/.test(tweetId)) return null;
  if (!url.startsWith('https://')) return null;

  const now = Date.now();
  return {
    id,
    gameId,
    tweetId,
    url,
    authorHandle:
      typeof raw.authorHandle === 'string' ? raw.authorHandle.trim() : '',
    tag: VALID_TAGS.has(tag) ? tag : 'other',
    note: typeof raw.note === 'string' ? raw.note.trim() : '',
    createdAt: toEpochMs(raw.createdAt, now),
    updatedAt: toEpochMs(raw.updatedAt, now),
  };
}

function sortPostsDesc(list: PinnedXPost[]): PinnedXPost[] {
  return [...list].sort((a, b) => b.createdAt - a.createdAt);
}

function readLocalPinnedPosts(): PinnedXPost[] {
  try {
    const raw = window.localStorage.getItem(LOCAL_PINNED_X_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    const normalized: PinnedXPost[] = [];
    for (const item of parsed) {
      if (item && typeof item === 'object') {
        const record = item as Record<string, unknown>;
        const id = typeof record.id === 'string' ? record.id : String(record.tweetId ?? '');
        const post = normalizePost(id, record);
        if (post) normalized.push(post);
      }
    }
    return sortPostsDesc(normalized);
  } catch {
    return [];
  }
}

function writeLocalPinnedPosts(posts: PinnedXPost[]): void {
  try {
    window.localStorage.setItem(LOCAL_PINNED_X_KEY, JSON.stringify(posts));
  } catch {
    // ignore localStorage quota/privacy errors
  }
}

export interface UsePinnedXPostsResult {
  posts: PinnedXPost[];
  loading: boolean;
  error: string | null;
  addPinnedPost: (values: PinnedXPostFormValues) => Promise<void>;
  deletePinnedPost: (postId: string) => Promise<void>;
}

export function usePinnedXPosts(canSyncCloud: boolean): UsePinnedXPostsResult {
  const [posts, setPosts] = useState<PinnedXPost[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!canSyncCloud || !db) {
      const timer = setTimeout(() => {
        setPosts(readLocalPinnedPosts());
        setLoading(false);
        setError(null);
      }, 0);
      return () => clearTimeout(timer);
    }

    const unsubscribe = onSnapshot(
      collection(db, 'pinned_x_posts'),
      (snapshot) => {
        const next: PinnedXPost[] = [];
        snapshot.forEach((docSnap) => {
          const normalized = normalizePost(
            docSnap.id,
            docSnap.data() as Record<string, unknown>
          );
          if (normalized) next.push(normalized);
        });
        const sorted = sortPostsDesc(next);
        setPosts(sorted);
        writeLocalPinnedPosts(sorted);
        setLoading(false);
        setError(null);
      },
      (err) => {
        logFirestoreError(err, OperationType.LIST, 'pinned_x_posts');
        setPosts(readLocalPinnedPosts());
        setLoading(false);
        setError('Gagal memuat postingan X dari Cloud Firestore (menampilkan cache lokal).');
      }
    );

    return () => unsubscribe();
  }, [canSyncCloud]);

  const addPinnedPost = useCallback(
    async (values: PinnedXPostFormValues) => {
      const cleanTweetId = values.tweetId.trim();
      const cleanUrl = values.url.trim();
      const cleanHandle = values.authorHandle.trim().replace(/^@+/, '');
      const cleanNote = values.note.trim().slice(0, 500);

      if (!/^[0-9]{1,25}$/.test(cleanTweetId)) {
        throw new Error('ID postingan X tidak valid.');
      }

      if (posts.some((p) => p.id === cleanTweetId || p.tweetId === cleanTweetId)) {
        throw new Error('Postingan X ini sudah ada di daftar Pin.');
      }

      const now = Date.now();
      const newPost: PinnedXPost = {
        id: cleanTweetId,
        gameId: values.gameId,
        tweetId: cleanTweetId,
        url: cleanUrl,
        authorHandle: cleanHandle,
        tag: values.tag,
        note: cleanNote,
        createdAt: now,
        updatedAt: now,
      };

      if (canSyncCloud && db) {
        try {
          await setDoc(doc(db, 'pinned_x_posts', cleanTweetId), {
            gameId: newPost.gameId,
            tweetId: newPost.tweetId,
            url: newPost.url,
            authorHandle: newPost.authorHandle,
            tag: newPost.tag,
            note: newPost.note,
            createdAt: Timestamp.fromMillis(now),
            updatedAt: Timestamp.fromMillis(now),
          });
          setError(null);
        } catch (err) {
          logFirestoreError(
            err,
            OperationType.CREATE,
            `pinned_x_posts/${cleanTweetId}`
          );
          throw new Error('Gagal menyimpan postingan X ke Cloud Firestore.');
        }
      } else {
        const next = sortPostsDesc([newPost, ...posts]);
        setPosts(next);
        writeLocalPinnedPosts(next);
      }
    },
    [canSyncCloud, posts]
  );

  const deletePinnedPost = useCallback(
    async (postId: string) => {
      if (canSyncCloud && db) {
        try {
          await deleteDoc(doc(db, 'pinned_x_posts', postId));
          setError(null);
        } catch (err) {
          logFirestoreError(
            err,
            OperationType.DELETE,
            `pinned_x_posts/${postId}`
          );
          setError('Gagal menghapus postingan X dari Cloud Firestore.');
        }
      } else {
        const next = posts.filter((p) => p.id !== postId);
        setPosts(next);
        writeLocalPinnedPosts(next);
      }
    },
    [canSyncCloud, posts]
  );

  return {
    posts,
    loading,
    error,
    addPinnedPost,
    deletePinnedPost,
  };
}
