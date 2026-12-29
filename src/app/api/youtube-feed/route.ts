import { NextRequest, NextResponse } from 'next/server';
import { Timestamp } from 'firebase-admin/firestore';
import { getServerAdminFirestore } from '@/lib/firebaseAdminServer';
import { GAME_ORDER } from '@/lib/games';
import {
  YoutubeFeedResponse,
  YoutubeVideoItem,
  fetchOfficialYoutubeFeed,
} from '@/lib/monidYoutube';
import { GameId } from '@/types/event';

export const maxDuration = 60;

/** Cache 30 menit agar hemat kuota gratis Monid (50 call/jam, 200/hari) */
const FEED_CACHE_TTL_MS = 30 * 60 * 1000;
const FORCE_COOLDOWN_MS = 2 * 60 * 1000;

let cachedFeed: YoutubeFeedResponse | null = null;

function sortYoutubeVideosDesc(items: YoutubeVideoItem[]): YoutubeVideoItem[] {
  return [...items].sort((a, b) => {
    const ta = a.publishedAt ? Date.parse(a.publishedAt) : NaN;
    const tb = b.publishedAt ? Date.parse(b.publishedAt) : NaN;
    if (Number.isFinite(ta) && Number.isFinite(tb)) return tb - ta;
    if (Number.isFinite(tb)) return 1;
    if (Number.isFinite(ta)) return -1;
    return 0;
  });
}

function mergeByGame(
  existingItems: YoutubeVideoItem[],
  incomingItems: YoutubeVideoItem[],
  sourceErrors: Partial<Record<GameId, string>>
): YoutubeVideoItem[] {
  const merged: YoutubeVideoItem[] = [];
  const seen = new Set<string>();

  for (const gameId of GAME_ORDER) {
    const incomingForGame = incomingItems.filter((i) => i.gameId === gameId);
    const useIncoming = !sourceErrors[gameId] && incomingForGame.length > 0;
    const source = useIncoming
      ? incomingForGame
      : existingItems.filter((i) => i.gameId === gameId);

    for (const item of source) {
      const key = `${gameId}:${item.id}`;
      if (seen.has(key)) continue;
      seen.add(key);
      merged.push(item);
    }
  }

  return sortYoutubeVideosDesc(merged);
}

async function persistFeedToFirestore(
  fresh: YoutubeFeedResponse
): Promise<{ saved: boolean; mergedItems: YoutubeVideoItem[] }> {
  const db = getServerAdminFirestore();
  if (!db) {
    return { saved: false, mergedItems: fresh.items };
  }

  try {
    const docRef = db.collection('social_feeds').doc('youtube');
    const snap = await docRef.get();
    const existingItems =
      snap.exists && Array.isArray(snap.data()?.items)
        ? (snap.data()?.items as YoutubeVideoItem[])
        : [];

    const mergedItems = mergeByGame(
      existingItems,
      fresh.items,
      fresh.sourceErrors
    );

    await docRef.set(
      {
        feedId: 'youtube',
        items: mergedItems,
        fetchedAt: fresh.fetchedAt,
        sourceErrors: fresh.sourceErrors,
        updatedAt: Timestamp.fromMillis(fresh.fetchedAt),
      },
      { merge: true }
    );

    return { saved: true, mergedItems };
  } catch (err) {
    console.warn(
      '[youtube-feed] Gagal menyimpan cache ke Firestore:',
      err instanceof Error ? err.message : err
    );
    return { saved: false, mergedItems: fresh.items };
  }
}

export async function GET(req: NextRequest) {
  const nowMs = Date.now();
  const force = req.nextUrl.searchParams.get('force') === '1';

  if (cachedFeed && cachedFeed.configured) {
    const age = nowMs - cachedFeed.fetchedAt;
    if ((!force && age < FEED_CACHE_TTL_MS) || (force && age < FORCE_COOLDOWN_MS)) {
      return NextResponse.json(
        { ...cachedFeed, cached: true },
        {
          headers: {
            'Cache-Control': 'public, max-age=120, stale-while-revalidate=600',
          },
        }
      );
    }
  }

  const fresh = await fetchOfficialYoutubeFeed({
    perGameLimit: 5,
    preferRss: false,
  });

  let savedToFirestore = false;
  let finalItems = fresh.items;

  if (fresh.configured && fresh.items.length > 0) {
    const persisted = await persistFeedToFirestore(fresh);
    savedToFirestore = persisted.saved;
    finalItems = persisted.mergedItems;
    cachedFeed = {
      ...fresh,
      items: finalItems,
    };
  }

  return NextResponse.json(
    {
      ...fresh,
      items: finalItems,
      savedToFirestore,
    },
    {
      headers: {
        'Cache-Control': fresh.configured
          ? 'public, max-age=120, stale-while-revalidate=600'
          : 'no-store',
      },
    }
  );
}
