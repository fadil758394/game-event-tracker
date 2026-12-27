import { GAMES, GAME_ORDER } from '@/lib/games';
import { GameId } from '@/types/event';

export interface XPostItem {
  id: string;
  gameId: GameId;
  text: string;
  url: string;
  authorHandle: string;
  authorName: string | null;
  isOfficialAccount: boolean;
  publishedAt: string | null;
  thumbnailUrl: string | null;
  likes: number | null;
  reposts: number | null;
  comments: number | null;
  views: number | null;
}

export interface XFeedResponse {
  configured: boolean;
  cached: boolean;
  fetchedAt: number;
  items: XPostItem[];
  sourceErrors: Partial<Record<GameId, string>>;
}

/**
 * Daftar handle X resmi versi JP per game untuk menandai
 * hasil /free/x/search yang benar-benar berasal dari akun resmi JP game.
 */
export const OFFICIAL_X_HANDLES: Record<GameId, string[]> = {
  genshin: ['genshin_7'],
  hsr: ['houkaistarrail'],
  endfield: ['akendfieldjp'],
  silver_palace: ['silverpalace_ja'],
};

const MONID_RUN_URL = 'https://api.monid.ai/v1/run';
const MONID_RUNS_BASE_URL = 'https://api.monid.ai/v1/runs';
const MONID_REQUEST_TIMEOUT_MS = 45_000;
const MONID_POLL_INTERVAL_MS = 2_500;

function toNumberOrNull(value: unknown): number | null {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value === 'string') {
    const cleaned = value.replace(/[,\s]/g, '');
    const parsed = Number(cleaned);
    if (Number.isFinite(parsed)) return parsed;
  }
  return null;
}

function normalizeHandle(raw: string): string {
  return raw.trim().replace(/^@+/, '');
}

function extractHandleAndIdFromUrl(url: string): {
  handle: string | null;
  tweetId: string | null;
} {
  try {
    const parsed = new URL(url);
    const parts = parsed.pathname.split('/').filter(Boolean);
    const statusIdx = parts.findIndex(
      (seg) => seg.toLowerCase() === 'status' || seg.toLowerCase() === 'statuses'
    );
    const tweetId =
      statusIdx !== -1 && parts[statusIdx + 1] && /^[0-9]{1,25}$/.test(parts[statusIdx + 1])
        ? parts[statusIdx + 1]
        : null;
    const rawHandle = statusIdx >= 1 ? parts[statusIdx - 1] : null;
    const handle =
      rawHandle &&
      rawHandle.toLowerCase() !== 'i' &&
      rawHandle.toLowerCase() !== 'web' &&
      /^[A-Za-z0-9_]{1,50}$/.test(rawHandle)
        ? rawHandle
        : null;
    return { handle, tweetId };
  } catch {
    return { handle: null, tweetId: null };
  }
}

export function isOfficialGameHandle(gameId: GameId, authorHandle: string): boolean {
  const normalized = normalizeHandle(authorHandle).toLowerCase();
  if (!normalized) return false;
  const primary = GAMES[gameId]?.xHandle.toLowerCase();
  if (primary && normalized === primary) return true;
  return OFFICIAL_X_HANDLES[gameId]?.includes(normalized) ?? false;
}

export function formatCompactCount(value: number | null): string | null {
  if (value === null || !Number.isFinite(value) || value < 0) return null;
  if (value >= 1_000_000) return `${(value / 1_000_000).toFixed(1)}M`;
  if (value >= 1_000) return `${(value / 1_000).toFixed(1)}K`;
  return `${Math.round(value)}`;
}

export function buildXSearchQuery(gameId: GameId): string {
  // /free/x/search pada Monid tidak mendukung operator seperti from:handle,
  // jadi gunakan handle resmi sebagai plain keyword agar hasil relevan.
  return GAMES[gameId].xHandle;
}

