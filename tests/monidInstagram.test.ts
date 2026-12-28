import test from 'node:test';
import assert from 'node:assert/strict';
import {
  fetchOfficialInstagramFeed,
  formatCompactIgCount,
  normalizeMonidInstagramPosts,
} from '../src/lib/monidInstagram';

test('normalizeMonidInstagramPosts parses posts payload and sorts newest first', () => {
  const sample = {
    posts: [
      {
        id: 'ig_old',
        shortcode: 'OLD123',
        caption: 'Silver Palace teaser art',
        mediaType: 'image',
        imageUrl: 'https://cdn.example.com/sp_old.jpg',
        postedAt: '2026-12-27T08:00:00Z',
        likes: 4200,
        comments: 110,
      },
      {
        id: 'ig_new',
        shortcode: 'NEW456',
        caption: 'Silver Palace new trailer!',
        mediaType: 'video',
        thumbnailUrl: 'https://cdn.example.com/sp_new.jpg',
        postedAt: '2026-12-28T10:00:00Z',
        likes: 9800,
        comments: 310,
        views: 52000,
      },
    ],
  };

  const posts = normalizeMonidInstagramPosts(sample, 'silver_palace');
  assert.equal(posts.length, 2);
  assert.equal(posts[0].id, 'ig_new');
  assert.equal(posts[0].url, 'https://www.instagram.com/p/NEW456/');
  assert.equal(posts[0].imageUrl, 'https://cdn.example.com/sp_new.jpg');
  assert.equal(posts[0].views, 52000);
  assert.equal(posts[1].id, 'ig_old');
});

test('fetchOfficialInstagramFeed enforces maxCost: 0 on sft /free/instagram/posts and falls back on 400', async () => {
  const calls: Array<Record<string, unknown>> = [];
  const fakeFetch: typeof fetch = async (_url, init) => {
    const payload = JSON.parse(String(init?.body ?? '{}')) as Record<
      string,
      unknown
    >;
    calls.push(payload);
    const input = (payload.input ?? {}) as Record<string, unknown>;
    if ('body' in input && 'handle' in (input.body as Record<string, unknown>)) {
      return new Response(
        JSON.stringify({ message: 'expected username' }),
        { status: 400, headers: { 'Content-Type': 'application/json' } }
      );
    }
    return new Response(
      JSON.stringify({
        output: {
          posts: [
            {
              shortcode: 'ABC789',
              caption: 'Endfield Official Preview',
              mediaType: 'carousel',
              displayUrl: 'https://cdn.example.com/ef.jpg',
              postedAt: '2026-12-28T09:00:00Z',
              likes: 12000,
              comments: 400,
            },
          ],
        },
      }),
      { status: 200, headers: { 'Content-Type': 'application/json' } }
    );
  };

  const res = await fetchOfficialInstagramFeed({
    apiKey: 'monid_test_key',
    games: ['endfield'],
    fetchImpl: fakeFetch,
  });

  assert.equal(res.configured, true);
  assert.equal(calls.length, 2);
  assert.equal(calls[0].provider, 'sft');
  assert.equal(calls[0].endpoint, '/free/instagram/posts');
  assert.equal(calls[0].maxCost, 0);
  assert.equal(res.items.length, 1);
  assert.equal(res.items[0].handle, 'akendfieldofficial');
  assert.equal(res.items[0].imageUrl, 'https://cdn.example.com/ef.jpg');
});

test('formatCompactIgCount formats numbers cleanly', () => {
  assert.equal(formatCompactIgCount(null), null);
  assert.equal(formatCompactIgCount(950), '950');
  assert.equal(formatCompactIgCount(18400), '18.4K');
  assert.equal(formatCompactIgCount(2400000), '2.4M');
});
