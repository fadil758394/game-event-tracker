import { NextRequest, NextResponse } from 'next/server';
import {
  HoYoAutomationCredentials,
  claimAllHoYoDailyCheckIn,
} from '@/lib/sync/hoyoAutomation';
import { verifyOwnerRequest } from '@/lib/sync/ownerAuth';
import { sanitizeUserSyncCredentials } from '@/lib/sync/userCredentials';

export async function POST(req: NextRequest) {
  let rawBody: unknown = {};
  try {
    rawBody = await req.json();
  } catch {
    rawBody = {};
  }

  const body =
    rawBody && typeof rawBody === 'object'
      ? (rawBody as Record<string, unknown>)
      : {};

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

  const results = await claimAllHoYoDailyCheckIn(credentials);

  return NextResponse.json(
    {
      checkedInAt: Date.now(),
      results,
    },
    {
      headers: {
        'Cache-Control': 'private, no-store',
      },
    }
  );
}
