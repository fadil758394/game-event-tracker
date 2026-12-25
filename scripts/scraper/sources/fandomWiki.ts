import * as cheerio from 'cheerio';
import {
  GameId,
  ScrapedEvent,
  buildEventId,
  fetchWithTimeout,
  inferCategory,
  parseAsiaDate,
} from '../types';

interface FandomWikiConfig {
  gameId: GameId;
  wikiBaseUrl: string;
  pageTitle: string;
}

interface MediaWikiParseResponse {
  parse?: {
    title?: string;
    text?: {
      '*'?: string;
    };
  };
  error?: {
    code?: string;
    info?: string;
  };
}

export async function scrapeFandomEvents(
  config: FandomWikiConfig
): Promise<ScrapedEvent[]> {
  const apiUrl = `${config.wikiBaseUrl}/api.php?action=parse&page=${encodeURIComponent(
    config.pageTitle
  )}&prop=text&format=json`;

  const res = await fetchWithTimeout(apiUrl);
  if (!res.ok) {
    throw new Error(`Fandom API HTTP ${res.status} (${config.pageTitle})`);
  }

  const json = (await res.json()) as MediaWikiParseResponse;
  if (json.error) {
    throw new Error(
      `Fandom API error: ${json.error.code ?? 'unknown'} - ${json.error.info ?? ''}`
    );
  }

  const html = json.parse?.text?.['*'];
  if (!html) {
    throw new Error('Respons Fandom MediaWiki API tidak berisi HTML.');
  }

  const $ = cheerio.load(html);
  const events: ScrapedEvent[] = [];
  const seenIds = new Set<string>();

  // Ambil 2 tabel wikitable pertama (biasanya "Current" dan "Upcoming")
  const tables = $('table.wikitable').slice(0, 2);

  tables.each((_, tableEl) => {
    const rows = $(tableEl).find('tr');
    rows.each((rowIdx, trEl) => {
      if (rowIdx === 0) return; // skip header row

      const cells = $(trEl).find('td');
      if (cells.length < 2) return;

      const firstCell = $(cells[0]);
      const durationCell = $(cells[1]);
      const typeCell = cells.length >= 3 ? $(cells[2]) : null;

      // Cari link judul utama (abaikan link gambar File:...)
      const titleLink = firstCell
        .find('a')
        .filter((__, a) => {
          const href = $(a).attr('href') ?? '';
          const titleAttr = $(a).attr('title') ?? '';
          const text = $(a).text().trim();
          return (
            Boolean(text) &&
            !titleAttr.startsWith('File:') &&
            !href.includes('/File:')
          );
        })
        .first();

      const rawTitle = (titleLink.text().trim() || firstCell.text().trim())
        .replace(/^File:[^\s]+\.(png|jpe?g|webp|gif)\s*/i, '')
        .replace(/\s+/g, ' ')
        .trim();

      if (!rawTitle) return;

      const durationText = durationCell.text().replace(/\s+/g, ' ').trim();
      const rangeParts = durationText.split(/\s*[–—-]\s*|\s+to\s+/i);
      if (rangeParts.length < 2) return;

      const startTime = parseAsiaDate(rangeParts[0], 'start');
      const endTime = parseAsiaDate(rangeParts[1], 'end');
      if (!startTime || !endTime || endTime <= startTime) return;

      const typeText = typeCell ? typeCell.text().replace(/\s+/g, ' ').trim() : '';
      const href = titleLink.attr('href');
      const sourceUrl = href
        ? href.startsWith('http')
          ? href
          : `${config.wikiBaseUrl}${href}`
        : `${config.wikiBaseUrl}/wiki/${encodeURIComponent(config.pageTitle)}`;

      const imgEl = firstCell.find('img').first();
      const rawImgSrc = (
        imgEl.attr('data-src') ??
        imgEl.attr('src') ??
        ''
      ).trim();
      const imageUrl = /^https?:\/\//i.test(rawImgSrc) ? rawImgSrc : undefined;

      const id = buildEventId(config.gameId, rawTitle, startTime);
      if (seenIds.has(id)) return;
      seenIds.add(id);

      events.push({
        id,
        gameId: config.gameId,
        title: rawTitle,
        category: inferCategory(typeText, rawTitle),
        startTime,
        endTime,
        description: typeText ? `Tipe: ${typeText}` : undefined,
        sourceUrl,
        imageUrl,
      });
    });
  });

  if (events.length === 0) {
    throw new Error('Tidak ditemukan event valid pada tabel Fandom Wiki.');
  }

  return events;
}
