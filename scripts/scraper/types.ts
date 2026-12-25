export type GameId = 'genshin' | 'hsr' | 'endfield' | 'silver_palace';

export type EventCategory =
  | 'event'
  | 'banner'
  | 'endgame'
  | 'maintenance'
  | 'other';

export interface ScrapedEvent {
  /** Deterministik: {gameId}_{slug} */
  id: string;
  gameId: GameId;
  title: string;
  category: EventCategory;
  /** UTC epoch milliseconds */
  startTime: number;
  /** UTC epoch milliseconds */
  endTime: number;
  description?: string;
  sourceUrl?: string;
  imageUrl?: string;
}

export interface ScrapedRedeemCode {
  /** Deterministik: auto_{gameId}_{CODE} */
  id: string;
  gameId: GameId;
  code: string;
  rewards: string;
  /** UTC epoch milliseconds, atau null jika belum pasti/permanen */
  expiresAt: number | null;
  sourceUrl: string;
}

export interface ScraperRunResult {
  gameId: GameId;
  ok: boolean;
  events: ScrapedEvent[];
  errorMessage: string | null;
}

export const ASIA_SERVER_OFFSET_MS = 8 * 60 * 60 * 1000;

export function slugify(text: string): string {
  return text
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 72);
}

export function buildRedeemCodeId(gameId: GameId, code: string): string {
  const cleaned = code
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9_-]+/g, '')
    .slice(0, 64);
  return `auto_${gameId}_${cleaned || 'CODE'}`.slice(0, 128);
}

export function buildEventId(gameId: GameId, title: string, startTimeMs?: number): string {
  const base = slugify(title) || 'event';
  // Sertakan tahun-bulan jika judul pendek/berulang (misal "Spiral Abyss")
  if (startTimeMs && base.length < 28) {
    const d = new Date(startTimeMs + ASIA_SERVER_OFFSET_MS);
    const ym = `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
    if (!base.includes(ym)) {
      return `${gameId}_${base}_${ym}`;
    }
  }
  return `${gameId}_${base}`;
}

/**
 * Parsing string tanggal seperti "December 21, 2026" atau "2026-12-21"
 * dengan asumsi jam server Asia (UTC+8).
 */
export function parseAsiaDate(
  raw: string,
  role: 'start' | 'end'
): number | null {
  const cleaned = raw
    .replace(/\(.*?\)/g, '')
    .replace(/\b(UTC|GMT|Server Time|Asia)\b.*$/i, '')
    .trim();

  if (!cleaned || /^(tba|tbd|permanent|indefinite|ongoing|unknown|-)$/i.test(cleaned)) {
    return null;
  }

  // Jika sudah ada informasi waktu / ISO timezone, langsung parse
  if (/[T ]\d{1,2}:\d{2}/.test(cleaned)) {
    const hasTz = /(Z|[+-]\d{2}:?\d{2})$/i.test(cleaned);
    const parsed = Date.parse(hasTz ? cleaned : `${cleaned} GMT+0800`);
    return Number.isNaN(parsed) ? null : parsed;
  }

  // Tanggal saja (misal "January 25, 2027" atau "2027/01/25")
  // Default server Asia: mulai 10:00 UTC+8 (09:00 WIB), berakhir 03:59 UTC+8 (02:59 WIB)
  const dateOnly = Date.parse(`${cleaned} 00:00:00 GMT+0800`);
  if (Number.isNaN(dateOnly)) return null;

  if (role === 'start') {
    return dateOnly + 10 * 60 * 60 * 1000; // 10:00 UTC+8 = 09:00 WIB
  }
  // Untuk tanggal berakhir tanpa jam, gunakan 23:59 UTC+8 (22:59 WIB) agar tidak berakhir terlalu cepat
  return dateOnly + 23 * 60 * 60 * 1000 + 59 * 60 * 1000;
}

export function inferCategory(rawType: string, title = ''): EventCategory {
  const combined = `${rawType} ${title}`.toLowerCase();
  if (/maintenance|update|patch|livestream|redeem|code/.test(combined)) {
    return 'maintenance';
  }
  if (/banner|wish|warp|headhunting|repertoire|gacha|rate-up/.test(combined)) {
    return 'banner';
  }
  if (/abyss|theater|apocalyptic|memory of chaos|pure fiction|divergent|endgame/.test(combined)) {
    return 'endgame';
  }
  if (/event|flagship|in-game|web|login|version|trial|overflow|fissure/.test(combined)) {
    return 'event';
  }
  return 'other';
}

export async function fetchWithTimeout(
  url: string,
  options: RequestInit = {},
  timeoutMs = 15000
): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, {
      ...options,
      signal: controller.signal,
      headers: {
        'User-Agent':
          'GameEventCalendarBot/1.0 (+https://github.com/game-event-tracker)',
        Accept: 'application/json, text/html;q=0.9,*/*;q=0.8',
        ...(options.headers ?? {}),
      },
    });
  } finally {
    clearTimeout(timer);
  }
}
