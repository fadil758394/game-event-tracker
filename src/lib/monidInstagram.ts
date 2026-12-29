import { GAME_ORDER } from '@/lib/games';
import { GameId } from '@/types/event';

export interface InstagramPostItem {
  id: string;
  gameId: GameId;
  handle: string;
  authorName: string;
  profileUrl: string;
  caption: string;
  mediaType: string | null;
  url: string;
  imageUrl: string | null;
  publishedAt: string | null;
  likes: number | null;
  comments: number | null;
  views: number | null;
}

export interface InstagramFeedResponse {
  configured: boolean;
  cached: boolean;
  fetchedAt: number;
  items: InstagramPostItem[];
  sourceErrors: Partial<Record<GameId, string>>;
  savedToFirestore?: boolean;
}

export interface OfficialInstagramAccountConfig {
  handle: string;
  displayName: string;
  profileUrl: string;
}

export const OFFICIAL_INSTAGRAM_ACCOUNTS: Record<
  GameId,
  OfficialInstagramAccountConfig
> = {
  genshin: {
    handle: 'genshinimpact',
    displayName: 'Genshin Impact',
    profileUrl: 'https://www.instagram.com/genshinimpact/',
  },
  hsr: {
    handle: 'honkaistarrail',
    displayName: 'Honkai: Star Rail',
    profileUrl: 'https://www.instagram.com/honkaistarrail/',
  },
  endfield: {
    handle: 'akendfieldofficial',
    displayName: 'Arknights: Endfield',
    profileUrl: 'https://www.instagram.com/akendfieldofficial/',
  },
  silver_palace: {
    handle: 'silverpalace_official',
    displayName: 'Silver Palace',
    profileUrl: 'https://www.instagram.com/silverpalace_official/',
  },
};

const MONID_RUN_URL = 'https://api.monid.ai/v1/run';
const MONID_RUNS_BASE_URL = 'https://api.monid.ai/v1/runs';

