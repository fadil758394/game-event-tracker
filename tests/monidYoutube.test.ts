import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildGuideSearchQuery,
  fetchCharacterGuideVideos,
  fetchOfficialYoutubeFeed,
  formatCompactViews,
  formatVideoDuration,
  normalizeMonidYoutubeVideos,
  parseYoutubeRssXml,
} from '../src/lib/monidYoutube';

test('monidYoutube: formatCompactViews and formatVideoDuration format cleanly', () => {
  assert.equal(formatCompactViews(1_540_000), '1.5M views');
  assert.equal(formatCompactViews(42_300), '42.3K views');
  assert.equal(formatCompactViews(890), '890 views');
  assert.equal(formatVideoDuration(125), '2:05');
  assert.equal(formatVideoDuration(3665), '1:01:05');
});

test('monidYoutube: normalizeMonidYoutubeVideos parses channel and search outputs with thumbnail fallback', () => {
  const videos = normalizeMonidYoutubeVideos(
    {
      videos: [
        {
          id: 'vFJOAuxasZU',
          title: 'Version 3.8 Special Program',
          views: 517976,
          durationSeconds: 2710,
          postedAt: '2026-12-20T10:00:00.000Z',
          channel: { name: 'Honkai: Star Rail' },
        },
        {
          url: 'https://www.youtube.com/watch?v=abc123XYZ00',
          title: 'Character Trailer',
        },
      ],
    },
    { gameId: 'hsr', channelName: 'Honkai: Star Rail' }
  );

  assert.equal(videos.length, 2);
  assert.equal(videos[0].id, 'vFJOAuxasZU');
  assert.equal(videos[0].url, 'https://www.youtube.com/watch?v=vFJOAuxasZU');
  assert.equal(videos[0].views, 517976);
  assert.equal(videos[1].id, 'abc123XYZ00');
  assert.ok(videos[1].thumbnailUrl.includes('abc123XYZ00'));
});

test('monidYoutube: always sends maxCost: 0 to Monid /v1/run and handles unconfigured key gracefully', async () => {
  const unconfigured = await fetchCharacterGuideVideos('hsr', 'Castorice', {
    apiKey: '',
  });
  assert.equal(unconfigured.configured, false);
  assert.ok(unconfigured.fallbackSearchUrl.includes('Castorice'));

  const sentPayloads: Array<Record<string, unknown>> = [];
  const mockFetch = (async (_url: RequestInfo | URL, init?: RequestInit) => {
    const body = JSON.parse(String(init?.body ?? '{}')) as Record<string, unknown>;
    sentPayloads.push(body);
    return new Response(
      JSON.stringify({
        output: {
          videos: [
            {
              id: 'vid001',
              title: 'Castorice Complete Build Guide',
              views: 85000,
              durationSeconds: 740,
              postedAt: '2026-12-22T08:00:00.000Z',
              channel: { name: 'Guoba Certified' },
            },
          ],
        },
      }),
      { status: 200 }
    );
  }) as typeof fetch;

  const guides = await fetchCharacterGuideVideos('hsr', 'Castorice', {
    apiKey: 'monid_test_key',
    fetchImpl: mockFetch,
  });
  assert.equal(guides.configured, true);
  assert.equal(guides.items.length, 1);
  assert.equal(sentPayloads[0].maxCost, 0);
  assert.equal(sentPayloads[0].provider, 'sft');
  assert.equal(sentPayloads[0].endpoint, '/free/youtube/search');
  assert.equal(buildGuideSearchQuery('hsr', 'Castorice'), 'Castorice Honkai: Star Rail build guide');

  const feed = await fetchOfficialYoutubeFeed({
    apiKey: 'monid_test_key',
    games: ['genshin', 'hsr'],
    preferRss: false,
    fetchImpl: mockFetch,
  });
  assert.equal(feed.configured, true);
  assert.equal(feed.items.length, 2);
  assert.equal(sentPayloads[1].maxCost, 0);
  assert.equal(sentPayloads[1].endpoint, '/free/youtube/channel-videos');
});

test('monidYoutube: parseYoutubeRssXml parses official Atom feed entries cleanly', () => {
  const xml = `<?xml version="1.0" encoding="UTF-8"?>
  <feed xmlns:yt="http://www.youtube.com/xml/schemas/2015" xmlns:media="http://search.yahoo.com/mrss/">
    <entry>
      <yt:videoId>abcDEF12345</yt:videoId>
      <title>Ver.4.9 Trailer &amp; Livestream</title>
      <published>2026-12-27T09:00:00+00:00</published>
      <author><name>崩壊：スターレイル</name></author>
      <media:group>
        <media:thumbnail url="https://i.ytimg.com/vi/abcDEF12345/hqdefault.jpg" />
        <media:community><media:statistics views="123456" /></media:community>
      </media:group>
    </entry>
  </feed>`;
  const items = parseYoutubeRssXml(xml, { gameId: 'hsr', channelName: '崩壊：スターレイル' });
  assert.equal(items.length, 1);
  assert.equal(items[0].id, 'abcDEF12345');
  assert.equal(items[0].title, 'Ver.4.9 Trailer & Livestream');
  assert.equal(items[0].views, 123456);
  assert.equal(items[0].publishedAt, '2026-12-27T09:00:00+00:00');
});
