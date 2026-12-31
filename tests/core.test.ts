import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildGoogleCalendarUrl,
  buildMultipleEventsIcsContent,
} from '../src/lib/calendar';
import { ENDGAME_MODES, getEndgameCycleInfo } from '../src/lib/endgame';
import { calculateGachaProjection } from '../src/lib/gacha';
import { buildRedeemUrl } from '../src/lib/games';
import {
  getDailyResetWindow,
  getWeeklyResetWindow,
} from '../src/lib/resets';
import { buildRedeemCodeId } from '../scripts/scraper/types';
import {
  computePatchStatus,
  incrementVersion,
  sanitizePatchOverrides,
} from '../src/lib/patches';
import {
  resolveQuickLinks,
  sanitizeCustomQuickLinks,
  sanitizeQuickLinkOverrides,
} from '../src/lib/quickLinks';
import {
  hasAnyUserSyncCredentials,
  sanitizeUserSyncCredentials,
} from '../src/lib/sync/userCredentials';
import {
  DAY_MS,
  WIB_OFFSET_MS,
  fromWibDateTimeInput,
  getCountdown,
  getEventCountdown,
  getWibDayStartMs,
  toWibDateTimeInput,
} from '../src/lib/time';
import {
  createPresetPrefarmItems,
  formatDomainDaysLabel,
  isDomainOpenToday,
} from '../src/lib/prefarm';
import { calculatePullStats } from '../src/lib/pullStats';
import {
  normalizeGenshinAbyssEndgame,
  normalizeGenshinProfile,
  normalizeGenshinTheaterEndgame,
  normalizeHsrChallengeEndgame,
  normalizeHsrProfile,
} from '../src/lib/sync/hoyolab';
import { normalizeEndfieldProfile } from '../src/lib/sync/skport';
import { GachaPlan, GameEvent, PullHistoryEntry } from '../src/types/event';

test('time.ts: WIB datetime-local round-trip conversion', () => {
  const input = '2026-08-15T19:30';
  const utcMs = fromWibDateTimeInput(input);
  assert.ok(Number.isFinite(utcMs));
  // 19:30 WIB = 12:30 UTC
  const d = new Date(utcMs);
  assert.equal(d.getUTCFullYear(), 2026);
  assert.equal(d.getUTCMonth(), 7); // August (0-indexed)
  assert.equal(d.getUTCDate(), 15);
  assert.equal(d.getUTCHours(), 12);
  assert.equal(d.getUTCMinutes(), 30);

  assert.equal(toWibDateTimeInput(utcMs), input);
});

test('time.ts: getWibDayStartMs returns midnight WIB (17:00 UTC previous day)', () => {
  const sampleMs = fromWibDateTimeInput('2026-05-10T14:22');
  const dayStart = getWibDayStartMs(sampleMs);
  assert.equal(toWibDateTimeInput(dayStart), '2026-05-10T00:00');
});

test('time.ts: getCountdown urgency thresholds', () => {
  const now = Date.UTC(2026, 4, 10, 10, 0, 0);
  assert.equal(getCountdown(now - 1000, now).urgency, 'ended');
  assert.equal(getCountdown(now + 2 * 3600_000, now).urgency, 'critical');
  assert.equal(getCountdown(now + 48 * 3600_000, now).urgency, 'warning');
  assert.equal(getCountdown(now + 5 * DAY_MS, now).urgency, 'normal');
});

test('time.ts: getEventCountdown counts down to start before event begins and end after it starts', () => {
  const start = Date.UTC(2026, 4, 12, 10, 0, 0);
  const end = Date.UTC(2026, 4, 20, 10, 0, 0);

  const upcoming = getEventCountdown(start, end, start - 3 * 3600_000);
  assert.equal(upcoming.phase, 'upcoming');
  assert.equal(upcoming.urgency, 'normal');
  assert.equal(upcoming.hours, 3);
  assert.equal(upcoming.label, 'Mulai 03j 00m 00d');

  const ongoing = getEventCountdown(start, end, start + 3600_000);
  assert.equal(ongoing.phase, 'ongoing');
  assert.equal(ongoing.days, 7);
  assert.equal(ongoing.hours, 23);
  assert.equal(ongoing.label, '7h 23j 00m 00d');

  const ended = getEventCountdown(start, end, end + 1000);
  assert.equal(ended.phase, 'ended');
  assert.equal(ended.urgency, 'ended');
  assert.equal(ended.label, 'Berakhir');
});

