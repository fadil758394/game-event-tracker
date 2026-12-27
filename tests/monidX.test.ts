import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildXSearchQuery,
  fetchOfficialXFeed,
  formatCompactCount,
  isOfficialGameHandle,
  normalizeMonidXPosts,
  parseXSyndicationHtml,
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
  const unconfigured = await fetchOfficialXFeed({ apiKey: '', preferSyndication: false });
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
    preferSyndication: false,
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

test('monidX: parseXSyndicationHtml extracts timeline tweets sorted newest first', () => {
  const nextData = {
    props: {
      pageProps: {
        timeline: {
          entries: [
            {
              content: {
                tweet: {
                  id_str: '2000000000000000001',
                  full_text: 'Pinned older announcement',
                  created_at: 'Mon Dec 01 03:00:00 +0000 2026',
                  favorite_count: 50000,
                  retweet_count: 12000,
                  reply_count: 800,
                  user: { screen_name: 'houkaistarrail', name: '崩壊：スターレイル' },
                },
              },
            },
            {
              content: {
                tweet: {
                  id_str: '2000000000000000099',
                  full_text: 'Brand new HSR JP update!',
                  created_at: 'Sun Dec 27 09:00:00 +0000 2026',
                  favorite_count: 15000,
                  retweet_count: 4200,
                  reply_count: 310,
                  entities: {
                    media: [{ media_url_https: 'https://pbs.twimg.com/media/hsr_new.jpg' }],
                  },
                  user: { screen_name: 'houkaistarrail', name: '崩壊：スターレイル' },
                },
              },
            },
          ],
        },
      },
    },
  };
  const html = `<html><body><script id="__NEXT_DATA__" type="application/json">${JSON.stringify(nextData)}</script></body></html>`;

  const posts = parseXSyndicationHtml(html, 'hsr', 10);
  assert.equal(posts.length, 2);
  assert.equal(posts[0].id, '2000000000000000099');
  assert.equal(posts[0].authorHandle, 'houkaistarrail');
  assert.equal(posts[0].isOfficialAccount, true);
  assert.equal(posts[0].thumbnailUrl, 'https://pbs.twimg.com/media/hsr_new.jpg');
  assert.equal(posts[1].id, '2000000000000000001');
});

test('monidX: fetchOfficialXFeed prefers X Syndication and falls back to Monid on error', async () => {
  const calledUrls: string[] = [];
  const mockFallbackFetch = (async (url: RequestInfo | URL) => {
    const u = String(url);
    calledUrls.push(u);
    if (u.includes('syndication.twitter.com')) {
      return new Response('Rate limited', { status: 429 });
    }
    return new Response(
      JSON.stringify({
        output: {
          posts: [
            {
              id: '2000000000000000111',
              text: 'Fallback HSR JP Post',
              url: 'https://x.com/houkaistarrail/status/2000000000000000111',
              postedAt: '2026-12-27T08:00:00.000Z',
            },
          ],
        },
      }),
      { status: 200 }
    );
  }) as typeof fetch;

  const feed = await fetchOfficialXFeed({
    apiKey: 'monid_test_key',
    games: ['hsr'],
    fetchImpl: mockFallbackFetch,
  });

  assert.equal(feed.items.length, 1);
  assert.equal(feed.items[0].authorHandle, 'houkaistarrail');
  assert.equal(calledUrls[0].includes('syndication.twitter.com/srv/timeline-profile/screen-name/houkaistarrail'), true);
  assert.equal(calledUrls[1].includes('api.monid.ai/v1/run'), true);
});
