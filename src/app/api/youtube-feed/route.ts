import { NextRequest, NextResponse } from 'next/server';
import {
  YoutubeFeedResponse,
  fetchOfficialYoutubeFeed,
} from '@/lib/monidYoutube';

export const maxDuration = 60;

/** Cache 30 menit agar hemat kuota gratis Monid (50 call/jam, 200/hari) */
const FEED_CACHE_TTL_MS = 30 * 60 * 1000;
const FORCE_COOLDOWN_MS = 2 * 60 * 1000;

let cachedFeed: YoutubeFeedResponse | null = null;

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

  if (fresh.configured && fresh.items.length > 0) {
    cachedFeed = fresh;
  }

  return NextResponse.json(fresh, {
    headers: {
      'Cache-Control': fresh.configured
        ? 'public, max-age=120, stale-while-revalidate=600'
        : 'no-store',
    },
  });
}
