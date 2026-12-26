import assert from 'node:assert/strict';
import test from 'node:test';
import * as XLSX from 'xlsx';
import {
  isPanelVisible,
  sanitizeHiddenPanels,
} from '../src/lib/dashboardLayout';
import { parsePullExcelWorkbook } from '../src/lib/pullExcelImport';
import {
  deduplicatePullImports,
  parsePullImport,
} from '../src/lib/pullImport';
import { calculatePityDistribution } from '../src/lib/pullStats';
import {
  normalizeHsrWarpRecords,
  parseHsrWarpUrl,
} from '../src/lib/sync/hsrWarp';
import { PullHistoryEntry } from '../src/types/event';

test('pullImport.ts: parses Paimon.moe JSON and infers 50/50 lost -> guaranteed -> won', () => {
  const sample = JSON.stringify({
    'wish-counter-character-event': {
      pulls: [
        { name: 'qiqi', rarity: 5, pity: 78, time: '2026-01-10 12:00:00' },
        { name: 'furina', rarity: 5, pity: 75, time: '2026-02-10 12:00:00' },
        { name: 'neuvillette', rarity: 5, pity: 24, time: '2026-03-10 12:00:00' },
      ],
    },
    'wish-counter-standard': {
      pulls: [
        { name: 'jean', rarity: 5, pity: 80, time: '2026-01-15 10:00:00' },
      ],
    },
  });

  const parsed = parsePullImport(sample, 'genshin');
  assert.equal(parsed.format, 'paimon_moe');
  assert.equal(parsed.entries.length, 4);

  const byName = new Map(parsed.entries.map((e) => [e.itemName, e]));
  assert.equal(byName.get('qiqi')?.result, 'lost');
  assert.equal(byName.get('furina')?.result, 'guaranteed');
  assert.equal(byName.get('neuvillette')?.result, 'won');
  assert.equal(byName.get('jean')?.result, 'standard');
  assert.equal(byName.get('jean')?.bannerType, 'standard');
});

test('pullImport.ts: parses Star Rail Station JSON and filters out 4-star rows', () => {
  const sample = JSON.stringify({
    warps: {
      character: [
        { name: 'Pela', rarity: 4, time: '2026-02-01 10:00:00' },
        { name: 'Bailu', rarity: 5, pity: 77, time: '2026-02-01 10:05:00' },
        { name: 'Acheron', rarity: 5, pity: 65, time: '2026-03-01 10:05:00' },
      ],
    },
  });

  const parsed = parsePullImport(sample, 'hsr');
  assert.equal(parsed.format, 'srs_json');
  assert.equal(parsed.entries.length, 2);
  const byName = new Map(parsed.entries.map((e) => [e.itemName, e]));
  assert.equal(byName.get('Bailu')?.result, 'lost');
  assert.equal(byName.get('Acheron')?.result, 'guaranteed');
  assert.equal(byName.get('Acheron')?.gameId, 'hsr');
});

test('pullImport.ts: parses CSV and deduplicates against existing entries', () => {
  const csv = [
    'itemName,pity,bannerType,result,pulledAt,gameId',
    'Furina,76,character,won,2026-03-10T12:00:00Z,genshin',
    'Acheron,64,character,guaranteed,2026-04-02T12:00:00Z,hsr',
  ].join('\n');

  const parsed = parsePullImport(csv, 'genshin');
  assert.equal(parsed.format, 'csv');
  assert.equal(parsed.entries.length, 2);

  const existing: PullHistoryEntry[] = [
    {
      id: 'existing-1',
      gameId: 'genshin',
      bannerType: 'character',
      itemName: 'Furina',
      pity: 76,
      result: 'won',
      pulledAt: Date.parse('2026-03-10T12:00:00Z'),
      notes: '',
      createdAt: 0,
      updatedAt: 0,
    },
  ];

  const dedup = deduplicatePullImports(parsed.entries, existing);
  assert.equal(dedup.duplicateCount, 1);
  assert.equal(dedup.unique.length, 1);
  assert.equal(dedup.unique[0].itemName, 'Acheron');
});

