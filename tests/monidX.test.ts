import test from 'node:test';
import assert from 'node:assert/strict';
import {
  fetchOfficialXFeed,
  formatCompactXCount,
  isOfficialXPostForGame,
  normalizeLitescrapeXPosts,
} from '../src/lib/monidX';

test('normalizeLitescrapeXPosts parses Litescrape posts payload with media and sorts newest first', () => {
  const sample = {
    posts: [
      {
        id: '1900000001',
        text: '【原神】Ver.5.6 予告番組のお知らせ',
        url: 'https://x.com/Genshin_7/status/1900000001',
        created_at: 'Sat Dec 27 08:00:00 +0000 2026',
        author: { name: '原神（Genshin）公式', username: 'Genshin_7' },
        like_count: 12400,
        repost_count: 3500,
        reply_count: 210,
        view_count: 450000,
        media: [
          {
            type: 'photo',
            url: 'https://pbs.twimg.com/media/genshin_old.jpg',
            width: 1920,
            height: 1080,
          },
        ],
      },
      {
        id: '1900000002',
        text: '【原神】最新イベント開催中！',
        url: 'https://x.com/Genshin_7/status/1900000002',
        created_at: 'Sun Dec 28 09:30:00 +0000 2026',
        author: { name: '原神（Genshin）公式', username: 'Genshin_7' },
        like_count: 25100,
        repost_count: 6200,
        reply_count: 420,
        media: [
          {
            type: 'video',
            url: 'https://pbs.twimg.com/media/genshin_video_thumb.jpg',
            video_url: 'https://video.twimg.com/amplify_video/123/vid.mp4',
          },
        ],
      },
    ],
    pagination: { next_cursor: 'abc' },
  };

  const posts = normalizeLitescrapeXPosts(sample, 'genshin');
  assert.equal(posts.length, 2);
  assert.equal(posts[0].id, '1900000002');
  assert.equal(posts[0].authorHandle, 'Genshin_7');
  assert.equal(
    posts[0].imageUrl,
    'https://pbs.twimg.com/media/genshin_video_thumb.jpg'
  );
  assert.equal(posts[0].likes, 25100);
  assert.equal(posts[0].retweets, 6200);
  assert.equal(posts[1].id, '1900000001');
  assert.equal(posts[1].imageUrl, 'https://pbs.twimg.com/media/genshin_old.jpg');
  assert.equal(posts[1].views, 450000);
});

test('normalizeLitescrapeXPosts includes retweets from official JP timeline with repost metadata', () => {
  const sample = {
    posts: [
      {
        id: '2000000001',
        text: '【崩壊：スターレイル】Ver.3.8 公式PV公開！',
        author: { username: 'houkaistarrail', name: '崩壊：スターレイル' },
        created_at: 'Mon Dec 28 05:00:00 +0000 2026',
        like_count: 15200,
        repost_count: 4100,
        reply_count: 320,
        media: [{ type: 'photo', url: 'https://pbs.twimg.com/media/hsr_jp.jpg' }],
        url: 'https://x.com/houkaistarrail/status/2000000001',
      },
      {
        id: '2000000002',
        text: 'RT @HoYoLAB_JP: コラボキャンペーン開催中！',
        author: { username: 'houkaistarrail', name: '崩壊：スターレイル' },
        created_at: 'Mon Dec 28 06:00:00 +0000 2026',
        url: 'https://x.com/houkaistarrail/status/2000000002',
      },
      {
        id: '2000000003',
        text: 'RT @famitsu: スターレイル特集記事',
        is_repost: true,
        created_at: 'Mon Dec 28 07:00:00 +0000 2026',
        retweeted_tweet: {
          id: '2000000099',
          text: '【ファミ通】崩壊：スターレイル最新特集！',
          author: { username: 'famitsu', name: 'ファミ通.com' },
          url: 'https://x.com/famitsu/status/2000000099',
          like_count: 3200,
          media: [{ type: 'photo', url: 'https://pbs.twimg.com/media/famitsu_rt.jpg' }],
        },
      },
    ],
  };

  const posts = normalizeLitescrapeXPosts(sample, 'hsr');
  assert.equal(posts.length, 3);
  assert.equal(posts[0].id, '2000000003');
  assert.equal(posts[0].isRetweet, true);
  assert.equal(posts[0].retweetedByHandle, 'houkaistarrail');
  assert.equal(posts[0].authorHandle, 'famitsu');
  assert.equal(posts[0].authorName, 'ファミ通.com');
  assert.equal(posts[0].imageUrl, 'https://pbs.twimg.com/media/famitsu_rt.jpg');
  assert.equal(isOfficialXPostForGame(posts[0]), true);

  assert.equal(posts[1].id, '2000000002');
  assert.equal(posts[1].isRetweet, true);
  assert.equal(posts[1].retweetedByHandle, 'houkaistarrail');
  assert.equal(posts[1].authorHandle, 'HoYoLAB_JP');
  assert.equal(posts[1].text, 'コラボキャンペーン開催中！');
  assert.equal(isOfficialXPostForGame(posts[1]), true);

  assert.equal(posts[2].id, '2000000001');
  assert.equal(posts[2].isRetweet, undefined);
  assert.equal(
    isOfficialXPostForGame({
      gameId: 'hsr',
      authorHandle: 'honkaistarrail',
      url: 'https://x.com/honkaistarrail/status/2000000002',
    }),
    false
  );
});

