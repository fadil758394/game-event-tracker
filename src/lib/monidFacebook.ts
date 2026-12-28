import { GAME_ORDER } from '@/lib/games';
import { GameId } from '@/types/event';

export interface FacebookPostItem {
  id: string;
  gameId: GameId;
  pageName: string;
  pageUrl: string;
  text: string;
  url: string;
  imageUrl: string | null;
  publishedAt: string | null;
  likes: number | null;
  comments: number | null;
  shares: number | null;
}

export interface FacebookFeedResponse {
  configured: boolean;
  cached: boolean;
  fetchedAt: number;
  items: FacebookPostItem[];
  sourceErrors: Partial<Record<GameId, string>>;
  savedToFirestore?: boolean;
}

export interface OfficialFacebookPageConfig {
  handle: string;
  pageName: string;
  pageUrl: string;
  isNumericId?: boolean;
}

export const OFFICIAL_FACEBOOK_PAGES: Record<GameId, OfficialFacebookPageConfig> = {
  genshin: {
    handle: 'GenshinImpact.id',
    pageName: 'Genshin Impact Indonesia',
    pageUrl: 'https://www.facebook.com/GenshinImpact.id/',
  },
  hsr: {
    handle: 'HonkaiStarRail.ID',
    pageName: 'Honkai: Star Rail Indonesia',
    pageUrl: 'https://www.facebook.com/HonkaiStarRail.ID/',
  },
  endfield: {
    handle: '61581722154516',
    pageName: 'Arknights: Endfield Indonesia',
    pageUrl: 'https://www.facebook.com/profile.php?id=61581722154516',
    isNumericId: true,
  },
  silver_palace: {
    handle: 'SilverPalaceID',
    pageName: 'Silver Palace Indonesia',
    pageUrl: 'https://www.facebook.com/SilverPalaceID/',
  },
};

const MONID_RUN_URL = 'https://api.monid.ai/v1/run';
// Litescrape /facebook/page-posts berharga $0.00015 per call; batas maxCost menjaga keamanan saldo
const LITESCRAPE_MAX_COST_USD = 0.005;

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
  if (lower === 'just now' || lower === 'baru saja' || lower === 'now') {
    return nowMs;
  }
  if (lower.startsWith('yesterday') || lower.startsWith('kemarin')) {
    return nowMs - 24 * 60 * 60 * 1000;
  }
  const m = lower.match(
    /^(\d+)\s*(s|sec|secs|second|seconds|detik|m|min|mins|minute|minutes|menit|h|hr|hrs|hour|hours|jam|d|day|days|hari|w|wk|wks|week|weeks|minggu)\b/
  );
  if (!m) return null;
  const qty = Number(m[1]);
  const unit = m[2];
  if (!Number.isFinite(qty) || qty < 0) return null;

  if (unit.startsWith('s') || unit === 'detik') return nowMs - qty * 1000;
  if (unit === 'm' || unit.startsWith('min') || unit === 'menit') {
    return nowMs - qty * 60 * 1000;
  }
  if (unit.startsWith('h') && unit !== 'hari') {
    return nowMs - qty * 60 * 60 * 1000;
  }
  if (unit.startsWith('d') || unit === 'hari') {
    return nowMs - qty * 24 * 60 * 60 * 1000;
  }
  if (unit.startsWith('w') || unit === 'minggu') {
    return nowMs - qty * 7 * 24 * 60 * 60 * 1000;
  }
  return null;
}

