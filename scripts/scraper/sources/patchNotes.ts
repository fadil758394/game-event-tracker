import {
  cleanWhitespace,
  extractVersionLabel,
  isPatchArticleTitle,
  parseArticleHtmlToPatchNote,
  parsePlainTextToPatchStructure,
} from '../../../src/lib/patchNotes';
import { GameId, PatchNote } from '../../../src/types/event';

export type ScrapedPatchNote = Omit<PatchNote, 'createdAt' | 'updatedAt'>;

export interface PatchNotesScrapeReport {
  notes: ScrapedPatchNote[];
  errors: Array<{ gameId: GameId; message: string }>;
}

const USER_AGENT =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

const MAX_NOTES_PER_GAME = 3;

function normalizeUrl(raw: unknown): string | undefined {
  if (typeof raw !== 'string') return undefined;
  const trimmed = raw.trim();
  if (!/^https?:\/\//i.test(trimmed)) return undefined;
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

function parseHoYoStructuredContent(raw: unknown): string {
  if (typeof raw !== 'string' || !raw.trim()) return '';
  const trimmed = raw.trim();
  if (trimmed.startsWith('[')) {
    try {
      const blocks = JSON.parse(trimmed) as Array<{ insert?: unknown }>;
      if (Array.isArray(blocks)) {
        return blocks
          .map((b) => (typeof b?.insert === 'string' ? b.insert : ''))
          .join('');
      }
    } catch {
      // fall through
    }
  }
  return trimmed;
}

interface HoYoNewsEntry {
  post?: {
    post_id?: string;
    subject?: string;
    content?: string;
    structured_content?: string;
    cover?: string;
    created_at?: number;
  };
  image_list?: Array<{ url?: string }>;
  cover_list?: Array<{ url?: string }>;
}

async function scrapeHoYoPatchNotes(
  gameId: 'genshin' | 'hsr',
  gids: number
): Promise<ScrapedPatchNote[]> {
  const types = [1, 3]; // 1: Notice, 3: Info/News
  const candidates = new Map<
    string,
    { postId: string; title: string; publishedAt: number; imageUrl?: string; preview: string }
  >();

  for (const type of types) {
    const url = `https://bbs-api-os.hoyolab.com/community/post/wapi/getNewsList?gids=${gids}&page_size=15&type=${type}`;
    const res = await fetch(url, {
      headers: {
        'User-Agent': USER_AGENT,
        'x-rpc-language': 'id-id',
        Accept: 'application/json',
      },
      signal: AbortSignal.timeout(10000),
    });
    if (!res.ok) continue;

    const json = (await res.json()) as {
      retcode?: number;
      data?: { list?: HoYoNewsEntry[] };
    };
    if (json.retcode !== 0 || !Array.isArray(json.data?.list)) continue;

    for (const entry of json.data.list) {
      const postId = entry.post?.post_id?.trim();
      const title = cleanWhitespace(entry.post?.subject, 200);
      if (!postId || !title || !isPatchArticleTitle(title)) continue;

      const createdSec = Number(entry.post?.created_at ?? 0);
      const publishedAt =
        Number.isFinite(createdSec) && createdSec > 0 ? createdSec * 1000 : Date.now();
      const imageUrl =
        normalizeUrl(entry.image_list?.[0]?.url) ??
        normalizeUrl(entry.cover_list?.[0]?.url) ??
        normalizeUrl(entry.post?.cover);

      if (!candidates.has(postId)) {
        candidates.set(postId, {
          postId,
          title,
          publishedAt,
          imageUrl,
          preview: cleanWhitespace(entry.post?.content, 500),
        });
      }
    }
  }

  const sorted = [...candidates.values()]
    .sort((a, b) => b.publishedAt - a.publishedAt)
    .slice(0, MAX_NOTES_PER_GAME);

  const notes: ScrapedPatchNote[] = [];

  for (const item of sorted) {
    const sourceUrl = `https://www.hoyolab.com/article/${encodeURIComponent(item.postId)}`;
    const id = `${gameId}_patch_${item.postId}`;
    try {
      const detailRes = await fetch(
        `https://bbs-api-os.hoyolab.com/community/post/wapi/getPostFull?post_id=${encodeURIComponent(item.postId)}`,
        {
          headers: {
            'User-Agent': USER_AGENT,
            'x-rpc-language': 'id-id',
            Accept: 'application/json',
          },
          signal: AbortSignal.timeout(10000),
        }
      );

      if (detailRes.ok) {
        const detailJson = (await detailRes.json()) as {
          retcode?: number;
          data?: { post?: HoYoNewsEntry };
        };
        const fullPost = detailJson.data?.post?.post;
        const rawHtmlOrText = fullPost?.content ?? '';
        const structuredText = parseHoYoStructuredContent(fullPost?.structured_content);

        if (rawHtmlOrText && /<[a-z][\s\S]*>/i.test(rawHtmlOrText)) {
          notes.push(
            parseArticleHtmlToPatchNote(rawHtmlOrText, {
              id,
              gameId,
              title: item.title,
              sourceUrl,
              publishedAt: item.publishedAt,
              imageUrl: item.imageUrl,
            })
          );
          continue;
        }

        const plainSource = structuredText || rawHtmlOrText || item.preview;
        const parsed = parsePlainTextToPatchStructure(plainSource);
        notes.push({
          id,
          gameId,
          versionLabel: extractVersionLabel(item.title, plainSource),
          title: item.title,
          summary: parsed.summary || item.preview,
          highlights: parsed.highlights,
          sections: parsed.sections,
          releaseDateText: parsed.releaseDateText,
          publishedAt: item.publishedAt,
          sourceUrl,
          imageUrl: item.imageUrl,
          source: 'scraper',
          userEdited: false,
        });
        continue;
      }
    } catch {
      // Fallback to preview text below
    }

    const parsed = parsePlainTextToPatchStructure(item.preview);
    notes.push({
      id,
      gameId,
      versionLabel: extractVersionLabel(item.title, item.preview),
      title: item.title,
      summary: parsed.summary || item.preview,
      highlights: parsed.highlights,
      sections: parsed.sections,
      releaseDateText: parsed.releaseDateText,
      publishedAt: item.publishedAt,
      sourceUrl,
      imageUrl: item.imageUrl,
      source: 'scraper',
      userEdited: false,
    });
  }

  return notes;
}

interface EndfieldBulletin {
  cid?: string;
  title?: string;
  displayTime?: number;
  cover?: string;
  extraCover?: string;
  brief?: string;
}

function extractEndfieldRscDetailHtml(pageHtml: string): string | null {
  // Next.js RSC payloads often embed article HTML under "content":"<p>..."
  const matches = pageHtml.matchAll(/self\.__next_f\.push\(\[1,"([\s\S]*?)"\]\)/g);
  for (const m of matches) {
    try {
      const decoded = JSON.parse(`"${m[1]}"`) as string;
      const contentMatch = decoded.match(/"data":"((?:\\.|[^"\\])*)"/);
      if (contentMatch?.[1] && contentMatch[1].length > 200) {
        const unescaped = JSON.parse(`"${contentMatch[1]}"`) as string;
        if (/<p|<div|<h\d/i.test(unescaped)) {
          return unescaped;
        }
      }
    } catch {
      // ignore malformed chunk
    }
  }
  return null;
}

