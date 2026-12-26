import assert from 'node:assert/strict';
import test from 'node:test';
import {
  STARTER_META_GUIDES,
  buildPrydwenExtractorSnippet,
  getPrydwenCharacterUrl,
  getPrydwenTeamUrl,
  getPrydwenTierListUrl,
  mergeGameMetaGuide,
  normalizeMetaTier,
  parseMetaImportPayload,
} from '../src/lib/metaGuides';

test('Prydwen deep-link URLs map correctly for all 4 games', () => {
  assert.equal(
    getPrydwenTierListUrl('genshin'),
    'https://www.prydwen.gg/genshin-impact/tier-list'
  );
  assert.equal(
    getPrydwenTierListUrl('hsr'),
    'https://www.prydwen.gg/star-rail/tier-list'
  );
  assert.equal(
    getPrydwenTeamUrl('endfield'),
    'https://www.prydwen.gg/arknights-endfield/team-tier-list'
  );
  assert.equal(
    getPrydwenTeamUrl('silver_palace'),
    'https://www.prydwen.gg/silver-palace/team-tier-list'
  );
  assert.equal(
    getPrydwenCharacterUrl('hsr', 'The Herta'),
    'https://www.prydwen.gg/star-rail/characters/the-herta'
  );
  assert.equal(
    getPrydwenCharacterUrl('silver_palace', 'Cynthia II'),
    'https://www.prydwen.gg/silver-palace/characters/cynthia-ii'
  );
});

test('normalizeMetaTier maps Prydwen and S/A/B tier strings cleanly', () => {
  assert.equal(normalizeMetaTier('T0'), 'T0');
  assert.equal(normalizeMetaTier('t0.5'), 'T0.5');
  assert.equal(normalizeMetaTier('Apex'), 'T0');
  assert.equal(normalizeMetaTier('S+'), 'T0');
  assert.equal(normalizeMetaTier('S'), 'T0.5');
  assert.equal(normalizeMetaTier('A'), 'T1');
  assert.equal(normalizeMetaTier('invalid'), 'Unranked');
});

test('parseMetaImportPayload validates and sanitizes JSON payloads', () => {
  const bad = parseMetaImportPayload('{not valid json');
  assert.equal(bad.ok, false);

  const empty = parseMetaImportPayload(JSON.stringify({ characters: [], teams: [] }));
  assert.equal(empty.ok, false);

  const valid = parseMetaImportPayload(
    JSON.stringify({
      sourceLabel: 'Prydwen.gg',
      sourceVersion: '2026-12-26',
      characters: [
        {
          name: 'Firefly',
          rarity: 5,
          element: 'Fire',
          role: 'DPS',
          tier: 'T0.5',
          build: {
            weapons: ['Whereabouts Should Dreams Rest'],
            sets: ['4pc Iron Cavalry Against the Scourge'],
            mainStats: ['Body: ATK%', 'Boots: SPD'],
            substats: ['Break Effect', 'SPD'],
            skillPriority: 'Ultimate > Skill',
            notes: 'Super Break DPS',
          },
        },
      ],
      teams: [
        {
          name: 'Firefly Super Break',
          tier: 'T0.5',
          archetype: 'Super Break',
          members: [
            { name: 'Firefly', role: 'Main DPS' },
            { name: 'Ruan Mei', role: 'Amplifier' },
          ],
        },
      ],
    })
  );

  assert.equal(valid.ok, true);
  if (valid.ok) {
    assert.equal(valid.data.characters.length, 1);
    assert.equal(valid.data.characters[0].id, 'firefly');
    assert.equal(valid.data.teams.length, 1);
    assert.equal(valid.data.teams[0].id, 'firefly-super-break');
  }
});

test('mergeGameMetaGuide preserves existing builds when incoming import omits build details', () => {
  const existing = STARTER_META_GUIDES.genshin;
  const incoming = parseMetaImportPayload(
    JSON.stringify({
      sourceLabel: 'Prydwen.gg (Browser Export)',
      sourceVersion: '2026-12-26',
      characters: [
        {
          id: 'mavuika',
          name: 'Mavuika',
          tier: 'T0',
          element: 'Unknown',
          role: 'DPS',
          build: { weapons: [], sets: [], mainStats: [], substats: [], skillPriority: '', notes: '' },
        },
        {
          id: 'varesa',
          name: 'Varesa',
          tier: 'T0.5',
          element: 'Electro',
          role: 'DPS',
          build: { weapons: [], sets: [], mainStats: [], substats: [], skillPriority: '', notes: '' },
        },
      ],
      teams: [],
    })
  );

  assert.equal(incoming.ok, true);
  if (!incoming.ok) return;

  const merged = mergeGameMetaGuide(existing, incoming.data, 'merge', 1700000000000);
  const mavuika = merged.characters.find((c) => c.id === 'mavuika');
  const varesa = merged.characters.find((c) => c.id === 'varesa');

  assert.ok(mavuika);
  assert.equal(mavuika.element, 'Pyro');
  assert.ok(mavuika.build.weapons.length > 0);
  assert.ok(varesa);
  assert.equal(varesa.tier, 'T0.5');
});

test('buildPrydwenExtractorSnippet includes target game slug, mode config, and valid JS syntax', () => {
  const full = buildPrydwenExtractorSnippet('endfield', 'tier_and_builds');
  assert.ok(full.includes('arknights-endfield'));
  assert.ok(full.includes('FETCH_BUILDS_LIMIT = 25'));
  assert.doesNotThrow(() => new Function(full));

  const single = buildPrydwenExtractorSnippet('silver_palace', 'single_character');
  assert.ok(single.includes('silver-palace'));
  assert.ok(single.includes("MODE = 'single_character'"));
  assert.doesNotThrow(() => new Function(single));

  const tierOnly = buildPrydwenExtractorSnippet('genshin', 'tier_only');
  assert.ok(tierOnly.includes('FETCH_BUILDS_LIMIT = 0'));
  assert.doesNotThrow(() => new Function(tierOnly));
});