test('resets.ts: daily reset boundary at 03:00 WIB', () => {
  const beforeReset = fromWibDateTimeInput('2026-06-15T02:59');
  const afterReset = fromWibDateTimeInput('2026-06-15T03:01');

  const winBefore = getDailyResetWindow(beforeReset);
  const winAfter = getDailyResetWindow(afterReset);

  assert.equal(toWibDateTimeInput(winBefore.lastResetMs), '2026-06-14T03:00');
  assert.equal(toWibDateTimeInput(winBefore.nextResetMs), '2026-06-15T03:00');
  assert.equal(toWibDateTimeInput(winAfter.lastResetMs), '2026-06-15T03:00');
  assert.equal(toWibDateTimeInput(winAfter.nextResetMs), '2026-06-16T03:00');
});

test('resets.ts: weekly reset boundary on Monday 03:00 WIB', () => {
  // 2026-06-15 is Monday
  const mondayBefore = fromWibDateTimeInput('2026-06-15T02:30');
  const mondayAfter = fromWibDateTimeInput('2026-06-15T03:30');

  const winBefore = getWeeklyResetWindow(mondayBefore);
  const winAfter = getWeeklyResetWindow(mondayAfter);

  assert.equal(toWibDateTimeInput(winBefore.nextResetMs), '2026-06-15T03:00');
  assert.equal(toWibDateTimeInput(winAfter.lastResetMs), '2026-06-15T03:00');
  assert.equal(winAfter.nextResetMs - winAfter.lastResetMs, 7 * DAY_MS);
});

test('endgame.ts: Spiral Abyss resets 16th and Imaginarium Theater resets 1st at 03:00 WIB', () => {
  const abyss = ENDGAME_MODES.find((m) => m.modeKey === 'genshin_abyss')!;
  const theater = ENDGAME_MODES.find((m) => m.modeKey === 'genshin_theater')!;

  const midMonth = fromWibDateTimeInput('2026-06-20T12:00');
  const abyssCycle = getEndgameCycleInfo(abyss, midMonth);
  const theaterCycle = getEndgameCycleInfo(theater, midMonth);

  assert.equal(abyssCycle.cycleKey, '2026-06-16');
  assert.equal(toWibDateTimeInput(abyssCycle.endMs), '2026-07-16T03:00');
  assert.equal(theaterCycle.cycleKey, '2026-06-01');
  assert.equal(toWibDateTimeInput(theaterCycle.endMs), '2026-07-01T03:00');
});

test('gacha.ts: projection calculates pulls accurately with daily, pass, endgame, and events', () => {
  const now = Date.UTC(2026, 5, 1, 0, 0, 0) - WIB_OFFSET_MS;
  const plan: GachaPlan = {
    id: 'p1',
    gameId: 'genshin',
    targetName: 'Target Banner',
    targetDate: now + 30 * DAY_MS,
    currentCurrency: 3200, // 20 pulls
    currentPulls: 10,
    pityCount: 30,
    guaranteed: true,
    targetPulls: 80,
    monthlyPass: true,
    createdAt: now,
    updatedAt: now,
  };

  const activeEvents: GameEvent[] = [
    {
      id: 'ev1',
      gameId: 'genshin',
      title: 'Flagship Event',
      category: 'event',
      startTime: now - DAY_MS,
      endTime: now + 10 * DAY_MS,
      source: 'scraper',
      completed: false,
      createdAt: now,
      updatedAt: now,
    },
  ];

  const proj = calculateGachaProjection(plan, now, activeEvents);
  assert.equal(proj.daysRemaining, 30);
  assert.equal(proj.currentTotalPulls, 30);
  // Daily: 30*60=1800, Pass: 30*90=2700, Endgame: 1600, Event: 420 => 6520 / 160 = 40 pulls
  assert.equal(proj.projectedAdditionalPulls, 40);
  assert.equal(proj.projectedTotalPulls, 70);
  // Effective with 30 pity = 100 pulls >= 80 target
  assert.equal(proj.effectivePityPulls, 100);
  assert.equal(proj.pullsDelta, 20);
  assert.equal(proj.progressPercent, 100);
});