export function normalizeMonidXPosts(
  rawOutput: unknown,
  gameId: GameId
): XPostItem[] {
  let list: unknown[] = [];

  if (Array.isArray(rawOutput)) {
    list = rawOutput;
  } else if (rawOutput && typeof rawOutput === 'object') {
    const obj = rawOutput as Record<string, unknown>;
    const candidate =
      obj.posts ?? obj.tweets ?? obj.items ?? obj.results ?? obj.data;
    if (Array.isArray(candidate)) {
      list = candidate;
    }
  }

  const out: XPostItem[] = [];
  const seen = new Set<string>();

  for (const row of list) {
    if (!row || typeof row !== 'object') continue;
    const r = row as Record<string, unknown>;

    const rawUrl =
      (typeof r.url === 'string' && r.url.trim()) ||
      (typeof r.link === 'string' && r.link.trim()) ||
      (typeof r.postUrl === 'string' && r.postUrl.trim()) ||
      (typeof r.tweetUrl === 'string' && r.tweetUrl.trim()) ||
      '';

    const fromUrl = rawUrl
      ? extractHandleAndIdFromUrl(rawUrl)
      : { handle: null, tweetId: null };

    const authorObj =
      r.author && typeof r.author === 'object'
        ? (r.author as Record<string, unknown>)
        : r.user && typeof r.user === 'object'
          ? (r.user as Record<string, unknown>)
          : null;

    const rawHandle =
      (typeof authorObj?.username === 'string' && authorObj.username) ||
      (typeof authorObj?.handle === 'string' && authorObj.handle) ||
      (typeof authorObj?.screen_name === 'string' && authorObj.screen_name) ||
      (typeof r.authorHandle === 'string' && r.authorHandle) ||
      (typeof r.username === 'string' && r.username) ||
      (typeof r.handle === 'string' && r.handle) ||
      fromUrl.handle ||
      '';

    const authorHandle = normalizeHandle(rawHandle);
    const authorName =
      (typeof authorObj?.name === 'string' && authorObj.name.trim()) ||
      (typeof r.authorName === 'string' && r.authorName.trim()) ||
      null;

    const rawId =
      (typeof r.id === 'string' && r.id.trim()) ||
      (typeof r.id === 'number' && String(r.id)) ||
      (typeof r.tweetId === 'string' && r.tweetId.trim()) ||
      (typeof r.postId === 'string' && r.postId.trim()) ||
      fromUrl.tweetId ||
      rawUrl;

    if (!rawId || seen.has(rawId)) continue;
    seen.add(rawId);

    const text =
      (typeof r.text === 'string' && r.text.trim()) ||
      (typeof r.content === 'string' && r.content.trim()) ||
      (typeof r.full_text === 'string' && r.full_text.trim()) ||
      (typeof r.body === 'string' && r.body.trim()) ||
      (typeof r.title === 'string' && r.title.trim()) ||
      '';

    if (!text && !rawUrl) continue;

    const url =
      rawUrl ||
      (authorHandle && /^[0-9]{1,25}$/.test(rawId)
        ? `https://x.com/${authorHandle}/status/${rawId}`
        : `https://x.com/i/status/${encodeURIComponent(rawId)}`);

    const publishedAt =
      (typeof r.postedAt === 'string' && r.postedAt.trim()) ||
      (typeof r.createdAt === 'string' && r.createdAt.trim()) ||
      (typeof r.created_at === 'string' && r.created_at.trim()) ||
      (typeof r.publishedAt === 'string' && r.publishedAt.trim()) ||
      (typeof r.date === 'string' && r.date.trim()) ||
      null;

    const thumbnailUrl =
      (typeof r.thumbnailUrl === 'string' && r.thumbnailUrl.trim()) ||
      (typeof r.thumbnail === 'string' && r.thumbnail.trim()) ||
      (typeof r.mediaUrl === 'string' && r.mediaUrl.trim()) ||
      (typeof r.image === 'string' && r.image.trim()) ||
      null;

    const likes = toNumberOrNull(r.likes ?? r.likeCount ?? r.like_count ?? r.favorite_count);
    const reposts = toNumberOrNull(
      r.reposts ?? r.retweets ?? r.repostCount ?? r.retweetCount ?? r.retweet_count
    );
    const comments = toNumberOrNull(
      r.comments ?? r.replies ?? r.commentCount ?? r.replyCount ?? r.reply_count
    );
    const views = toNumberOrNull(r.views ?? r.viewCount ?? r.view_count);

    out.push({
      id: rawId,
      gameId,
      text: text || '(Tanpa teks)',
      url,
      authorHandle: authorHandle || GAMES[gameId].xHandle,
      authorName,
      isOfficialAccount: isOfficialGameHandle(gameId, authorHandle),
      publishedAt,
      thumbnailUrl,
      likes,
      reposts,
      comments,
      views,
    });
  }

  return out;
}

