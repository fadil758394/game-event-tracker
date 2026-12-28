import assert from 'node:assert/strict';
import test from 'node:test';
import {
  OFFICIAL_FACEBOOK_PAGES,
  fetchOfficialFacebookFeed,
  formatCompactCount,
  normalizeLitescrapeFacebookPosts,
} from '../src/lib/monidFacebook';

test('normalizeLitescrapeFacebookPosts parses Litescrape payload and sorts newest first', () => {
  const raw = {
    source_url: 'https://www.facebook.com/GenshinImpact.id/',
    posts: [
      {
        post_id: '101',
        url: 'https://www.facebook.com/GenshinImpact.id/posts/101',
        text: 'Post lama',
        creation_time: 1766000000,
        authors: [{ name: 'Genshin Impact Indonesia' }],
        media: [{ thumbnail: 'https://cdn.example.com/old.jpg' }],
        engagement: { likes: 1200, comments: 45, shares: 10 },
      },
      {
        post_id: '202',
        url: 'https://www.facebook.com/GenshinImpact.id/posts/202',
        text: 'Post terbaru event!',
        creation_time: 1766900000,
        authors: [{ name: 'Genshin Impact Indonesia' }],
        media: [{ image_url: 'https://cdn.example.com/new.jpg' }],
        engagement: { likes: 5400, comments: 210, shares: 88 },
      },
      {
        post_id: '202',
        url: 'https://www.facebook.com/GenshinImpact.id/posts/202',
        text: 'Duplikat',
        creation_time: 1766900000,
      },
    ],
  };

  const posts = normalizeLitescrapeFacebookPosts(raw, 'genshin');
  assert.equal(posts.length, 2);
  assert.equal(posts[0].id, '202');
  assert.equal(posts[0].text, 'Post terbaru event!');
  assert.equal(posts[0].imageUrl, 'https://cdn.example.com/new.jpg');
  assert.equal(posts[0].likes, 5400);
  assert.equal(posts[0].publishedAt, new Date(1766900000 * 1000).toISOString());
  assert.equal(posts[1].id, '101');
});

test('fetchOfficialFacebookFeed returns configured: false when API key is missing', async () => {
  const res = await fetchOfficialFacebookFeed({ apiKey: '' });
  assert.equal(res.configured, false);
  assert.deepEqual(res.items, []);
});

test('fetchOfficialFacebookFeed uses litescrape /facebook/page-posts and falls back on 400 or numeric profile ID', async () => {
  const calls: Array<{ endpoint: string; input: Record<string, unknown> }> = [];

  const fakeFetch: typeof fetch = async (_url, init) => {
    const parsed = JSON.parse(String(init?.body ?? '{}')) as {
      provider: string;
      endpoint: string;
      maxCost: number;
      input: Record<string, unknown>;
    };
    assert.equal(parsed.provider, 'litescrape');
    assert.ok(parsed.maxCost > 0);
    calls.push({ endpoint: parsed.endpoint, input: parsed.input });

    // Simulasi 400 pada query untuk SilverPalaceID agar fallback ke body
    if (
      parsed.endpoint === '/facebook/page-posts' &&
      'queryParams' in parsed.input &&
      (parsed.input.queryParams as { handle?: string }).handle === 'SilverPalaceID'
    ) {
      return new Response(JSON.stringify({ message: 'Use body' }), {
        status: 400,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    // Simulasi /page-posts kosong untuk numeric ID Endfield agar fallback ke /profile-posts
    if (
      parsed.endpoint === '/facebook/page-posts' &&
      (parsed.input.queryParams as { handle?: string } | undefined)?.handle ===
        OFFICIAL_FACEBOOK_PAGES.endfield.handle
    ) {
      return new Response(JSON.stringify({ output: { posts: [] } }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    return new Response(
      JSON.stringify({
        output: {
          posts: [
            {
              post_id: `${parsed.endpoint}-post-1`,
              url: 'https://www.facebook.com/post/1',
              text: `Halo dari ${parsed.endpoint}`,
              creation_time: 1766950000,
            },
          ],
        },
      }),
      {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      }
    );
  };

  const res = await fetchOfficialFacebookFeed({
    apiKey: 'test-key',
    games: ['silver_palace', 'endfield'],
    perGameLimit: 3,
    fetchImpl: fakeFetch,
  });

  assert.equal(res.configured, true);
  assert.equal(res.items.length, 2);
  assert.equal(Object.keys(res.sourceErrors).length, 0);
  assert.ok(calls.some((c) => c.endpoint === '/facebook/page-posts' && 'body' in c.input));
  assert.ok(calls.some((c) => c.endpoint === '/facebook/profile-posts'));
});

test('formatCompactCount formats thousands and millions cleanly', () => {
  assert.equal(formatCompactCount(null), null);
  assert.equal(formatCompactCount(450), '450');
  assert.equal(formatCompactCount(2500), '2.5K');
  assert.equal(formatCompactCount(1_200_000), '1.2M');
});

test('normalizeLitescrapeFacebookPosts parses relative timestamps and keeps latest media-only posts', () => {
  const raw = {
    posts: [
      {
        post_id: 'old-pinned',
        url: 'https://www.facebook.com/SilverPalaceID/posts/old-pinned',
        text: 'Pinned lama',
        creation_time: 1700000000,
      },
      {
        post_id: 'latest-rel',
        url: 'https://www.facebook.com/SilverPalaceID/posts/latest-rel',
        text: '',
        time: '2h',
      },
    ],
  };

  const posts = normalizeLitescrapeFacebookPosts(raw, 'silver_palace');
  assert.equal(posts.length, 2);
  assert.equal(posts[0].id, 'latest-rel');
  assert.ok(posts[0].publishedAt && Number.isFinite(Date.parse(posts[0].publishedAt)));
});