test('games.ts & calendar.ts: redeem URL builder and bulk ICS export', () => {
  assert.equal(
    buildRedeemUrl('genshin', 'GENSHINGIFT'),
    'https://genshin.hoyoverse.com/en/gift?code=GENSHINGIFT'
  );
  assert.equal(
    buildRedeemUrl('hsr', 'STARRAILGIFT'),
    'https://hsr.hoyoverse.com/gift?code=STARRAILGIFT'
  );

  const sampleEvent: GameEvent = {
    id: 'test-1',
    gameId: 'hsr',
    title: 'Test Event',
    category: 'event',
    startTime: Date.UTC(2026, 6, 1, 4, 0, 0),
    endTime: Date.UTC(2026, 6, 10, 4, 0, 0),
    source: 'manual',
    completed: false,
    createdAt: Date.UTC(2026, 6, 1, 0, 0, 0),
    updatedAt: Date.UTC(2026, 6, 1, 0, 0, 0),
  };

  assert.match(
    buildGoogleCalendarUrl(sampleEvent),
    /^https:\/\/calendar\.google\.com\/calendar\/render\?/
  );
  const ics = buildMultipleEventsIcsContent([sampleEvent]);
  assert.match(ics, /BEGIN:VCALENDAR/);
  assert.match(ics, /SUMMARY:\[HSR\] Test Event/);
  assert.match(ics, /END:VCALENDAR/);
});

test('patches.ts: incrementVersion wraps major version and computes Phase 1/2', () => {
  assert.equal(incrementVersion('5.3', 5, 8), '5.8');
  assert.equal(incrementVersion('5.3', 6, 8), '6.0');
  assert.equal(incrementVersion('3.0', 2, 7), '3.2');

  const anchorMs = Date.UTC(2026, 0, 1, 3, 0, 0); // 1 Jan 2026 10:00 WIB
  const day10 = computePatchStatus('genshin', anchorMs + 10 * DAY_MS, {
    genshin: { anchorVersion: '6.3', anchorReleaseMs: anchorMs, cycleDays: 42 },
  });
  assert.equal(day10.currentVersion, '6.3');
  assert.equal(day10.nextVersion, '6.4');
  assert.equal(day10.currentPhase, 1);

  const day25 = computePatchStatus('genshin', anchorMs + 25 * DAY_MS, {
    genshin: { anchorVersion: '6.3', anchorReleaseMs: anchorMs, cycleDays: 42 },
  });
  assert.equal(day25.currentVersion, '6.3');
  assert.equal(day25.currentPhase, 2);
});

test('quickLinks.ts & scraper types: sanitize custom links and build deterministic redeem IDs', () => {
  const sanitized = sanitizeCustomQuickLinks([
    { id: 'c1', gameId: 'genshin', label: 'Paimon.moe', url: 'https://paimon.moe' },
    { id: 'bad', gameId: 'genshin', label: 'XSS', url: 'javascript:alert(1)' },
    { id: 'empty', gameId: 'hsr', label: '', url: 'https://example.com' },
  ]);
  assert.equal(sanitized.length, 1);
  assert.equal(sanitized[0].label, 'Paimon.moe');
  assert.equal(sanitized[0].isCustom, true);

  assert.equal(
    buildRedeemCodeId('genshin', '  genshin-gift! '),
    'auto_genshin_GENSHIN-GIFT'
  );
  assert.equal(buildRedeemCodeId('hsr', 'starrailgift'), 'auto_hsr_STARRAILGIFT');
});

