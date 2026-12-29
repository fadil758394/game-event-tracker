import { GAMES, GAME_ORDER } from '@/lib/games';
import { GameId } from '@/types/event';

export interface YoutubeVideoItem {
  id: string;
  gameId?: GameId;
  title: string;
  url: string;
  thumbnailUrl: string;
  channelName: string;
  views: number | null;
  durationSeconds: number | null;
  publishedAt: string | null;
}

export interface YoutubeFeedResponse {
  configured: boolean;
  cached: boolean;
  savedToFirestore?: boolean;
  fetchedAt: number;
  items: YoutubeVideoItem[];
  sourceErrors: Partial<Record<GameId, string>>;
}

export interface YoutubeGuideResponse {
  configured: boolean;
  cached: boolean;
  query: string;
  fallbackSearchUrl: string;
  fetchedAt: number;
  items: YoutubeVideoItem[];
  error?: string;
}

export const OFFICIAL_YOUTUBE_CHANNELS: Record<
  GameId,
  { handle: string; channelName: string; channelUrl: string }
> = {
  genshin: {
    handle: '@Genshin_JP',
    channelName: '原神-Genshin-公式',
    channelUrl: 'https://www.youtube.com/@Genshin_JP',
  },
  hsr: {
    handle: '@Houkaistarrail_jp',
    channelName: '崩壊：スターレイル',
    channelUrl: 'https://www.youtube.com/@Houkaistarrail_jp',
  },
  endfield: {
    handle: '@arknightsendfieldJP',
    channelName: 'アークナイツ：エンドフィールド',
    channelUrl: 'https://www.youtube.com/@arknightsendfieldJP',
  },
  silver_palace: {
    handle: '@SilverPalace_JA',
    channelName: '白銀の城-公式',
    channelUrl: 'https://www.youtube.com/@SilverPalace_JA',
  },
};

const MONID_RUN_URL = 'https://api.monid.ai/v1/run';

function toNumberOrNull(value: unknown): number | null {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value === 'string') {
    const cleaned = value.replace(/[,\s]/g, '');
    const parsed = Number(cleaned);
    if (Number.isFinite(parsed)) return parsed;
  }
  return null;
}

function extractVideoIdFromUrl(url: string): string | null {
  try {
    const parsed = new URL(url);
    const v = parsed.searchParams.get('v');
    if (v) return v;
    const parts = parsed.pathname.split('/').filter(Boolean);
    if (parts[0] === 'shorts' || parts[0] === 'embed' || parts[0] === 'live') {
      return parts[1] ?? null;
    }
    if (parsed.hostname === 'youtu.be' && parts[0]) {
      return parts[0];
    }
    return null;
  } catch {
    return null;
  }
}