async function scrapeEndfieldPatchNotes(): Promise<ScrapedPatchNote[]> {
  const listRes = await fetch('https://endfield.gryphline.com/en-us/news', {
    headers: {
      'User-Agent': USER_AGENT,
      Accept: 'text/html,application/xhtml+xml',
    },
    signal: AbortSignal.timeout(10000),
  });
  if (!listRes.ok) {
    throw new Error(`Endfield news list HTTP ${listRes.status}`);
  }

  const html = await listRes.text();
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
  const matched = bulletins
    .filter((b) => Boolean(b.cid) && isPatchArticleTitle(b.title ?? ''))
    .sort((a, b) => Number(b.displayTime ?? 0) - Number(a.displayTime ?? 0))
    .slice(0, MAX_NOTES_PER_GAME);

  const notes: ScrapedPatchNote[] = [];

  for (const item of matched) {
    const cid = item.cid!.trim();
    const title = cleanWhitespace(item.title, 200);
    const sourceUrl = `https://endfield.gryphline.com/en-us/news/${encodeURIComponent(cid)}`;
    const id = `endfield_patch_${cid}`;
    const tsSec = Number(item.displayTime ?? 0);
    const publishedAt = Number.isFinite(tsSec) && tsSec > 0 ? tsSec * 1000 : Date.now();
    const imageUrl = normalizeUrl(item.cover) ?? normalizeUrl(item.extraCover);

    try {
      const detailRes = await fetch(sourceUrl, {
        headers: {
          'User-Agent': USER_AGENT,
          Accept: 'text/html,application/xhtml+xml',
        },
        signal: AbortSignal.timeout(10000),
      });
      if (detailRes.ok) {
        const detailHtml = await detailRes.text();
        const rscHtml = extractEndfieldRscDetailHtml(detailHtml);
        const targetHtml = rscHtml ?? detailHtml;
        notes.push(
          parseArticleHtmlToPatchNote(targetHtml, {
            id,
            gameId: 'endfield',
            title,
            sourceUrl,
            publishedAt,
            imageUrl,
          })
        );
        continue;
      }
    } catch {
      // Fallback to brief
    }

    const brief = cleanWhitespace(item.brief, 550);
    const parsed = parsePlainTextToPatchStructure(brief);
    notes.push({
      id,
      gameId: 'endfield',
      versionLabel: extractVersionLabel(title, brief),
      title,
      summary: parsed.summary || brief,
      highlights: parsed.highlights,
      sections: parsed.sections,
      releaseDateText: parsed.releaseDateText,
      publishedAt,
      sourceUrl,
      imageUrl,
      source: 'scraper',
      userEdited: false,
    });
  }

  return notes;
}