test('pullImport.ts: parses headerless CSV even when row contains "character" bannerType', () => {
  const csv = [
    'Furina,76,character,won,2026-03-10',
    'Acheron,24,character,won,2026-04-02,hsr',
  ].join('\n');

  const parsed = parsePullImport(csv, 'genshin');
  assert.equal(parsed.format, 'csv');
  assert.equal(parsed.entries.length, 2);
  const byName = new Map(parsed.entries.map((e) => [e.itemName, e]));
  assert.equal(byName.get('Furina')?.pity, 76);
  assert.equal(byName.get('Furina')?.gameId, 'genshin');
  assert.equal(byName.get('Acheron')?.pity, 24);
  assert.equal(byName.get('Acheron')?.gameId, 'hsr');
});

test('pullStats.ts: calculatePityDistribution computes buckets and banner averages', () => {
  const entries: PullHistoryEntry[] = [
    {
      id: '1',
      gameId: 'genshin',
      bannerType: 'character',
      itemName: 'EarlyChar',
      pity: 20,
      result: 'won',
      pulledAt: 1,
      notes: '',
      createdAt: 1,
      updatedAt: 1,
    },
    {
      id: '2',
      gameId: 'genshin',
      bannerType: 'character',
      itemName: 'HardChar',
      pity: 80,
      result: 'lost',
      pulledAt: 2,
      notes: '',
      createdAt: 2,
      updatedAt: 2,
    },
    {
      id: '3',
      gameId: 'hsr',
      bannerType: 'weapon',
      itemName: 'SoftLC',
      pity: 66,
      result: 'won',
      pulledAt: 3,
      notes: '',
      createdAt: 3,
      updatedAt: 3,
    },
  ];

  const dist = calculatePityDistribution(entries);
  const byId = new Map(dist.buckets.map((b) => [b.id, b]));
  assert.equal(byId.get('early')?.count, 1);
  assert.equal(byId.get('mid')?.count, 0);
  assert.equal(byId.get('soft')?.count, 1);
  assert.equal(byId.get('hard')?.count, 1);
  assert.equal(dist.characterAvgPity, 50);
  assert.equal(dist.weaponAvgPity, 66);
});

test('dashboardLayout.ts: sanitizeHiddenPanels deduplicates and drops unknown panel IDs', () => {
  const result = sanitizeHiddenPanels([
    'x_feed',
    'x_feed',
    'unknown_panel',
    'pull_history',
    123,
  ]);
  assert.deepEqual(result, ['x_feed', 'pull_history']);
  assert.equal(isPanelVisible('x_feed', result), false);
  assert.equal(isPanelVisible('timeline', result), true);
});

test('hsrWarp.ts: parseHsrWarpUrl validates official host and rejects SSRF URLs', () => {
  const valid = parseHsrWarpUrl(
    'https://public-operation-hkrpg-sg.hoyoverse.com/common/gacha_record/api/getGachaLog?authkey_ver=1&authkey=ABCDEF1234567890XYZ&game_biz=hkrpg_global&region=prod_official_asia'
  );
  assert.equal(valid.origin, 'https://public-operation-hkrpg-sg.hoyoverse.com');
  assert.equal(valid.authkey, 'ABCDEF1234567890XYZ');
  assert.equal(valid.region, 'prod_official_asia');

  assert.throws(
    () =>
      parseHsrWarpUrl(
        'https://evil.example.com/common/gacha_record/api/getGachaLog?authkey=ABCDEF1234567890XYZ'
      ),
    /bukan endpoint resmi/
  );

  assert.throws(
    () =>
      parseHsrWarpUrl(
        'https://public-operation-hkrpg-sg.hoyoverse.com/common/gacha_record/api/getGachaLog'
      ),
    /authkey/
  );
});

