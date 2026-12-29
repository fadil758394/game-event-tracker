import { GAMES, GAME_ORDER } from '@/lib/games';
import { GameId } from '@/types/event';

export interface XPostItem {
  id: string;
  gameId: GameId;
  authorName: string;
  authorHandle: string;
  profileUrl: string;
  text: string;
  url: string;
  imageUrl: string | null;
  publishedAt: string | null;
  likes: number | null;
  retweets: number | null;
  replies: number | null;
  views: number | null;
  isRetweet?: boolean;
  retweetedByHandle?: string | null;
}

export interface XFeedResponse {
  configured: boolean;
  cached: boolean;
  fetchedAt: number;
  items: XPostItem[];
  sourceErrors: Partial<Record<GameId, string>>;
  savedToFirestore?: boolean;
}

export interface OfficialXAccountConfig {
  handle: string;
  displayName: string;
  profileUrl: string;
}

export const OFFICIAL_X_ACCOUNTS: Record<GameId, OfficialXAccountConfig> = {
  genshin: {
    handle: GAMES.genshin.xHandle,
    displayName: '原神（Genshin）公式',
    profileUrl: GAMES.genshin.xProfileUrl,
  },
  hsr: {
    handle: GAMES.hsr.xHandle,
    displayName: '崩壊：スターレイル',
    profileUrl: GAMES.hsr.xProfileUrl,
  },
  endfield: {
    handle: GAMES.endfield.xHandle,
    displayName: 'アークナイツ：エンドフィールド',
    profileUrl: GAMES.endfield.xProfileUrl,
  },
  silver_palace: {
    handle: GAMES.silver_palace.xHandle,
    displayName: '白銀の城【公式】',
    profileUrl: GAMES.silver_palace.xProfileUrl,
  },
};

const MONID_RUN_URL = 'https://api.monid.ai/v1/run';
// Litescrape /x/user-posts berharga $0.00015 per call; maxCost menjaga batas aman saldo
const LITESCRAPE_X_MAX_COST_USD = 0.005;

function toNumberOrNull(value: unknown): number | null {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value === 'string') {
    const cleaned = value.replace(/[,\s]/g, '');
    const parsed = Number(cleaned);
    if (Number.isFinite(parsed)) return parsed;
  }
  return null;
}

function parseRelativeTimeMs(text: string, nowMs: number): number | null {
  const lower = text.trim().toLowerCase();
  if (!lower) return null;
  if (lower === 'just now' || lower === 'now') return nowMs;
  if (lower.startsWith('yesterday')) return nowMs - 24 * 60 * 60 * 1000;
  const m = lower.match(
    /^(\d+)\s*(s|sec|secs|m|min|mins|h|hr|hrs|d|day|days|w|wk|wks)\b/
  );
  if (!m) return null;
  const qty = Number(m[1]);
  const unit = m[2];
  if (!Number.isFinite(qty) || qty < 0) return null;
  if (unit.startsWith('s')) return nowMs - qty * 1000;
  if (unit.startsWith('m')) return nowMs - qty * 60 * 1000;
  if (unit.startsWith('h')) return nowMs - qty * 60 * 60 * 1000;
  if (unit.startsWith('d')) return nowMs - qty * 24 * 60 * 60 * 1000;
  if (unit.startsWith('w')) return nowMs - qty * 7 * 24 * 60 * 60 * 1000;
  return null;
}

function normalizeTimestamp(
  value: unknown,
  nowMs: number = Date.now()
): string | null {
  if (typeof value === 'number' && Number.isFinite(value) && value > 0) {
    const ms = value < 1e12 ? value * 1000 : value;
    const d = new Date(ms);
    return Number.isFinite(d.getTime()) ? d.toISOString() : null;
  }
  if (typeof value === 'string') {
    const trimmed = value.trim();
    if (!trimmed) return null;
    if (/^\d{9,13}$/.test(trimmed)) {
      return normalizeTimestamp(Number(trimmed), nowMs);
    }
    const relMs = parseRelativeTimeMs(trimmed, nowMs);
    if (relMs !== null) {
      return new Date(relMs).toISOString();
    }
    const parsed = Date.parse(trimmed);
    if (Number.isFinite(parsed)) {
      return new Date(parsed).toISOString();
    }
    return trimmed;
  }
  return null;
}