interface MonidRunPayload {
  runId?: string;
  status?: string;
  output?: unknown;
  data?: unknown;
  message?: string;
  error?: string;
  providerResponse?: {
    httpStatus?: number;
    error?: { message?: string; status?: number };
  };
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function extractMonidRunOutput(json: MonidRunPayload): unknown {
  if (json.status === 'FAILED') {
    throw new Error(json.message || json.error || 'Monid run gagal di sisi server.');
  }

  const providerStatus = json.providerResponse?.httpStatus;
  if (providerStatus === 404) {
    return [];
  }
  if (providerStatus === 429) {
    throw new Error('Batas kuota gratis Monid (50/jam) tercapai. Coba lagi beberapa menit lagi.');
  }
  if (typeof providerStatus === 'number' && providerStatus >= 400) {
    throw new Error(
      json.providerResponse?.error?.message ||
        json.message ||
        `Provider X mengembalikan HTTP ${providerStatus}`
    );
  }

  return json.output ?? json.data ?? [];
}

async function callMonidFreeXSearch(
  query: string,
  limit: number,
  apiKey: string,
  fetchImpl: typeof fetch = fetch,
  timeoutMs: number = MONID_REQUEST_TIMEOUT_MS
): Promise<unknown> {
  const deadline = Date.now() + timeoutMs;

  const res = await fetchImpl(MONID_RUN_URL, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
      Accept: 'application/json',
    },
    // maxCost: 0 mengunci agar Monid hanya menjalankan endpoint gratis ($0)
    body: JSON.stringify({
      provider: 'sft',
      endpoint: '/free/x/search',
      maxCost: 0,
      input: {
        body: {
          query,
          limit,
        },
      },
    }),
    signal: AbortSignal.timeout(timeoutMs),
  });

  if (res.status === 429) {
    throw new Error('Batas kuota gratis Monid (50/jam) tercapai. Coba lagi beberapa menit lagi.');
  }

  if (res.status === 401 || res.status === 403) {
    throw new Error('MONID_API_KEY tidak valid atau kedaluwarsa.');
  }

  if (res.status === 404) {
    return [];
  }

  let json = (await res.json()) as MonidRunPayload;

  if (!res.ok) {
    throw new Error(json.message || json.error || `Monid HTTP ${res.status}`);
  }

  // Tangani async run (202 Accepted / status RUNNING) lewat polling GET /v1/runs/:runId
  if ((res.status === 202 || json.status === 'RUNNING') && json.runId) {
    const runId = json.runId;
    while (Date.now() < deadline) {
      await sleep(Math.min(MONID_POLL_INTERVAL_MS, Math.max(250, deadline - Date.now())));
      const remaining = Math.max(2_000, deadline - Date.now());
      const pollRes = await fetchImpl(`${MONID_RUNS_BASE_URL}/${encodeURIComponent(runId)}`, {
        headers: {
          Authorization: `Bearer ${apiKey}`,
          Accept: 'application/json',
        },
        signal: AbortSignal.timeout(remaining),
      });
      if (!pollRes.ok) {
        throw new Error(`Gagal memeriksa status Monid run (HTTP ${pollRes.status})`);
      }
      json = (await pollRes.json()) as MonidRunPayload;
      if (json.status === 'COMPLETED' || json.status === 'FAILED') {
        break;
      }
    }

    if (json.status === 'RUNNING') {
      throw new Error('Pencarian X di Monid masih berjalan melewati batas waktu tunggu.');
    }
  }

  return extractMonidRunOutput(json);
}

const X_SYNDICATION_BASE_URL =
  'https://syndication.twitter.com/srv/timeline-profile/screen-name';
const X_SYNDICATION_TIMEOUT_MS = 15_000;