test('prefarm.ts: WIB domain schedule and Sunday all-open behavior', () => {
  const monAfternoon = fromWibDateTimeInput('2026-06-15T12:00');
  const tueAfternoon = fromWibDateTimeInput('2026-06-16T12:00');
  const sunAfternoon = fromWibDateTimeInput('2026-06-21T12:00');

  assert.equal(isDomainOpenToday([1, 4], monAfternoon), true);
  assert.equal(isDomainOpenToday([1, 4], tueAfternoon), false);
  assert.equal(isDomainOpenToday([1, 4], sunAfternoon), true);
  assert.equal(isDomainOpenToday([], tueAfternoon), true);
  assert.equal(formatDomainDaysLabel([1, 4]), 'Sen / Kam & Min');
  assert.ok(createPresetPrefarmItems('genshin').length >= 4);
});

test('pullStats.ts: average pity, earliest pity, and 50/50 win rate', () => {
  const now = Date.now();
  const entries: PullHistoryEntry[] = [
    {
      id: '1',
      gameId: 'genshin',
      bannerType: 'character',
      itemName: 'Furina',
      pity: 76,
      result: 'won',
      pulledAt: now,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: '2',
      gameId: 'genshin',
      bannerType: 'character',
      itemName: 'Qiqi',
      pity: 80,
      result: 'lost',
      pulledAt: now,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: '3',
      gameId: 'genshin',
      bannerType: 'character',
      itemName: 'Neuvillette',
      pity: 24,
      result: 'guaranteed',
      pulledAt: now,
      createdAt: now,
      updatedAt: now,
    },
  ];

  const stats = calculatePullStats(entries);
  assert.equal(stats.totalFiveStars, 3);
  assert.equal(stats.totalPullsSpent, 180);
  assert.equal(stats.averagePity, 60);
  assert.equal(stats.earliestPity, 24);
  assert.equal(stats.fiftyFiftyWins, 1);
  assert.equal(stats.fiftyFiftyLosses, 1);
  assert.equal(stats.fiftyFiftyWinRate, 50);
});

test('hoyolab.ts: normalizeGenshinProfile parses stats, sorts featured characters, and falls back gracefully', () => {
  const now = Date.UTC(2026, 6, 1, 12, 0, 0);
  const full = normalizeGenshinProfile({
    uid: '800123456',
    role: {
      game_id: 2,
      game_role_id: '800123456',
      nickname: 'Aether',
      region_name: 'Asia Server',
      level: 60,
    },
    indexData: {
      role: { nickname: 'Aether', level: 60, game_head_icon: 'https://example.com/icon.png' },
      stats: {
        active_day_number: 950,
        avatar_number: 64,
        achievement_number: 1120,
        spiral_abyss: '12-3',
      },
      avatars: [
        { id: 1, name: 'Bennett', level: 90, rarity: 4, element: 'Pyro', actived_constellation_num: 6 },
        { id: 2, name: 'Furina', level: 90, rarity: 5, element: 'Hydro', actived_constellation_num: 2 },
        { id: 3, name: 'Aloy', level: 70, rarity: 105, element: 'Cryo', actived_constellation_num: 0 },
      ],
    },
    nowMs: now,
  });

  assert.equal(full.status, 'ok');
  assert.equal(full.levelLabel, 'AR');
  assert.equal(full.level, 60);
  assert.equal(full.stats.length, 4);
  assert.equal(full.characters[0]?.name, 'Furina');
  assert.equal(full.characters[0]?.rankPrefix, 'C');
  assert.equal(full.characters[0]?.rank, 2);
  assert.equal(full.characters[1]?.name, 'Aloy');
  assert.equal(full.characters[1]?.rarity, 5);
  assert.equal(full.characters[2]?.name, 'Bennett');

  // Fallback saat Battle Chronicle index gagal (hanya card summary)
  const fallback = normalizeGenshinProfile({
    uid: '800123456',
    role: {
      game_id: 2,
      game_role_id: '800123456',
      nickname: 'Aether',
      region_name: 'Asia Server',
      level: 60,
      data: [
        { name: 'Days Active', value: '950' },
        { name: 'Characters', value: '64' },
      ],
    },
    detailWarning: 'CAPTCHA',
    nowMs: now,
  });
  assert.equal(fallback.status, 'ok');
  assert.equal(fallback.detailWarning, 'CAPTCHA');
  assert.equal(fallback.stats.length, 2);
  assert.equal(fallback.characters.length, 0);
});

