import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildPrefarmItemsFromCharacter,
  groupPrefarmItemsByCategory,
  mergePrefarmProgress,
} from '../src/lib/prefarm';
import type { PrefarmCharacterDetail } from '../src/types/event';
import { parseSilverPalacePotentialBreaks } from '../scripts/scraper/prefarm/silverPalace';
import {
  mapDomainDayNamesToNumbers,
  shouldFetchCharacterDetail,
} from '../scripts/scraper/prefarm/types';

test('mapDomainDayNamesToNumbers maps weekdays and omits Sunday', () => {
  assert.deepEqual(
    mapDomainDayNamesToNumbers(['monday', 'thursday', 'sunday']),
    [1, 4]
  );
  assert.deepEqual(
    mapDomainDayNamesToNumbers(['Wednesday', 'Saturday', 'Sunday']),
    [3, 6]
  );
  assert.deepEqual(mapDomainDayNamesToNumbers([]), []);
});

test('shouldFetchCharacterDetail respects incremental rules', () => {
  const now = Date.UTC(2026, 11, 30);
  const oldRelease = now - 90 * 24 * 60 * 60 * 1000;
  const recentRelease = now - 10 * 24 * 60 * 60 * 1000;

  assert.equal(shouldFetchCharacterDetail(undefined, { nowMs: now }), true);
  assert.equal(
    shouldFetchCharacterDetail(
      {
        id: '10000002',
        gameId: 'genshin',
        name: 'Ayaka',
        rarity: 5,
        domainDays: [2, 5],
        hasCompleteMaterials: true,
        isBeta: false,
        releaseAt: oldRelease,
      },
      { releaseAt: oldRelease, nowMs: now }
    ),
    false
  );
  assert.equal(
    shouldFetchCharacterDetail(
      {
        id: '10000099',
        gameId: 'genshin',
        name: 'BetaChar',
        rarity: 5,
        domainDays: [],
        hasCompleteMaterials: true,
        isBeta: true,
        releaseAt: oldRelease,
      },
      { isBeta: true, nowMs: now }
    ),
    true
  );
  assert.equal(
    shouldFetchCharacterDetail(
      {
        id: '10000100',
        gameId: 'genshin',
        name: 'NewChar',
        rarity: 5,
        domainDays: [1, 4],
        hasCompleteMaterials: true,
        isBeta: false,
        releaseAt: recentRelease,
      },
      { releaseAt: recentRelease, nowMs: now }
    ),
    true
  );
  assert.equal(
    shouldFetchCharacterDetail(
      {
        id: 'sp-char',
        gameId: 'silver_palace',
        name: 'Bentham',
        rarity: 4,
        domainDays: [],
        hasCompleteMaterials: false,
      },
      { nowMs: now }
    ),
    true
  );
});