export function normalizeMonidYoutubeVideos(
  rawOutput: unknown,
  fallback?: { gameId?: GameId; channelName?: string }
): YoutubeVideoItem[] {
  let list: unknown[] = [];

  if (Array.isArray(rawOutput)) {
    list = rawOutput;
  } else if (rawOutput && typeof rawOutput === 'object') {
    const obj = rawOutput as Record<string, unknown>;
    const candidate =
      obj.videos ?? obj.items ?? obj.results ?? obj.data ?? obj.uploads;
    if (Array.isArray(candidate)) {
      list = candidate;
    }
  }

  const out: YoutubeVideoItem[] = [];
  const seen = new Set<string>();

  for (const row of list) {
    if (!row || typeof row !== 'object') continue;
    const r = row as Record<string, unknown>;

    const rawUrl = typeof r.url === 'string' ? r.url.trim() : '';
    const rawId =
      (typeof r.id === 'string' && r.id.trim()) ||
      (typeof r.videoId === 'string' && r.videoId.trim()) ||
      (typeof r.video_id === 'string' && r.video_id.trim()) ||
      (rawUrl ? extractVideoIdFromUrl(rawUrl) : null) ||
      '';

    if (!rawId || seen.has(rawId)) continue;
    seen.add(rawId);

    const title =
      (typeof r.title === 'string' && r.title.trim()) || 'Tanpa Judul';
    const url = rawUrl || `https://www.youtube.com/watch?v=${encodeURIComponent(rawId)}`;
    const thumbnailUrl =
      (typeof r.thumbnailUrl === 'string' && r.thumbnailUrl.trim()) ||
      (typeof r.thumbnail === 'string' && r.thumbnail.trim()) ||
      `https://i.ytimg.com/vi/${encodeURIComponent(rawId)}/hqdefault.jpg`;

    const channelObj =
      r.channel && typeof r.channel === 'object'
        ? (r.channel as Record<string, unknown>)
        : null;
    const channelName =
      (typeof channelObj?.name === 'string' && channelObj.name.trim()) ||
      (typeof r.channelName === 'string' && r.channelName.trim()) ||
      (typeof r.author === 'string' && r.author.trim()) ||
      fallback?.channelName ||
      'YouTube';

    const views = toNumberOrNull(
      r.views ?? r.viewCount ?? r.view_count
    );
    const durationSeconds = toNumberOrNull(
      r.durationSeconds ?? r.duration_seconds ?? r.duration
    );
    const publishedAt =
      (typeof r.postedAt === 'string' && r.postedAt.trim()) ||
      (typeof r.publishedAt === 'string' && r.publishedAt.trim()) ||
      (typeof r.published_at === 'string' && r.published_at.trim()) ||
      (typeof r.publishedText === 'string' && r.publishedText.trim()) ||
      null;

    out.push({
      id: rawId,
      gameId: fallback?.gameId,
      title,
      url,
      thumbnailUrl,
      channelName,
      views,
      durationSeconds,
      publishedAt,
    });
  }

  return out;
}

export function formatCompactViews(views: number | null): string | null {
  if (views === null || !Number.isFinite(views) || views < 0) return null;
  if (views >= 1_000_000) return `${(views / 1_000_000).toFixed(1)}M views`;
  if (views >= 1_000) return `${(views / 1_000).toFixed(1)}K views`;
  return `${Math.round(views)} views`;
}

export function formatVideoDuration(seconds: number | null): string | null {
  if (seconds === null || !Number.isFinite(seconds) || seconds <= 0) return null;
  const total = Math.floor(seconds);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  if (h > 0) {
    return `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  }
  return `${m}:${String(s).padStart(2, '0')}`;
}

export function buildGuideSearchQuery(
  gameId: GameId,
  characterName: string
): string {
  const gameName = GAMES[gameId]?.name ?? gameId;
  return `${characterName.trim()} ${gameName} build guide`;
}

export function buildYoutubeFallbackSearchUrl(query: string): string {
  return `https://www.youtube.com/results?search_query=${encodeURIComponent(query)}`;
}

async function callMonidFreeEndpoint(
  endpoint: '/free/youtube/channel-videos' | '/free/youtube/search',
  body: Record<string, unknown>,
  apiKey: string,
  fetchImpl: typeof fetch = fetch
): Promise<unknown> {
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
      endpoint,
      maxCost: 0,
      input: { body },
    }),
    signal: AbortSignal.timeout(45_000),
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

  const json = (await res.json()) as {
    output?: unknown;
    data?: unknown;
    message?: string;
    error?: string;
  };

  if (!res.ok) {
    throw new Error(json.message || json.error || `Monid HTTP ${res.status}`);
  }

  return json.output ?? json.data ?? [];
}

const YOUTUBE_RSS_TIMEOUT_MS = 15_000;
const channelIdCache = new Map<string, string>();

function decodeXmlEntities(raw: string): string {
  return raw
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&apos;/g, "'")
    .trim();
}

