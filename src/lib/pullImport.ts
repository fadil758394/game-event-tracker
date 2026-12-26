import {
  GameId,
  PullBannerType,
  PullHistoryEntry,
  PullHistoryFormValues,
  PullResultType,
} from '@/types/event';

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

const VALID_GAME_IDS = new Set<GameId>([
  'genshin',
  'hsr',
  'endfield',
  'silver_palace',
]);

export interface PullImportParseResult {
  format: 'paimon_moe' | 'srs_json' | 'generic_json' | 'csv';
  entries: PullHistoryFormValues[];
  skippedCount: number;
  warnings: string[];
}

function normalizeNameKey(name: string): string {
  return name.trim().toLowerCase().replace(/[_-]+/g, ' ').replace(/\s+/g, ' ');
}

function formatSlugToTitle(raw: string): string {
  const cleaned = raw.trim();
  if (!cleaned) return '';
  if (!cleaned.includes('_') && !cleaned.includes('-')) return cleaned;
  return cleaned
    .split(/[_-]+/)
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ');
}

function parseTimestampMs(raw: unknown, fallbackMs: number): number {
  if (typeof raw === 'number' && Number.isFinite(raw)) {
    return raw > 1e12 ? raw : raw * 1000;
  }
  if (typeof raw === 'string' && raw.trim()) {
    const trimmed = raw.trim();
    if (/^\d{10,13}$/.test(trimmed)) {
      const n = Number(trimmed);
      return n > 1e12 ? n : n * 1000;
    }
    const isoLike = trimmed.includes('T')
      ? trimmed
      : trimmed.replace(' ', 'T');
    const parsed = Date.parse(isoLike);
    if (Number.isFinite(parsed)) return parsed;
  }
  return fallbackMs;
}

function normalizeBannerType(raw: unknown): PullBannerType {
  const value = String(raw ?? '')
    .trim()
    .toLowerCase();
  if (
    value.includes('weapon') ||
    value.includes('light') ||
    value.includes('lc') ||
    value === '302' ||
    value === '12'
  ) {
    return 'weapon';
  }
  if (
    value.includes('standard') ||
    value.includes('regular') ||
    value.includes('permanent') ||
    value.includes('novice') ||
    value === '200' ||
    value === '1' ||
    value === '2'
  ) {
    return 'standard';
  }
  return 'character';
}

function normalizeResultType(raw: unknown): PullResultType | null {
  const value = String(raw ?? '')
    .trim()
    .toLowerCase();
  if (value === 'won' || value === 'win' || value === 'menang') return 'won';
  if (value === 'lost' || value === 'lose' || value === 'kalah') return 'lost';
  if (value === 'guaranteed' || value === 'guarantee' || value === 'pasti') {
    return 'guaranteed';
  }
  if (value === 'standard') return 'standard';
  return null;
}

function isStandardFiveStar(gameId: GameId, itemName: string): boolean {
  const key = normalizeNameKey(itemName);
  if (gameId === 'genshin') return GENSHIN_STANDARD_FIVE_STARS.has(key);
  if (gameId === 'hsr') return HSR_STANDARD_FIVE_STARS.has(key);
  return false;
}

/**
 * Mengklasifikasikan won/lost/guaranteed secara berurutan (kronologis) untuk banner karakter.
 */
function inferSequentialResults(
  gameId: GameId,
  bannerType: PullBannerType,
  items: Array<{
    itemName: string;
    pity: number;
    pulledAt: number;
    explicitResult?: PullResultType | null;
    notes?: string;
  }>
): PullHistoryFormValues[] {
  const ordered = [...items].sort((a, b) => a.pulledAt - b.pulledAt);
  let nextGuaranteed = false;

  const out: PullHistoryFormValues[] = ordered.map((item) => {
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
    } else {
      const isStd = isStandardFiveStar(gameId, item.itemName);
      if (isStd) {
        result = 'lost';
        nextGuaranteed = true;
      } else if (nextGuaranteed) {
        result = 'guaranteed';
        nextGuaranteed = false;
      } else {
        result = 'won';
      }
    }

    return {
      gameId,
      bannerType,
      itemName: item.itemName.slice(0, 100),
      pity: Math.max(1, Math.min(200, Math.round(item.pity))),
      result,
      pulledAt: item.pulledAt,
      notes: (item.notes ?? '').slice(0, 300),
    };
  });

  return out.sort((a, b) => b.pulledAt - a.pulledAt);
}

