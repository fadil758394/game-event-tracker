import { NextRequest, NextResponse } from 'next/server';
import { fetchHoYoLabEndgame } from '@/lib/sync/hoyolab';
import { verifyOwnerRequest } from '@/lib/sync/ownerAuth';
import { sanitizeUserSyncCredentials } from '@/lib/sync/userCredentials';
import { EndgameSyncItem, EndgameSyncResponse } from '@/types/event';

/** Cache server 15 menit agar aman dari CAPTCHA HoYoLAB */
const ENDGAME_CACHE_TTL_MS = 15 * 60 * 1000;
/** Cooldown minimal 5 menit untuk force-refresh */
const FORCE_COOLDOWN_MS = 5 * 60 * 1000;

interface CachedEndgameEntry {
  syncedAt: number;
  items: Record<string, EndgameSyncItem>;
}

let cachedEntry: CachedEndgameEntry | null = null;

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

  if (cachedEntry) {
    const ageMs = nowMs - cachedEntry.syncedAt;
    const withinNormalCache = !force && ageMs < ENDGAME_CACHE_TTL_MS;
    const withinForceCooldown = force && ageMs < FORCE_COOLDOWN_MS;

    if (withinNormalCache || withinForceCooldown) {
      const payload: EndgameSyncResponse = {
        syncedAt: cachedEntry.syncedAt,
        cached: true,
        nextAllowedSyncAt: cachedEntry.syncedAt + FORCE_COOLDOWN_MS,
        items: cachedEntry.items,
      };
      return NextResponse.json(payload, {
        headers: {
          'Cache-Control': 'private, no-store',
          'X-Sync-Force-Ignored': withinForceCooldown ? 'cooldown' : 'false',
        },
      });
    }
  }

  const items = await fetchHoYoLabEndgame();
  const hasConfigured = Object.values(items).some(
    (item) => item.status !== 'unconfigured'
  );
  if (hasConfigured) {
    cachedEntry = {
      syncedAt: nowMs,
      items,
    };
  }

  const payload: EndgameSyncResponse = {
    syncedAt: nowMs,
    cached: false,
    nextAllowedSyncAt: nowMs + FORCE_COOLDOWN_MS,
    items,
  };

  return NextResponse.json(payload, {
    headers: {
      'Cache-Control': 'private, no-store',
    },
  });
}

/**
 * Mode BYOK (non-owner): memakai Cookie HoYoLAB dari browser pengguna tanpa menyentuh env server.
 */
export async function POST(req: NextRequest) {
  let rawBody: unknown;
  try {
    rawBody = await req.json();
  } catch {
    return NextResponse.json(
      { error: 'Payload JSON tidak valid.' },
      { status: 400 }
    );
  }

  const creds = sanitizeUserSyncCredentials(rawBody);
  if (!creds.hoyolabCookie) {
    return NextResponse.json(
      { error: 'Isi Cookie HoYoLAB terlebih dahulu untuk sinkronisasi Endgame.' },
      { status: 400 }
    );
  }

  const nowMs = Date.now();
  const items = await fetchHoYoLabEndgame({
    cookie: creds.hoyolabCookie,
    genshinUid: creds.genshinUid,
    hsrUid: creds.hsrUid,
  });

  const payload: EndgameSyncResponse = {
    syncedAt: nowMs,
    cached: false,
    nextAllowedSyncAt: nowMs + FORCE_COOLDOWN_MS,
    items,
  };

  return NextResponse.json(payload, {
    headers: {
      'Cache-Control': 'private, no-store',
    },
  });
}
