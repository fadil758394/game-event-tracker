import { NextRequest, NextResponse } from 'next/server';
import { Timestamp } from 'firebase-admin/firestore';
import { getServerAdminFirestore } from '@/lib/firebaseAdminServer';
import { GAME_ORDER } from '@/lib/games';
import {
  XFeedResponse,
  XPostItem,
  fetchOfficialXFeed,
  isOfficialXPostForGame,
  sortXPostsDesc,
} from '@/lib/monidX';
import { verifyOwnerRequest } from '@/lib/sync/ownerAuth';
import { GameId } from '@/types/event';

export const maxDuration = 60;

/** Cache 60 menit agar hemat saldo Monid ($0.00013/call) */
const FEED_CACHE_TTL_MS = 60 * 60 * 1000;
const FORCE_COOLDOWN_MS = 2 * 60 * 1000;

let cachedFeed: XFeedResponse | null = null;

function mergeByGame(
  existingItems: XPostItem[],
  incomingItems: XPostItem[],
  sourceErrors: Partial<Record<GameId, string>>
): XPostItem[] {
  const merged: XPostItem[] = [];
  const seen = new Set<string>();

  for (const gameId of GAME_ORDER) {
    const incomingForGame = incomingItems.filter((i) => i.gameId === gameId);
    const useIncoming = !sourceErrors[gameId] && incomingForGame.length > 0;
    const source = useIncoming
      ? incomingForGame
      : existingItems.filter(
          (i) => i.gameId === gameId && isOfficialXPostForGame(i, gameId)
        );

    for (const item of source) {
      const key = `${gameId}:${item.id}`;
      if (seen.has(key)) continue;
      seen.add(key);
      merged.push(item);
    }
  }

  return sortXPostsDesc(merged);
}

async function persistFeedToFirestore(
  fresh: XFeedResponse
): Promise<{ saved: boolean; mergedItems: XPostItem[] }> {
  const db = getServerAdminFirestore();
  if (!db) {
    return { saved: false, mergedItems: fresh.items };
  }

  try {
    const docRef = db.collection('social_feeds').doc('x');
    const snap = await docRef.get();
    const existingItems =
      snap.exists && Array.isArray(snap.data()?.items)
        ? (snap.data()?.items as XPostItem[])
        : [];

    const mergedItems = mergeByGame(
      existingItems,
      fresh.items,
      fresh.sourceErrors
    );

    await docRef.set(
      {
        feedId: 'x',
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
      '[x-feed] Gagal menyimpan cache ke Firestore:',
      err instanceof Error ? err.message : err
    );
    return { saved: false, mergedItems: fresh.items };
  }
}

export async function GET(req: NextRequest) {
  const nowMs = Date.now();
  const force = req.nextUrl.searchParams.get('force') === '1';

  if (force) {
    const authResult = await verifyOwnerRequest(req);
    if (!authResult.ok) {
      return NextResponse.json(
        { error: authResult.error || 'Hanya owner yang dapat memaksa refresh feed.' },
        { status: authResult.status }
      );
    }
  }

  if (cachedFeed && cachedFeed.configured) {
    const age = nowMs - cachedFeed.fetchedAt;
    if ((!force && age < FEED_CACHE_TTL_MS) || (force && age < FORCE_COOLDOWN_MS)) {
      return NextResponse.json(
        { ...cachedFeed, cached: true },
        {
          headers: {
            'Cache-Control': 'public, max-age=180, stale-while-revalidate=900',
          },
        }
      );
    }
  }

  if (!force) {
    const db = getServerAdminFirestore();
    if (db) {
      try {
        const snap = await db.collection('social_feeds').doc('x').get();
        const data = snap.data();
        const fetchedAt = typeof data?.fetchedAt === 'number' ? data.fetchedAt : 0;
        const items = Array.isArray(data?.items) ? (data.items as XPostItem[]) : [];
        if (items.length > 0 && nowMs - fetchedAt < FEED_CACHE_TTL_MS) {
          const fromDb: XFeedResponse = {
            configured: true,
            items,
            fetchedAt,
            sourceErrors: (data?.sourceErrors as Partial<Record<GameId, string>>) ?? {},
            cached: true,
          };
          cachedFeed = fromDb;
          return NextResponse.json(fromDb, {
            headers: {
              'Cache-Control': 'public, max-age=180, stale-while-revalidate=900',
            },
          });
        }
      } catch {
        // lanjut fallback fetch jika pembacaan cache Firestore gagal
      }
    }
  }

  const fresh = await fetchOfficialXFeed({ perGameLimit: 8 });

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
          ? 'public, max-age=180, stale-while-revalidate=900'
          : 'no-store',
      },
    }
  );
}
