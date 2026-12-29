import { Firestore, Timestamp } from 'firebase-admin/firestore';
import { GAME_ORDER } from '../../../src/lib/games';
import {
  FacebookPostItem,
  fetchOfficialFacebookFeed,
} from '../../../src/lib/monidFacebook';
import {
  InstagramPostItem,
  fetchOfficialInstagramFeed,
} from '../../../src/lib/monidInstagram';
import {
  XPostItem,
  fetchOfficialXFeed,
  isOfficialXPostForGame,
} from '../../../src/lib/monidX';
import {
  YoutubeVideoItem,
  fetchOfficialYoutubeFeed,
} from '../../../src/lib/monidYoutube';
import { GameId } from '../../../src/types/event';

const SOCIAL_FEEDS_COLLECTION = 'social_feeds';
const CALL_DELAY_MS = 1_500;
/**
 * Jeda minimal sinkronisasi X JP (3,5 jam agar pas dengan cron 2-jam -> jalan tiap 4 jam / 6x sehari).
 * Monid Litescrape /x/user-posts: 4 game x 6x/hari = 24 call/hari ($0.0036/hari).
 */
const X_MIN_SYNC_INTERVAL_MS = 3.5 * 60 * 60 * 1000;
/**
 * Jeda minimal sinkronisasi Instagram (3,5 jam -> jalan tiap 4 jam / 24 call/hari, $0 gratis di kuota 200/hari Monid).
 */
const IG_MIN_SYNC_INTERVAL_MS = 3.5 * 60 * 60 * 1000;
/**
 * Jeda minimal sinkronisasi Facebook ID (23,5 jam agar pas dengan cron 2-jam -> jalan tiap 24 jam / 1x sehari).
 * Monid Litescrape /facebook/page-posts: 4 game x 1x/hari = 4 call/hari ($0.0006/hari).
 */
const FB_MIN_SYNC_INTERVAL_MS = 23.5 * 60 * 60 * 1000;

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
  docId: 'youtube' | 'x' | 'instagram' | 'facebook'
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

async function saveSocialFeedDoc<T>(
  db: Firestore | null,
  docId: 'youtube' | 'x' | 'instagram' | 'facebook',
  label: string,
  unit: string,
  items: T[],
  errors: Partial<Record<GameId, string>>,
  failedCount: number,
  dryRun: boolean
): Promise<void> {
  const hasErrors = Object.keys(errors).length > 0;
  const allFailed = failedCount >= GAME_ORDER.length;

  if (allFailed || (items.length === 0 && hasErrors)) {
    console.warn(
      `   ↳ [${label}] Semua sumber gagal / 0 ${unit} dengan error — data lama di Firestore dipertahankan agar otomatis dicoba ulang pada run berikutnya.`
    );
    return;
  }

  if (!dryRun && db) {
    const nowMs = Date.now();
    await db.collection(SOCIAL_FEEDS_COLLECTION).doc(docId).set(
      {
        feedId: docId,
        items,
        fetchedAt: nowMs,
        sourceErrors: errors,
        updatedAt: Timestamp.fromMillis(nowMs),
      },
      { merge: true }
    );
    console.log(
      `   ↳ [${label}] Tersimpan di Firestore (${SOCIAL_FEEDS_COLLECTION}/${docId}): ${items.length} ${unit}.`
    );
  } else {
    console.log(
      `   ↳ [${label}][DRY RUN] Total ${unit} siap simpan: ${items.length}.`
    );
  }
}

