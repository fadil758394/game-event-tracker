import { NextRequest, NextResponse } from 'next/server';
import { GAME_ORDER } from '@/lib/games';
import { XFeedResponse, fetchOfficialXFeed } from '@/lib/monidX';
import { GameId } from '@/types/event';

export const maxDuration = 60;

/** Cache 30 menit per game agar hemat kuota gratis Monid (50 call/jam, 200/hari) */
const FEED_CACHE_TTL_MS = 30 * 60 * 1000;
const FORCE_COOLDOWN_MS = 2 * 60 * 1000;

const cachedByKey = new Map<string, XFeedResponse>();

function parseGameParam(raw: string | null): GameId | null {
  if (!raw) return null;
  return GAME_ORDER.includes(raw as GameId) ? (raw as GameId) : null;
}

export async function GET(req: NextRequest) {
  const nowMs = Date.now();
  const force = req.nextUrl.searchParams.get('force') === '1';
  const gameParam = parseGameParam(req.nextUrl.searchParams.get('game'));
  // Default ke 1 game agar tidak menembak 4 request X paralel sekaligus yang rawan timeout
  const targetGame: GameId = gameParam ?? 'genshin';
  const cacheKey = targetGame;

  const existing = cachedByKey.get(cacheKey);
  if (existing && existing.configured) {
    const age = nowMs - existing.fetchedAt;
    if ((!force && age < FEED_CACHE_TTL_MS) || (force && age < FORCE_COOLDOWN_MS)) {
      return NextResponse.json(
        { ...existing, cached: true },
        {
          headers: {
            'Cache-Control': 'public, max-age=120, stale-while-revalidate=600',
          },
        }
      );
    }
  }

  const fresh = await fetchOfficialXFeed({
    games: [targetGame],
    perGameLimit: 10,
  });

  if (fresh.configured && fresh.items.length > 0) {
    cachedByKey.set(cacheKey, fresh);
  }

  return NextResponse.json(fresh, {
    headers: {
      'Cache-Control': fresh.configured
        ? 'public, max-age=120, stale-while-revalidate=600'
        : 'no-store',
    },
  });
}
