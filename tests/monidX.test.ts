import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildXSearchQuery,
  fetchOfficialXFeed,
  formatCompactCount,
  isOfficialGameHandle,
  normalizeMonidXPosts,
} from '../src/lib/monidX';

test('monidX: formatCompactCount and isOfficialGameHandle work accurately', () => {
  assert.equal(formatCompactCount(1_250_000), '1.3M');
  assert.equal(formatCompactCount(14_600), '14.6K');
  assert.equal(formatCompactCount(320), '320');
  assert.equal(formatCompactCount(null), null);

  assert.equal(isOfficialGameHandle('genshin', '@Genshin_7'), true);
  assert.equal(isOfficialGameHandle('genshin', 'GenshinImpact'), false);
  assert.equal(isOfficialGameHandle('hsr', 'houkaistarrail'), true);
  assert.equal(isOfficialGameHandle('hsr', 'honkaistarrail'), false);
  assert.equal(isOfficialGameHandle('hsr', 'random_player'), false);
  assert.equal(isOfficialGameHandle('endfield', 'AKEndfieldJP'), true);
  assert.equal(isOfficialGameHandle('endfield', 'AKEndfieldID'), false);
  assert.equal(isOfficialGameHandle('silver_palace', 'SilverPalace_JA'), true);
  assert.equal(isOfficialGameHandle('silver_palace', 'SilverPalaceIDN'), false);
});

test('monidX: normalizeMonidXPosts parses posts, extracts handle from URL, and flags official accounts', () => {
  const posts = normalizeMonidXPosts(
    {
      posts: [
        {
          id: '1900000000000000001',
          text: 'Version 3.8 Special Program starts soon!',
          url: 'https://x.com/houkaistarrail/status/1900000000000000001',
          date: '2026-12-26T10:00:00.000Z',
          likes: 12500,
          reposts: 3400,
          comments: 820,
          views: 450000,
          thumbnailUrl: 'https://pbs.twimg.com/media/example.jpg',
        },
        {
          url: 'https://x.com/fan_account/status/1900000000000000002',
          content: 'Hype for @houkaistarrail livestream!',
          likes: 45,
        },
      ],
    },
    'hsr'
  );

  assert.equal(posts.length, 2);
  assert.equal(posts[0].authorHandle, 'houkaistarrail');
  assert.equal(posts[0].isOfficialAccount, true);
  assert.equal(posts[0].likes, 12500);
  assert.equal(posts[1].id, '1900000000000000002');
  assert.equal(posts[1].authorHandle, 'fan_account');
  assert.equal(posts[1].isOfficialAccount, false);
});

test('monidX: always sends maxCost: 0 to /free/x/search with plain keyword query', async () => {
  const unconfigured = await fetchOfficialXFeed({ apiKey: '' });
  assert.equal(unconfigured.configured, false);
  assert.equal(unconfigured.items.length, 0);

  const sentPayloads: Array<Record<string, unknown>> = [];
  const mockFetch = (async (_url: RequestInfo | URL, init?: RequestInit) => {
    const body = JSON.parse(String(init?.body ?? '{}')) as Record<string, unknown>;
    sentPayloads.push(body);
    return new Response(
      JSON.stringify({
        output: {
          posts: [
            {
              id: '1900000000000000099',
              text: 'Official Genshin Update',
              url: 'https://x.com/Genshin_7/status/1900000000000000099',
              postedAt: '2026-12-27T01:00:00.000Z',
              likes: 9800,
            },
          ],
        },
      }),
      { status: 200 }
    );
  }) as typeof fetch;

  const feed = await fetchOfficialXFeed({
    apiKey: 'monid_test_key',
    games: ['genshin'],
    perGameLimit: 20,
    fetchImpl: mockFetch,
  });

  assert.equal(feed.configured, true);
  assert.equal(feed.items.length, 1);
  assert.equal(feed.items[0].isOfficialAccount, true);
  assert.equal(sentPayloads[0].provider, 'sft');
  assert.equal(sentPayloads[0].endpoint, '/free/x/search');
  assert.equal(sentPayloads[0].maxCost, 0);
  assert.equal(((sentPayloads[0].input as { body: { limit: number } }).body).limit, 10);

  const query = buildXSearchQuery('genshin');
  assert.equal(query, 'Genshin_7');
  assert.equal(query.includes('from:'), false);
  assert.equal(buildXSearchQuery('hsr'), 'houkaistarrail');
  assert.equal(buildXSearchQuery('endfield'), 'AKEndfieldJP');
  assert.equal(buildXSearchQuery('silver_palace'), 'SilverPalace_JA');
});
