import { NextRequest, NextResponse } from 'next/server';
import {
  FacebookFeedResponse,
  fetchOfficialFacebookFeed,
} from '@/lib/monidFacebook';

export const maxDuration = 60;

/** Cache 60 menit agar hemat saldo Monid ($0.00015/call) */
const FEED_CACHE_TTL_MS = 60 * 60 * 1000;
const FORCE_COOLDOWN_MS = 5 * 60 * 1000;

let cachedFeed: FacebookFeedResponse | null = null;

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
            'Cache-Control': 'public, max-age=180, stale-while-revalidate=900',
          },
        }
      );
    }
  }

  const fresh = await fetchOfficialFacebookFeed({ perGameLimit: 5 });

  if (fresh.configured && fresh.items.length > 0) {
    cachedFeed = fresh;
  }

  return NextResponse.json(fresh, {
    headers: {
      'Cache-Control': fresh.configured
        ? 'public, max-age=180, stale-while-revalidate=900'
        : 'no-store',
    },
  });
}