interface RawWishLike {
  name?: unknown;
  id?: unknown;
  itemName?: unknown;
  pity?: unknown;
  time?: unknown;
  pulledAt?: unknown;
  date?: unknown;
  rarity?: unknown;
  rank_type?: unknown;
  rankType?: unknown;
  bannerType?: unknown;
  banner?: unknown;
  gacha_type?: unknown;
  result?: unknown;
  gameId?: unknown;
  notes?: unknown;
}

function isFiveStarRow(row: RawWishLike): boolean {
  const rarity = row.rarity ?? row.rank_type ?? row.rankType;
  if (rarity === undefined || rarity === null || rarity === '') return true;
  const n = Number(rarity);
  return Number.isFinite(n) ? n >= 5 : true;
}

function parsePaimonMoeObject(
  obj: Record<string, unknown>,
  nowMs: number
): PullImportParseResult | null {
  const bannerKeys: Array<{ key: string; bannerType: PullBannerType }> = [
    { key: 'wish-counter-character-event', bannerType: 'character' },
    { key: 'wish-counter-weapon-event', bannerType: 'weapon' },
    { key: 'wish-counter-standard', bannerType: 'standard' },
    { key: 'wish-counter-chronicled', bannerType: 'character' },
  ];

  const matched = bannerKeys.filter((b) => b.key in obj);
  if (matched.length === 0) return null;

  const allEntries: PullHistoryFormValues[] = [];
  let skippedCount = 0;

  for (const { key, bannerType } of matched) {
    const section = obj[key];
    if (!section || typeof section !== 'object') continue;
    const pulls = (section as { pulls?: unknown }).pulls;
    if (!Array.isArray(pulls)) continue;

    const bucket: Array<{
      itemName: string;
      pity: number;
      pulledAt: number;
      notes?: string;
    }> = [];
    let runningPity = 0;

    for (const raw of pulls) {
      if (!raw || typeof raw !== 'object') continue;
      const row = raw as RawWishLike;
      const hasRarity =
        row.rarity !== undefined ||
        row.rank_type !== undefined ||
        row.rankType !== undefined;

      if (hasRarity && !isFiveStarRow(row)) {
        runningPity += 1;
        continue;
      }

      const explicitPity = Number(row.pity);
      const pity =
        Number.isFinite(explicitPity) && explicitPity >= 1
          ? explicitPity
          : runningPity + 1;
      runningPity = 0;

      const rawName = String(row.name ?? row.id ?? '').trim();
      const itemName = formatSlugToTitle(rawName);
      if (!itemName) {
        skippedCount += 1;
        continue;
      }

      bucket.push({
        itemName,
        pity,
        pulledAt: parseTimestampMs(row.time ?? row.date, nowMs),
        notes: 'Import Paimon.moe',
      });
    }

    allEntries.push(...inferSequentialResults('genshin', bannerType, bucket));
  }

  return {
    format: 'paimon_moe',
    entries: allEntries.sort((a, b) => b.pulledAt - a.pulledAt),
    skippedCount,
    warnings: [],
  };
}

