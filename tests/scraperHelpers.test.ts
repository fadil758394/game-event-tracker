import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildEventId,
  buildRedeemCodeId,
  inferCategory,
  parseAsiaDate,
  slugify,
} from '../scripts/scraper/types';

test('scraperTypes: slugify normalizes accents, symbols, and truncates safely', () => {
  assert.equal(slugify('Version 6.2: "Luna" Event!'), 'version-6-2-luna-event');
  assert.equal(slugify('Café & Résumé'), 'cafe-resume');
  assert.ok(slugify('a'.repeat(120)).length <= 72);
});

test('scraperTypes: buildRedeemCodeId generates deterministic uppercase Firestore ID', () => {
  assert.equal(
    buildRedeemCodeId('genshin', '  ab12-cd34! '),
    'auto_genshin_AB12-CD34'
  );
  assert.equal(buildRedeemCodeId('hsr', '   '), 'auto_hsr_CODE');
});

test('scraperTypes: buildEventId appends Asia year-month for short recurring titles', () => {
  const startUtc = Date.parse('2026-12-29T02:00:00Z'); // 2026-12-29 10:00 UTC+8
  assert.equal(
    buildEventId('genshin', 'Spiral Abyss', startUtc),
    'genshin_spiral-abyss_2026-12'
  );
  assert.equal(
    buildEventId('hsr', 'A Very Long Unique Flagship Event Name', startUtc),
    'hsr_a-very-long-unique-flagship-event-name'
  );
});

test('scraperTypes: parseAsiaDate converts date-only strings using UTC+8 defaults', () => {
  const start = parseAsiaDate('December 29, 2026', 'start');
  const end = parseAsiaDate('December 29, 2026', 'end');

  assert.equal(start, Date.parse('2026-12-29T02:00:00Z')); // 10:00 UTC+8
  assert.equal(end, Date.parse('2026-12-29T15:59:00Z')); // 23:59 UTC+8
  assert.equal(parseAsiaDate('TBA', 'start'), null);
  assert.equal(parseAsiaDate('Indefinite', 'end'), null);
});

test('scraperTypes: parseAsiaDate preserves explicit timezones and timestamps', () => {
  assert.equal(
    parseAsiaDate('2026-12-29T08:00:00Z', 'start'),
    Date.parse('2026-12-29T08:00:00Z')
  );
  assert.equal(
    parseAsiaDate('2026-12-29 10:00 (Server Time)', 'start'),
    Date.parse('2026-12-29T02:00:00Z')
  );
});

test('scraperTypes: inferCategory maps event types accurately', () => {
  assert.equal(inferCategory('Version Update', '6.2 Maintenance'), 'maintenance');
  assert.equal(inferCategory('Character Event Wish'), 'banner');
  assert.equal(inferCategory('Endgame', 'Memory of Chaos'), 'endgame');
  assert.equal(inferCategory('Flagship Event', 'Lantern Rite'), 'event');
  assert.equal(inferCategory('Misc', 'Special Notice'), 'other');
});
