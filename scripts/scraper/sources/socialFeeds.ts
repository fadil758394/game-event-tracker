import { Firestore, Timestamp } from 'firebase-admin/firestore';
import { GAME_ORDER } from '../../../src/lib/games';
import {
  FacebookPostItem,
  fetchOfficialFacebookFeed,
} from '../../../src/lib/monidFacebook';
import {
  YoutubeVideoItem,
  fetchOfficialYoutubeFeed,
} from '../../../src/lib/monidYoutube';
import { GameId } from '../../../src/types/event';

const SOCIAL_FEEDS_COLLECTION = 'social_feeds';
const CALL_DELAY_MS = 1_500;
/**
 * Jeda minimal sinkronisasi Facebook (5,5 jam agar pas dengan cron 2-jam -> jalan tiap 6 jam / 4x sehari).
 * Hemat saldo Monid Litescrape: 4 game x 4x/hari = 16 call/hari (~416 hari dari kredit gratis $1).
 */
const FB_MIN_SYNC_INTERVAL_MS = 5.5 * 60 * 60 * 1000;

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

async function readExistingFeedDoc<T>(
  db: Firestore | null,
  docId: 'youtube' | 'facebook'
): Promise<{ items: T[]; fetchedAt: number | null }> {
  if (!db) return { items: [], fetchedAt: null };
  try {
    const snap = await db.collection(SOCIAL_FEEDS_COLLECTION).doc(docId).get();
    if (!snap.exists) return { items: [], fetchedAt: null };
    const data = snap.data();
    return {
      items: Array.isArray(data?.items) ? (data.items as T[]) : [],
      fetchedAt: typeof data?.fetchedAt === 'number' ? data.fetchedAt : null,
    };
  } catch {
    return { items: [], fetchedAt: null };
  }
}

export async function syncSocialFeeds(
  db: Firestore | null,
  options?: { dryRun?: boolean; apiKey?: string; forceFacebook?: boolean }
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

  const { items: existingYt } = await readExistingFeedDoc<YoutubeVideoItem>(
    db,
    'youtube'
  );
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

  // Sinkronisasi Facebook Official Pages (ID) via Monid Litescrape /facebook/page-posts (tiap 6 jam)
  if (!apiKey) {
    console.log(
      'ℹ️  [Facebook] MONID_API_KEY tidak tersedia — lewati sinkronisasi Facebook.'
    );
    return;
  }

  const { items: existingFb, fetchedAt: lastFbFetchedAt } =
    await readExistingFeedDoc<FacebookPostItem>(db, 'facebook');

  if (
    !options?.forceFacebook &&
    existingFb.length > 0 &&
    lastFbFetchedAt !== null &&
    Date.now() - lastFbFetchedAt < FB_MIN_SYNC_INTERVAL_MS
  ) {
    const ageHours = ((Date.now() - lastFbFetchedAt) / (60 * 60 * 1000)).toFixed(1);
    console.log(
      `⏭️  [Facebook] Cache masih segar (${ageHours} jam lalu, jeda 6 jam) — lewati agar hemat saldo Monid.`
    );
    return;
  }

  console.log(
    '\n[Social Feeds] Mulai sinkronisasi Facebook ID via Monid Litescrape (/facebook/page-posts)...'
  );

  const fbIncoming: Partial<Record<GameId, FacebookPostItem[]>> = {};
  const fbErrors: Partial<Record<GameId, string>> = {};
  const fbFailed = new Set<GameId>();

  for (const gameId of GAME_ORDER) {
    const res = await fetchOfficialFacebookFeed({
      apiKey,
      games: [gameId],
      perGameLimit: 5,
    });
    if (res.sourceErrors[gameId]) {
      fbErrors[gameId] = res.sourceErrors[gameId];
      fbFailed.add(gameId);
      console.warn(`⚠️  [Facebook][${gameId}] Gagal: ${res.sourceErrors[gameId]}`);
    } else {
      fbIncoming[gameId] = res.items;
      console.log(
        `✅ [Facebook][${gameId}] Berhasil mengambil ${res.items.length} postingan terbaru.`
      );
    }
    await sleep(CALL_DELAY_MS);
  }

  const mergedFb = sortByPublishedDesc(
    mergeItemsByGame(existingFb, fbIncoming, fbFailed)
  );

  if (!dryRun && db) {
    const nowMs = Date.now();
    await db.collection(SOCIAL_FEEDS_COLLECTION).doc('facebook').set(
      {
        feedId: 'facebook',
        items: mergedFb,
        fetchedAt: nowMs,
        sourceErrors: fbErrors,
        updatedAt: Timestamp.fromMillis(nowMs),
      },
      { merge: true }
    );
    console.log(
      `   ↳ [Facebook] Tersimpan di Firestore (${SOCIAL_FEEDS_COLLECTION}/facebook): ${mergedFb.length} postingan.`
    );
  } else {
    console.log(
      `   ↳ [Facebook][DRY RUN] Total postingan siap simpan: ${mergedFb.length}.`
    );
  }
}
