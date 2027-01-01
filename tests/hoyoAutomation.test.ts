import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildHoYoRedeemEndpointUrl,
  claimAllHoYoDailyCheckIn,
  interpretCheckInResponse,
  interpretRedeemResponse,
  redeemHoYoCodesBatch,
} from '../src/lib/sync/hoyoAutomation';

test('hoyoAutomation: interpretCheckInResponse handles claimed, already_claimed, captcha, and auth_error', () => {
  assert.equal(
    interpretCheckInResponse('genshin', { retcode: 0, message: 'OK' }).status,
    'claimed'
  );
  assert.equal(
    interpretCheckInResponse('hsr', { retcode: -5003, message: 'Already checked in' }).status,
    'already_claimed'
  );
  assert.equal(
    interpretCheckInResponse('genshin', {
      retcode: 0,
      data: { is_risk: true, risk_code: 375 },
    }).status,
    'captcha'
  );
  assert.equal(
    interpretCheckInResponse('hsr', { retcode: -100, message: 'Not logged in' }).status,
    'auth_error'
  );
});

test('hoyoAutomation: interpretRedeemResponse maps retcodes and sets markAsClaimed accurately', () => {
  const base = { id: 'c1', gameId: 'hsr' as const, code: 'STARRAILGIFT' };

  const ok = interpretRedeemResponse(base, { retcode: 0, message: 'OK' });
  assert.equal(ok.status, 'claimed');
  assert.equal(ok.markAsClaimed, true);

  const dup = interpretRedeemResponse(base, { retcode: -2017, message: 'Already in use' });
  assert.equal(dup.status, 'already_claimed');
  assert.equal(dup.markAsClaimed, true);

  const exp = interpretRedeemResponse(base, { retcode: -2001, message: 'Expired' });
  assert.equal(exp.status, 'expired');
  assert.equal(exp.markAsClaimed, false);

  const cooldown = interpretRedeemResponse(base, { retcode: -2016, message: 'Cooldown' });
  assert.equal(cooldown.status, 'cooldown');
  assert.equal(cooldown.markAsClaimed, false);

  const auth = interpretRedeemResponse(base, { retcode: -1071, message: 'Please log in' });
  assert.equal(auth.status, 'auth_error');
  assert.equal(auth.markAsClaimed, false);
});

test('hoyoAutomation: buildHoYoRedeemEndpointUrl targets correct Genshin & HSR exchange hosts', () => {
  const giUrl = buildHoYoRedeemEndpointUrl('genshin', '800123456', 'os_asia', 'genshingift');
  assert.ok(giUrl.includes('sg-hk4e-api.hoyoverse.com'));
  assert.ok(giUrl.includes('cdkey=GENSHINGIFT'));
  assert.ok(giUrl.includes('game_biz=hk4e_global'));

  const hsrUrl = buildHoYoRedeemEndpointUrl('hsr', '800654321', 'prod_official_asia', 'starrailgift');
  assert.ok(hsrUrl.includes('sg-hkrpg-api.hoyoverse.com'));
  assert.ok(hsrUrl.includes('cdkey=STARRAILGIFT'));
  assert.ok(hsrUrl.includes('game_biz=hkrpg_global'));
});

test('hoyoAutomation: claimAllHoYoDailyCheckIn and redeemHoYoCodesBatch run cleanly with mocked fetch', async () => {
  const mockFetch = (async (input: RequestInfo | URL) => {
    const url = String(input);
    if (url.includes('/event/sol/sign')) {
      return new Response(JSON.stringify({ retcode: 0, message: 'OK' }), { status: 200 });
    }
    if (url.includes('/event/luna/os/sign')) {
      return new Response(JSON.stringify({ retcode: -5003, message: 'Already signed' }), { status: 200 });
    }
    if (url.includes('getGameRecordCard')) {
      return new Response(
        JSON.stringify({
          retcode: 0,
          data: {
            list: [
              { game_id: 2, game_role_id: '800111222', region: 'os_asia' },
              { game_id: 6, game_role_id: '800333444', region: 'prod_official_asia' },
            ],
          },
        }),
        { status: 200 }
      );
    }
    if (url.includes('webExchangeCdkey')) {
      return new Response(JSON.stringify({ retcode: 0, message: 'OK' }), { status: 200 });
    }
    return new Response(JSON.stringify({ retcode: -1, message: 'unexpected' }), { status: 404 });
  }) as typeof fetch;

  const checkInResults = await claimAllHoYoDailyCheckIn(
    { cookie: 'ltuid_v2=12345; ltoken_v2=abc' },
    mockFetch
  );
  assert.equal(checkInResults.length, 2);
  assert.equal(checkInResults[0].status, 'claimed');
  assert.equal(checkInResults[1].status, 'already_claimed');

  const redeemResults = await redeemHoYoCodesBatch(
    [
      { id: '1', gameId: 'genshin', code: 'GENSHINGIFT' },
      { id: '2', gameId: 'hsr', code: 'STARRAILGIFT' },
      { id: '3', gameId: 'endfield', code: 'ENDFIELD1' },
    ],
    { cookie: 'ltuid_v2=12345; ltoken_v2=abc; cookie_token_v2=xyz; account_id_v2=12345' },
    { fetchImpl: mockFetch, delayMs: 0 }
  );

  assert.equal(redeemResults.length, 3);
  assert.equal(redeemResults[0].status, 'claimed');
  assert.equal(redeemResults[1].status, 'claimed');
  assert.equal(redeemResults[2].status, 'unsupported');
});

