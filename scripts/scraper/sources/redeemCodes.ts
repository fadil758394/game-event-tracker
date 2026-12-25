import * as cheerio from 'cheerio';
import {
  GameId,
  ScrapedRedeemCode,
  buildRedeemCodeId,
  fetchWithTimeout,
  parseAsiaDate,
} from '../types';

interface WikiRedeemSource {
  gameId: GameId;
  apiBase: string;
  pageTitle: string;
  redeemUrlBase: string;
}

const WIKI_REDEEM_SOURCES: WikiRedeemSource[] = [
  {
    gameId: 'genshin',
    apiBase: 'https://genshin-impact.fandom.com/api.php',
    pageTitle: 'Promotional_Code',
    redeemUrlBase: 'https://genshin.hoyoverse.com/en/gift?code=',
  },
  {
    gameId: 'hsr',
    apiBase: 'https://honkai-star-rail.fandom.com/api.php',
    pageTitle: 'Redemption_Code',
    redeemUrlBase: 'https://hsr.hoyoverse.com/gift?code=',
  },
];

function cleanText(raw: string): string {
  return raw
    .replace(/\[\d+\]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function buildRedeemPortalUrl(base: string, code: string): string {
  if (base.endsWith('=')) {
    return `${base}${encodeURIComponent(code)}`;
  }
  return base;
}

function extractCodeFromCell(
  $: cheerio.CheerioAPI,
  cell: ReturnType<cheerio.CheerioAPI>
): string | null {
  // Fandom wiki biasanya membungkus kode dalam <code> atau link ?code=...
  const codeTag = cell.find('code').first().text().trim();
  if (codeTag) {
    const token = codeTag.split(/\s+/)[0]?.toUpperCase().replace(/[^A-Z0-9_-]/g, '');
    if (token && token.length >= 6 && token.length <= 32) {
      return token;
    }
  }

  const giftLink = cell.find('a[href*="code="]').first().attr('href');
  if (giftLink) {
    const match = giftLink.match(/[?&]code=([A-Za-z0-9_-]{6,32})/i);
    if (match?.[1]) {
      return match[1].toUpperCase();
    }
  }

  const rawText = cleanText(cell.text());
  const match = rawText.match(/\b([A-Z0-9]{6,24})\b/);
  if (match?.[1] && /[A-Z]/.test(match[1])) {
    return match[1].toUpperCase();
  }

  return null;
}

function extractExpiryMs(durationText: string): number | null {
  const lower = durationText.toLowerCase();
  if (/indefinite|permanent|unknown|ongoing|no expiry/.test(lower)) {
    return null;
  }

  // Cari pola "Valid until: ..." atau tanggal eksplisit terakhir di kolom durasi
  const untilMatch = durationText.match(
    /(?:valid until|expires?(?: on)?|until|ends?)\s*:?\s*([A-Za-z]+\s+\d{1,2},\s*\d{4}(?:\s+\d{1,2}:\d{2}(?:\s*(?:UTC[+-]?\d*|GMT[+-]?\d*))?)?|\d{4}-\d{2}-\d{2}(?:[T ]\d{1,2}:\d{2})?)/i
  );
  if (untilMatch?.[1]) {
    const parsed = parseAsiaDate(untilMatch[1], 'end');
    if (parsed) return parsed;
  }

  const dateMatches = durationText.match(
    /([A-Za-z]+\s+\d{1,2},\s*\d{4}|\d{4}-\d{2}-\d{2})/g
  );
  if (dateMatches && dateMatches.length >= 2) {
    return parseAsiaDate(dateMatches[dateMatches.length - 1], 'end');
  }

  return null;
}

function isRowExpired(
  $: cheerio.CheerioAPI,
  row: ReturnType<cheerio.CheerioAPI>,
  durationText: string,
  nowMs: number
): boolean {
  const rowClass = (row.attr('class') ?? '').toLowerCase();
  const rowStyle = (row.attr('style') ?? '').toLowerCase();
  if (rowClass.includes('expired')) return true;

  // Fandom Wiki menandai kode expired dengan warna background merah (#f9... / rgba(255, ...) / bg-expired)
  const cells = row.find('td');
  let hasRedBg = /#f[0-9a-f][a-f0-9]{4}|rgb\(\s*255\s*,\s*(?:1\d\d|[0-9]{1,2})/i.test(rowStyle);
  cells.each((_, td) => {
    const tdClass = ($(td).attr('class') ?? '').toLowerCase();
    const tdStyle = ($(td).attr('style') ?? '').toLowerCase();
    if (
      tdClass.includes('expired') ||
      /background(?:-color)?\s*:\s*(?:#f[6-9a-f]|#e[0-9a-f]|rgba?\(\s*2(?:3|4|5)\d)/i.test(tdStyle)
    ) {
      hasRedBg = true;
    }
  });
  if (hasRedBg) return true;

  const lowerDuration = durationText.toLowerCase();
  if (/\bexpired\b|\binvalid\b/.test(lowerDuration)) {
    return true;
  }

  const expiryMs = extractExpiryMs(durationText);
  if (expiryMs !== null && expiryMs < nowMs) {
    return true;
  }

  return false;
}

async function scrapeFandomRedeemCodes(
  source: WikiRedeemSource,
  nowMs = Date.now()
): Promise<ScrapedRedeemCode[]> {
  const url = `${source.apiBase}?action=parse&page=${encodeURIComponent(
    source.pageTitle
  )}&prop=text&format=json&redirects=1`;

  const res = await fetchWithTimeout(url, {}, 15000);
  if (!res.ok) {
    throw new Error(`MediaWiki Redeem API HTTP ${res.status}`);
  }

  const payload = (await res.json()) as {
    parse?: { text?: { '*'?: string } };
    error?: { info?: string };
  };

  if (payload.error) {
    throw new Error(payload.error.info || 'MediaWiki API error');
  }

  const html = payload.parse?.text?.['*'];
  if (!html) return [];

  const $ = cheerio.load(html);
  const results = new Map<string, ScrapedRedeemCode>();

  $('table.wikitable').each((_, tableEl) => {
    const table = $(tableEl);
    const headers: string[] = [];
    table.find('tr').first().find('th').each((__, th) => {
      headers.push(cleanText($(th).text()).toLowerCase());
    });

    const codeIdx = headers.findIndex((h) => h.includes('code'));
    const rewardIdx = headers.findIndex((h) => h.includes('reward'));
    const durationIdx = headers.findIndex((h) =>
      /duration|valid|date|status/.test(h)
    );
    const serverIdx = headers.findIndex((h) => /server|region/.test(h));

    if (codeIdx === -1) return;

    table.find('tr').slice(1).each((__, trEl) => {
      const row = $(trEl);
      const cells = row.find('td');
      if (cells.length === 0) return;

      const codeCell = cells.eq(codeIdx);
      const rewardCell = rewardIdx >= 0 ? cells.eq(rewardIdx) : cells.eq(codeIdx + 1);
      const durationCell =
        durationIdx >= 0 ? cells.eq(durationIdx) : cells.eq(cells.length - 1);
      const serverCell = serverIdx >= 0 ? cells.eq(serverIdx) : null;

      // Abaikan kode khusus China (CN) jika tercantum jelas
      if (serverCell) {
        const serverText = cleanText(serverCell.text()).toLowerCase();
        if (
          serverText &&
          /\b(china|cn)\b/.test(serverText) &&
          !/all|global|asia|america|europe/.test(serverText)
        ) {
          return;
        }
      }

      const durationText = cleanText(durationCell.text());
      if (isRowExpired($, row, durationText, nowMs)) {
        return;
      }

      const code = extractCodeFromCell($, codeCell);
      if (!code) return;

      const rewards =
        cleanText(rewardCell.text()).slice(0, 200) || 'Hadiah in-game';
      const expiresAt = extractExpiryMs(durationText);
      const id = buildRedeemCodeId(source.gameId, code);

      if (!results.has(id)) {
        results.set(id, {
          id,
          gameId: source.gameId,
          code,
          rewards,
          expiresAt,
          sourceUrl: buildRedeemPortalUrl(source.redeemUrlBase, code),
        });
      }
    });
  });

  // Batasi maksimal 20 kode aktif per game untuk menjaga koleksi tetap bersih
  return Array.from(results.values()).slice(0, 20);
}

export interface RedeemCodeScrapeReport {
  codes: ScrapedRedeemCode[];
  errors: Array<{ gameId: GameId; message: string }>;
}

/**
 * Mengambil kode redeem aktif dari semua sumber wiki secara independen.
 * Kegagalan satu sumber tidak menghentikan sumber lain.
 */
export async function scrapeAllRedeemCodes(
  nowMs = Date.now()
): Promise<RedeemCodeScrapeReport> {
  const settled = await Promise.allSettled(
    WIKI_REDEEM_SOURCES.map(async (source) => ({
      gameId: source.gameId,
      codes: await scrapeFandomRedeemCodes(source, nowMs),
    }))
  );

  const codes: ScrapedRedeemCode[] = [];
  const errors: Array<{ gameId: GameId; message: string }> = [];

  settled.forEach((item, idx) => {
    const gameId = WIKI_REDEEM_SOURCES[idx].gameId;
    if (item.status === 'fulfilled') {
      codes.push(...item.value.codes);
    } else {
      errors.push({
        gameId,
        message:
          item.reason instanceof Error
            ? item.reason.message
            : String(item.reason),
      });
    }
  });

  return { codes, errors };
}
