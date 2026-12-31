import * as XLSX from 'xlsx';
import {
  GameId,
  PullBannerType,
  PullHistoryFormValues,
  PullResultType,
} from '@/types/event';

export interface PullExcelParseResult {
  format: 'paimon_moe_xlsx' | 'generic_xlsx';
  entries: PullHistoryFormValues[];
  skippedCount: number;
  warnings: string[];
}

const IGNORED_SHEETS = new Set(['banner list', 'information', 'info', 'summary']);

const GENSHIN_STANDARD_FIVE_STARS = new Set([
  'diluc',
  'jean',
  'keqing',
  'mona',
  'qiqi',
  'tighnari',
  'dehya',
  'yumemizuki mizuki',
  'mizuki',
]);

const HSR_STANDARD_FIVE_STARS = new Set([
  'himeko',
  'welt',
  'bronya',
  'gepard',
  'clara',
  'yanqing',
  'bailu',
  'seele',
  'blade',
  'fu xuan',
]);

function normalizeKey(value: unknown): string {
  return String(value ?? '')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, ' ');
}

function sheetNameToBannerType(sheetName: string): PullBannerType | null {
  const s = normalizeKey(sheetName);
  if (IGNORED_SHEETS.has(s)) return null;
  if (s.includes('weapon') || s.includes('light cone') || s.includes('lc')) {
    return 'weapon';
  }
  if (
    s.includes('standard') ||
    s.includes('regular') ||
    s.includes('beginner') ||
    s.includes('novice') ||
    s.includes('stellar')
  ) {
    return 'standard';
  }
  if (
    s.includes('character') ||
    s.includes('chronicled') ||
    s.includes('event') ||
    s.includes('warp') ||
    s.includes('wish')
  ) {
    return 'character';
  }
  return 'character';
}

function parseExcelResult(
  raw: unknown,
  bannerType: PullBannerType
): PullResultType | null {
  if (bannerType === 'standard') return 'standard';
  const v = normalizeKey(raw);
  if (!v) return null;
  if (v.includes('guaranteed') || v.includes('pasti') || v === 'true') {
    return 'guaranteed';
  }
  if (v.includes('lost') || v.includes('lose') || v.includes('kalah')) {
    return 'lost';
  }
  if (
    v.includes('won') ||
    v.includes('win') ||
    v.includes('menang') ||
    v.includes('radiance')
  ) {
    return 'won';
  }
  if (v === 'standard') return 'standard';
  return null;
}

function parseExcelTimestampMs(raw: unknown, fallbackMs: number): number {
  if (typeof raw === 'number' && Number.isFinite(raw)) {
    // Excel serial date (days since 1899-12-30)
    if (raw > 20_000 && raw < 100_000) {
      const utcMs = Math.round((raw - 25569) * 86_400 * 1000);
      // Anggap waktu server Asia UTC+8
      return utcMs - 8 * 3600 * 1000;
    }
    return raw > 1e12 ? raw : raw * 1000;
  }
  if (raw instanceof Date && Number.isFinite(raw.getTime())) {
    return raw.getTime();
  }
  const str = String(raw ?? '').trim();
  if (!str) return fallbackMs;

  // Format Paimon.moe: "2026-12-16 12:41:57" (server Asia UTC+8 jika tanpa offset)
  const hasTz = /[zZ]|[+-]\d{2}:?\d{2}$/.test(str);
  const iso = str.includes('T') ? str : str.replace(' ', 'T');
  const parsed = Date.parse(hasTz ? iso : `${iso}+08:00`);
  if (Number.isFinite(parsed)) return parsed;

  const fallbackParsed = Date.parse(str);
  return Number.isFinite(fallbackParsed) ? fallbackParsed : fallbackMs;
}

function isStandardFiveStar(gameId: GameId, name: string): boolean {
  const key = normalizeKey(name);
  if (gameId === 'genshin') return GENSHIN_STANDARD_FIVE_STARS.has(key);
  if (gameId === 'hsr') return HSR_STANDARD_FIVE_STARS.has(key);
  return false;
}

function detectPaimonMoeWorkbook(workbook: XLSX.WorkBook): boolean {
  const infoSheet = workbook.Sheets['Information'];
  if (infoSheet) {
    const rows = XLSX.utils.sheet_to_json<unknown[]>(infoSheet, {
      header: 1,
      raw: false,
    });
    for (const row of rows) {
      if (
        Array.isArray(row) &&
        row.some((cell) => normalizeKey(cell).includes('paimon.moe'))
      ) {
        return true;
      }
    }
  }
  const names = new Set(workbook.SheetNames.map((n) => normalizeKey(n)));
  return (
    names.has('character event') &&
    names.has('weapon event') &&
    names.has('standard')
  );
}

function findColumnIndex(headers: string[], aliases: string[]): number {
  return headers.findIndex((h) => aliases.includes(h));
}

/**
 * Mem-parsing file Excel (.xlsx / .xls), termasuk format export resmi Paimon.moe
 * maupun spreadsheet pull B5 umum.
 */
const MAX_EXCEL_BYTES = 10 * 1024 * 1024;
const MAX_EXCEL_SHEETS = 20;
const MAX_EXCEL_ROWS_PER_SHEET = 10_000;