export function parseXSyndicationHtml(
  html: string,
  gameId: GameId,
  limit = 10
): XPostItem[] {
  const match = html.match(
    /<script\s+id="__NEXT_DATA__"\s+type="application\/json"[^>]*>([\s\S]*?)<\/script>/i
  );
  if (!match?.[1]) return [];

  let parsed: unknown;
  try {
    parsed = JSON.parse(match[1]);
  } catch {
    return [];
  }

  const entries =
    (parsed as {
      props?: { pageProps?: { timeline?: { entries?: unknown[] } } };
    })?.props?.pageProps?.timeline?.entries ?? [];

  if (!Array.isArray(entries) || entries.length === 0) return [];

  const seen = new Set<string>();
  const out: XPostItem[] = [];

  for (const entry of entries) {
    if (!entry || typeof entry !== 'object') continue;
    const tweet = (entry as { content?: { tweet?: Record<string, unknown> } })
      .content?.tweet;
    if (!tweet || typeof tweet !== 'object') continue;

    const rawId =
      (typeof tweet.id_str === 'string' && tweet.id_str.trim()) ||
      (typeof tweet.id === 'number' || typeof tweet.id === 'string'
        ? String(tweet.id).trim()
        : '');
    if (!rawId || seen.has(rawId)) continue;
    seen.add(rawId);

    const user = (tweet.user as Record<string, unknown> | undefined) ?? {};
    const authorHandle = normalizeHandle(
      typeof user.screen_name === 'string'
        ? user.screen_name
        : GAMES[gameId].xHandle
    );
    const authorName =
      typeof user.name === 'string' && user.name.trim()
        ? user.name.trim()
        : null;

    const rawText =
      (typeof tweet.full_text === 'string' && tweet.full_text.trim()) ||
      (typeof tweet.text === 'string' && tweet.text.trim()) ||
      '';

    const rawCreatedAt =
      typeof tweet.created_at === 'string' ? tweet.created_at.trim() : '';
    let publishedAt: string | null = null;
    if (rawCreatedAt) {
      const ms = Date.parse(rawCreatedAt);
      publishedAt = Number.isFinite(ms)
        ? new Date(ms).toISOString()
        : rawCreatedAt;
    }

    const entitiesMedia = (
      tweet.entities as { media?: Array<{ media_url_https?: string }> } | undefined
    )?.media;
    const extMedia = (
      tweet.extended_entities as
        | { media?: Array<{ media_url_https?: string }> }
        | undefined
    )?.media;
    const thumbnailUrl =
      extMedia?.[0]?.media_url_https ||
      entitiesMedia?.[0]?.media_url_https ||
      null;

    const viewsObj = (tweet.views ?? tweet.ext_views) as
      | { count?: unknown }
      | undefined;

    out.push({
      id: rawId,
      gameId,
      text: rawText || '(Tanpa teks)',
      url: `https://x.com/${encodeURIComponent(authorHandle || GAMES[gameId].xHandle)}/status/${encodeURIComponent(rawId)}`,
      authorHandle: authorHandle || GAMES[gameId].xHandle,
      authorName,
      isOfficialAccount: isOfficialGameHandle(gameId, authorHandle),
      publishedAt,
      thumbnailUrl,
      likes: toNumberOrNull(tweet.favorite_count),
      reposts: toNumberOrNull(tweet.retweet_count),
      comments: toNumberOrNull(tweet.reply_count),
      views: toNumberOrNull(viewsObj?.count),
    });
  }

  // Urutkan murni berdasarkan waktu posting terbaru (mengabaikan posisi pinned tweet lama di atas)
  out.sort((a, b) => {
    const ta = a.publishedAt ? Date.parse(a.publishedAt) : NaN;
    const tb = b.publishedAt ? Date.parse(b.publishedAt) : NaN;
    if (Number.isFinite(ta) && Number.isFinite(tb) && tb !== ta) return tb - ta;
    if (Number.isFinite(tb)) return 1;
    if (Number.isFinite(ta)) return -1;
    return 0;
  });

  return out.slice(0, Math.max(1, limit));
}

