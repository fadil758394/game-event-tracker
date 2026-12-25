import * as cheerio from 'cheerio';
import {
  ScrapedEvent,
  buildEventId,
  fetchWithTimeout,
  inferCategory,
  parseAsiaDate,
} from '../types';

const GAME8_ENDFIELD_URL =
  'https://game8.co/games/Arknights-Endfield/archives/535443';

const DATE_RANGE_REGEX =
  /([A-Za-z]{3,9}\s+\d{1,2}(?:,\s*\d{4})?|\d{4}[/-]\d{1,2}[/-]\d{1,2})\s*(?:~|–|—|-|to)\s*([A-Za-z]{3,9}\s+\d{1,2}(?:,\s*\d{4})?|\d{4}[/-]\d{1,2}[/-]\d{1,2})/i;

function ensureYear(dateStr: string, fallbackYear: number): string {
  if (/\d{4}/.test(dateStr)) return dateStr;
  return `${dateStr}, ${fallbackYear}`;
}

export async function scrapeEndfield(): Promise<ScrapedEvent[]> {
  const res = await fetchWithTimeout(GAME8_ENDFIELD_URL, {
    headers: {
      Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
      'Accept-Language': 'en-US,en;q=0.9',
    },
  });

  // Tangani blokir WAF (HTTP 202 x-amzn-waf-action) secara elegan tanpa bypass
  const wafAction = res.headers.get('x-amzn-waf-action');
  if (res.status === 202 || wafAction) {
    throw new Error(
      `Game8 mengembalikan WAF challenge (HTTP ${res.status}). Data lama Endfield di Firestore tetap dipertahankan.`
    );
  }

  if (!res.ok) {
    throw new Error(`Game8 HTTP ${res.status}`);
  }

  const html = await res.text();
  if (!html || html.length < 500) {
    throw new Error('HTML dari Game8 kosong atau terlalu pendek.');
  }

  const $ = cheerio.load(html);
  const events: ScrapedEvent[] = [];
  const seenIds = new Set<string>();
  const currentYear = new Date().getUTCFullYear();

  $('table').each((_, tableEl) => {
    $(tableEl)
      .find('tr')
      .each((rowIdx, trEl) => {
        if (rowIdx === 0) return;

        const cells = $(trEl).find('td');
        if (cells.length < 2) return;

        const cellTexts = cells
          .map((__, td) => $(td).text().replace(/\s+/g, ' ').trim())
          .get();

        // Cari sel yang memuat rentang tanggal
        const dateCellIdx = cellTexts.findIndex((t) => DATE_RANGE_REGEX.test(t));
        if (dateCellIdx === -1) return;

        const match = cellTexts[dateCellIdx].match(DATE_RANGE_REGEX);
        if (!match) return;

        const rawStart = ensureYear(match[1], currentYear);
        const rawEnd = ensureYear(match[2], currentYear);

        const startTime = parseAsiaDate(rawStart, 'start');
        let endTime = parseAsiaDate(rawEnd, 'end');
        if (!startTime || !endTime) return;

        // Jika melewati pergantian tahun (misal Des -> Jan tanpa tahun eksplisit)
        if (endTime <= startTime && !/\d{4}/.test(match[2])) {
          endTime = parseAsiaDate(ensureYear(match[2], currentYear + 1), 'end');
        }
        if (!endTime || endTime <= startTime) return;

        const titleCellIdx = dateCellIdx === 0 ? 1 : 0;
        const rawTitle = cellTexts[titleCellIdx];
        if (!rawTitle || rawTitle.length < 2) return;

        const link = $(cells[titleCellIdx]).find('a').first().attr('href');
        const sourceUrl = link
          ? link.startsWith('http')
            ? link
            : `https://game8.co${link}`
          : GAME8_ENDFIELD_URL;

        const id = buildEventId('endfield', rawTitle, startTime);
        if (seenIds.has(id)) return;
        seenIds.add(id);

        events.push({
          id,
          gameId: 'endfield',
          title: rawTitle,
          category: inferCategory('', rawTitle),
          startTime,
          endTime,
          description: cellTexts.length > 2 ? cellTexts[2] : undefined,
          sourceUrl,
        });
      });
  });

  if (events.length === 0) {
    throw new Error(
      'Tidak ditemukan tabel event valid di halaman Game8 Arknights: Endfield.'
    );
  }

  return events;
}