test('hsrWarp.ts: normalizeHsrWarpRecords computes chronological pity, 50/50 (including Celestial Invitation), and 75/25 LC loss', () => {
  const res = normalizeHsrWarpRecords(
    {
      '11': [
        // HoYoverse returns newest first; normalizer must sort by ID ascending
        { id: '1006', uid: '800123456', name: 'Pela', rank_type: '4', time: '2026-03-02 10:05:00' },
        { id: '1005', uid: '800123456', name: 'Pearl', rank_type: '5', time: '2026-03-02 10:04:00' },
        { id: '1004', uid: '800123456', name: 'Asta', rank_type: '4', time: '2026-03-02 10:03:00' },
        { id: '1003', uid: '800123456', name: 'Blade', rank_type: '5', time: '2026-03-02 10:02:00' },
        { id: '1002', uid: '800123456', name: 'Dan Heng', rank_type: '4', time: '2026-03-02 10:01:00' },
        { id: '1001', uid: '800123456', name: 'March 7th', rank_type: '4', time: '2026-03-02 10:00:00' },
      ],
      '12': [
        { id: '2002', uid: '800123456', name: 'Colors for Tomorrow', rank_type: '5', time: '2026-03-03 10:02:00' },
        { id: '2001', uid: '800123456', name: 'Moment of Victory', rank_type: '5', time: '2026-03-03 10:01:00' },
      ],
    },
    'prod_official_asia'
  );

  assert.equal(res.uid, '800123456');
  assert.equal(res.totalPullsScanned, 8);
  assert.equal(res.currentPityByBanner.character, 1);
  assert.equal(res.entries.length, 4);

  const byName = new Map(res.entries.map((e) => [e.itemName, e]));
  assert.equal(byName.get('Blade')?.pity, 3);
  assert.equal(byName.get('Blade')?.result, 'lost');
  assert.equal(byName.get('Pearl')?.pity, 2);
  assert.equal(byName.get('Pearl')?.result, 'guaranteed');
  assert.equal(byName.get('Moment of Victory')?.result, 'lost');
  assert.equal(byName.get('Colors for Tomorrow')?.result, 'guaranteed');
});

test('pullExcelImport.ts: parses Paimon.moe .xlsx workbook across Character, Weapon, and Standard sheets', () => {
  const wb = XLSX.utils.book_new();
  const charSheet = XLSX.utils.aoa_to_sheet([
    ['Type', 'Name', 'Time', '⭐', 'Pity', '#Roll', 'Group', 'Banner', 'Part', 'Guaranteed'],
    ['Weapon', 'Slingshot', '2026-01-01 10:00:00', 3, 1, 1, 1, 'Test Banner', '', ''],
    ['Character', 'Keqing', '2026-01-02 10:00:00', 5, 76, 76, 1, 'Test Banner', '', 'Lost 50/50'],
    ['Character', 'Furina', '2026-02-01 12:00:00', 5, 42, 42, 1, 'Test Banner', '', 'Guaranteed'],
  ]);
  const weapSheet = XLSX.utils.aoa_to_sheet([
    ['Type', 'Name', 'Time', '⭐', 'Pity', '#Roll', 'Group', 'Banner', 'Part', 'Guaranteed'],
    ['Weapon', 'Staff of Homa', '2026-02-05 14:00:00', 5, 64, 64, 1, 'Epitome Invocation', '', 'Won 50/50'],
  ]);
  const stdSheet = XLSX.utils.aoa_to_sheet([
    ['Type', 'Name', 'Time', '⭐', 'Pity', '#Roll', 'Group', 'Banner', 'Part'],
    ['Weapon', 'Skyward Pride', '2026-01-05 08:00:00', 5, 12, 12, 1, 'Wanderlust Invocation', ''],
  ]);
  const infoSheet = XLSX.utils.aoa_to_sheet([
    ['Paimon.moe Wish History Export', ''],
    ['Version', 4],
  ]);

  XLSX.utils.book_append_sheet(wb, charSheet, 'Character Event');
  XLSX.utils.book_append_sheet(wb, weapSheet, 'Weapon Event');
  XLSX.utils.book_append_sheet(wb, stdSheet, 'Standard');
  XLSX.utils.book_append_sheet(wb, infoSheet, 'Information');

  const arrayBuf = XLSX.write(wb, { type: 'array', bookType: 'xlsx' }) as ArrayBuffer;
  const parsed = parsePullExcelWorkbook(arrayBuf, 'hsr');

  assert.equal(parsed.format, 'paimon_moe_xlsx');
  assert.equal(parsed.entries.length, 4);
  assert.ok(parsed.entries.every((e) => e.gameId === 'genshin'));

  const byName = new Map(parsed.entries.map((e) => [e.itemName, e]));
  assert.equal(byName.get('Keqing')?.result, 'lost');
  assert.equal(byName.get('Keqing')?.pity, 76);
  assert.equal(byName.get('Furina')?.result, 'guaranteed');
  assert.equal(byName.get('Staff of Homa')?.bannerType, 'weapon');
  assert.equal(byName.get('Staff of Homa')?.result, 'won');
  assert.equal(byName.get('Skyward Pride')?.bannerType, 'standard');
  assert.equal(byName.get('Skyward Pride')?.result, 'standard');
});

