import { NextRequest, NextResponse } from 'next/server';
import {
  EnkaGameId,
  EnkaShowcaseResponse,
  fetchEnkaShowcase,
  validateEnkaUid,
} from '@/lib/enkaShowcase';

export const dynamic = 'force-dynamic';

const MAX_CACHE_ENTRIES = 50;
const MIN_CACHE_TTL_MS = 60 * 1000;

interface CacheEntry {
  expiresAt: number;
  data: EnkaShowcaseResponse;
}

const showcaseCache = new Map<string, CacheEntry>();

function pruneCache() {
  if (showcaseCache.size <= MAX_CACHE_ENTRIES) return;
  const oldestKey = showcaseCache.keys().next().value;
  if (oldestKey) showcaseCache.delete(oldestKey);
}

export async function GET(request: NextRequest) {
  const { searchParams } = request.nextUrl;
  const rawGame = searchParams.get('game');
  const rawUid = searchParams.get('uid') ?? '';
  const force = searchParams.get('force') === '1';

  const game: EnkaGameId | null =
    rawGame === 'genshin' || rawGame === 'hsr' ? rawGame : null;

  if (!game) {
    return NextResponse.json(
      { error: 'Parameter game wajib diisi: genshin atau hsr.' },
      { status: 400 }
    );
  }

  const uid = validateEnkaUid(rawUid);
  if (!uid) {
    return NextResponse.json(
      { error: 'Format UID tidak valid. Masukkan 9–10 digit angka UID.' },
      { status: 400 }
    );
  }

  const cacheKey = `${game}:${uid}`;
  const now = Date.now();
  const cached = showcaseCache.get(cacheKey);

  if (cached && now < cached.expiresAt && !force) {
    return NextResponse.json({
      ...cached.data,
      cached: true,
    });
  }

  // Respect Enka TTL cooldown even on manual force refresh (minimum 60s)
  if (cached && force && now - cached.data.fetchedAt < MIN_CACHE_TTL_MS) {
    return NextResponse.json({
      ...cached.data,
      cached: true,
    });
  }

  try {
    const data = await fetchEnkaShowcase(game, uid);
    const ttlMs = Math.max(MIN_CACHE_TTL_MS, (data.ttl || 120) * 1000);
    showcaseCache.set(cacheKey, {
      expiresAt: Date.now() + ttlMs,
      data,
    });
    pruneCache();
    return NextResponse.json(data);
  } catch (err) {
    const message =
      err instanceof Error ? err.message : 'Gagal memuat Enka.Network showcase.';
    return NextResponse.json({ error: message }, { status: 502 });
  }
}