test('hoyolab.ts: normalizeHsrProfile parses HSR stats and eidolon ranks', () => {
  const now = Date.UTC(2026, 6, 1, 12, 0, 0);
  const profile = normalizeHsrProfile({
    uid: '801234567',
    role: {
      game_id: 6,
      game_role_id: '801234567',
      nickname: 'Trailblazer',
      region_name: 'Asia',
      level: 70,
    },
    indexData: {
      cur_head_icon_url: 'https://example.com/hsr.png',
      stats: {
        active_days: 500,
        avatar_num: 48,
        achievement_num: 820,
        abyss_process: '12/12',
      },
      avatar_list: [
        { id: 1001, name: 'Acheron', level: 80, rarity: 5, element: 'Lightning', rank: 2 },
        { id: 1002, name: 'Gallagher', level: 80, rarity: 4, element: 'Fire', rank: 6 },
      ],
    },
    nowMs: now,
  });

  assert.equal(profile.status, 'ok');
  assert.equal(profile.levelLabel, 'TB Lv.');
  assert.equal(profile.level, 70);
  assert.equal(profile.characters[0]?.name, 'Acheron');
  assert.equal(profile.characters[0]?.rankPrefix, 'E');
  assert.equal(profile.characters[0]?.rank, 2);
});

test('skport.ts: normalizeEndfieldProfile parses authority level, world level, and operators', () => {
  const now = Date.UTC(2026, 6, 1, 12, 0, 0);
  const profile = normalizeEndfieldProfile({
    detail: {
      base: {
        roleId: 'EF90001',
        name: 'Endministrator',
        serverName: 'Asia',
        level: 45,
        worldLevel: 5,
        avatarUrl: 'https://example.com/ef.png',
        charNum: 18,
        weaponNum: 25,
      },
      achieve: { count: 142 },
      bpSystem: { curLevel: 42, maxLevel: 50 },
      chars: [
        {
          id: 'c1',
          level: 70,
          potentialLevel: 1,
          charData: {
            id: 'op_1',
            name: 'Perlica',
            rarity: { key: 'rarity_5', value: '5' },
            profession: { value: 'Caster' },
          },
        },
        {
          id: 'c2',
          level: 80,
          potentialLevel: 2,
          charData: {
            id: 'op_2',
            name: 'Laevatain',
            rarity: { key: 'rarity_6', value: '6' },
            profession: { value: 'Striker' },
          },
        },
      ],
    },
    nowMs: now,
  });

  assert.equal(profile.status, 'ok');
  assert.equal(profile.levelLabel, 'Auth Lv.');
  assert.equal(profile.level, 45);
  assert.equal(profile.worldLevel, 5);
  assert.equal(profile.stats.length, 4);
  assert.equal(profile.characters[0]?.name, 'Laevatain');
  assert.equal(profile.characters[0]?.rarity, 6);
  assert.equal(profile.characters[0]?.rankPrefix, 'P');
  assert.equal(profile.characters[0]?.rank, 2);
});