test('pullStats.ts & pullIcons.ts: calculates separate banner breakdown and resolves Genshin/custom icons', async () => {
  const { calculateBannerBreakdown } = await import('../src/lib/pullStats');
  const { resolvePullItemIconUrls, normalizePullItemKey } = await import(
    '../src/lib/pullIcons'
  );

  const entries: PullHistoryEntry[] = [
    {
      id: 'c1',
      gameId: 'genshin',
      bannerType: 'character',
      itemName: 'Kamisato Ayaka',
      pity: 74,
      result: 'won',
      pulledAt: 1,
      notes: '',
      createdAt: 1,
      updatedAt: 1,
    },
    {
      id: 'w1',
      gameId: 'genshin',
      bannerType: 'weapon',
      itemName: 'Staff of Homa',
      pity: 64,
      result: 'won',
      pulledAt: 2,
      notes: '',
      createdAt: 2,
      updatedAt: 2,
    },
    {
      id: 's1',
      gameId: 'genshin',
      bannerType: 'standard',
      itemName: 'Skyward Pride',
      pity: 12,
      result: 'standard',
      pulledAt: 3,
      notes: '',
      createdAt: 3,
      updatedAt: 3,
    },
  ];

  const breakdown = calculateBannerBreakdown(entries);
  assert.equal(breakdown.character.totalFiveStars, 1);
  assert.equal(breakdown.character.averagePity, 74);
  assert.equal(breakdown.weapon.totalFiveStars, 1);
  assert.equal(breakdown.weapon.averagePity, 64);
  assert.equal(breakdown.standard.totalFiveStars, 1);
  assert.equal(breakdown.standard.averagePity, 12);

  const charUrls = resolvePullItemIconUrls('genshin', 'character', 'Kamisato Ayaka');
  assert.equal(
    charUrls[0],
    'https://paimon.moe/images/characters/kamisato_ayaka.png'
  );

  const weapUrls = resolvePullItemIconUrls('genshin', 'weapon', 'Staff of Homa');
  assert.equal(
    weapUrls[0],
    'https://paimon.moe/images/weapons/staff_of_homa.png'
  );

  const customUrls = resolvePullItemIconUrls('hsr', 'character', 'Acheron', {
    hsr: { [normalizePullItemKey('Acheron')]: 'https://example.com/acheron.png' },
  });
  assert.equal(customUrls[0], 'https://example.com/acheron.png');
});