interface SilverPalaceNewsEntry {
  id?: string | number;
  title?: string;
  cover?: string;
  banner_img?: string;
  desc?: string;
  content?: string;
  show_time?: number;
}

async function scrapeSilverPalacePatchNotes(): Promise<ScrapedPatchNote[]> {
  const url =
    'https://silverpalace.elementagames.com/server/index.php/home/news_list?lang=en-us&page=1&size=15';
  const res = await fetch(url, {
    headers: {
      'User-Agent': USER_AGENT,
      Accept: 'application/json',
    },
    signal: AbortSignal.timeout(10000),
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

  const matched = json.data.list
    .filter((entry) => entry.id !== undefined && isPatchArticleTitle(entry.title ?? ''))
    .sort((a, b) => Number(b.show_time ?? 0) - Number(a.show_time ?? 0))
    .slice(0, MAX_NOTES_PER_GAME);

  const notes: ScrapedPatchNote[] = [];

  for (const item of matched) {
    const idStr = String(item.id).trim();
    const title = cleanWhitespace(item.title, 200);
    const sourceUrl = `https://silverpalace.elementagames.com/en-us/news/${encodeURIComponent(idStr)}`;
    const id = `silver_palace_patch_${idStr}`;
    const tsSec = Number(item.show_time ?? 0);
    const publishedAt = Number.isFinite(tsSec) && tsSec > 0 ? tsSec * 1000 : Date.now();
    const imageUrl = normalizeUrl(item.cover) ?? normalizeUrl(item.banner_img);

    let detailHtml = '';
    try {
      const detailRes = await fetch(
        `https://silverpalace.elementagames.com/server/index.php/home/news_detail?lang=en-us&id=${encodeURIComponent(idStr)}`,
        {
          headers: {
            'User-Agent': USER_AGENT,
            Accept: 'application/json',
          },
          signal: AbortSignal.timeout(8000),
        }
      );
      if (detailRes.ok) {
        const detailJson = (await detailRes.json()) as {
          code?: number;
          data?: { content?: string };
        };
        if (detailJson.code === 0 && typeof detailJson.data?.content === 'string') {
          detailHtml = detailJson.data.content;
        }
      }
    } catch {
      // ignore and fall back to desc
    }

    if (detailHtml && /<[a-z][\s\S]*>/i.test(detailHtml)) {
      notes.push(
        parseArticleHtmlToPatchNote(detailHtml, {
          id,
          gameId: 'silver_palace',
          title,
          sourceUrl,
          publishedAt,
          imageUrl,
        })
      );
    } else {
      const textSource = detailHtml || item.content || item.desc || '';
      const parsed = parsePlainTextToPatchStructure(textSource);
      notes.push({
        id,
        gameId: 'silver_palace',
        versionLabel: extractVersionLabel(title, textSource),
        title,
        summary: parsed.summary || cleanWhitespace(item.desc, 300),
        highlights: parsed.highlights,
        sections: parsed.sections,
        releaseDateText: parsed.releaseDateText,
        publishedAt,
        sourceUrl,
        imageUrl,
        source: 'scraper',
        userEdited: false,
      });
    }
  }

  return notes;
}

export async function scrapeAllPatchNotes(): Promise<PatchNotesScrapeReport> {
  const tasks: Array<{ gameId: GameId; run: () => Promise<ScrapedPatchNote[]> }> = [
    { gameId: 'genshin', run: () => scrapeHoYoPatchNotes('genshin', 2) },
    { gameId: 'hsr', run: () => scrapeHoYoPatchNotes('hsr', 6) },
    { gameId: 'endfield', run: scrapeEndfieldPatchNotes },
    { gameId: 'silver_palace', run: scrapeSilverPalacePatchNotes },
  ];

  const settled = await Promise.allSettled(tasks.map((t) => t.run()));
  const notes: ScrapedPatchNote[] = [];
  const errors: Array<{ gameId: GameId; message: string }> = [];

  settled.forEach((result, idx) => {
    const gameId = tasks[idx].gameId;
    if (result.status === 'fulfilled') {
      notes.push(...result.value);
    } else {
      errors.push({
        gameId,
        message:
          result.reason instanceof Error ? result.reason.message : String(result.reason),
      });
    }
  });

  return { notes, errors };
}