test('patches.ts: manual livestreamMs override takes precedence and survives sanitization', () => {
  const anchorReleaseMs = fromWibDateTimeInput('2026-07-01T10:00');
  const customLivestreamMs = fromWibDateTimeInput('2026-08-02T19:30');
  const now = fromWibDateTimeInput('2026-07-10T12:00');

  const sanitized = sanitizePatchOverrides({
    genshin: {
      anchorVersion: '6.0',
      anchorReleaseMs,
      cycleDays: 42,
      livestreamMs: customLivestreamMs,
    },
  });
  assert.equal(sanitized.genshin?.livestreamMs, customLivestreamMs);

  const status = computePatchStatus('genshin', now, sanitized);
  assert.equal(status.currentVersion, '6.0');
  assert.equal(status.livestreamMs, customLivestreamMs);
});

test('quickLinks.ts: edit and hide built-in quick links while preserving custom links', () => {
  const overrides = sanitizeQuickLinkOverrides({
    edited: {
      builtin_genshin_wiki: {
        gameId: 'genshin',
        label: 'Genshin Wiki ID',
        url: 'https://genshin-impact.fandom.com/id/wiki/Genshin_Impact_Wiki',
      },
      non_existent_id: {
        gameId: 'all',
        label: 'Ignored',
        url: 'https://example.com',
      },
    },
    hiddenIds: ['builtin_hsr_wiki', 'unknown_id'],
  });

  assert.equal(Object.keys(overrides.edited).length, 1);
  assert.deepEqual(overrides.hiddenIds, ['builtin_hsr_wiki']);

  const resolved = resolveQuickLinks(
    [
      {
        id: 'custom_1',
        gameId: 'all',
        label: 'Paimon.moe',
        url: 'https://paimon.moe',
        category: 'custom',
        isCustom: true,
      },
    ],
    overrides
  );

  assert.equal(
    resolved.find((l) => l.id === 'builtin_genshin_wiki')?.label,
    'Genshin Wiki ID'
  );
  assert.equal(
    resolved.find((l) => l.id === 'builtin_hsr_wiki'),
    undefined
  );
  assert.equal(resolved.find((l) => l.id === 'custom_1')?.label, 'Paimon.moe');
});

test('userCredentials.ts: sanitizes and detects personal HoYoLAB / SKPORT credentials', () => {
  const empty = sanitizeUserSyncCredentials({ hoyolabCookie: '   ' });
  assert.equal(hasAnyUserSyncCredentials(empty), false);

  const valid = sanitizeUserSyncCredentials({
    hoyolabCookie: ' ltuid_v2=123; ltoken_v2=abc ',
    genshinUid: ' 800123456 ',
    skportAccountToken: ' tok_xyz ',
  });
  assert.equal(hasAnyUserSyncCredentials(valid), true);
  assert.equal(valid.hoyolabCookie, 'ltuid_v2=123; ltoken_v2=abc');
  assert.equal(valid.genshinUid, '800123456');
  assert.equal(valid.skportAccountToken, 'tok_xyz');
});

test('hoyolab.ts: endgame normalizers parse Abyss, Theater, MoC, PF, and AS safely', () => {
  const abyss = normalizeGenshinAbyssEndgame({
    total_star: 36,
    max_floor: '12-3',
  });
  assert.equal(abyss.modeKey, 'genshin_abyss');
  assert.equal(abyss.stars, 36);
  assert.equal(abyss.detail, 'Floor 12-3');

  const theater = normalizeGenshinTheaterEndgame({
    data: [{ stat: { max_round_id: 10, medal_num: 9 } }],
  });
  assert.equal(theater.modeKey, 'genshin_theater');
  assert.equal(theater.stars, 10);
  assert.equal(theater.detail, '9 Stella');

  const moc = normalizeHsrChallengeEndgame('hsr_moc', 36, {
    star_num: 36,
    max_floor: 'Stage 12',
  });
  assert.equal(moc.stars, 36);
  assert.equal(moc.detail, 'Stage 12');

  const pf = normalizeHsrChallengeEndgame('hsr_pf', 12, { star_num: 15 });
  assert.equal(pf.stars, 12); // clamped to maxStars

  const as = normalizeHsrChallengeEndgame('hsr_as', 12, { star_num: 11 });
  assert.equal(as.stars, 11);
});