function parseSrsObject(
  obj: Record<string, unknown>,
  nowMs: number
): PullImportParseResult | null {
  const srsBannerMap: Array<{ keys: string[]; bannerType: PullBannerType }> = [
    { keys: ['character', 'event', '11'], bannerType: 'character' },
    { keys: ['light_cone', 'lightCone', 'weapon', '12'], bannerType: 'weapon' },
    { keys: ['regular', 'standard', 'stellar', '1'], bannerType: 'standard' },
  ];

  // Cek bentuk { warps: { ... } } atau top-level { character: [...], light_cone: [...] }
  const root =
    obj.warps && typeof obj.warps === 'object'
      ? (obj.warps as Record<string, unknown>)
      : obj;

  let matchedAny = false;
  const allEntries: PullHistoryFormValues[] = [];
  let skippedCount = 0;

  for (const { keys, bannerType } of srsBannerMap) {
    for (const k of keys) {
      const val = root[k];
      if (!Array.isArray(val)) continue;
      matchedAny = true;

      const bucket: Array<{
        itemName: string;
        pity: number;
        pulledAt: number;
        notes?: string;
      }> = [];
      let runningPity = 0;

      for (const raw of val) {
        if (!raw || typeof raw !== 'object') continue;
        const row = raw as RawWishLike;
        const hasRarity =
          row.rarity !== undefined ||
          row.rank_type !== undefined ||
          row.rankType !== undefined;
        if (hasRarity && !isFiveStarRow(row)) {
          runningPity += 1;
          continue;
        }
        const explicitPity = Number(row.pity);
        const pity =
          Number.isFinite(explicitPity) && explicitPity >= 1
            ? explicitPity
            : runningPity + 1;
        runningPity = 0;

        const itemName = formatSlugToTitle(
          String(row.name ?? row.itemName ?? row.id ?? '')
        );
        if (!itemName) {
          skippedCount += 1;
          continue;
        }
        bucket.push({
          itemName,
          pity,
          pulledAt: parseTimestampMs(
            row.time ?? row.pulledAt ?? row.date,
            nowMs
          ),
          notes: 'Import Star Rail Station',
        });
      }

      allEntries.push(...inferSequentialResults('hsr', bannerType, bucket));
    }
  }

  if (!matchedAny) return null;

  return {
    format: 'srs_json',
    entries: allEntries.sort((a, b) => b.pulledAt - a.pulledAt),
    skippedCount,
    warnings: [],
  };
}

function splitCsvLine(line: string, delimiter: string): string[] {
  const out: string[] = [];
  let current = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i += 1;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === delimiter && !inQuotes) {
      out.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  out.push(current.trim());
  return out;
}