export function parseYoutubeRssXml(
  xml: string,
  defaults: { gameId: GameId; channelName: string }
): YoutubeVideoItem[] {
  const entries = xml.match(/<entry>[\s\S]*?<\/entry>/gi) ?? [];
  const seen = new Set<string>();
  const out: YoutubeVideoItem[] = [];

  for (const entry of entries) {
    const idMatch = entry.match(/<yt:videoId>([^<]+)<\/yt:videoId>/i);
    const id = idMatch?.[1]?.trim() ?? '';
    if (!id || seen.has(id)) continue;
    seen.add(id);

    const titleMatch = entry.match(/<title>([\s\S]*?)<\/title>/i);
    const title = titleMatch?.[1] ? decodeXmlEntities(titleMatch[1]) : '';
    if (!title) continue;

    const publishedMatch = entry.match(/<published>([^<]+)<\/published>/i);
    const publishedAt = publishedMatch?.[1]?.trim() ?? null;

    const authorMatch = entry.match(
      /<author>[\s\S]*?<name>([\s\S]*?)<\/name>[\s\S]*?<\/author>/i
    );
    const channelName = authorMatch?.[1]
      ? decodeXmlEntities(authorMatch[1])
      : defaults.channelName;

    const thumbMatch = entry.match(/<media:thumbnail[^>]+url="([^"]+)"/i);
    const thumbnailUrl =
      thumbMatch?.[1]?.trim() ||
      `https://i.ytimg.com/vi/${encodeURIComponent(id)}/hqdefault.jpg`;

    const viewsMatch = entry.match(/<media:statistics[^>]+views="(\d+)"/i);
    const views = viewsMatch?.[1] ? toNumberOrNull(viewsMatch[1]) : null;

    out.push({
      id,
      gameId: defaults.gameId,
      title,
      url: `https://www.youtube.com/watch?v=${encodeURIComponent(id)}`,
      thumbnailUrl,
      channelName,
      views,
      durationSeconds: null,
      publishedAt,
    });
  }

  return out;
}

async function resolveYoutubeChannelId(
  channelUrl: string,
  fetchImpl: typeof fetch
): Promise<string | null> {
  const cached = channelIdCache.get(channelUrl);
  if (cached) return cached;

  const res = await fetchImpl(channelUrl, {
    method: 'GET',
    headers: {
      Accept: 'text/html,application/xhtml+xml',
      'Accept-Language': 'ja,en;q=0.9',
    },
    signal: AbortSignal.timeout(YOUTUBE_RSS_TIMEOUT_MS),
  });
  if (!res.ok) return null;

  const html = await res.text();
  const match =
    html.match(/"externalId"\s*:\s*"(UC[a-zA-Z0-9_-]{22})"/) ||
    html.match(/"channelId"\s*:\s*"(UC[a-zA-Z0-9_-]{22})"/) ||
    html.match(/youtube\.com\/channel\/(UC[a-zA-Z0-9_-]{22})/);

  const channelId = match?.[1] ?? null;
  if (channelId) {
    channelIdCache.set(channelUrl, channelId);
  }
  return channelId;
}

async function fetchYoutubeOfficialRss(
  gameId: GameId,
  perGameLimit: number,
  fetchImpl: typeof fetch
): Promise<YoutubeVideoItem[]> {
  const ch = OFFICIAL_YOUTUBE_CHANNELS[gameId];
  const channelId = await resolveYoutubeChannelId(ch.channelUrl, fetchImpl);
  if (!channelId) {
    throw new Error(`Channel ID YouTube tidak ditemukan untuk ${ch.handle}`);
  }

  const rssUrl = `https://www.youtube.com/feeds/videos.xml?channel_id=${encodeURIComponent(channelId)}`;
  const res = await fetchImpl(rssUrl, {
    method: 'GET',
    headers: { Accept: 'application/atom+xml,application/xml,text/xml' },
    signal: AbortSignal.timeout(YOUTUBE_RSS_TIMEOUT_MS),
  });
  if (!res.ok) {
    throw new Error(`YouTube RSS HTTP ${res.status}`);
  }

  const xml = await res.text();
  return parseYoutubeRssXml(xml, {
    gameId,
    channelName: ch.channelName,
  }).slice(0, perGameLimit);
}