async function fetchFromXSyndication(
  gameId: GameId,
  limit: number,
  fetchImpl: typeof fetch = fetch
): Promise<XPostItem[]> {
  const handle = GAMES[gameId].xHandle;
  const url = `${X_SYNDICATION_BASE_URL}/${encodeURIComponent(handle)}`;
  const res = await fetchImpl(url, {
    method: 'GET',
    headers: {
      Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
      'Accept-Language': 'ja,en;q=0.9',
    },
    signal: AbortSignal.timeout(X_SYNDICATION_TIMEOUT_MS),
  });
  if (!res.ok) {
    throw new Error(`X Syndication HTTP ${res.status}`);
  }
  const html = await res.text();
  return parseXSyndicationHtml(html, gameId, limit);
}

export async function fetchOfficialXFeed(options?: {
  apiKey?: string;
  games?: GameId[];
  perGameLimit?: number;
  timeoutMs?: number;
  preferSyndication?: boolean;
  fetchImpl?: typeof fetch;
}): Promise<XFeedResponse> {
  const apiKey = (options?.apiKey ?? process.env.MONID_API_KEY ?? '').trim();
  const preferSyndication = options?.preferSyndication ?? true;
  const nowMs = Date.now();

  if (!apiKey && !preferSyndication) {
    return {
      configured: false,
      cached: false,
      fetchedAt: nowMs,
      items: [],
      sourceErrors: {},
    };
  }

  const targetGames = options?.games?.length ? options.games : GAME_ORDER;
  // Batas maksimum /free/x/search pada Monid adalah limit <= 10
  const requestLimit = Math.max(1, Math.min(10, options?.perGameLimit ?? 10));
  const timeoutMs = options?.timeoutMs ?? MONID_REQUEST_TIMEOUT_MS;
  const fetchImpl = options?.fetchImpl ?? fetch;

  const items: XPostItem[] = [];
  const seenGlobal = new Set<string>();
  const sourceErrors: Partial<Record<GameId, string>> = {};

  const settled = await Promise.allSettled(
    targetGames.map(async (gameId) => {
      // 1. Coba X Public Syndication lebih dulu ($0, tanpa API key, tanpa kuota Monid)
      if (preferSyndication) {
        try {
          const syndPosts = await fetchFromXSyndication(
            gameId,
            requestLimit,
            fetchImpl
          );
          if (syndPosts.length > 0) {
            return { gameId, posts: syndPosts };
          }
        } catch (syndErr) {
          // Lanjut fallback ke Monid jika apiKey tersedia
          if (!apiKey) {
            throw syndErr;
          }
        }
      }

      if (!apiKey) {
        return { gameId, posts: [] as XPostItem[] };
      }

      // 2. Fallback ke Monid /free/x/search ($0 Free)
      const query = buildXSearchQuery(gameId);
      const raw = await callMonidFreeXSearch(
        query,
        requestLimit,
        apiKey,
        fetchImpl,
        timeoutMs
      );
      const posts = normalizeMonidXPosts(raw, gameId);
      return { gameId, posts };
    })
  );

  settled.forEach((res, idx) => {
    const gameId = targetGames[idx];
    if (res.status === 'fulfilled') {
      for (const post of res.value.posts) {
        const dedupeKey = `${post.gameId}:${post.id}`;
        if (seenGlobal.has(dedupeKey)) continue;
        seenGlobal.add(dedupeKey);
        items.push(post);
      }
    } else {
      sourceErrors[gameId] =
        res.reason instanceof Error
          ? res.reason.message
          : 'Gagal mengambil post X.';
    }
  });

  // Prioritaskan post terbaru; jika timestamp sama/tidak valid, dahulukan akun resmi
  items.sort((a, b) => {
    const ta = a.publishedAt ? Date.parse(a.publishedAt) : NaN;
    const tb = b.publishedAt ? Date.parse(b.publishedAt) : NaN;
    if (Number.isFinite(ta) && Number.isFinite(tb) && tb !== ta) return tb - ta;
    if (a.isOfficialAccount !== b.isOfficialAccount) {
      return a.isOfficialAccount ? -1 : 1;
    }
    if (Number.isFinite(tb)) return 1;
    if (Number.isFinite(ta)) return -1;
    return 0;
  });

  return {
    configured: true,
    cached: false,
    fetchedAt: nowMs,
    items,
    sourceErrors,
  };
}