function parseCsvText(
  text: string,
  defaultGameId: GameId,
  nowMs: number
): PullImportParseResult {
  const lines = text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  if (lines.length === 0) {
    return { format: 'csv', entries: [], skippedCount: 0, warnings: [] };
  }

  const delimiter = lines[0].includes('\t') ? '\t' : ',';
  const firstCols = splitCsvLine(lines[0], delimiter).map((c) =>
    c.toLowerCase().replace(/\s+/g, '')
  );

  const HEADER_TOKENS = new Set([
    'name',
    'itemname',
    'character',
    'item',
    'title',
    'pity',
    'pulls',
    'count',
    'bannertype',
    'banner',
    'type',
    'gachatype',
    'result',
    'status',
    '5050',
    '50/50',
    'pulledat',
    'date',
    'time',
    'timestamp',
    'gameid',
    'game',
    'rarity',
    'rank',
    'ranktype',
    'notes',
    'note',
  ]);
  const headerMatches = firstCols.filter((c) => HEADER_TOKENS.has(c)).length;
  const hasNumericPityCol = firstCols.some((c) => /^\d{1,3}$/.test(c));
  const hasHeader = !hasNumericPityCol && headerMatches >= 2;

  const header = hasHeader
    ? firstCols
    : ['itemname', 'pity', 'bannertype', 'result', 'pulledat', 'gameid'];
  const startRow = hasHeader ? 1 : 0;

  const findCol = (aliases: string[]): number =>
    header.findIndex((h) => aliases.includes(h));

  const nameIdx = findCol(['itemname', 'name', 'character', 'item', 'title']);
  const pityIdx = findCol(['pity', 'pulls', 'count']);
  const bannerIdx = findCol(['bannertype', 'banner', 'type', 'gachatype']);
  const resultIdx = findCol(['result', 'status', '5050', '50/50']);
  const dateIdx = findCol(['pulledat', 'date', 'time', 'timestamp']);
  const gameIdx = findCol(['gameid', 'game']);
  const rarityIdx = findCol(['rarity', 'rank', 'ranktype', 'star', 'stars']);
  const notesIdx = findCol(['notes', 'note']);

  const grouped = new Map<
    string,
    Array<{
      itemName: string;
      pity: number;
      pulledAt: number;
      explicitResult: PullResultType | null;
      notes: string;
    }>
  >();
  let skippedCount = 0;

  for (let i = startRow; i < lines.length; i += 1) {
    const cols = splitCsvLine(lines[i], delimiter);
    if (rarityIdx >= 0 && cols[rarityIdx]) {
      const r = Number(cols[rarityIdx]);
      if (Number.isFinite(r) && r < 5) continue;
    }

    const rawName = nameIdx >= 0 ? cols[nameIdx] ?? '' : cols[0] ?? '';
    const itemName = formatSlugToTitle(rawName);
    const pityRaw = pityIdx >= 0 ? cols[pityIdx] : cols[1];
    const pity = Number(pityRaw);

    if (!itemName || !Number.isFinite(pity) || pity < 1) {
      skippedCount += 1;
      continue;
    }

    const rawGame = (gameIdx >= 0 ? cols[gameIdx] : '')?.trim().toLowerCase();
    const gameId: GameId = VALID_GAME_IDS.has(rawGame as GameId)
      ? (rawGame as GameId)
      : defaultGameId;
    const bannerType = normalizeBannerType(
      bannerIdx >= 0 ? cols[bannerIdx] : 'character'
    );
    const explicitResult = normalizeResultType(
      resultIdx >= 0 ? cols[resultIdx] : ''
    );
    const pulledAt = parseTimestampMs(
      dateIdx >= 0 ? cols[dateIdx] : '',
      nowMs - (lines.length - i) * 60_000
    );
    const notes = notesIdx >= 0 ? cols[notesIdx] ?? '' : 'Import CSV';

    const groupKey = `${gameId}::${bannerType}`;
    const list = grouped.get(groupKey) ?? [];
    list.push({ itemName, pity, pulledAt, explicitResult, notes });
    grouped.set(groupKey, list);
  }

  const allEntries: PullHistoryFormValues[] = [];
  for (const [key, list] of grouped.entries()) {
    const [gid, btype] = key.split('::') as [GameId, PullBannerType];
    allEntries.push(...inferSequentialResults(gid, btype, list));
  }

  return {
    format: 'csv',
    entries: allEntries.sort((a, b) => b.pulledAt - a.pulledAt),
    skippedCount,
    warnings: [],
  };
}

/**
 * Mem-parsing teks/file JSON atau CSV dari Paimon.moe, Star Rail Station,
 * atau daftar pull B5 umum menjadi array PullHistoryFormValues siap simpan.
 */
export function parsePullImport(
  rawText: string,
  defaultGameId: GameId,
  nowMs = Date.now()
): PullImportParseResult {
  const trimmed = rawText.trim();
  if (!trimmed) {
    return {
      format: 'generic_json',
      entries: [],
      skippedCount: 0,
      warnings: ['Teks/file kosong.'],
    };
  }

  if (trimmed.startsWith('{') || trimmed.startsWith('[')) {
    try {
      const parsed = JSON.parse(trimmed) as unknown;

      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        const obj = parsed as Record<string, unknown>;
        const paimon = parsePaimonMoeObject(obj, nowMs);
        if (paimon) return paimon;

        const srs = parseSrsObject(obj, nowMs);
        if (srs) return srs;

        // Generic object with `entries` or `list` or `pulls`
        const arr = obj.entries ?? obj.list ?? obj.pulls ?? obj.pullHistory;
        if (Array.isArray(arr)) {
          return parseGenericArray(arr, defaultGameId, nowMs);
        }
      }

      if (Array.isArray(parsed)) {
        return parseGenericArray(parsed, defaultGameId, nowMs);
      }
    } catch {
      return {
        format: 'generic_json',
        entries: [],
        skippedCount: 0,
        warnings: ['Format JSON tidak valid. Pastikan file JSON utuh.'],
      };
    }
  }

  return parseCsvText(trimmed, defaultGameId, nowMs);
}