import {
  claimEndfieldDailyCheckIn,
  interpretEndfieldAttendanceResponse,
} from '../src/lib/sync/skport';

test('skport: interpretEndfieldAttendanceResponse handles claimed, already_claimed, auth_error, and error', () => {
  const claimed = interpretEndfieldAttendanceResponse({
    code: 0,
    message: 'OK',
    data: {
      awardIds: [{ id: 'item_1', type: 1 }],
      resourceInfoMap: { item_1: { name: 'Origeometry', count: 100 } },
    },
  });
  assert.equal(claimed.status, 'claimed');
  assert.equal(claimed.gameId, 'endfield');
  assert.ok(claimed.message.includes('Origeometry x100'));

  assert.equal(
    interpretEndfieldAttendanceResponse({ code: 10001, message: 'Already checked in' }).status,
    'already_claimed'
  );
  assert.equal(
    interpretEndfieldAttendanceResponse({ code: 10002, message: 'Invalid cred' }).status,
    'auth_error'
  );
  assert.equal(
    interpretEndfieldAttendanceResponse({ code: 50000, message: 'Server busy' }).status,
    'error'
  );
});

test('skport: claimEndfieldDailyCheckIn claims attendance or detects already_claimed via mocked fetch', async () => {
  let hasToday = false;
  const mockFetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    const method = (init?.method || 'GET').toUpperCase();
    if (url.includes('/user/oauth2/v2/grant')) {
      return new Response(JSON.stringify({ status: 0, data: { code: 'oauth_code' } }), {
        status: 200,
      });
    }
    if (url.includes('/web/v1/user/auth/generate_cred_by_code')) {
      return new Response(
        JSON.stringify({ code: 0, data: { cred: 'sk_cred', token: 'sk_salt' } }),
        { status: 200 }
      );
    }
    if (url.includes('/web/v1/auth/refresh')) {
      return new Response(JSON.stringify({ code: 0, data: { token: 'sk_salt_refreshed' } }), {
        status: 200,
      });
    }
    if (url.includes('/api/v1/game/player/binding')) {
      return new Response(
        JSON.stringify({
          code: 0,
          data: {
            list: [
              {
                appCode: 'endfield',
                bindingList: [{ defaultRole: { roleId: '10001', serverId: '2' } }],
              },
            ],
          },
        }),
        { status: 200 }
      );
    }
    if (url.includes('/web/v1/game/endfield/attendance') && method === 'GET') {
      return new Response(JSON.stringify({ code: 0, data: { hasToday } }), { status: 200 });
    }
    if (url.includes('/web/v1/game/endfield/attendance') && method === 'POST') {
      hasToday = true;
      return new Response(
        JSON.stringify({
          code: 0,
          message: 'OK',
          data: {
            awardIds: [{ id: 'a1' }],
            resourceInfoMap: { a1: { name: 'T-Creds', count: 5000 } },
          },
        }),
        { status: 200 }
      );
    }
    return new Response(JSON.stringify({ code: -1 }), { status: 404 });
  }) as typeof fetch;

  const unconfigured = await claimEndfieldDailyCheckIn({ accountToken: '' }, mockFetch);
  assert.equal(unconfigured.status, 'unconfigured');

  const firstRun = await claimEndfieldDailyCheckIn(
    { accountToken: 'valid_token' },
    mockFetch
  );
  assert.equal(firstRun.status, 'claimed');
  assert.ok(firstRun.message.includes('T-Creds x5000'));

  const secondRun = await claimEndfieldDailyCheckIn(
    { accountToken: 'valid_token' },
    mockFetch
  );
  assert.equal(secondRun.status, 'already_claimed');
});
