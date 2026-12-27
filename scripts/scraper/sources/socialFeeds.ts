import { Firestore, Timestamp } from 'firebase-admin/firestore';
import { GAME_ORDER } from '../../../src/lib/games';
import {
  YoutubeVideoItem,
  fetchOfficialYoutubeFeed,
} from '../../../src/lib/monidYoutube';
import { GameId } from '../../../src/types/event';

const SOCIAL_FEEDS_COLLECTION = 'social_feeds';
const CALL_DELAY_MS = 1_500;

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
  docId: 'youtube'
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

  console.log(
    '\n[Social Feeds] Mulai sinkronisasi YouTube Official RSS (fallback Monid $0)...'
  );

  const ytIncoming: Partial<Record<GameId, YoutubeVideoItem[]>> = {};
  const ytErrors: Partial<Record<GameId, string>> = {};
  const ytFailed = new Set<GameId>();

  for (const gameId of GAME_ORDER) {
    const res = await fetchOfficialYoutubeFeed({
      apiKey,
      games: [gameId],
      perGameLimit: 5,
      preferRss: true,
    });
    if (res.sourceErrors[gameId]) {
      ytErrors[gameId] = res.sourceErrors[gameId];
      ytFailed.add(gameId);
      console.warn(`⚠️  [YouTube][${gameId}] Gagal: ${res.sourceErrors[gameId]}`);
    } else {
      ytIncoming[gameId] = res.items;
      console.log(`✅ [YouTube][${gameId}] Berhasil mengambil ${res.items.length} video terbaru.`);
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
}
