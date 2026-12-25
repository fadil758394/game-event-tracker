import { NextResponse } from 'next/server';
import {
  GameId,
  OfficialNewsCategory,
  OfficialNewsItem,
} from '@/types/event';

const USER_AGENT =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

const PER_GAME_LIMIT = 8;

function cleanText(input: unknown, maxLen = 200): string {
  if (typeof input !== 'string') return '';
  const cleaned = input.replace(/\s+/g, ' ').trim();
  if (cleaned.length <= maxLen) return cleaned;
  return `${cleaned.slice(0, maxLen - 1).trimEnd()}…`;
}

function normalizeImageUrl(raw: unknown): string | undefined {
  if (typeof raw !== 'string') return undefined;
  const trimmed = raw.trim();
  if (!trimmed.startsWith('https://')) return undefined;
  return trimmed;
}

function extractJsonArray(str: string, startIdx: number): string | null {
  let depth = 0;
  let inStr = false;
  let esc = false;
  for (let i = startIdx; i < str.length; i++) {
    const ch = str[i];
    if (inStr) {
      if (esc) {
        esc = false;
      } else if (ch === '\\') {
        esc = true;
      } else if (ch === '"') {
        inStr = false;
      }
    } else {
      if (ch === '"') {
        inStr = true;
      } else if (ch === '[') {
        depth++;
      } else if (ch === ']') {
        depth--;
        if (depth === 0) return str.slice(startIdx, i + 1);
      }
    }
  }
  return null;
}

interface HoYoLabNewsEntry {
  post?: {
    post_id?: string;
    subject?: string;
    content?: string;
    cover?: string;
    created_at?: number;
  };
  image_list?: Array<{ url?: string }>;
  cover_list?: Array<{ url?: string }>;
}

async function fetchHoYoLabNews(
  gameId: 'genshin' | 'hsr',
  gids: number
): Promise<OfficialNewsItem[]> {
  const types: Array<{ type: number; category: OfficialNewsCategory }> = [
    { type: 1, category: 'notice' },
    { type: 2, category: 'event' },
    { type: 3, category: 'news' },
  ];

  const settled = await Promise.allSettled(
    types.map(async ({ type, category }) => {
      const url = `https://bbs-api-os.hoyolab.com/community/post/wapi/getNewsList?gids=${gids}&page_size=6&type=${type}`;
      const res = await fetch(url, {
        headers: {
          'User-Agent': USER_AGENT,
          'x-rpc-language': 'id-id',
          Accept: 'application/json',
        },
        signal: AbortSignal.timeout(8000),
      });
      if (!res.ok) {
        throw new Error(`HoYoLAB HTTP ${res.status}`);
      }
      const json = (await res.json()) as {
        retcode?: number;
        data?: { list?: HoYoLabNewsEntry[] };
      };
      if (json.retcode !== 0 || !Array.isArray(json.data?.list)) {
        throw new Error(`HoYoLAB retcode ${String(json.retcode)}`);
      }
      return { category, list: json.data.list };
    })
  );

  const byId = new Map<string, OfficialNewsItem>();

  for (const result of settled) {
    if (result.status !== 'fulfilled') continue;
    const { category, list } = result.value;

    for (const entry of list) {
      const postId = entry.post?.post_id;
      const title = cleanText(entry.post?.subject, 160);
      if (!postId || !title) continue;

      const createdSec = Number(entry.post?.created_at ?? 0);
      const publishedAt =
        Number.isFinite(createdSec) && createdSec > 0
          ? createdSec * 1000
          : Date.now();

      const imageUrl =
        normalizeImageUrl(entry.image_list?.[0]?.url) ??
        normalizeImageUrl(entry.cover_list?.[0]?.url) ??
        normalizeImageUrl(entry.post?.cover);

      const id = `${gameId}_${postId}`;
      if (!byId.has(id)) {
        byId.set(id, {
          id,
          gameId,
          title,
          summary: cleanText(entry.post?.content, 190),
          url: `https://www.hoyolab.com/article/${encodeURIComponent(postId)}`,
          imageUrl,
          category,
          sourceLabel: 'HoYoLAB Resmi',
          publishedAt,
        });
      }
    }
  }

  if (byId.size === 0) {
    throw new Error('Tidak ada berita HoYoLAB yang berhasil dimuat.');
  }

  return [...byId.values()]
    .sort((a, b) => b.publishedAt - a.publishedAt)
    .slice(0, PER_GAME_LIMIT);
}

interface EndfieldBulletin {
  cid?: string;
  tab?: string;
  title?: string;
  displayTime?: number;
  cover?: string;
  extraCover?: string;
  brief?: string;
}