test('buildPrefarmItemsFromCharacter computes accurate Genshin totals across presets', () => {
  const detail: PrefarmCharacterDetail = {
    id: '10000002',
    gameId: 'genshin',
    name: 'Kamisato Ayaka',
    rarity: 5,
    element: 'Cryo',
    domainDays: [2, 5],
    hasCompleteMaterials: true,
    ascensionCosts: {
      '1': [
        { materialId: 'local', count: 3 },
        { materialId: '202', count: 20000 },
      ],
      '2': [
        { materialId: 'boss', count: 2 },
        { materialId: 'local', count: 10 },
      ],
      '6': [
        { materialId: 'boss', count: 20 },
        { materialId: 'local', count: 60 },
      ],
    },
    skillTracks: [
      {
        id: 'talent_1',
        label: 'Normal Attack',
        maxLevel: 10,
        levels: {
          '2': [{ materialId: 'book_green', count: 3 }],
          '9': [{ materialId: 'weekly', count: 2 }],
          '10': [
            { materialId: 'crown', count: 1 },
            { materialId: 'weekly', count: 2 },
          ],
        },
      },
    ],
    extraCosts: [],
    materials: {
      boss: { id: 'boss', name: 'Perpetual Heart', category: 'boss', rarity: 4 },
      local: { id: 'local', name: 'Sakura Bloom', category: 'specialty', rarity: 1 },
      book_green: {
        id: 'book_green',
        name: 'Teachings of Elegance',
        category: 'talent',
        rarity: 2,
      },
      weekly: { id: 'weekly', name: 'Bloodjade Branch', category: 'weekly', rarity: 5 },
      crown: { id: 'crown', name: 'Crown of Insight', category: 'talent', rarity: 5 },
      '202': { id: '202', name: 'Mora', category: 'currency', rarity: 3 },
    },
    defaultMaxTotals: [],
  };

  const full = buildPrefarmItemsFromCharacter(detail, { preset: 'full' });
  const byId = new Map(full.items.map((i) => [i.id, i.target]));
  assert.equal(byId.get('boss'), 22);
  assert.equal(byId.get('local'), 73);
  assert.equal(byId.get('weekly'), 4);
  assert.equal(byId.get('crown'), 1);
  assert.equal(byId.get('104003'), 419); // auto Hero's Wit

  const rec = buildPrefarmItemsFromCharacter(detail, { preset: 'recommended' });
  const recMap = new Map(rec.items.map((i) => [i.id, i.target]));
  assert.equal(recMap.get('crown'), undefined); // 9/9/9 needs no Crown
  assert.equal(recMap.get('weekly'), 2);

  const ascOnly = buildPrefarmItemsFromCharacter(detail, { preset: 'ascension' });
  const ascMap = new Map(ascOnly.items.map((i) => [i.id, i.target]));
  assert.equal(ascMap.get('book_green'), undefined);
  assert.equal(ascMap.get('boss'), 22);
});

test('mergePrefarmProgress preserves existing current progress clamped to new target', () => {
  const oldItems = [
    { id: 'boss', label: 'Boss Drop', current: 30, target: 46 },
    { id: 'local', label: 'Local Specialty', current: 168, target: 168 },
  ];
  const nextItems = [
    { id: 'boss', label: 'Boss Drop', current: 0, target: 46 },
    { id: 'local', label: 'Local Specialty', current: 0, target: 100 },
    { id: 'new_mat', label: 'New Material', current: 0, target: 12 },
  ];

  const merged = mergePrefarmProgress(oldItems, nextItems);
  assert.equal(merged[0].current, 30);
  assert.equal(merged[1].current, 100); // clamped to new target
  assert.equal(merged[2].current, 0);
});

test('groupPrefarmItemsByCategory orders categories consistently', () => {
  const groups = groupPrefarmItemsByCategory([
    { id: 'mora', label: 'Mora', current: 0, target: 1000, category: 'currency' },
    { id: 'boss', label: 'Boss', current: 0, target: 46, category: 'boss' },
    { id: 'spec', label: 'Spec', current: 0, target: 168, category: 'specialty' },
  ]);
  assert.deepEqual(
    groups.map((g) => g.category),
    ['boss', 'specialty', 'currency']
  );
});

test('parseSilverPalacePotentialBreaks extracts stages, items, and currency', () => {
  const sampleWikitext = `
| colspan="5" | '''Potential Break (0 → 1):''' Rectified High-Temp Concentrate × 1, Golden Bough Mistletoe × 3, 6,000 Ounces
| colspan="5" | '''Potential Break (1 → 2):''' Rectified High-Temp Concentrate × 2, Golden Bough Mistletoe × 5, 18,000 Ounces
`;
  const { ascensionCosts, materials } =
    parseSilverPalacePotentialBreaks(sampleWikitext);

  assert.equal(Object.keys(ascensionCosts).length, 2);
  assert.equal(ascensionCosts['1'].length, 3);
  assert.equal(materials['ounces']?.category, 'currency');
  assert.equal(materials['golden-bough-mistletoe']?.category, 'specialty');
  const ouncesStage2 = ascensionCosts['2'].find((e) => e.materialId === 'ounces');
  assert.equal(ouncesStage2?.count, 18000);
});