interface MonidRunPayload {
  runId?: string;
  status?: string;
  output?: unknown;
  data?: unknown;
  pollUrl?: string;
  reason?: string;
  message?: string;
  error?: string;
  providerResponse?: {
    httpStatus?: number;
    error?: { message?: string; status?: number } | string;
  };
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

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

function isRenderableImageUrl(value: unknown): value is string {
  if (typeof value !== 'string') return false;
  const trimmed = value.trim();
  if (!/^https?:\/\//i.test(trimmed)) return false;
  if (/\.(mp4|m3u8|webm)(\?|$)/i.test(trimmed)) return false;
  return true;
}

function extractImageUrl(raw: Record<string, unknown>): string | null {
  const directCandidates = [
    raw.imageUrl,
    raw.image_url,
    raw.displayUrl,
    raw.display_url,
    raw.thumbnailUrl,
    raw.thumbnail_url,
    raw.thumbnail,
    raw.coverUrl,
    raw.cover_url,
    raw.mediaUrl,
    raw.media_url,
    raw.previewImageUrl,
    raw.preview_image_url,
    raw.posterUrl,
    raw.poster_url,
  ];
  for (const c of directCandidates) {
    if (isRenderableImageUrl(c)) return c.trim();
  }

  const pickFromObj = (obj: unknown): string | null => {
    if (isRenderableImageUrl(obj)) return obj.trim();
    if (!obj || typeof obj !== 'object') return null;
    const m = obj as Record<string, unknown>;
    const candidates = [
      m.imageUrl,
      m.image_url,
      m.displayUrl,
      m.display_url,
      m.thumbnailUrl,
      m.thumbnail_url,
      m.thumbnail,
      m.mediaUrl,
      m.media_url,
      m.url,
      m.src,
    ];
    for (const c of candidates) {
      if (isRenderableImageUrl(c)) return c.trim();
    }
    return null;
  };

  const mediaLists = [
    raw.media,
    raw.images,
    raw.photos,
    raw.mediaUrls,
    raw.media_urls,
    raw.carouselMedia,
    raw.carousel_media,
    raw.children,
  ];
  for (const list of mediaLists) {
    if (Array.isArray(list)) {
      for (const item of list) {
        const found = pickFromObj(item);
        if (found) return found;
      }
    } else if (list && typeof list === 'object') {
      const found = pickFromObj(list);
      if (found) return found;
    }
  }

  return null;
}

function extractShortcodeFromUrl(url: string): string | null {
  const m = url.match(/instagram\.com\/(?:p|reel|tv)\/([A-Za-z0-9_-]+)/i);
  return m ? m[1] : null;
}

function extractPostArray(rawOutput: unknown, depth: number = 0): unknown[] {
  if (depth > 3 || !rawOutput) return [];
  if (Array.isArray(rawOutput)) return rawOutput;
  if (typeof rawOutput !== 'object') return [];

  const obj = rawOutput as Record<string, unknown>;
  const directKeys = [
    'posts',
    'items',
    'reels',
    'results',
    'media',
    'rows',
    'feed',
    'edges',
    'data',
  ];
  for (const key of directKeys) {
    const val = obj[key];
    if (Array.isArray(val)) return val;
  }

  // Coba masuk 1 level lagi (mis. output.data.posts, output.result.items, output.user.posts)
  const nestedContainers = ['data', 'result', 'user', 'profile', 'body'];
  for (const key of nestedContainers) {
    const nested = obj[key];
    if (nested && typeof nested === 'object') {
      const found = extractPostArray(nested, depth + 1);
      if (found.length > 0) return found;
    }
  }

  return [];
}

export function sortInstagramPostsDesc(
  items: InstagramPostItem[]
): InstagramPostItem[] {
  return [...items].sort((a, b) => {
    const ta = a.publishedAt ? Date.parse(a.publishedAt) : NaN;
    const tb = b.publishedAt ? Date.parse(b.publishedAt) : NaN;
    if (Number.isFinite(ta) && Number.isFinite(tb)) return tb - ta;
    if (Number.isFinite(tb)) return 1;
    if (Number.isFinite(ta)) return -1;
    return 0;
  });
}

export function formatCompactIgCount(value: number | null): string | null {
  if (value === null || !Number.isFinite(value) || value < 0) return null;
  if (value >= 1_000_000) return `${(value / 1_000_000).toFixed(1)}M`;
  if (value >= 1_000) return `${(value / 1_000).toFixed(1)}K`;
  return String(Math.round(value));
}

export function normalizeMonidInstagramPosts(
  rawOutput: unknown,
  gameId: GameId
): InstagramPostItem[] {
  const cfg = OFFICIAL_INSTAGRAM_ACCOUNTS[gameId];
  const list = extractPostArray(rawOutput);

  const out: InstagramPostItem[] = [];
  const seen = new Set<string>();

  for (const rawEntry of list) {
    if (!rawEntry || typeof rawEntry !== 'object') continue;
    const entryObj = rawEntry as Record<string, unknown>;
    // GraphQL-style edges: { node: { ... } }
    const r =
      entryObj.node && typeof entryObj.node === 'object'
        ? (entryObj.node as Record<string, unknown>)
        : entryObj;

    const rawUrl =
      (typeof r.url === 'string' && r.url.trim()) ||
      (typeof r.postUrl === 'string' && r.postUrl.trim()) ||
      (typeof r.post_url === 'string' && r.post_url.trim()) ||
      (typeof r.permalink === 'string' && r.permalink.trim()) ||
      '';

    const shortcode =
      (typeof r.shortcode === 'string' && r.shortcode.trim()) ||
      (typeof r.shortCode === 'string' && r.shortCode.trim()) ||
      (typeof r.code === 'string' && r.code.trim()) ||
      (rawUrl ? extractShortcodeFromUrl(rawUrl) : null) ||
      '';

    const rawId =
      (typeof r.id === 'string' && r.id.trim()) ||
      (typeof r.id === 'number' && String(r.id)) ||
      (typeof r.postId === 'string' && r.postId.trim()) ||
      (typeof r.post_id === 'string' && r.post_id.trim()) ||
      shortcode ||
      rawUrl;

    if (!rawId || seen.has(rawId)) continue;
    seen.add(rawId);

    const caption =
      (typeof r.caption === 'string' && r.caption.trim()) ||
      (typeof r.text === 'string' && r.text.trim()) ||
      (typeof r.title === 'string' && r.title.trim()) ||
      (typeof r.description === 'string' && r.description.trim()) ||
      '';

    const imageUrl = extractImageUrl(r);
    if (!caption && !imageUrl && !rawUrl) continue;

    const rawMediaType =
      (typeof r.mediaType === 'string' && r.mediaType.trim()) ||
      (typeof r.media_type === 'string' && r.media_type.trim()) ||
      (typeof r.type === 'string' && r.type.trim()) ||
      null;

    const publishedAt = normalizeTimestamp(
      r.postedAt ??
        r.posted_at ??
        r.takenAt ??
        r.taken_at ??
        r.taken_at_timestamp ??
        r.timestamp ??
        r.createdAt ??
        r.created_at ??
        r.publishedAt ??
        r.published_at ??
        r.date
    );

    const likes = toNumberOrNull(
      r.likes ?? r.likeCount ?? r.like_count ?? r.likesCount
    );
    const comments = toNumberOrNull(
      r.comments ?? r.commentCount ?? r.comment_count ?? r.commentsCount
    );
    const views = toNumberOrNull(
      r.views ??
        r.viewCount ??
        r.view_count ??
        r.playCount ??
        r.play_count ??
        r.videoViewCount
    );

    const postUrl =
      rawUrl ||
      (shortcode
        ? `https://www.instagram.com/p/${encodeURIComponent(shortcode)}/`
        : cfg.profileUrl);

    out.push({
      id: rawId,
      gameId,
      handle: cfg.handle,
      authorName: cfg.displayName,
      profileUrl: cfg.profileUrl,
      caption: caption || 'Postingan Instagram resmi',
      mediaType: rawMediaType ? rawMediaType.toLowerCase() : null,
      url: postUrl,
      imageUrl,
      publishedAt,
      likes,
      comments,
      views,
    });
  }

  return sortInstagramPostsDesc(out);
}

function extractProviderError(payload: MonidRunPayload): string | null {
  if (payload.status === 'BLOCKED') {
    return (
      payload.reason ||
      'Endpoint gratis Instagram diblokir oleh batas biaya ($0). Periksa status di app.monid.ai.'
    );
  }
  if (payload.status === 'FAILED') {
    return payload.message || payload.error || 'Monid run gagal (FAILED).';
  }
  if (payload.status === 'TIMED_OUT') {
    return 'Permintaan Instagram Monid melebihi batas waktu (TIMED_OUT).';
  }
  const provStatus = payload.providerResponse?.httpStatus;
  if (typeof provStatus === 'number' && provStatus >= 400) {
    const errObj = payload.providerResponse?.error;
    const detail =
      typeof errObj === 'string'
        ? errObj
        : errObj && typeof errObj === 'object' && typeof errObj.message === 'string'
          ? errObj.message
          : '';
    return detail
      ? `Provider HTTP ${provStatus}: ${detail}`
      : `Provider Instagram mengembalikan HTTP ${provStatus}.`;
  }
  return null;
}

async function pollMonidAsyncRun(
  runId: string,
  pollUrl: string | undefined,
  apiKey: string,
  fetchImpl: typeof fetch,
  pollIntervalMs: number,
  maxWaitMs: number
): Promise<unknown> {
  const targetUrl =
    pollUrl && /^https?:\/\//i.test(pollUrl)
      ? pollUrl
      : `${MONID_RUNS_BASE_URL}/${encodeURIComponent(runId)}`;
  const deadline = Date.now() + maxWaitMs;

  while (Date.now() < deadline) {
    if (pollIntervalMs > 0) {
      await sleep(pollIntervalMs);
    }

    const pollRes = await fetchImpl(targetUrl, {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        Accept: 'application/json',
      },
      signal: AbortSignal.timeout(20_000),
    });

    if (!pollRes.ok) {
      if (pollRes.status === 404) {
        throw new Error('Status job Monid Instagram tidak ditemukan (404).');
      }
      continue;
    }

    const pollJson = (await pollRes.json()) as MonidRunPayload;
    const status = pollJson.status;

    if (status === 'READY' || status === 'RUNNING' || status === 'STOPPING') {
      continue;
    }

    const errMsg = extractProviderError(pollJson);
    if (errMsg) {
      throw new Error(errMsg);
    }

    return pollJson.output ?? pollJson.data ?? [];
  }

  throw new Error(
    'Pengambilan Instagram Monid masih diproses terlalu lama (timeout 50 detik). Coba klik Muat Ulang.'
  );
}

async function runMonidFreeInstagram(
  handle: string,
  apiKey: string,
  fetchImpl: typeof fetch = fetch,
  pollIntervalMs: number = 2_000,
  maxPollWaitMs: number = 48_000
): Promise<unknown> {
  const attempts: Array<Record<string, unknown>> = [
    { body: { handle } },
    { body: { username: handle } },
    { queryParams: { handle } },
    { queryParams: { username: handle } },
  ];

  let lastError = 'Monid Instagram HTTP 400';

  for (const input of attempts) {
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
        endpoint: '/free/instagram/posts',
        maxCost: 0,
        input,
      }),
      signal: AbortSignal.timeout(55_000),
    });

    if (res.status === 401 || res.status === 403) {
      throw new Error('MONID_API_KEY tidak valid atau kedaluwarsa.');
    }

    if (res.status === 429) {
      throw new Error(
        'Batas kuota gratis Monid (50/jam, 200/hari) tercapai. Coba lagi beberapa menit lagi.'
      );
    }

    const json = (await res.json()) as MonidRunPayload;

    // Endpoint sft /free/instagram/posts bisa berjalan async (202 Accepted / RUNNING) -> poll GET /v1/runs/:runId
    if (
      res.status === 202 ||
      json.status === 'READY' ||
      json.status === 'RUNNING' ||
      json.status === 'STOPPING'
    ) {
      if (!json.runId) {
        throw new Error('Monid mengembalikan status async tanpa runId.');
      }
      return pollMonidAsyncRun(
        json.runId,
        json.pollUrl,
        apiKey,
        fetchImpl,
        pollIntervalMs,
        maxPollWaitMs
      );
    }

    if (res.ok) {
      const errMsg = extractProviderError(json);
      if (errMsg) {
        throw new Error(errMsg);
      }
      return json.output ?? json.data ?? [];
    }

    if (res.status === 404) {
      return [];
    }

    lastError = json.message || json.error || `Monid HTTP ${res.status}`;
    if (res.status !== 400) {
      throw new Error(lastError);
    }
  }

  throw new Error(lastError);
}

