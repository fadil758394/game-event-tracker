import { createHash } from 'node:crypto';
import type {
  GameId,
  PrefarmCharacterDetail,
  PrefarmCharacterSummary,
  PrefarmCostEntry,
  PrefarmMaterialCategory,
} from '../../../src/types/event';
import { fetchWithTimeout, slugify } from '../types';

export type {
  GameId,
  PrefarmCharacterDetail,
  PrefarmCharacterSummary,
  PrefarmCostEntry,
  PrefarmMaterialCategory,
};

export interface PrefarmSyncOptions {
  /** Existing summaries in Firestore (keyed by charId) for incremental updates */
  existingSummaries: Map<string, PrefarmCharacterSummary>;
  /** Ignore incremental skip and re-fetch every character */
  force?: boolean;
  /** Optional limit for dry-run / testing */
  limit?: number;
}

export interface PrefarmGameScrapeResult {
  gameId: GameId;
  sourceLabel: string;
  ok: boolean;
  /** Full list of character summaries (both newly fetched & unchanged preserved) */
  summaries: PrefarmCharacterSummary[];
  /** Character details that were fetched and should be written to Firestore */
  updatedDetails: PrefarmCharacterDetail[];
  errorMessage: string | null;
}

const RECENT_RELEASE_WINDOW_MS = 45 * 24 * 60 * 60 * 1000;

/**
 * Menentukan apakah detail karakter perlu di-fetch ulang pada mode incremental:
 * - Belum ada di Firestore
 * - Sebelumnya belum lengkap (`hasCompleteMaterials === false`)
 * - Karakter beta (`isBeta === true`)
 * - Rilis < 45 hari terakhir (antisipasi perubahan material pasca-rilis)
 * - Mode `--force` aktif
 */
export function shouldFetchCharacterDetail(
  existing: PrefarmCharacterSummary | undefined,
  opts: { isBeta?: boolean; releaseAt?: number | null; force?: boolean; nowMs?: number }
): boolean {
  if (opts.force) return true;
  if (!existing) return true;
  if (!existing.hasCompleteMaterials) return true;
  if (opts.isBeta || existing.isBeta) return true;
  const now = opts.nowMs ?? Date.now();
  const rel = opts.releaseAt ?? existing.releaseAt;
  if (typeof rel === 'number' && rel > 0 && now - rel < RECENT_RELEASE_WINDOW_MS) {
    return true;
  }
  return false;
}

export function slugifyCharId(raw: string): string {
  return slugify(raw) || 'character';
}

export function computeContentHash(payload: unknown): string {
  const json = JSON.stringify(payload);
  return createHash('sha256').update(json).digest('hex').slice(0, 16);
}

const DAY_NAME_TO_NUMBER: Record<string, number> = {
  monday: 1,
  tuesday: 2,
  wednesday: 3,
  thursday: 4,
  friday: 5,
  saturday: 6,
};

/**
 * Mengonversi array nama hari bahasa Inggris dari API (mis. ["monday", "thursday", "sunday"])
 * menjadi array angka hari WIB (1=Senin .. 6=Sabtu). Minggu diabaikan karena selalu buka semua.
 */
export function mapDomainDayNamesToNumbers(days: string[] | undefined): number[] {
  if (!Array.isArray(days) || days.length === 0) return [];
  const nums = new Set<number>();
  for (const raw of days) {
    const n = DAY_NAME_TO_NUMBER[String(raw).trim().toLowerCase()];
    if (n) nums.add(n);
  }
  return Array.from(nums).sort((a, b) => a - b);
}

export async function fetchJsonWithRetry<T>(
  url: string,
  retries = 2,
  timeoutMs = 15000
): Promise<T> {
  let lastErr: unknown;
  for (let attempt = 0; attempt <= retries; attempt += 1) {
    try {
      const res = await fetchWithTimeout(
        url,
        { headers: { Accept: 'application/json' } },
        timeoutMs
      );
      if (!res.ok) {
        throw new Error(`HTTP ${res.status} untuk ${url}`);
      }
      return (await res.json()) as T;
    } catch (err) {
      lastErr = err;
      if (attempt < retries) {
        await new Promise((r) => setTimeout(r, 400 * (attempt + 1)));
      }
    }
  }
  throw lastErr instanceof Error ? lastErr : new Error(String(lastErr));
}

export async function fetchTextWithRetry(
  url: string,
  retries = 2,
  timeoutMs = 15000
): Promise<string> {
  let lastErr: unknown;
  for (let attempt = 0; attempt <= retries; attempt += 1) {
    try {
      const res = await fetchWithTimeout(
        url,
        {
          headers: {
            Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
          },
        },
        timeoutMs
      );
      if (!res.ok) {
        throw new Error(`HTTP ${res.status} untuk ${url}`);
      }
      return await res.text();
    } catch (err) {
      lastErr = err;
      if (attempt < retries) {
        await new Promise((r) => setTimeout(r, 400 * (attempt + 1)));
      }
    }
  }
  throw lastErr instanceof Error ? lastErr : new Error(String(lastErr));
}

/**
 * Menjalankan async worker dengan batas concurrency tertentu agar tidak membanjiri server sumber.
 */
export async function runWithConcurrency<T, R>(
  items: T[],
  concurrency: number,
  worker: (item: T, index: number) => Promise<R>
): Promise<R[]> {
  const results: R[] = new Array(items.length);
  let nextIndex = 0;

  async function loop() {
    while (nextIndex < items.length) {
      const current = nextIndex;
      nextIndex += 1;
      results[current] = await worker(items[current], current);
    }
  }

  const workers = Array.from(
    { length: Math.min(Math.max(1, concurrency), items.length) },
    () => loop()
  );
  await Promise.all(workers);
  return results;
}

export function sumCostEntries(entries: PrefarmCostEntry[]): PrefarmCostEntry[] {
  const map = new Map<string, number>();
  for (const e of entries) {
    if (!e.materialId || !Number.isFinite(e.count) || e.count <= 0) continue;
    map.set(e.materialId, (map.get(e.materialId) ?? 0) + Math.floor(e.count));
  }
  return Array.from(map.entries()).map(([materialId, count]) => ({
    materialId,
    count,
  }));
}
