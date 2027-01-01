import {
  ScrapedEvent,
  buildEventId,
  fetchWithTimeout,
  inferCategory,
  parseAsiaDate,
} from '../types';

const DAY_MS = 24 * 60 * 60 * 1000;
const MAX_EVENT_DURATION_MS = 180 * DAY_MS;

const HOYOLAB_CONFIG = {
  genshin: {
    annListUrl:
      'https://sg-hk4e-api.hoyoverse.com/common/hk4e_global/announcement/api/getAnnList?game=hk4e&game_biz=hk4e_global&lang=en&bundle_id=hk4e_global&platform=pc&region=os_asia&level=55&uid=800000000',
    annContentUrl:
      'https://sg-hk4e-api.hoyoverse.com/common/hk4e_global/announcement/api/getAnnContent?game=hk4e&game_biz=hk4e_global&lang=en&bundle_id=hk4e_global&platform=pc&region=os_asia&level=55&uid=800000000',
    fallbackSourceUrl: 'https://www.hoyolab.com/circles/2/27/official',
  },
  hsr: {
    annListUrl:
      'https://sg-hkrpg-api.hoyoverse.com/common/hkrpg_global/announcement/api/getAnnList?game=hkrpg&game_biz=hkrpg_global&lang=en&bundle_id=hkrpg_global&platform=pc&region=prod_official_asia&level=70&uid=800000000',
    annContentUrl:
      'https://sg-hkrpg-api.hoyoverse.com/common/hkrpg_global/announcement/api/getAnnContent?game=hkrpg&game_biz=hkrpg_global&lang=en&bundle_id=hkrpg_global&platform=pc&region=prod_official_asia&level=70&uid=800000000',
    fallbackSourceUrl: 'https://www.hoyolab.com/circles/6/39/official',
  },
} as const;