export async function fetchOfficialInstagramFeed(options?: {
  apiKey?: string;
  games?: GameId[];
  perGameLimit?: number;
  fetchImpl?: typeof fetch;
  pollIntervalMs?: number;
  maxPollWaitMs?: number;
}): Promise<InstagramFeedResponse> {
  const apiKey = (options?.apiKey ?? process.env.MONID_API_KEY ?? '').trim();
  const games = options?.games?.length ? options.games : GAME_ORDER;
  const perGameLimit = options?.perGameLimit ?? 8;
  const fetchImpl = options?.fetchImpl ?? fetch;
  const pollIntervalMs = options?.pollIntervalMs ?? 2_000;
  const maxPollWaitMs = options?.maxPollWaitMs ?? 48_000;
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

  const allItems: InstagramPostItem[] = [];
  const sourceErrors: Partial<Record<GameId, string>> = {};

  await Promise.all(
    games.map(async (gameId) => {
      const cfg = OFFICIAL_INSTAGRAM_ACCOUNTS[gameId];
      try {
        const raw = await runMonidFreeInstagram(
          cfg.handle,
          apiKey,
          fetchImpl,
          pollIntervalMs,
          maxPollWaitMs
        );
        const posts = normalizeMonidInstagramPosts(raw, gameId);
        if (posts.length === 0) {
          const shapeHint =
            raw && typeof raw === 'object' && !Array.isArray(raw)
              ? ` (keys: ${Object.keys(raw as Record<string, unknown>).slice(0, 6).join(', ') || 'empty'})`
              : '';
          sourceErrors[gameId] =
            `Tidak ada postingan Instagram terbaru yang terbaca dari akun ini${shapeHint}.`;
        } else {
          allItems.push(...posts.slice(0, perGameLimit));
        }
      } catch (err) {
        sourceErrors[gameId] =
          err instanceof Error ? err.message : 'Gagal mengambil feed Instagram.';
      }
    })
  );

  return {
    configured: true,
    cached: false,
    fetchedAt,
    items: sortInstagramPostsDesc(allItems),
    sourceErrors,
  };
}