async function fetchEndfieldNews(): Promise<OfficialNewsItem[]> {
  const res = await fetch('https://endfield.gryphline.com/id-id/news', {
    headers: {
      'User-Agent': USER_AGENT,
      Accept: 'text/html,application/xhtml+xml',
    },
    signal: AbortSignal.timeout(8000),
  });

  if (!res.ok) {
    throw new Error(`Endfield HTTP ${res.status}`);
  }

  const html = await res.text();
  const markerIdx = html.indexOf('bulletins\\":[');
  if (markerIdx === -1) {
    throw new Error('Payload bulletins Endfield tidak ditemukan.');
  }

  const chunkStart = html.lastIndexOf('self.__next_f.push(', markerIdx);
  const chunkEnd = html.indexOf('</script>', markerIdx);
  if (chunkStart === -1 || chunkEnd === -1) {
    throw new Error('Script RSC Endfield tidak lengkap.');
  }

  const scriptStr = html.slice(chunkStart, chunkEnd);
  const match = scriptStr.match(/self\.__next_f\.push\(\[1,"([\s\S]*)"\]\)/);
  if (!match) {
    throw new Error('Gagal membaca payload RSC Endfield.');
  }

  const decoded = JSON.parse(`"${match[1]}"`) as string;
  const bIdx = decoded.indexOf('"bulletins":[');
  if (bIdx === -1) {
    throw new Error('Array bulletins Endfield tidak ditemukan.');
  }

  const arrStr = extractJsonArray(decoded, decoded.indexOf('[', bIdx));
  if (!arrStr) {
    throw new Error('Gagal mengekstrak array bulletins Endfield.');
  }

  const bulletins = JSON.parse(arrStr) as EndfieldBulletin[];
  const items: OfficialNewsItem[] = [];

  for (const item of bulletins) {
    const cid = item.cid?.trim();
    const title = cleanText(item.title, 160);
    if (!cid || !title) continue;

    const tab = (item.tab ?? '').toLowerCase();
    const category: OfficialNewsCategory =
      tab === 'notices' ? 'notice' : tab === 'events' ? 'event' : 'news';

    const tsSec = Number(item.displayTime ?? 0);
    const publishedAt =
      Number.isFinite(tsSec) && tsSec > 0 ? tsSec * 1000 : Date.now();

    items.push({
      id: `endfield_${cid}`,
      gameId: 'endfield',
      title,
      summary: cleanText(item.brief, 190),
      url: `https://endfield.gryphline.com/id-id/news/${encodeURIComponent(cid)}`,
      imageUrl:
        normalizeImageUrl(item.cover) ?? normalizeImageUrl(item.extraCover),
      category,
      sourceLabel: 'Gryphline Resmi',
      publishedAt,
    });
  }

  return items
    .sort((a, b) => b.publishedAt - a.publishedAt)
    .slice(0, PER_GAME_LIMIT);
}

interface SilverPalaceNewsEntry {
  id?: string | number;
  title?: string;
  cover?: string;
  banner_img?: string;
  desc?: string;
  category?: string;
  show_time?: number;
}

async function fetchSilverPalaceNews(): Promise<OfficialNewsItem[]> {
  const url =
    'https://silverpalace.elementagames.com/server/index.php/home/news_list?lang=id-id&page=1&size=10';
  const res = await fetch(url, {
    headers: {
      'User-Agent': USER_AGENT,
      Accept: 'application/json',
    },
    signal: AbortSignal.timeout(8000),
  });

  if (!res.ok) {
    throw new Error(`Silver Palace HTTP ${res.status}`);
  }

  const json = (await res.json()) as {
    code?: number;
    data?: { list?: SilverPalaceNewsEntry[] };
  };

  if (json.code !== 0 || !Array.isArray(json.data?.list)) {
    throw new Error(`Silver Palace API code ${String(json.code)}`);
  }

  const items: OfficialNewsItem[] = [];
  for (const item of json.data.list) {
    const idStr = item.id !== undefined ? String(item.id).trim() : '';
    const title = cleanText(item.title, 160);
    if (!idStr || !title) continue;

    const rawCat = (item.category ?? '').toLowerCase();
    const category: OfficialNewsCategory =
      rawCat === 'announcements'
        ? 'notice'
        : rawCat === 'events'
          ? 'event'
          : 'news';

    const tsSec = Number(item.show_time ?? 0);
    const publishedAt =
      Number.isFinite(tsSec) && tsSec > 0 ? tsSec * 1000 : Date.now();

    const summary = cleanText(item.desc, 190);
    items.push({
      id: `silver_palace_${idStr}`,
      gameId: 'silver_palace',
      title,
      summary: summary === title ? '' : summary,
      url: `https://silverpalace.elementagames.com/id-id/newsDetail?id=${encodeURIComponent(idStr)}`,
      imageUrl:
        normalizeImageUrl(item.cover) ?? normalizeImageUrl(item.banner_img),
      category,
      sourceLabel: 'Elementa Resmi',
      publishedAt,
    });
  }

  return items
    .sort((a, b) => b.publishedAt - a.publishedAt)
    .slice(0, PER_GAME_LIMIT);
}

export async function GET() {
  const sources: Array<{
    gameId: GameId;
    run: () => Promise<OfficialNewsItem[]>;
  }> = [
    { gameId: 'genshin', run: () => fetchHoYoLabNews('genshin', 2) },
    { gameId: 'hsr', run: () => fetchHoYoLabNews('hsr', 6) },
    { gameId: 'endfield', run: fetchEndfieldNews },
    { gameId: 'silver_palace', run: fetchSilverPalaceNews },
  ];

  const settled = await Promise.allSettled(sources.map((s) => s.run()));

  const items: OfficialNewsItem[] = [];
  const sourceErrors: Partial<Record<GameId, string>> = {};

  settled.forEach((res, idx) => {
    const gameId = sources[idx].gameId;
    if (res.status === 'fulfilled') {
      items.push(...res.value);
    } else {
      sourceErrors[gameId] =
        res.reason instanceof Error
          ? res.reason.message
          : 'Gagal memuat berita resmi.';
    }
  });

  items.sort((a, b) => b.publishedAt - a.publishedAt);

  return NextResponse.json(
    {
      items,
      fetchedAt: Date.now(),
      sourceErrors,
    },
    {
      status: 200,
      headers: {
        'Cache-Control':
          'public, max-age=300, s-maxage=900, stale-while-revalidate=1800',
      },
    }
  );
}
