import { NextRequest, NextResponse } from 'next/server';
import { fetchHoYoLabProfiles } from '@/lib/sync/hoyolab';
import { verifyOwnerRequest } from '@/lib/sync/ownerAuth';
import { fetchEndfieldProfile } from '@/lib/sync/skport';
import {
  hasAnyUserSyncCredentials,
  sanitizeUserSyncCredentials,
} from '@/lib/sync/userCredentials';
import {
  GameId,
  GameProfileData,
  GameProfilesResponse,
} from '@/types/event';

/** Cache profil 30 menit karena data profil jarang berubah & aman dari CAPTCHA HoYoLAB */
const PROFILE_CACHE_TTL_MS = 30 * 60 * 1000;
/** Cooldown minimal 5 menit untuk force-refresh manual */
const FORCE_COOLDOWN_MS = 5 * 60 * 1000;

interface CachedProfileEntry {
  syncedAt: number;
  profiles: Record<GameId, GameProfileData>;
}

let cachedEntry: CachedProfileEntry | null = null;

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
    const withinNormalCache = !force && ageMs < PROFILE_CACHE_TTL_MS;
    const withinForceCooldown = force && ageMs < FORCE_COOLDOWN_MS;

    if (withinNormalCache || withinForceCooldown) {
      const payload: GameProfilesResponse = {
        syncedAt: cachedEntry.syncedAt,
        cached: true,
        nextAllowedSyncAt: cachedEntry.syncedAt + FORCE_COOLDOWN_MS,
        profiles: cachedEntry.profiles,
      };
      return NextResponse.json(payload, {
        headers: {
          'Cache-Control': 'private, no-store',
          'X-Sync-Force-Ignored': withinForceCooldown ? 'cooldown' : 'false',
        },
      });
    }
  }

  const [hoyoRes, endfieldRes] = await Promise.allSettled([
    fetchHoYoLabProfiles(nowMs),
    fetchEndfieldProfile(nowMs),
  ]);

  const genshin: GameProfileData =
    hoyoRes.status === 'fulfilled'
      ? hoyoRes.value.genshin
      : {
          gameId: 'genshin',
          status: 'error',
          errorMessage: 'Gagal mengambil profil HoYoLAB (Genshin).',
          stats: [],
          characters: [],
          fetchedAt: nowMs,
        };

  const hsr: GameProfileData =
    hoyoRes.status === 'fulfilled'
      ? hoyoRes.value.hsr
      : {
          gameId: 'hsr',
          status: 'error',
          errorMessage: 'Gagal mengambil profil HoYoLAB (HSR).',
          stats: [],
          characters: [],
          fetchedAt: nowMs,
        };

  const endfield: GameProfileData =
    endfieldRes.status === 'fulfilled'
      ? endfieldRes.value
      : {
          gameId: 'endfield',
          status: 'error',
          errorMessage: 'Gagal mengambil profil SKPORT (Endfield).',
          stats: [],
          characters: [],
          fetchedAt: nowMs,
        };

  const silverPalace: GameProfileData = {
    gameId: 'silver_palace',
    status: 'unsupported',
    stats: [],
    characters: [],
    fetchedAt: nowMs,
  };

  const profiles: Record<GameId, GameProfileData> = {
    genshin,
    hsr,
    endfield,
    silver_palace: silverPalace,
  };

  const hasConfiguredProvider =
    genshin.status !== 'unconfigured' ||
    hsr.status !== 'unconfigured' ||
    endfield.status !== 'unconfigured';

  if (hasConfiguredProvider) {
    cachedEntry = {
      syncedAt: nowMs,
      profiles,
    };
  }

  const payload: GameProfilesResponse = {
    syncedAt: nowMs,
    cached: false,
    nextAllowedSyncAt: nowMs + FORCE_COOLDOWN_MS,
    profiles,
  };

  return NextResponse.json(payload, {
    headers: {
      'Cache-Control': 'private, no-store',
    },
  });
}

/**
 * Mode BYOK (Bring Your Own Keys) untuk akun non-owner:
 * Kredensial HoYoLAB / SKPORT dikirim dari browser pengguna via body JSON (tidak disimpan di server)
 * dan TIDAK pernah fallback ke env server milik owner.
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
  if (!hasAnyUserSyncCredentials(creds)) {
    return NextResponse.json(
      { error: 'Isi minimal Cookie HoYoLAB atau SKPORT ACCOUNT_TOKEN.' },
      { status: 400 }
    );
  }

  const nowMs = Date.now();

  const [hoyoRes, endfieldRes] = await Promise.allSettled([
    fetchHoYoLabProfiles(nowMs, {
      cookie: creds.hoyolabCookie,
      genshinUid: creds.genshinUid,
      hsrUid: creds.hsrUid,
    }),
    fetchEndfieldProfile(nowMs, {
      accountToken: creds.skportAccountToken,
      gameRole: creds.skportGameRole,
    }),
  ]);

  const genshin: GameProfileData =
    hoyoRes.status === 'fulfilled'
      ? hoyoRes.value.genshin
      : {
          gameId: 'genshin',
          status: 'error',
          errorMessage: 'Gagal mengambil profil HoYoLAB (Genshin).',
          stats: [],
          characters: [],
          fetchedAt: nowMs,
        };

  const hsr: GameProfileData =
    hoyoRes.status === 'fulfilled'
      ? hoyoRes.value.hsr
      : {
          gameId: 'hsr',
          status: 'error',
          errorMessage: 'Gagal mengambil profil HoYoLAB (HSR).',
          stats: [],
          characters: [],
          fetchedAt: nowMs,
        };

  const endfield: GameProfileData =
    endfieldRes.status === 'fulfilled'
      ? endfieldRes.value
      : {
          gameId: 'endfield',
          status: 'error',
          errorMessage: 'Gagal mengambil profil SKPORT (Endfield).',
          stats: [],
          characters: [],
          fetchedAt: nowMs,
        };

  const silverPalace: GameProfileData = {
    gameId: 'silver_palace',
    status: 'unsupported',
    stats: [],
    characters: [],
    fetchedAt: nowMs,
  };

  const payload: GameProfilesResponse = {
    syncedAt: nowMs,
    cached: false,
    nextAllowedSyncAt: nowMs + FORCE_COOLDOWN_MS,
    profiles: {
      genshin,
      hsr,
      endfield,
      silver_palace: silverPalace,
    },
  };

  return NextResponse.json(payload, {
    headers: {
      'Cache-Control': 'private, no-store',
    },
  });
}