test('fetchOfficialXFeed returns configured: false when API key is missing', async () => {
  const prev = process.env.MONID_API_KEY;
  delete process.env.MONID_API_KEY;
  try {
    const res = await fetchOfficialXFeed({ apiKey: '' });
    assert.equal(res.configured, false);
    assert.deepEqual(res.items, []);
  } finally {
    if (prev !== undefined) process.env.MONID_API_KEY = prev;
  }
});

test('fetchOfficialXFeed sends litescrape /x/user-posts with input.queryParams and falls back to body on 400', async () => {
  const calls: Array<Record<string, unknown>> = [];
  const fakeFetch: typeof fetch = async (_url, init) => {
    const payload = JSON.parse(String(init?.body ?? '{}')) as Record<
      string,
      unknown
    >;
    calls.push(payload);
    const input = (payload.input ?? {}) as Record<string, unknown>;
    if ('queryParams' in input) {
      return new Response(
        JSON.stringify({ message: 'expected body instead of queryParams' }),
        { status: 400, headers: { 'Content-Type': 'application/json' } }
      );
    }
    return new Response(
      JSON.stringify({
        output: {
          posts: [
            {
              id: '88888',
              text: '崩壊：スターレイル 公式最新情報',
              url: 'https://x.com/houkaistarrail/status/88888',
              created_at: 'Mon Dec 28 06:00:00 +0000 2026',
              author: { username: 'houkaistarrail', name: '崩壊：スターレイル' },
              like_count: 9900,
              repost_count: 2100,
              media: [
                {
                  type: 'photo',
                  url: 'https://pbs.twimg.com/media/hsr_fallback.jpg',
                },
              ],
            },
          ],
        },
      }),
      { status: 200, headers: { 'Content-Type': 'application/json' } }
    );
  };

  const res = await fetchOfficialXFeed({
    apiKey: 'monid_test_key',
    games: ['hsr'],
    fetchImpl: fakeFetch,
  });

  assert.equal(res.configured, true);
  assert.equal(calls.length, 2);
  assert.equal(calls[0].provider, 'litescrape');
  assert.equal(calls[0].endpoint, '/x/user-posts');
  assert.deepEqual(calls[0].input, {
    queryParams: { username: 'houkaistarrail' },
  });
  assert.deepEqual(calls[1].input, {
    body: { username: 'houkaistarrail' },
  });
  assert.equal(res.items.length, 1);
  assert.equal(res.items[0].gameId, 'hsr');
  assert.equal(res.items[0].imageUrl, 'https://pbs.twimg.com/media/hsr_fallback.jpg');
});

test('formatCompactXCount formats numbers cleanly', () => {
  assert.equal(formatCompactXCount(null), null);
  assert.equal(formatCompactXCount(850), '850');
  assert.equal(formatCompactXCount(12400), '12.4K');
  assert.equal(formatCompactXCount(1500000), '1.5M');
});
