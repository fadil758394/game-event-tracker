import assert from 'node:assert/strict';
import test from 'node:test';
import {
  isPanelVisible,
  sanitizeHiddenPanels,
} from '../src/lib/dashboardLayout';
import {
  deduplicatePullImports,
  parsePullImport,
} from '../src/lib/pullImport';
import { calculatePityDistribution } from '../src/lib/pullStats';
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