export async function fetchOfficialYoutubeFeed(options?: {
  apiKey?: string;
  games?: GameId[];
  perGameLimit?: number;
  preferRss?: boolean;
  fetchImpl?: typeof fetch;
}): Promise<YoutubeFeedResponse> {
  const apiKey = (options?.apiKey ?? process.env.MONID_API_KEY ?? '').trim();
  const preferRss = options?.preferRss ?? false;
  const nowMs = Date.now();

  if (!apiKey && !preferRss) {
    return {
      configured: false,
      cached: false,
      fetchedAt: nowMs,
      items: [],
      sourceErrors: {},
    };
  }

  const targetGames = options?.games?.length ? options.games : GAME_ORDER;
  const perGameLimit = Math.max(1, Math.min(10, options?.perGameLimit ?? 5));
  const fetchImpl = options?.fetchImpl ?? fetch;

  const settled = await Promise.allSettled(
    targetGames.map(async (gameId) => {
      const ch = OFFICIAL_YOUTUBE_CHANNELS[gameId];

      // 1. Prioritaskan YouTube Official RSS Feed ($0, 100% kronologis terbaru, tanpa kuota Monid)
      if (preferRss) {
        try {
          const rssVideos = await fetchYoutubeOfficialRss(
            gameId,
            perGameLimit,
            fetchImpl
          );
          if (rssVideos.length > 0) {
            return { gameId, videos: rssVideos };
          }
        } catch (rssErr) {
          if (!apiKey) {
            throw rssErr;
          }
        }
      }

      if (!apiKey) {
        return { gameId, videos: [] as YoutubeVideoItem[] };
      }

      // 2. Fallback ke Monid /free/youtube/channel-videos ($0 Free)
      const raw = await callMonidFreeEndpoint(
        '/free/youtube/channel-videos',
        { channel: ch.handle },
        apiKey,
        fetchImpl
      );
      const videos = normalizeMonidYoutubeVideos(raw, {
        gameId,
        channelName: ch.channelName,
      }).slice(0, perGameLimit);
      return { gameId, videos };
    })
  );

  const items: YoutubeVideoItem[] = [];
  const sourceErrors: Partial<Record<GameId, string>> = {};

  settled.forEach((res, idx) => {
    const gameId = targetGames[idx];
    if (res.status === 'fulfilled') {
      items.push(...res.value.videos);
    } else {
      sourceErrors[gameId] =
        res.reason instanceof Error
          ? res.reason.message
          : 'Gagal mengambil video channel.';
    }
  });

  // Urutkan dari yang paling baru bila timestamp ISO tersedia
  items.sort((a, b) => {
    const ta = a.publishedAt ? Date.parse(a.publishedAt) : NaN;
    const tb = b.publishedAt ? Date.parse(b.publishedAt) : NaN;
    if (Number.isFinite(ta) && Number.isFinite(tb)) return tb - ta;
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

export async function fetchCharacterGuideVideos(
  gameId: GameId,
  characterName: string,
  options?: {
    apiKey?: string;
    limit?: number;
    fetchImpl?: typeof fetch;
  }
): Promise<YoutubeGuideResponse> {
  const query = buildGuideSearchQuery(gameId, characterName);
  const fallbackSearchUrl = buildYoutubeFallbackSearchUrl(query);
  const apiKey = (options?.apiKey ?? process.env.MONID_API_KEY ?? '').trim();
  const nowMs = Date.now();

  if (!apiKey) {
    return {
      configured: false,
      cached: false,
      query,
      fallbackSearchUrl,
      fetchedAt: nowMs,
      items: [],
    };
  }

  const limit = Math.max(1, Math.min(8, options?.limit ?? 4));
  const fetchImpl = options?.fetchImpl ?? fetch;

  try {
    const raw = await callMonidFreeEndpoint(
      '/free/youtube/search',
      { query },
      apiKey,
      fetchImpl
    );
    const items = normalizeMonidYoutubeVideos(raw, { gameId }).slice(0, limit);
    return {
      configured: true,
      cached: false,
      query,
      fallbackSearchUrl,
      fetchedAt: nowMs,
      items,
    };
  } catch (err) {
    return {
      configured: true,
      cached: false,
      query,
      fallbackSearchUrl,
      fetchedAt: nowMs,
      items: [],
      error:
        err instanceof Error
          ? err.message
          : 'Gagal mencari video guide di Monid.',
    };
  }
}
