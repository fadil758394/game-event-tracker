import { NextRequest, NextResponse } from 'next/server';
import {
  YoutubeGuideResponse,
  fetchCharacterGuideVideos,
} from '@/lib/monidYoutube';
import { GameId } from '@/types/event';

const VALID_GAMES = new Set<GameId>([
  'genshin',
  'hsr',
  'endfield',
  'silver_palace',
]);

/** Cache 6 jam per karakter agar tidak memboroskan kuota gratis Monid */
const GUIDE_CACHE_TTL_MS = 6 * 60 * 60 * 1000;
const MAX_CACHE_ENTRIES = 100;

const guideCache = new Map<string, YoutubeGuideResponse>();

export async function GET(req: NextRequest) {
  const rawGame = (req.nextUrl.searchParams.get('game') || '').trim() as GameId;
  const character = (req.nextUrl.searchParams.get('character') || '').trim();

  if (!VALID_GAMES.has(rawGame) || !character || character.length > 80) {
    return NextResponse.json(
      { error: 'Parameter game dan character wajib valid.' },
      { status: 400 }
    );
  }

  const cacheKey = `${rawGame}:${character.toLowerCase()}`;
  const nowMs = Date.now();
  const cached = guideCache.get(cacheKey);

  if (cached && cached.configured && nowMs - cached.fetchedAt < GUIDE_CACHE_TTL_MS) {
    return NextResponse.json(
      { ...cached, cached: true },
      {
        headers: {
          'Cache-Control': 'public, max-age=300, stale-while-revalidate=3600',
        },
      }
    );
  }

  const fresh = await fetchCharacterGuideVideos(rawGame, character, { limit: 4 });

  if (fresh.configured && !fresh.error) {
    if (guideCache.size >= MAX_CACHE_ENTRIES) {
      const oldestKey = guideCache.keys().next().value;
      if (oldestKey) guideCache.delete(oldestKey);
    }
    guideCache.set(cacheKey, fresh);
  }

  return NextResponse.json(fresh, {
    headers: {
      'Cache-Control': fresh.configured
        ? 'public, max-age=300, stale-while-revalidate=3600'
        : 'no-store',
    },
  });
}
