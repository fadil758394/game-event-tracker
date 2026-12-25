import { NextRequest, NextResponse } from 'next/server';
import { fetchHoYoLabStatuses } from '@/lib/sync/hoyolab';
import { verifyOwnerRequest } from '@/lib/sync/ownerAuth';
import { fetchEndfieldStatus } from '@/lib/sync/skport';
import { DailySyncResponse, GameDailyAccountStatus, GameId } from '@/types/event';

/** Cache & cooldown minimal 5 menit agar aman dari CAPTCHA HoYoLAB & rate limit */
const CACHE_TTL_MS = 5 * 60 * 1000;

interface CachedSyncEntry {
  syncedAt: number;
  games: Record<GameId, GameDailyAccountStatus>;
}

let cachedEntry: CachedSyncEntry | null = null;

export async function GET(req: NextRequest) {
  const authResult = await verifyOwnerRequest(req);
  if (!authResult.ok) {
    return NextResponse.json(
      { error: authResult.error || 'Unauthorized' },
      { status: authResult.status }
    );
  }

  const nowMs = Date.now();
  const force = req.nextUrl.searchParams.get('force') === '1';

  // Gunakan cache jika belum melewati 5 menit (meski force=1 tetap dibatasi cooldown agar aman dari CAPTCHA)
  if (cachedEntry && nowMs - cachedEntry.syncedAt < CACHE_TTL_MS) {
    const payload: DailySyncResponse = {
      syncedAt: cachedEntry.syncedAt,
      cached: true,
      nextAllowedSyncAt: cachedEntry.syncedAt + CACHE_TTL_MS,
      games: cachedEntry.games,
    };
    return NextResponse.json(payload, {
      headers: {
        'Cache-Control': 'private, no-store',
        'X-Sync-Force-Ignored': force ? 'cooldown' : 'false',
      },
    });
  }

  const [hoyoRes, endfieldRes] = await Promise.allSettled([
    fetchHoYoLabStatuses(nowMs),
    fetchEndfieldStatus(nowMs),
  ]);

  const genshin: GameDailyAccountStatus =
    hoyoRes.status === 'fulfilled'
      ? hoyoRes.value.genshin
      : {
          gameId: 'genshin',
          status: 'error',
          errorMessage: 'Gagal sinkronisasi HoYoLAB (Genshin).',
          fetchedAt: nowMs,
        };

  const hsr: GameDailyAccountStatus =
    hoyoRes.status === 'fulfilled'
      ? hoyoRes.value.hsr
      : {
          gameId: 'hsr',
          status: 'error',
          errorMessage: 'Gagal sinkronisasi HoYoLAB (HSR).',
          fetchedAt: nowMs,
        };

  const endfield: GameDailyAccountStatus =
    endfieldRes.status === 'fulfilled'
      ? endfieldRes.value
      : {
          gameId: 'endfield',
          status: 'error',
          errorMessage: 'Gagal sinkronisasi SKPORT (Endfield).',
          fetchedAt: nowMs,
        };

  const silverPalace: GameDailyAccountStatus = {
    gameId: 'silver_palace',
    status: 'unsupported',
    fetchedAt: nowMs,
  };

  const games: Record<GameId, GameDailyAccountStatus> = {
    genshin,
    hsr,
    endfield,
    silver_palace: silverPalace,
  };

  // Simpan cache jika setidaknya satu provider sudah dikonfigurasi
  const hasConfiguredProvider =
    genshin.status !== 'unconfigured' ||
    hsr.status !== 'unconfigured' ||
    endfield.status !== 'unconfigured';

  if (hasConfiguredProvider) {
    cachedEntry = {
      syncedAt: nowMs,
      games,
    };
  }

  const payload: DailySyncResponse = {
    syncedAt: nowMs,
    cached: false,
    nextAllowedSyncAt: nowMs + CACHE_TTL_MS,
    games,
  };

  return NextResponse.json(payload, {
    headers: {
      'Cache-Control': 'private, no-store',
    },
  });
}