function extractTweetIdFromUrl(url: string): string | null {
  const m = url.match(/\/status(?:es)?\/(\d+)/i);
  return m ? m[1] : null;
}

function extractHandleFromUrl(url: string): string | null {
  const m = url.match(/(?:x\.com|twitter\.com)\/([A-Za-z0-9_]{1,30})\/status/i);
  if (!m) return null;
  const h = m[1];
  if (h.toLowerCase() === 'i' || h.toLowerCase() === 'web') return null;
  return h;
}

function isRenderableImageUrl(value: unknown): value is string {
  if (typeof value !== 'string') return false;
  const trimmed = value.trim();
  if (!/^https?:\/\//i.test(trimmed)) return false;
  // Jangan pilih URL stream video (.mp4 / .m3u8) sebagai tag <img>
  if (/\.(mp4|m3u8|webm)(\?|$)/i.test(trimmed)) return false;
  if (/^https?:\/\/video\.twimg\.com\//i.test(trimmed)) return false;
  return true;
}

/**
 * Memastikan tweet benar-benar berasal dari akun JP resmi game terkait
 * (menolak akun bahasa lain seperti @honkaistarrail EN atau @honkaisr_id).
 */
export function isOfficialXPostForGame(
  post: Pick<
    XPostItem,
    'gameId' | 'authorHandle' | 'url' | 'isRetweet' | 'retweetedByHandle'
  >,
  gameId: GameId = post.gameId
): boolean {
  const expected = OFFICIAL_X_ACCOUNTS[gameId]?.handle.toLowerCase();
  if (!expected) return false;

  if (post.isRetweet) {
    const rtBy = (post.retweetedByHandle || '')
      .trim()
      .replace(/^@/, '')
      .toLowerCase();
    return rtBy === expected;
  }

  const handle = (post.authorHandle || '').trim().replace(/^@/, '').toLowerCase();
  if (!handle || handle !== expected) {
    return false;
  }

  const urlHandle = post.url ? extractHandleFromUrl(post.url) : null;
  if (urlHandle && urlHandle.toLowerCase() !== expected) {
    return false;
  }

  return true;
}

function extractImageUrl(raw: Record<string, unknown>): string | null {
  const directCandidates = [
    raw.imageUrl,
    raw.image_url,
    raw.thumbnail,
    raw.thumbnailUrl,
    raw.thumbnail_url,
    raw.video_thumbnail,
    raw.media_url_https,
    raw.media_url,
    raw.photo_url,
  ];
  for (const c of directCandidates) {
    if (isRenderableImageUrl(c)) {
      return c.trim();
    }
  }

  const pickFromObj = (obj: unknown): string | null => {
    if (isRenderableImageUrl(obj)) {
      return obj.trim();
    }
    if (!obj || typeof obj !== 'object') return null;
    const m = obj as Record<string, unknown>;
    const candidates = [
      m.media_url_https,
      m.media_url,
      m.preview_image_url,
      m.thumbnail_url,
      m.thumbnailUrl,
      m.thumbnail,
      m.image_url,
      m.imageUrl,
      m.photo_url,
      m.url,
      m.src,
    ];
    for (const c of candidates) {
      if (isRenderableImageUrl(c)) {
        return c.trim();
      }
    }
    return null;
  };

  const entities =
    raw.entities && typeof raw.entities === 'object'
      ? (raw.entities as Record<string, unknown>)
      : null;
  const extEntities =
    raw.extended_entities && typeof raw.extended_entities === 'object'
      ? (raw.extended_entities as Record<string, unknown>)
      : null;

  const mediaCandidates = [
    raw.media,
    raw.media_urls,
    raw.image_urls,
    raw.photos,
    raw.images,
    raw.attachments,
    extEntities?.media,
    entities?.media,
  ];

  for (const media of mediaCandidates) {
    if (Array.isArray(media)) {
      for (const item of media) {
        const found = pickFromObj(item);
        if (found) return found;
      }
    } else if (media && typeof media === 'object') {
      const found = pickFromObj(media);
      if (found) return found;
      const obj = media as Record<string, unknown>;
      const nested =
        obj.photos ?? obj.images ?? obj.videos ?? obj.items ?? obj.urls;
      if (Array.isArray(nested)) {
        for (const item of nested) {
          const nestedFound = pickFromObj(item);
          if (nestedFound) return nestedFound;
        }
      }
    }
  }

  return null;
}

export function sortXPostsDesc(items: XPostItem[]): XPostItem[] {
  return [...items].sort((a, b) => {
    const ta = a.publishedAt ? Date.parse(a.publishedAt) : NaN;
    const tb = b.publishedAt ? Date.parse(b.publishedAt) : NaN;
    if (Number.isFinite(ta) && Number.isFinite(tb)) return tb - ta;
    if (Number.isFinite(tb)) return 1;
    if (Number.isFinite(ta)) return -1;
    return 0;
  });
}

export function formatCompactXCount(value: number | null): string | null {
  if (value === null || !Number.isFinite(value) || value < 0) return null;
  if (value >= 1_000_000) return `${(value / 1_000_000).toFixed(1)}M`;
  if (value >= 1_000) return `${(value / 1_000).toFixed(1)}K`;
  return String(Math.round(value));
}

export function normalizeLitescrapeXPosts(
  rawOutput: unknown,
  gameId: GameId
): XPostItem[] {
  const cfg = OFFICIAL_X_ACCOUNTS[gameId];
  const expectedHandleLower = cfg.handle.toLowerCase();
  let list: unknown[] = [];

  if (Array.isArray(rawOutput)) {
    list = rawOutput;
  } else if (rawOutput && typeof rawOutput === 'object') {
    const obj = rawOutput as Record<string, unknown>;
    // Litescrape /x/user-posts mengembalikan array di field `posts`
    const candidate =
      obj.posts ?? obj.rows ?? obj.tweets ?? obj.items ?? obj.results ?? obj.data;
    if (Array.isArray(candidate)) {
      list = candidate;
    }
  }

  const out: XPostItem[] = [];
  const seen = new Set<string>();

  for (const row of list) {
    if (!row || typeof row !== 'object') continue;
    const r = row as Record<string, unknown>;

    const nestedRtCandidate =
      r.retweeted_tweet ??
      r.reposted_tweet ??
      r.retweeted_post ??
      r.reposted_post ??
      r.retweeted_status ??
      r.repost;
    const rtObj =
      nestedRtCandidate && typeof nestedRtCandidate === 'object'
        ? (nestedRtCandidate as Record<string, unknown>)
        : null;

    const rawOuterUrl =
      (typeof r.url === 'string' && r.url.trim()) ||
      (typeof r.tweet_url === 'string' && r.tweet_url.trim()) ||
      (typeof r.permalink === 'string' && r.permalink.trim()) ||
      '';
    const rawRtUrl =
      (typeof rtObj?.url === 'string' && rtObj.url.trim()) ||
      (typeof rtObj?.tweet_url === 'string' && rtObj.tweet_url.trim()) ||
      (typeof rtObj?.permalink === 'string' && rtObj.permalink.trim()) ||
      '';
    const rawUrl = rawRtUrl || rawOuterUrl;

    const rawId =
      (typeof r.id === 'string' && r.id.trim()) ||
      (typeof r.id === 'number' && String(r.id)) ||
      (typeof r.id_str === 'string' && r.id_str.trim()) ||
      (typeof r.tweet_id === 'string' && r.tweet_id.trim()) ||
      (typeof r.tweet_id === 'number' && String(r.tweet_id)) ||
      (rawOuterUrl ? extractTweetIdFromUrl(rawOuterUrl) : null) ||
      (rawRtUrl ? extractTweetIdFromUrl(rawRtUrl) : null) ||
      '';

    if (!rawId || seen.has(rawId)) continue;
    seen.add(rawId);

    const outerText =
      (typeof r.text === 'string' && r.text.trim()) ||
      (typeof r.full_text === 'string' && r.full_text.trim()) ||
      (typeof r.content === 'string' && r.content.trim()) ||
      (typeof r.caption === 'string' && r.caption.trim()) ||
      '';
    const rtText =
      (typeof rtObj?.text === 'string' && rtObj.text.trim()) ||
      (typeof rtObj?.full_text === 'string' && rtObj.full_text.trim()) ||
      (typeof rtObj?.content === 'string' && rtObj.content.trim()) ||
      '';

    const rtPrefixMatch = outerText.match(/^RT\s+@([A-Za-z0-9_]+):\s*([\s\S]*)$/i);
    const hasRtFlag =
      r.is_retweet === true ||
      r.is_repost === true ||
      r.isRetweet === true ||
      r.isRepost === true ||
      r.type === 'retweet' ||
      r.type === 'repost' ||
      Boolean(rtObj) ||
      Boolean(rtPrefixMatch);

    const src = rtObj ?? r;
    const imageUrl =
      (rtObj ? extractImageUrl(rtObj) : null) ?? extractImageUrl(r);

    let text = rtText || outerText;
    if (!rtText && rtPrefixMatch) {
      text = rtPrefixMatch[2].trim() || outerText;
    }

    if (!text && !imageUrl && !rawUrl) continue;

    const authorObj =
      src.author && typeof src.author === 'object'
        ? (src.author as Record<string, unknown>)
        : src.user && typeof src.user === 'object'
          ? (src.user as Record<string, unknown>)
          : null;

    const rawAuthorHandle =
      (typeof authorObj?.username === 'string' && authorObj.username.trim()) ||
      (typeof authorObj?.screen_name === 'string' &&
        authorObj.screen_name.trim()) ||
      (typeof src.author === 'string' && src.author.trim()) ||
      (typeof src.author_handle === 'string' && src.author_handle.trim()) ||
      (typeof src.authorHandle === 'string' && src.authorHandle.trim()) ||
      (typeof src.username === 'string' && src.username.trim()) ||
      (rawUrl ? extractHandleFromUrl(rawUrl) : null) ||
      cfg.handle;

    let authorHandle = rawAuthorHandle.replace(/^@/, '');
    let authorName =
      (typeof authorObj?.name === 'string' && authorObj.name.trim()) ||
      (typeof src.author_name === 'string' && src.author_name.trim()) ||
      (typeof src.authorName === 'string' && src.authorName.trim()) ||
      cfg.displayName;

    // Jika format teks "RT @akun_asli: ..." tanpa nested object, tampilkan handle penulis asli
    if (
      !rtObj &&
      rtPrefixMatch &&
      authorHandle.toLowerCase() === expectedHandleLower
    ) {
      authorHandle = rtPrefixMatch[1];
      authorName = `@${rtPrefixMatch[1]}`;
    }

    const urlHandle = rawUrl ? extractHandleFromUrl(rawUrl) : null;
    const isDifferentAuthor =
      authorHandle.toLowerCase() !== expectedHandleLower ||
      (urlHandle !== null && urlHandle.toLowerCase() !== expectedHandleLower);
    const isRetweet = hasRtFlag || isDifferentAuthor;

    const publishedAt = normalizeTimestamp(
      r.created_at ??
        r.created ??
        r.createdAt ??
        r.published_at ??
        r.publishedAt ??
        r.posted_at ??
        r.postedAt ??
        r.timestamp ??
        r.time ??
        r.date ??
        rtObj?.created_at ??
        rtObj?.createdAt
    );

    const metrics =
      src.metrics && typeof src.metrics === 'object'
        ? (src.metrics as Record<string, unknown>)
        : src.public_metrics && typeof src.public_metrics === 'object'
          ? (src.public_metrics as Record<string, unknown>)
          : r.metrics && typeof r.metrics === 'object'
            ? (r.metrics as Record<string, unknown>)
            : r.public_metrics && typeof r.public_metrics === 'object'
              ? (r.public_metrics as Record<string, unknown>)
              : null;

    const likes = toNumberOrNull(
      src.like_count ??
        src.likes ??
        src.favorite_count ??
        r.like_count ??
        r.likes ??
        metrics?.like_count ??
        metrics?.likes
    );
    const retweets = toNumberOrNull(
      src.repost_count ??
        src.reposts ??
        src.retweet_count ??
        src.retweets ??
        r.repost_count ??
        r.reposts ??
        metrics?.repost_count ??
        metrics?.reposts ??
        metrics?.retweet_count ??
        metrics?.retweets
    );
    const replies = toNumberOrNull(
      src.reply_count ??
        src.replies ??
        r.reply_count ??
        r.replies ??
        metrics?.reply_count ??
        metrics?.replies
    );
    const views = toNumberOrNull(
      src.view_count ??
        src.views ??
        r.view_count ??
        r.views ??
        metrics?.view_count ??
        metrics?.views ??
        metrics?.impression_count
    );

    const tweetUrl =
      rawUrl ||
      `https://x.com/${encodeURIComponent(authorHandle)}/status/${encodeURIComponent(rawId)}`;

    out.push({
      id: rawId,
      gameId,
      authorName,
      authorHandle,
      profileUrl: cfg.profileUrl,
      text: text || 'Postingan media resmi',
      url: tweetUrl,
      imageUrl,
      publishedAt,
      likes,
      retweets,
      replies,
      views,
      ...(isRetweet ? { isRetweet: true, retweetedByHandle: cfg.handle } : {}),
    });
  }

  return sortXPostsDesc(out);
}

// Alias kompatibilitas bila ada impor lama
export const normalizeCrawl4AiXTweets = normalizeLitescrapeXPosts;

async function runMonidLitescrapeX(
  username: string,
  apiKey: string,
  fetchImpl: typeof fetch = fetch
): Promise<unknown> {
  const params = { username };

  const attempt = async (mode: 'queryParams' | 'body') => {
    const res = await fetchImpl(MONID_RUN_URL, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify({
        provider: 'litescrape',
        endpoint: '/x/user-posts',
        maxCost: LITESCRAPE_X_MAX_COST_USD,
        input: mode === 'queryParams' ? { queryParams: params } : { body: params },
      }),
      signal: AbortSignal.timeout(60_000),
    });

    if (res.status === 401 || res.status === 403) {
      throw new Error('MONID_API_KEY tidak valid atau kedaluwarsa.');
    }

    if (res.status === 402) {
      throw new Error('Saldo wallet Monid habis. Top-up saldo di app.monid.ai.');
    }

    if (res.status === 429) {
      throw new Error('Rate limit Monid tercapai. Coba lagi beberapa menit lagi.');
    }

    if (res.status === 404) {
      return { status: 404, output: [] };
    }

    const json = (await res.json()) as {
      output?: unknown;
      data?: unknown;
      status?: string;
      message?: string;
      error?: string;
    };

    if (json.status === 'BLOCKED') {
      throw new Error(
        'Permintaan diblokir oleh batas biaya Monid. Periksa pengaturan budget di app.monid.ai.'
      );
    }

    if (!res.ok) {
      return {
        status: res.status,
        error: json.message || json.error || `Monid HTTP ${res.status}`,
      };
    }

    return {
      status: res.status,
      output: json.output ?? json.data ?? [],
    };
  };

  // Litescrape GET endpoints di Monid memakai input.queryParams; jika 400 otomatis fallback ke input.body ($0 biaya)
  const first = await attempt('queryParams');
  if ('output' in first && first.status !== 404) {
    return first.output;
  }

  if (first.status === 400) {
    const second = await attempt('body');
    if ('output' in second) {
      return second.output;
    }
    throw new Error(second.error ?? 'Monid Litescrape HTTP 400');
  }

  if ('error' in first && first.error) {
    throw new Error(first.error);
  }

  return [];
}

export async function fetchOfficialXFeed(options?: {
  apiKey?: string;
  games?: GameId[];
  perGameLimit?: number;
  fetchImpl?: typeof fetch;
}): Promise<XFeedResponse> {
  const apiKey = (options?.apiKey ?? process.env.MONID_API_KEY ?? '').trim();
  const games = options?.games?.length ? options.games : GAME_ORDER;
  const perGameLimit = options?.perGameLimit ?? 8;
  const fetchImpl = options?.fetchImpl ?? fetch;
  const fetchedAt = Date.now();

  if (!apiKey) {
    return {
      configured: false,
      cached: false,
      fetchedAt,
      items: [],
      sourceErrors: {},
    };
  }

  const allItems: XPostItem[] = [];
  const sourceErrors: Partial<Record<GameId, string>> = {};

  await Promise.all(
    games.map(async (gameId) => {
      const cfg = OFFICIAL_X_ACCOUNTS[gameId];
      try {
        const raw = await runMonidLitescrapeX(cfg.handle, apiKey, fetchImpl);
        const posts = normalizeLitescrapeXPosts(raw, gameId);
        if (posts.length === 0) {
          sourceErrors[gameId] =
            'Tidak ada postingan X terbaru yang terbaca dari akun ini.';
        } else {
          allItems.push(...posts.slice(0, perGameLimit));
        }
      } catch (err) {
        sourceErrors[gameId] =
          err instanceof Error ? err.message : 'Gagal mengambil feed X.';
      }
    })
  );

  return {
    configured: true,
    cached: false,
    fetchedAt,
    items: sortXPostsDesc(allItems),
    sourceErrors,
  };
}