export async function syncYoutubeFeed(
  db: Firestore | null,
  options?: {
    dryRun?: boolean;
    apiKey?: string;
    preferRss?: boolean;
  }
): Promise<void> {
  const apiKey = (options?.apiKey ?? process.env.MONID_API_KEY ?? '').trim();
  const dryRun = Boolean(options?.dryRun);
  const preferRss = options?.preferRss ?? false;

  if (!apiKey && !preferRss) {
    console.log(
      'ℹ️  [YouTube] MONID_API_KEY tidak tersedia — lewati sinkronisasi YouTube Monid.'
    );
    return;
  }

  console.log(
    preferRss
      ? '\n[Social Feeds] Mulai sinkronisasi YouTube Official RSS (fallback Monid $0)...'
      : '\n[Social Feeds] Mulai sinkronisasi YouTube Official via Monid API (/free/youtube/channel-videos, $0)...'
  );

  const ytIncoming: Partial<Record<GameId, YoutubeVideoItem[]>> = {};
  const ytErrors: Partial<Record<GameId, string>> = {};
  const ytFailed = new Set<GameId>();

  for (const gameId of GAME_ORDER) {
    const res = await fetchOfficialYoutubeFeed({
      apiKey,
      games: [gameId],
      perGameLimit: 5,
      preferRss,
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

  await saveSocialFeedDoc(
    db,
    'youtube',
    'YouTube',
    'video',
    mergedYt,
    ytErrors,
    ytFailed.size,
    dryRun
  );
}

export async function syncSocialFeeds(
  db: Firestore | null,
  options?: {
    dryRun?: boolean;
    apiKey?: string;
    includeYoutube?: boolean;
    forceX?: boolean;
    forceInstagram?: boolean;
    forceFacebook?: boolean;
  }
): Promise<void> {
  const apiKey = (options?.apiKey ?? process.env.MONID_API_KEY ?? '').trim();
  const dryRun = Boolean(options?.dryRun);

  // 1. YouTube Official (dijalankan oleh workflow terjadwal khusus: 08:00, 11:00, 14:00, 17:00, 19:00, 22:00 WIB)
  if (options?.includeYoutube) {
    await syncYoutubeFeed(db, { dryRun, apiKey, preferRss: false });
  }

  if (!apiKey) {
    console.log(
      'ℹ️  [X, IG & Facebook] MONID_API_KEY tidak tersedia — lewati sinkronisasi X, IG & Facebook.'
    );
    return;
  }

  // 2. X Official JP via Monid Litescrape /x/user-posts (tiap 4 jam)
  const { items: rawExistingX, fetchedAt: lastXFetchedAt } =
    await readExistingFeedDoc<XPostItem>(db, 'x');
  const existingX = rawExistingX.filter((item) => isOfficialXPostForGame(item));

  if (
    !options?.forceX &&
    existingX.length > 0 &&
    lastXFetchedAt !== null &&
    Date.now() - lastXFetchedAt < X_MIN_SYNC_INTERVAL_MS
  ) {
    const ageHours = ((Date.now() - lastXFetchedAt) / (60 * 60 * 1000)).toFixed(1);
    console.log(
      `⏭️  [X JP] Cache masih segar (${ageHours} jam lalu, jeda 4 jam) — lewati agar hemat saldo Monid.`
    );
  } else {
    console.log(
      '\n[Social Feeds] Mulai sinkronisasi X JP via Monid Litescrape (/x/user-posts)...'
    );

    const xIncoming: Partial<Record<GameId, XPostItem[]>> = {};
    const xErrors: Partial<Record<GameId, string>> = {};
    const xFailed = new Set<GameId>();

    for (const gameId of GAME_ORDER) {
      const res = await fetchOfficialXFeed({
        apiKey,
        games: [gameId],
        perGameLimit: 8,
      });
      if (res.sourceErrors[gameId]) {
        xErrors[gameId] = res.sourceErrors[gameId];
        xFailed.add(gameId);
        console.warn(`⚠️  [X JP][${gameId}] Gagal: ${res.sourceErrors[gameId]}`);
      } else {
        xIncoming[gameId] = res.items;
        console.log(
          `✅ [X JP][${gameId}] Berhasil mengambil ${res.items.length} postingan terbaru.`
        );
      }
      await sleep(CALL_DELAY_MS);
    }

    const mergedX = sortByPublishedDesc(
      mergeItemsByGame(existingX, xIncoming, xFailed)
    );

    await saveSocialFeedDoc(
      db,
      'x',
      'X JP',
      'postingan',
      mergedX,
      xErrors,
      xFailed.size,
      dryRun
    );
  }

  // 3. Instagram Official via Monid Free sft /free/instagram/posts ($0, tiap 4 jam)
  const { items: existingIg, fetchedAt: lastIgFetchedAt } =
    await readExistingFeedDoc<InstagramPostItem>(db, 'instagram');

  if (
    !options?.forceInstagram &&
    existingIg.length > 0 &&
    lastIgFetchedAt !== null &&
    Date.now() - lastIgFetchedAt < IG_MIN_SYNC_INTERVAL_MS
  ) {
    const ageHours = ((Date.now() - lastIgFetchedAt) / (60 * 60 * 1000)).toFixed(1);
    console.log(
      `⏭️  [Instagram] Cache masih segar (${ageHours} jam lalu, jeda 4 jam) — lewati agar hemat kuota gratis.`
    );
  } else {
    console.log(
      '\n[Social Feeds] Mulai sinkronisasi Instagram via Monid Gratis (/free/instagram/posts)...'
    );

    const igIncoming: Partial<Record<GameId, InstagramPostItem[]>> = {};
    const igErrors: Partial<Record<GameId, string>> = {};
    const igFailed = new Set<GameId>();

    for (const gameId of GAME_ORDER) {
      const res = await fetchOfficialInstagramFeed({
        apiKey,
        games: [gameId],
        perGameLimit: 8,
      });
      if (res.sourceErrors[gameId]) {
        igErrors[gameId] = res.sourceErrors[gameId];
        igFailed.add(gameId);
        console.warn(`⚠️  [Instagram][${gameId}] Gagal: ${res.sourceErrors[gameId]}`);
      } else {
        igIncoming[gameId] = res.items;
        console.log(
          `✅ [Instagram][${gameId}] Berhasil mengambil ${res.items.length} postingan terbaru.`
        );
      }
      await sleep(CALL_DELAY_MS);
    }

    const mergedIg = sortByPublishedDesc(
      mergeItemsByGame(existingIg, igIncoming, igFailed)
    );

    await saveSocialFeedDoc(
      db,
      'instagram',
      'Instagram',
      'postingan',
      mergedIg,
      igErrors,
      igFailed.size,
      dryRun
    );
  }

  // 4. Facebook Official Pages (ID) via Monid Litescrape /facebook/page-posts (tiap 24 jam)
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
      `⏭️  [Facebook] Cache masih segar (${ageHours} jam lalu, jeda 24 jam) — lewati agar hemat saldo Monid.`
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
      perGameLimit: 8,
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

  await saveSocialFeedDoc(
    db,
    'facebook',
    'Facebook',
    'postingan',
    mergedFb,
    fbErrors,
    fbFailed.size,
    dryRun
  );
}
