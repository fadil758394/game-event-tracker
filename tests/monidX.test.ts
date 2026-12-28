import assert from 'node:assert/strict';
import test from 'node:test';
import {
  fetchOfficialXFeed,
  formatCompactXCount,
  normalizeCrawl4AiXTweets,
} from '../src/lib/monidX';

test('normalizeCrawl4AiXTweets parses Crawl4AI payload and sorts newest first', () => {
  const raw = {
    tweets: [
      {
        id: '1001',
        text: 'Tweet lama',
        created_at: '2026-12-20T10:00:00Z',
        likes: 1500,
        retweets: 300,
        replies: 40,
        media: [{ media_url_https: 'https://pbs.twimg.com/media/old.jpg' }],
      },
      {
        id: '2002',
        text: '【予告番組】Ver.最新情報！',
        created_at: '2026-12-28T12:00:00Z',
        likes: 12000,
        retweets: 4500,
        replies: 320,
        media: [{ media_url_https: 'https://pbs.twimg.com/media/new.jpg' }],
      },
      {
        id: '2002',
        text: 'Duplikat',
        created_at: '2026-12-28T12:00:00Z',
      },
    ],
  };

  const items = normalizeCrawl4AiXTweets(raw, 'genshin');
  assert.equal(items.length, 2);
  assert.equal(items[0].id, '2002');
  assert.equal(items[0].authorHandle, 'Genshin_7');
  assert.equal(items[0].imageUrl, 'https://pbs.twimg.com/media/new.jpg');
  assert.equal(items[0].likes, 12000);
  assert.equal(items[0].url, 'https://x.com/Genshin_7/status/2002');
  assert.equal(items[1].id, '1001');
});

test('fetchOfficialXFeed returns configured: false when API key is missing', async () => {
  const res = await fetchOfficialXFeed({ apiKey: '' });
  assert.equal(res.configured, false);
  assert.deepEqual(res.items, []);
});

test('fetchOfficialXFeed sends crawl4ai /x/user-tweets with input.body and falls back to queryParams on 400', async () => {
  const calls: Array<Record<string, unknown>> = [];

  const fakeFetch: typeof fetch = async (_url, init) => {
    const parsed = JSON.parse(String(init?.body ?? '{}')) as {
      provider: string;
      endpoint: string;
      maxCost: number;
      input: Record<string, unknown>;
    };
    assert.equal(parsed.provider, 'crawl4ai');
    assert.equal(parsed.endpoint, '/x/user-tweets');
    assert.ok(parsed.maxCost > 0);
    calls.push(parsed.input);

    if ('body' in parsed.input) {
      return new Response(JSON.stringify({ message: 'Use queryParams' }), {
        status: 400,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    return new Response(
      JSON.stringify({
        output: {
          tweets: [
            {
              id: '99999',
              text: '最新イベント開催！',
              created_at: '2h',
              likes: 4200,
            },
          ],
        },
      }),
      { status: 200, headers: { 'Content-Type': 'application/json' } }
    );
  };

  const res = await fetchOfficialXFeed({
    apiKey: 'test-key',
    games: ['hsr'],
    perGameLimit: 5,
    fetchImpl: fakeFetch,
  });

  assert.equal(res.configured, true);
  assert.equal(res.items.length, 1);
  assert.equal(res.items[0].id, '99999');
  assert.equal(Object.keys(res.sourceErrors).length, 0);
  assert.ok(calls.some((c) => 'body' in c));
  assert.ok(calls.some((c) => 'queryParams' in c));
});

test('formatCompactXCount formats numbers cleanly', () => {
  assert.equal(formatCompactXCount(null), null);
  assert.equal(formatCompactXCount(850), '850');
  assert.equal(formatCompactXCount(4200), '4.2K');
  assert.equal(formatCompactXCount(2_500_000), '2.5M');
});

test('normalizeCrawl4AiXTweets reads Crawl4AI rows, extracts media_urls, and rejects non-JP HSR handles', () => {
  const raw = {
    rows: [
      {
        id: '3001',
        author: 'honkaistarrail',
        author_name: 'Honkai: Star Rail',
        text: 'English post that must be rejected',
        created: '2026-12-28T13:00:00Z',
        media_urls: ['https://pbs.twimg.com/media/en.jpg'],
      },
      {
        id: '3002',
        author: '@houkaistarrail',
        author_name: '崩壊：スターレイル',
        text: '日本語公式ポスト！',
        created: '2026-12-28T12:30:00Z',
        reposts: 1200,
        media_urls: ['https://pbs.twimg.com/media/jp-photo.jpg'],
      },
    ],
  };

  const items = normalizeCrawl4AiXTweets(raw, 'hsr');
  assert.equal(items.length, 1);
  assert.equal(items[0].id, '3002');
  assert.equal(items[0].authorHandle, 'houkaistarrail');
  assert.equal(items[0].imageUrl, 'https://pbs.twimg.com/media/jp-photo.jpg');
  assert.equal(items[0].retweets, 1200);
});