function normalizeTimestamp(value: unknown, nowMs: number = Date.now()): string | null {
  if (typeof value === 'number' && Number.isFinite(value) && value > 0) {
    // Unix timestamp dalam detik (< 1e12) dikonversi ke milidetik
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

function extractImageUrl(raw: Record<string, unknown>): string | null {
  const direct =
    (typeof raw.imageUrl === 'string' && raw.imageUrl.trim()) ||
    (typeof raw.image_url === 'string' && raw.image_url.trim()) ||
    (typeof raw.thumbnail === 'string' && raw.thumbnail.trim()) ||
    (typeof raw.thumbnailUrl === 'string' && raw.thumbnailUrl.trim()) ||
    (typeof raw.photo_url === 'string' && raw.photo_url.trim()) ||
    (typeof raw.full_picture === 'string' && raw.full_picture.trim()) ||
    null;
  if (direct && /^https?:\/\//i.test(direct)) return direct;

  const media = raw.media ?? raw.attachments ?? raw.images;
  const pickFromObj = (obj: unknown): string | null => {
    if (typeof obj === 'string' && /^https?:\/\//i.test(obj.trim())) {
      return obj.trim();
    }
    if (!obj || typeof obj !== 'object') return null;
    const m = obj as Record<string, unknown>;
    const candidates = [
      m.thumbnail,
      m.thumbnail_url,
      m.thumbnailUrl,
      m.image_url,
      m.imageUrl,
      m.photo_url,
      m.photoUrl,
      m.uri,
      m.src,
      m.url,
    ];
    for (const c of candidates) {
      if (typeof c === 'string' && /^https?:\/\//i.test(c.trim())) {
        return c.trim();
      }
      if (c && typeof c === 'object') {
        const nested = (c as Record<string, unknown>).uri ?? (c as Record<string, unknown>).url;
        if (typeof nested === 'string' && /^https?:\/\//i.test(nested.trim())) {
          return nested.trim();
        }
      }
    }
    if (m.image && typeof m.image === 'object') {
      const imgObj = m.image as Record<string, unknown>;
      const nested = imgObj.uri ?? imgObj.url ?? imgObj.src;
      if (typeof nested === 'string' && /^https?:\/\//i.test(nested.trim())) {
        return nested.trim();
      }
    }
    return null;
  };

  if (Array.isArray(media)) {
    for (const entry of media) {
      const found = pickFromObj(entry);
      if (found) return found;
    }
  } else if (media && typeof media === 'object') {
    const found = pickFromObj(media);
    if (found) return found;
    const mObj = media as Record<string, unknown>;
    const listCandidate = mObj.images ?? mObj.photos ?? mObj.videos ?? mObj.items ?? mObj.attachments;
    if (Array.isArray(listCandidate)) {
      for (const entry of listCandidate) {
        const nested = pickFromObj(entry);
        if (nested) return nested;
      }
    }
  }

  return null;
}

export function normalizeLitescrapeFacebookPosts(
  rawOutput: unknown,
  gameId: GameId
): FacebookPostItem[] {
  const cfg = OFFICIAL_FACEBOOK_PAGES[gameId];
  let list: unknown[] = [];

  if (Array.isArray(rawOutput)) {
    list = rawOutput;
  } else if (rawOutput && typeof rawOutput === 'object') {
    const obj = rawOutput as Record<string, unknown>;
    const candidate = obj.posts ?? obj.items ?? obj.results ?? obj.data;
    if (Array.isArray(candidate)) {
      list = candidate;
    }
  }

  const out: FacebookPostItem[] = [];
  const seen = new Set<string>();

  for (const row of list) {
    if (!row || typeof row !== 'object') continue;
    const r = row as Record<string, unknown>;

    const rawUrl =
      (typeof r.url === 'string' && r.url.trim()) ||
      (typeof r.post_url === 'string' && r.post_url.trim()) ||
      (typeof r.permalink_url === 'string' && r.permalink_url.trim()) ||
      '';

    const rawId =
      (typeof r.post_id === 'string' && r.post_id.trim()) ||
      (typeof r.post_id === 'number' && String(r.post_id)) ||
      (typeof r.id === 'string' && r.id.trim()) ||
      (typeof r.id === 'number' && String(r.id)) ||
      rawUrl;

    if (!rawId || seen.has(rawId)) continue;
    seen.add(rawId);

    const text =
      (typeof r.text === 'string' && r.text.trim()) ||
      (typeof r.message === 'string' && r.message.trim()) ||
      (typeof r.caption === 'string' && r.caption.trim()) ||
      (typeof r.content === 'string' && r.content.trim()) ||
      (typeof r.description === 'string' && r.description.trim()) ||
      (typeof r.title === 'string' && r.title.trim()) ||
      (typeof r.story === 'string' && r.story.trim()) ||
      '';

    const imageUrl = extractImageUrl(r);

    // Hanya lewati jika benar-benar kosong tanpa teks, gambar, maupun permalink post
    if (!text && !imageUrl && !rawUrl) continue;

    let authorName = cfg.pageName;
    if (Array.isArray(r.authors) && r.authors.length > 0) {
      const firstAuthor = r.authors[0] as Record<string, unknown> | undefined;
      if (typeof firstAuthor?.name === 'string' && firstAuthor.name.trim()) {
        authorName = firstAuthor.name.trim();
      }
    } else if (r.author && typeof r.author === 'object') {
      const a = r.author as Record<string, unknown>;
      if (typeof a.name === 'string' && a.name.trim()) {
        authorName = a.name.trim();
      }
    } else if (typeof r.page_name === 'string' && r.page_name.trim()) {
      authorName = r.page_name.trim();
    }

    const publishedAt = normalizeTimestamp(
      r.creation_time ??
        r.published_time ??
        r.posted_at ??
        r.publishedAt ??
        r.published_at ??
        r.created_time ??
        r.created_at ??
        r.updated_time ??
        r.timestamp ??
        r.time ??
        r.date
    );

    const engagement =
      r.engagement && typeof r.engagement === 'object'
        ? (r.engagement as Record<string, unknown>)
        : null;

    const likes = toNumberOrNull(
      engagement?.likes ??
        engagement?.reactions ??
        engagement?.reaction_count ??
        r.likes ??
        r.reactions
    );
    const comments = toNumberOrNull(
      engagement?.comments ?? engagement?.comment_count ?? r.comments
    );
    const shares = toNumberOrNull(
      engagement?.shares ?? engagement?.share_count ?? r.shares
    );

    out.push({
      id: rawId,
      gameId,
      pageName: authorName,
      pageUrl: cfg.pageUrl,
      text: text || 'Postingan media resmi',
      url: rawUrl || cfg.pageUrl,
      imageUrl,
      publishedAt,
      likes,
      comments,
      shares,
    });
  }

  return sortFacebookPostsDesc(out);
}

export function sortFacebookPostsDesc(
  items: FacebookPostItem[]
): FacebookPostItem[] {
  return [...items].sort((a, b) => {
    const ta = a.publishedAt ? Date.parse(a.publishedAt) : NaN;
    const tb = b.publishedAt ? Date.parse(b.publishedAt) : NaN;
    if (Number.isFinite(ta) && Number.isFinite(tb)) return tb - ta;
    if (Number.isFinite(tb)) return 1;
    if (Number.isFinite(ta)) return -1;
    return 0;
  });
}

export function formatCompactCount(value: number | null): string | null {
  if (value === null || !Number.isFinite(value) || value < 0) return null;
  if (value >= 1_000_000) return `${(value / 1_000_000).toFixed(1)}M`;
  if (value >= 1_000) return `${(value / 1_000).toFixed(1)}K`;
  return String(Math.round(value));
}

async function runMonidLitescrape(
  endpoint: '/facebook/page-posts' | '/facebook/profile-posts',
  params: Record<string, unknown>,
  apiKey: string,
  fetchImpl: typeof fetch = fetch
): Promise<unknown> {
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
        endpoint,
        maxCost: LITESCRAPE_MAX_COST_USD,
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
      errorCode?: string;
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

  // Litescrape di Monid menerima parameter lewat input.queryParams; jika 400 (validation) otomatis coba body ($0 biaya)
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

export async function fetchOfficialFacebookFeed(options?: {
  apiKey?: string;
  games?: GameId[];
  perGameLimit?: number;
  fetchImpl?: typeof fetch;
}): Promise<FacebookFeedResponse> {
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

  const allItems: FacebookPostItem[] = [];
  const sourceErrors: Partial<Record<GameId, string>> = {};

  await Promise.all(
    games.map(async (gameId) => {
      const cfg = OFFICIAL_FACEBOOK_PAGES[gameId];
      try {
        const raw = await runMonidLitescrape(
          '/facebook/page-posts',
          { handle: cfg.handle },
          apiKey,
          fetchImpl
        );
        let posts = normalizeLitescrapeFacebookPosts(raw, gameId);

        // Fallback khusus halaman berformat profile.php?id=... jika /page-posts kosong
        if (posts.length === 0 && cfg.isNumericId) {
          const fallbackRaw = await runMonidLitescrape(
            '/facebook/profile-posts',
            { url: cfg.pageUrl, page_id: cfg.handle },
            apiKey,
            fetchImpl
          );
          posts = normalizeLitescrapeFacebookPosts(fallbackRaw, gameId);
        }

        if (posts.length === 0) {
          sourceErrors[gameId] =
            'Tidak ada postingan publik yang terbaca dari halaman ini.';
        } else {
          allItems.push(...posts.slice(0, perGameLimit));
        }
      } catch (err) {
        sourceErrors[gameId] =
          err instanceof Error ? err.message : 'Gagal mengambil feed Facebook.';
      }
    })
  );

  return {
    configured: true,
    cached: false,
    fetchedAt,
    items: sortFacebookPostsDesc(allItems),
    sourceErrors,
  };
}
