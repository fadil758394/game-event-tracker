import { NextRequest, NextResponse } from 'next/server';
import {
  HoYoAutomationCredentials,
  HoYoCheckInResult,
  claimAllHoYoDailyCheckIn,
} from '@/lib/sync/hoyoAutomation';
import { verifyOwnerRequest } from '@/lib/sync/ownerAuth';
import {
  SkportCredentials,
  claimEndfieldDailyCheckIn,
} from '@/lib/sync/skport';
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
  const hasPersonalHoYo = Boolean(userCreds.hoyolabCookie);
  const hasPersonalSkport = Boolean(userCreds.skportAccountToken);
  const hasAnyPersonal = hasPersonalHoYo || hasPersonalSkport;

  if (!hasAnyPersonal) {
    const authResult = await verifyOwnerRequest(req);
    if (!authResult.ok) {
      return NextResponse.json(
        {
          error:
            authResult.error ||
            'Login akun owner atau masukkan Cookie HoYoLAB / Token SKPORT pribadi terlebih dahulu.',
        },
        { status: authResult.status }
      );
    }

    const [hoyoResults, endfieldResult] = await Promise.all([
      claimAllHoYoDailyCheckIn(),
      claimEndfieldDailyCheckIn(),
    ]);

    return NextResponse.json(
      {
        checkedInAt: Date.now(),
        results: [...hoyoResults, endfieldResult],
      },
      {
        headers: {
          'Cache-Control': 'private, no-store',
        },
      }
    );
  }

  const tasks: Array<Promise<HoYoCheckInResult[]>> = [];

  if (hasPersonalHoYo) {
    const hoyoCreds: HoYoAutomationCredentials = {
      cookie: userCreds.hoyolabCookie,
      genshinUid: userCreds.genshinUid,
      hsrUid: userCreds.hsrUid,
    };
    tasks.push(claimAllHoYoDailyCheckIn(hoyoCreds));
  }

  if (hasPersonalSkport) {
    const skportCreds: SkportCredentials = {
      accountToken: userCreds.skportAccountToken,
      gameRole: userCreds.skportGameRole,
    };
    tasks.push(claimEndfieldDailyCheckIn(skportCreds).then((r) => [r]));
  }

  const nestedResults = await Promise.all(tasks);
  const results = nestedResults.flat();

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
