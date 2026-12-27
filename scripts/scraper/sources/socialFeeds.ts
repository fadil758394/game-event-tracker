import { Firestore, Timestamp } from 'firebase-admin/firestore';
import { GAME_ORDER } from '../../../src/lib/games';
import {
  XPostItem,
  fetchOfficialXFeed,
} from '../../../src/lib/monidX';
import {
  YoutubeVideoItem,
  fetchOfficialYoutubeFeed,
} from '../../../src/lib/monidYoutube';
import { GameId } from '../../../src/types/event';

const SOCIAL_FEEDS_COLLECTION = 'social_feeds';
const CALL_DELAY_MS = 2_000;

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function mergeItemsByGame<T extends { gameId?: GameId; id: string }>(
  existingItems: T[],
  incomingByGame: Partial<Record<GameId, T[]>>,
  failedGames: Set<GameId>
): T[] {
  const merged: T[] = [];
  const seen = new Set<string>();

  for (const gameId of GAME_ORDER) {
    const incoming = incomingByGame[gameId];
    const useIncoming =
      !failedGames.has(gameId) && Array.isArray(incoming) && incoming.length > 0;
    const source = useIncoming
      ? incoming
      : existingItems.filter((item) => item.gameId === gameId);

    for (const item of source) {
      const key = `${gameId}:${item.id}`;
      if (seen.has(key)) continue;
      seen.add(key);
      merged.push(item);
    }
  }

  return merged;
}

function sortByPublishedDesc<T extends { publishedAt: string | null }>(
  items: T[]
): T[] {
  return [...items].sort((a, b) => {
    const ta = a.publishedAt ? Date.parse(a.publishedAt) : NaN;
    const tb = b.publishedAt ? Date.parse(b.publishedAt) : NaN;
    if (Number.isFinite(ta) && Number.isFinite(tb)) return tb - ta;
    if (Number.isFinite(tb)) return 1;
    if (Number.isFinite(ta)) return -1;
    return 0;
  });
}

async function readExistingItems<T>(
  db: Firestore | null,
  docId: 'youtube' | 'x'
): Promise<T[]> {
  if (!db) return [];
  try {
    const snap = await db.collection(SOCIAL_FEEDS_COLLECTION).doc(docId).get();
    if (!snap.exists) return [];
    const data = snap.data();
    return Array.isArray(data?.items) ? (data.items as T[]) : [];
  } catch {
    return [];
  }
}

export async function syncSocialFeeds(
  db: Firestore | null,
  options?: { dryRun?: boolean; apiKey?: string }
): Promise<void> {
  const apiKey = (options?.apiKey ?? process.env.MONID_API_KEY ?? '').trim();
  const dryRun = Boolean(options?.dryRun);

  if (!apiKey) {
    console.log(
      'ℹ️  [Social Feeds] MONID_API_KEY belum diset di environment/Secrets — skip sync YouTube & X.'
    );
    return;
  }

  console.log('\n[Social Feeds] Mulai sinkronisasi sequential YouTube & X via Monid ($0 Free)...');

  // 1. YouTube Official Channels (sequential 1 game per call untuk hindari rate-limit/timeout)
  const ytIncoming: Partial<Record<GameId, YoutubeVideoItem[]>> = {};
  const ytErrors: Partial<Record<GameId, string>> = {};
  const ytFailed = new Set<GameId>();

  for (const gameId of GAME_ORDER) {
    const res = await fetchOfficialYoutubeFeed({
      apiKey,
      games: [gameId],
      perGameLimit: 5,
    });
    if (res.sourceErrors[gameId]) {
      ytErrors[gameId] = res.sourceErrors[gameId];
      ytFailed.add(gameId);
      console.warn(`⚠️  [YouTube][${gameId}] Gagal: ${res.sourceErrors[gameId]}`);
    } else {
      ytIncoming[gameId] = res.items;
      console.log(`✅ [YouTube][${gameId}] Berhasil mengambil ${res.items.length} video.`);
    }
    await sleep(CALL_DELAY_MS);
  }

  const existingYt = await readExistingItems<YoutubeVideoItem>(db, 'youtube');
  const mergedYt = sortByPublishedDesc(
    mergeItemsByGame(existingYt, ytIncoming, ytFailed)
  );

  if (!dryRun && db) {
    const nowMs = Date.now();
    await db.collection(SOCIAL_FEEDS_COLLECTION).doc('youtube').set(
      {
        feedId: 'youtube',
        items: mergedYt,
        fetchedAt: nowMs,
        sourceErrors: ytErrors,
        updatedAt: Timestamp.fromMillis(nowMs),
      },
      { merge: true }
    );
    console.log(
      `   ↳ [YouTube] Tersimpan di Firestore (${SOCIAL_FEEDS_COLLECTION}/youtube): ${mergedYt.length} video.`
    );
  } else {
    console.log(`   ↳ [YouTube][DRY RUN] Total video siap simpan: ${mergedYt.length}.`);
  }

  // 2. X Public Search per Game (sequential 1 game per call, limit <= 10)
  const xIncoming: Partial<Record<GameId, XPostItem[]>> = {};
  const xErrors: Partial<Record<GameId, string>> = {};
  const xFailed = new Set<GameId>();

  for (const gameId of GAME_ORDER) {
    const res = await fetchOfficialXFeed({
      apiKey,
      games: [gameId],
      perGameLimit: 10,
    });
    if (res.sourceErrors[gameId]) {
      xErrors[gameId] = res.sourceErrors[gameId];
      xFailed.add(gameId);
      console.warn(`⚠️  [X Feed][${gameId}] Gagal: ${res.sourceErrors[gameId]}`);
    } else {
      xIncoming[gameId] = res.items;
      console.log(`✅ [X Feed][${gameId}] Berhasil mengambil ${res.items.length} post.`);
    }
    await sleep(CALL_DELAY_MS);
  }

  const existingX = await readExistingItems<XPostItem>(db, 'x');
  const mergedX = sortByPublishedDesc(
    mergeItemsByGame(existingX, xIncoming, xFailed)
  );

  if (!dryRun && db) {
    const nowMs = Date.now();
    await db.collection(SOCIAL_FEEDS_COLLECTION).doc('x').set(
      {
        feedId: 'x',
        items: mergedX,
        fetchedAt: nowMs,
        sourceErrors: xErrors,
        updatedAt: Timestamp.fromMillis(nowMs),
      },
      { merge: true }
    );
    console.log(
      `   ↳ [X Feed] Tersimpan di Firestore (${SOCIAL_FEEDS_COLLECTION}/x): ${mergedX.length} post.`
    );
  } else {
    console.log(`   ↳ [X Feed][DRY RUN] Total post siap simpan: ${mergedX.length}.`);
  }
}