function parseGenericArray(
  arr: unknown[],
  defaultGameId: GameId,
  nowMs: number
): PullImportParseResult {
  const grouped = new Map<
    string,
    Array<{
      itemName: string;
      pity: number;
      pulledAt: number;
      explicitResult: PullResultType | null;
      notes: string;
    }>
  >();
  let skippedCount = 0;

  for (let i = 0; i < arr.length; i += 1) {
    const raw = arr[i];
    if (!raw || typeof raw !== 'object') {
      skippedCount += 1;
      continue;
    }
    const row = raw as RawWishLike;
    if (!isFiveStarRow(row)) continue;

    const itemName = formatSlugToTitle(
      String(row.itemName ?? row.name ?? row.id ?? '')
    );
    const pity = Number(row.pity);
    if (!itemName || !Number.isFinite(pity) || pity < 1) {
      skippedCount += 1;
      continue;
    }

    const rawGame = String(row.gameId ?? '')
      .trim()
      .toLowerCase();
    const gameId: GameId = VALID_GAME_IDS.has(rawGame as GameId)
      ? (rawGame as GameId)
      : defaultGameId;
    const bannerType = normalizeBannerType(
      row.bannerType ?? row.banner ?? row.gacha_type
    );
    const explicitResult = normalizeResultType(row.result);
    const pulledAt = parseTimestampMs(
      row.pulledAt ?? row.time ?? row.date,
      nowMs - (arr.length - i) * 60_000
    );
    const notes = typeof row.notes === 'string' ? row.notes : 'Import JSON';

    const key = `${gameId}::${bannerType}`;
    const list = grouped.get(key) ?? [];
    list.push({ itemName, pity, pulledAt, explicitResult, notes });
    grouped.set(key, list);
  }

  const allEntries: PullHistoryFormValues[] = [];
  for (const [key, list] of grouped.entries()) {
    const [gid, btype] = key.split('::') as [GameId, PullBannerType];
    allEntries.push(...inferSequentialResults(gid, btype, list));
  }

  return {
    format: 'generic_json',
    entries: allEntries.sort((a, b) => b.pulledAt - a.pulledAt),
    skippedCount,
    warnings: [],
  };
}

function buildPullSignature(entry: {
  gameId: GameId;
  bannerType: PullBannerType;
  itemName: string;
  pity: number;
  pulledAt: number;
}): string {
  // Pembulatan ke menit agar toleran terhadap selisih detik export
  const minuteBucket = Math.floor(entry.pulledAt / 60_000);
  return `${entry.gameId}|${entry.bannerType}|${normalizeNameKey(entry.itemName)}|${entry.pity}|${minuteBucket}`;
}

export function deduplicatePullImports(
  incoming: PullHistoryFormValues[],
  existing: PullHistoryEntry[]
): { unique: PullHistoryFormValues[]; duplicateCount: number } {
  const seen = new Set(existing.map((e) => buildPullSignature(e)));
  const unique: PullHistoryFormValues[] = [];
  let duplicateCount = 0;

  for (const item of incoming) {
    const sig = buildPullSignature(item);
    if (seen.has(sig)) {
      duplicateCount += 1;
      continue;
    }
    seen.add(sig);
    unique.push(item);
  }

  return { unique, duplicateCount };
}
