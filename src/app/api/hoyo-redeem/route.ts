import { NextRequest, NextResponse } from 'next/server';
import {
  HoYoAutomationCredentials,
  HoYoRedeemItemInput,
  redeemHoYoCodesBatch,
} from '@/lib/sync/hoyoAutomation';
import { verifyOwnerRequest } from '@/lib/sync/ownerAuth';
import { sanitizeUserSyncCredentials } from '@/lib/sync/userCredentials';
import { GameId } from '@/types/event';

const VALID_GAMES = new Set<GameId>([
  'genshin',
  'hsr',
  'endfield',
  'silver_palace',
]);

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

  const body =
    rawBody && typeof rawBody === 'object'
      ? (rawBody as Record<string, unknown>)
      : {};

  const rawItems = Array.isArray(body.items) ? body.items : [];
  const items: HoYoRedeemItemInput[] = [];

  for (const entry of rawItems) {
    if (!entry || typeof entry !== 'object') continue;
    const obj = entry as Record<string, unknown>;
    const gameId = obj.gameId as GameId;
    const code = typeof obj.code === 'string' ? obj.code.trim().toUpperCase() : '';
    const id = typeof obj.id === 'string' ? obj.id : undefined;

    if (!VALID_GAMES.has(gameId)) continue;
    if (code.length < 3 || code.length > 64) continue;
    items.push({ id, gameId, code });
    if (items.length >= 5) break;
  }

  if (items.length === 0) {
    return NextResponse.json(
      { error: 'Minimal 1 kode redeem valid wajib dikirim.' },
      { status: 400 }
    );
  }

  // Mode BYOK (cookie dikirim oleh user) atau Owner Server Env
  const userCreds = sanitizeUserSyncCredentials(body.userCredentials);
  let credentials: HoYoAutomationCredentials | undefined;

  if (userCreds.hoyolabCookie) {
    credentials = {
      cookie: userCreds.hoyolabCookie,
      genshinUid: userCreds.genshinUid,
      hsrUid: userCreds.hsrUid,
    };
  } else {
    const authResult = await verifyOwnerRequest(req);
    if (!authResult.ok) {
      return NextResponse.json(
        {
          error:
            authResult.error ||
            'Login akun owner atau masukkan Cookie HoYoLAB pribadi terlebih dahulu.',
        },
        { status: authResult.status }
      );
    }
  }

  const results = await redeemHoYoCodesBatch(items, credentials);

  return NextResponse.json(
    {
      redeemedAt: Date.now(),
      results,
    },
    {
      headers: {
        'Cache-Control': 'private, no-store',
      },
    }
  );
}