export function parsePullExcelWorkbook(
  buffer: ArrayBuffer | Uint8Array,
  defaultGameId: GameId,
  nowMs = Date.now()
): PullExcelParseResult {
  if (buffer.byteLength > MAX_EXCEL_BYTES) {
    return {
      format: 'generic_xlsx',
      entries: [],
      skippedCount: 0,
      warnings: ['Ukuran file Excel melebihi batas aman 10 MB.'],
    };
  }

  let workbook: XLSX.WorkBook;
  try {
    workbook = XLSX.read(buffer, {
      type: 'array',
      sheetRows: MAX_EXCEL_ROWS_PER_SHEET,
    });
  } catch {
    return {
      format: 'generic_xlsx',
      entries: [],
      skippedCount: 0,
      warnings: ['File Excel tidak dapat dibaca. Pastikan format .xlsx / .xls valid.'],
    };
  }

  const isPaimonMoe = detectPaimonMoeWorkbook(workbook);
  const effectiveGameId: GameId = isPaimonMoe ? 'genshin' : defaultGameId;

  const allEntries: PullHistoryFormValues[] = [];
  let skippedCount = 0;

  for (const sheetName of workbook.SheetNames.slice(0, MAX_EXCEL_SHEETS)) {
    const bannerType = sheetNameToBannerType(sheetName);
    if (!bannerType) continue;

    const sheet = workbook.Sheets[sheetName];
    if (!sheet) continue;

    const rows = XLSX.utils.sheet_to_json<unknown[]>(sheet, {
      header: 1,
      raw: true,
      defval: '',
    });
    if (rows.length < 2) continue;

    const headerRow = (rows[0] ?? []).map((cell) =>
      String(cell ?? '')
        .trim()
        .toLowerCase()
        .replace(/\s+/g, '')
    );

    const nameIdx = findColumnIndex(headerRow, [
      'name',
      'itemname',
      'character',
      'item',
      'title',
    ]);
    const pityIdx = findColumnIndex(headerRow, ['pity', 'pulls', 'count']);
    const timeIdx = findColumnIndex(headerRow, [
      'time',
      'pulledat',
      'date',
      'timestamp',
    ]);
    const rarityIdx = findColumnIndex(headerRow, [
      '⭐',
      'rarity',
      'star',
      'stars',
      'rank',
      'ranktype',
      'rank_type',
    ]);
    const guaranteedIdx = findColumnIndex(headerRow, [
      'guaranteed',
      'result',
      'status',
      '50/50',
      '5050',
    ]);
    const bannerNameIdx = findColumnIndex(headerRow, ['banner', 'bannername']);

    if (nameIdx < 0 || pityIdx < 0) continue;

    const bucket: Array<{
      itemName: string;
      pity: number;
      pulledAt: number;
      explicitResult: PullResultType | null;
      notes: string;
      rowOrder: number;
    }> = [];

    for (let i = 1; i < rows.length; i += 1) {
      const row = rows[i];
      if (!Array.isArray(row) || row.length === 0) continue;

      if (rarityIdx >= 0) {
        const rarityVal = Number(row[rarityIdx]);
        if (Number.isFinite(rarityVal) && rarityVal < 5) {
          continue;
        }
      }

      const itemName = String(row[nameIdx] ?? '').trim().slice(0, 100);
      const pityVal = Number(row[pityIdx]);
      if (!itemName || !Number.isFinite(pityVal) || pityVal < 1) {
        skippedCount += 1;
        continue;
      }

      const pulledAt = parseExcelTimestampMs(
        timeIdx >= 0 ? row[timeIdx] : '',
        nowMs - (rows.length - i) * 1000
      );
      const explicitResult = parseExcelResult(
        guaranteedIdx >= 0 ? row[guaranteedIdx] : '',
        bannerType
      );
      const bannerLabel =
        bannerNameIdx >= 0 ? String(row[bannerNameIdx] ?? '').trim() : '';
      const notes = bannerLabel
        ? `${isPaimonMoe ? 'Paimon.moe' : 'Excel'} • ${bannerLabel}`.slice(0, 300)
        : isPaimonMoe
          ? 'Import Paimon.moe Excel'
          : 'Import Excel';

      bucket.push({
        itemName,
        pity: Math.max(1, Math.min(200, Math.round(pityVal))),
        pulledAt,
        explicitResult,
        notes,
        rowOrder: i,
      });
    }

    // Urutkan kronologis untuk inferensi 50/50 jika kolom Guaranteed kosong
    bucket.sort((a, b) => a.pulledAt - b.pulledAt || a.rowOrder - b.rowOrder);
    let nextGuaranteed = false;

    for (const item of bucket) {
      let result: PullResultType;
      if (item.explicitResult) {
        result = item.explicitResult;
        if (bannerType === 'character') {
          nextGuaranteed = result === 'lost';
        }
      } else if (bannerType === 'standard') {
        result = 'standard';
      } else if (bannerType === 'weapon') {
        result = 'won';
      } else if (isStandardFiveStar(effectiveGameId, item.itemName)) {
        result = 'lost';
        nextGuaranteed = true;
      } else if (nextGuaranteed) {
        result = 'guaranteed';
        nextGuaranteed = false;
      } else {
        result = 'won';
      }

      allEntries.push({
        gameId: effectiveGameId,
        bannerType,
        itemName: item.itemName,
        pity: item.pity,
        result,
        pulledAt: item.pulledAt,
        notes: item.notes,
      });
    }
  }

  allEntries.sort((a, b) => b.pulledAt - a.pulledAt);

  return {
    format: isPaimonMoe ? 'paimon_moe_xlsx' : 'generic_xlsx',
    entries: allEntries,
    skippedCount,
    warnings:
      allEntries.length === 0
        ? ['Tidak ditemukan baris pull B5 di file Excel ini.']
        : [],
  };
}
