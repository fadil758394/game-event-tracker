import test from 'node:test';
import assert from 'node:assert/strict';
import {
  extractDurationFromHoYoContent,
  isDuplicateEvent,
  mergeEventsWithoutOverlap,
} from '../scripts/scraper/sources/hoyolabEvents';
import { ScrapedEvent } from '../scripts/scraper/types';

const DAY_MS = 24 * 60 * 60 * 1000;
const BASE_START = Date.UTC(2026, 11, 29, 4, 0, 0);
const BASE_END = BASE_START + 14 * DAY_MS;

function makeEvent(overrides: Partial<ScrapedEvent>): ScrapedEvent {
  return {
    id: 'genshin_sample_2026-12',
    gameId: 'genshin',
    title: 'Sample Event',
    category: 'event',
    startTime: BASE_START,
    endTime: BASE_END,
    ...overrides,
  };
}

test('isDuplicateEvent: detects Fandom short title inside longer HoYoLAB announcement', () => {
  const fandom = makeEvent({
    id: 'genshin_the-wind-s-refrain-the-flower-s-name',
    title: "The Wind's Refrain, the Flower's Name",
  });
  const hoyo = makeEvent({
    id: 'genshin_the-wind-s-refrain-event-details',
    title:
      '"The Wind\'s Refrain, the Flower\'s Name" Event: Take Part to Obtain the Event-Exclusive Weapon',
  });

  assert.equal(isDuplicateEvent(fandom, hoyo), true);
});

test('isDuplicateEvent: detects colon-prefix series match (e.g. Stygian Onslaught)', () => {
  const fandom = makeEvent({
    id: 'genshin_stygian-onslaught-frostblade-clash',
    title: 'Stygian Onslaught: Frostblade Clash',
  });
  const hoyo = makeEvent({
    id: 'genshin_stygian-onslaught-event-disturbance',
    title: 'Stygian Onslaught Event: Disturbance-affected Ley Line challenges',
  });

  assert.equal(isDuplicateEvent(fandom, hoyo), true);
});

test('isDuplicateEvent: does NOT mark same-title rerun far apart in time as duplicate', () => {
  const oldRun = makeEvent({
    id: 'hsr_planar-fissure_2026-11',
    gameId: 'hsr',
    title: 'Planar Fissure',
    startTime: BASE_START - 45 * DAY_MS,
    endTime: BASE_START - 38 * DAY_MS,
  });
  const newRun = makeEvent({
    id: 'hsr_planar-fissure_2027-01',
    gameId: 'hsr',
    title: 'Planar Fissure',
    startTime: BASE_START,
    endTime: BASE_END,
  });

  assert.equal(isDuplicateEvent(oldRun, newRun), false);
});

test('mergeEventsWithoutOverlap: keeps primary event, fills missing imageUrl, and appends unique HoYoLAB events', () => {
  const primary: ScrapedEvent[] = [
    makeEvent({
      id: 'genshin_bequeathed-bounty',
      title: 'Bequeathed Bounty',
      imageUrl: undefined,
    }),
  ];

  const hoyo: ScrapedEvent[] = [
    makeEvent({
      id: 'genshin_bequeathed-bounty-event-details',
      title: '"Bequeathed Bounty" Event Details',
      imageUrl: 'https://sdk.hoyoverse.com/upload/ann/bequeathed.jpg',
    }),
    makeEvent({
      id: 'genshin_event-wish-angels-reverie',
      title: 'Event Wish "Angel\'s Reverie" - Boosted Drop Rate for Nicole',
      category: 'banner',
      imageUrl: 'https://sdk.hoyoverse.com/upload/ann/wish.jpg',
    }),
  ];

  const merged = mergeEventsWithoutOverlap(primary, hoyo);
  assert.equal(merged.length, 2);
  assert.equal(merged[0].id, 'genshin_bequeathed-bounty');
  assert.equal(
    merged[0].imageUrl,
    'https://sdk.hoyoverse.com/upload/ann/bequeathed.jpg'
  );
  assert.equal(merged[1].id, 'genshin_event-wish-angels-reverie');
  assert.equal(merged[1].category, 'banner');
});

test('extractDurationFromHoYoContent: parses explicit Phase 2 Event Wish range', () => {
  const html =
    '<p>Event Wish Duration &lt;t class="t_lc"&gt;2027/01/05 18:00&lt;/t&gt; — &lt;t class="t_lc"&gt;2027/01/26 14:59&lt;/t&gt;</p>';
  const duration = extractDurationFromHoYoContent(html);
  assert.ok(duration);
  assert.equal(duration.startTime, Date.parse('2027/01/05 18:00 GMT+0800'));
  assert.equal(duration.endTime, Date.parse('2027/01/26 14:59 GMT+0800'));
});

test('extractDurationFromHoYoContent: parses After Version update Phase 1 range with versionUpdateStartMs', () => {
  const html =
    '<p>After the Version 7.3 update — &lt;t class="t_lc"&gt;2027/01/05 17:59&lt;/t&gt;</p>';
  const versionStart = Date.parse('2026/12/16 11:00 GMT+0800');
  const duration = extractDurationFromHoYoContent(html, versionStart);
  assert.ok(duration);
  assert.equal(duration.startTime, versionStart);
  assert.equal(duration.endTime, Date.parse('2027/01/05 17:59 GMT+0800'));
});