const NOISE_TITLE_REGEX =
  /\b(fair\s*(use|gaming)|known\s*issues|optimization|top-up\s*center|game\s*survey|survey\s*with\s*rewards|gameplay\s*rules|traveler\s*community|daily\s*check-in|update\s*details|what's\s*new|astro-warp|ep\s*album)\b/i;

const STOP_WORDS = new Set([
  'the',
  'and',
  'for',
  'with',
  'from',
  'into',
  'that',
  'this',
  'your',
  'now',
  'new',
  'event',
  'wish',
  'warp',
  'details',
  'overview',
  'version',
  'phase',
  'boosted',
  'drop',
  'rate',
  'take',
  'part',
  'obtain',
  'complete',
  'within',
  'specified',
  'duration',
  'available',
  'rewards',
  'reward',
  'announcement',
]);

interface HoYoAnnItem {
  ann_id?: number;
  title?: string;
  subtitle?: string;
  banner?: string;
  img?: string;
  start_time?: string;
  end_time?: string;
  type_label?: string;
}

interface HoYoAnnGroup {
  type_id?: number;
  type_label?: string;
  list?: HoYoAnnItem[];
}

interface HoYoPicGroup {
  type_id?: number;
  type_label?: string;
  type_list?: Array<{
    list?: HoYoAnnItem[];
  }>;
}

interface HoYoAnnListResponse {
  retcode?: number;
  message?: string;
  data?: {
    list?: HoYoAnnGroup[];
    pic_list?: HoYoPicGroup[];
  };
}

function normalizeTitle(raw: string): string {
  return raw
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/["'“”‘’«»]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function extractQuotedSegments(raw: string): string[] {
  const segments: string[] = [];
  const regex = /["“]([^"”]{3,80})["”]/g;
  let match: RegExpExecArray | null;
  while ((match = regex.exec(raw)) !== null) {
    const norm = normalizeTitle(match[1]);
    if (norm.length >= 4) {
      segments.push(norm);
    }
  }
  return segments;
}

function tokenizeMeaningful(raw: string): Set<string> {
  const tokens = normalizeTitle(raw).split(' ');
  const result = new Set<string>();
  for (const t of tokens) {
    if (t.length >= 3 && !STOP_WORDS.has(t)) {
      result.add(t);
    }
  }
  return result;
}

function hasTimeProximity(a: ScrapedEvent, b: ScrapedEvent): boolean {
  const overlaps = Math.min(a.endTime, b.endTime) > Math.max(a.startTime, b.startTime);
  if (overlaps) return true;
  const startDiff = Math.abs(a.startTime - b.startTime);
  const endDiff = Math.abs(a.endTime - b.endTime);
  return startDiff <= 5 * DAY_MS || endDiff <= 5 * DAY_MS;
}

/**
 * Mengecek apakah dua event dari sumber berbeda (mis. Fandom Wiki vs HoYoLAB)
 * merepresentasikan event yang sama agar tidak terjadi duplikasi / tumpang tindih.
 */
export function isDuplicateEvent(primary: ScrapedEvent, candidate: ScrapedEvent): boolean {
  if (primary.gameId !== candidate.gameId) return false;
  if (primary.id === candidate.id) return true;
  if (!hasTimeProximity(primary, candidate)) return false;

  const normPrimary = normalizeTitle(primary.title);
  const normCandidate = normalizeTitle(candidate.title);

  if (!normPrimary || !normCandidate) return false;
  if (normPrimary === normCandidate) return true;

  // Judul Fandom sering merupakan bagian inti dari judul pengumuman HoYoLAB yang lebih panjang
  // Contoh: "Angel's Reverie" vs 'Event Wish "Angel\'s Reverie" - Boosted Drop Rate for ...'
  if (
    (normPrimary.length >= 6 && normCandidate.includes(normPrimary)) ||
    (normCandidate.length >= 6 && normPrimary.includes(normCandidate))
  ) {
    return true;
  }

  // Cek segmen dalam tanda kutip di HoYoLAB terhadap judul primary
  const candidateQuotes = extractQuotedSegments(candidate.title);
  for (const q of candidateQuotes) {
    if (q === normPrimary || normPrimary.includes(q) || q.includes(normPrimary)) {
      return true;
    }
  }

  const primaryQuotes = extractQuotedSegments(primary.title);
  for (const q of primaryQuotes) {
    if (q === normCandidate || normCandidate.includes(q) || q.includes(normCandidate)) {
      return true;
    }
  }

  // Cek prefix sebelum ":" (misal "Stygian Onslaught: ..." vs "Stygian Onslaught Event: ...")
  const pPrefix = primary.title.includes(':')
    ? [...tokenizeMeaningful(primary.title.split(':')[0])].join(' ')
    : '';
  const cPrefix = candidate.title.includes(':')
    ? [...tokenizeMeaningful(candidate.title.split(':')[0])].join(' ')
    : '';
  if (pPrefix.length >= 6 && cPrefix.length >= 6 && pPrefix === cPrefix) {
    return true;
  }

  // Cek kemiripan token bermakna (overlap coefficient & Jaccard)
  const pTokens = tokenizeMeaningful(primary.title);
  const cTokens = tokenizeMeaningful(candidate.title);
  if (pTokens.size === 0 || cTokens.size === 0) return false;

  let intersection = 0;
  for (const t of pTokens) {
    if (cTokens.has(t)) intersection += 1;
  }

  const minSize = Math.min(pTokens.size, cTokens.size);
  const unionSize = pTokens.size + cTokens.size - intersection;

  if (minSize >= 2 && intersection / minSize >= 0.75) {
    return true;
  }
  if (unionSize > 0 && intersection / unionSize >= 0.55) {
    return true;
  }

  return false;
}

/**
 * Menggabungkan event dari sumber utama (Fandom Wiki) dan sumber tambahan (HoYoLAB resmi)
 * tanpa tumpang tindih. Sumber utama selalu diprioritaskan agar ID dokumen Firestore stabil.
 */
export function mergeEventsWithoutOverlap(
  primaryEvents: ScrapedEvent[],
  secondaryEvents: ScrapedEvent[]
): ScrapedEvent[] {
  const merged: ScrapedEvent[] = primaryEvents.map((ev) => ({ ...ev }));

  for (const candidate of secondaryEvents) {
    const existingIdx = merged.findIndex((p) => isDuplicateEvent(p, candidate));
    if (existingIdx !== -1) {
      // Sudah ada di sumber utama: jangan duplikasi, tapi lengkapi imageUrl jika kosong
      if (!merged[existingIdx].imageUrl && candidate.imageUrl) {
        merged[existingIdx].imageUrl = candidate.imageUrl;
      }
      continue;
    }
    merged.push(candidate);
  }

  return merged;
}

interface HoYoAnnContentItem {
  ann_id?: number;
  title?: string;
  content?: string;
}

interface HoYoAnnContentResponse {
  retcode?: number;
  data?: {
    list?: HoYoAnnContentItem[];
    pic_list?: HoYoAnnContentItem[];
  };
}

function cleanHoYoTitle(raw: string): string {
  return raw.replace(/\s+/g, ' ').trim();
}

function stripHtmlAndDecode(html: string): string {
  return html
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&amp;/gi, '&')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&mdash;/gi, '—')
    .replace(/&ndash;/gi, '–')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Mengekstrak durasi asli event/banner dari konten HTML pengumuman HoYoLAB (`getAnnContent`),
 * karena `start_time` di `getAnnList` sering berupa waktu publikasi notice (bukan jadwal banner).
 */
export function extractDurationFromHoYoContent(
  htmlContent: string,
  versionUpdateStartMs?: number | null
): { startTime: number; endTime: number } | null {
  if (!htmlContent) return null;
  const text = stripHtmlAndDecode(htmlContent);

  // Pola 1: Dua tanggal eksplisit berpasangan (mis. "2027/01/05 18:00 — 2027/01/26 14:59")
  const explicitRangeRegex =
    /(\d{4}[/-]\d{2}[/-]\d{2}\s+\d{1,2}:\d{2}(?::\d{2})?)\s*(?:—|–|-|~|\bto\b)\s*(\d{4}[/-]\d{2}[/-]\d{2}\s+\d{1,2}:\d{2}(?::\d{2})?)/i;
  const explicitMatch = text.match(explicitRangeRegex);
  if (explicitMatch) {
    const startTime = parseAsiaDate(explicitMatch[1], 'start');
    const endTime = parseAsiaDate(explicitMatch[2], 'end');
    if (startTime && endTime && endTime > startTime) {
      return { startTime, endTime };
    }
  }

  // Pola 2: "After the Version X.Y update — 2027/01/05 17:59"
  const afterUpdateRegex =
    /after\s+the\s+version\s+[\d.]+\s+update\s*(?:—|–|-|~|\bto\b)\s*(\d{4}[/-]\d{2}[/-]\d{2}\s+\d{1,2}:\d{2}(?::\d{2})?)/i;
  const afterUpdateMatch = text.match(afterUpdateRegex);
  if (afterUpdateMatch) {
    const endTime = parseAsiaDate(afterUpdateMatch[1], 'end');
    if (endTime) {
      // Gunakan waktu rilis patch dari Update Details jika tersedia & valid;
      // jika tidak, fallback ke 21 hari sebelum endTime (durasi standar Phase 1)
      const startTime =
        versionUpdateStartMs && versionUpdateStartMs < endTime
          ? versionUpdateStartMs
          : endTime - 21 * DAY_MS;
      if (endTime > startTime) {
        return { startTime, endTime };
      }
    }
  }

  return null;
}

export async function scrapeHoYoLabEvents(
  gameId: 'genshin' | 'hsr'
): Promise<ScrapedEvent[]> {
  const cfg = HOYOLAB_CONFIG[gameId];
  const [listRes, contentRes] = await Promise.allSettled([
    fetchWithTimeout(cfg.annListUrl),
    fetchWithTimeout(cfg.annContentUrl),
  ]);

  if (listRes.status === 'rejected' || !listRes.value.ok) {
    const detail =
      listRes.status === 'rejected'
        ? String(listRes.reason)
        : `HTTP ${listRes.value.status}`;
    throw new Error(`HoYoLAB getAnnList gagal (${gameId}): ${detail}`);
  }

  const json = (await listRes.value.json()) as HoYoAnnListResponse;
  if (json.retcode !== 0 || !json.data) {
    throw new Error(
      `HoYoLAB getAnnList error (${gameId}): ${json.retcode ?? 'unknown'} - ${json.message ?? ''}`
    );
  }

  // Peta ann_id -> HTML content untuk parsing durasi asli event/banner
  const contentByAnnId = new Map<number, string>();
  if (contentRes.status === 'fulfilled' && contentRes.value.ok) {
    try {
      const contentJson = (await contentRes.value.json()) as HoYoAnnContentResponse;
      if (contentJson.retcode === 0 && contentJson.data) {
        for (const c of contentJson.data.list ?? []) {
          if (typeof c.ann_id === 'number' && typeof c.content === 'string') {
            contentByAnnId.set(c.ann_id, c.content);
          }
        }
        for (const c of contentJson.data.pic_list ?? []) {
          if (typeof c.ann_id === 'number' && typeof c.content === 'string') {
            contentByAnnId.set(c.ann_id, c.content);
          }
        }
      }
    } catch {
      // Abaikan jika getAnnContent gagal di-parse; tetap fallback ke getAnnList
    }
  }

  const rawItems: Array<{ item: HoYoAnnItem; groupLabel: string }> = [];

  for (const group of json.data.list ?? []) {
    const groupLabel = group.type_label ?? '';
    for (const item of group.list ?? []) {
      rawItems.push({ item, groupLabel });
    }
  }

  for (const picGroup of json.data.pic_list ?? []) {
    const groupLabel = picGroup.type_label ?? 'Event';
    for (const sub of picGroup.type_list ?? []) {
      for (const item of sub.list ?? []) {
        rawItems.push({ item, groupLabel });
      }
    }
  }

  // Deteksi waktu rilis versi terbaru dari pengumuman "Version X.Y ... Update Details"
  // (dipakai untuk banner/event yang bertuliskan "After the Version X.Y update")
  let versionUpdateStartMs: number | null = null;
  for (const { item } of rawItems) {
    const t = item.title ?? '';
    if (/version\s+[\d.]+.*update\s+details/i.test(t) && item.start_time) {
      const parsed = parseAsiaDate(item.start_time, 'start');
      if (parsed) {
        // Pengumuman Update Details biasanya muncul saat maintenance mulai;
        // server live ~4 jam setelahnya (11:00 UTC+8 / 10:00 WIB).
        versionUpdateStartMs = parsed + 4 * 60 * 60 * 1000;
        break;
      }
    }
  }

  const events: ScrapedEvent[] = [];
  const seenIds = new Set<string>();

  for (const { item, groupLabel } of rawItems) {
    const title = cleanHoYoTitle(item.title ?? '');
    if (!title) continue;
    if (NOISE_TITLE_REGEX.test(title)) continue;

    const htmlContent =
      typeof item.ann_id === 'number' ? contentByAnnId.get(item.ann_id) : undefined;
    const contentDuration = htmlContent
      ? extractDurationFromHoYoContent(htmlContent, versionUpdateStartMs)
      : null;

    const itemStartTime = item.start_time ? parseAsiaDate(item.start_time, 'start') : null;
    const itemEndTime = item.end_time ? parseAsiaDate(item.end_time, 'end') : null;

    const startTime = contentDuration?.startTime ?? itemStartTime;
    const endTime =
      contentDuration?.endTime &&
      (!itemEndTime || contentDuration.endTime <= itemEndTime + 2 * DAY_MS)
        ? contentDuration.endTime
        : (itemEndTime ?? contentDuration?.endTime ?? null);
    if (!startTime || !endTime || endTime <= startTime) continue;

    // Abaikan pengumuman permanen / sangat panjang (> 180 hari)
    if (endTime - startTime > MAX_EVENT_DURATION_MS) continue;

    const rawType = item.type_label || groupLabel || 'Official Event';
    const category = inferCategory(rawType, title);
    const id = buildEventId(gameId, title, startTime);
    if (seenIds.has(id)) continue;
    seenIds.add(id);

    const rawImg = (item.banner || item.img || '').trim();
    const imageUrl = /^https?:\/\//i.test(rawImg) ? rawImg : undefined;

    events.push({
      id,
      gameId,
      title,
      category,
      startTime,
      endTime,
      description: `Sumber Resmi HoYoLAB (${rawType})`,
      sourceUrl: cfg.fallbackSourceUrl,
      imageUrl,
    });
  }

  return events;
}
