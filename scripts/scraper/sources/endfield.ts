import * as cheerio from 'cheerio';
import {
  EventCategory,
  ScrapedEvent,
  fetchWithTimeout,
  inferCategory,
  slugify,
} from '../types';

const ARKPEDIA_ENDFIELD_URL = 'https://www.arkpedia.net/endfield/calendar';
const RECENT_CUTOFF_MS = 7 * 24 * 60 * 60 * 1000;

interface ServerTimestamp {
  asia?: string | null;
  americas?: string | null;
}

interface ArkpediaEntry {
  id?: string;
  group?: string;
  kind?: string;
  name?: string;
  part?: string;
  start?: ServerTimestamp | string | null;
  end?: ServerTimestamp | string | null;
  operators?: Array<{ name?: string }>;
  weapons?: Array<{ name?: string }>;
  notice?: string;
  cover?: string;
}

interface ArkpediaVersion {
  version?: string;
  title?: string;
  start?: string | null;
  end?: string | null;
  notice?: string;
  entries?: ArkpediaEntry[];
}

interface ArkpediaNextData {
  props?: {
    pageProps?: {
      calendar?: {
        versions?: ArkpediaVersion[];
      };
    };
  };
}

function parseServerTs(
  value: ServerTimestamp | string | null | undefined
): number | null {
  if (!value) return null;
  const iso =
    typeof value === 'string'
      ? value
      : value.asia ?? value.americas ?? null;
  if (!iso) return null;
  const ms = Date.parse(iso);
  return Number.isNaN(ms) ? null : ms;
}

function mapGroupToCategory(
  group: string,
  kind: string,
  name: string
): EventCategory {
  const g = group.toLowerCase();
  if (g === 'headhunting' || g === 'issue') return 'banner';
  if (/contingency contract|umbral monument|echoes of war|challenge/i.test(`${kind} ${name}`)) {
    return 'endgame';
  }
  if (g === 'event') return 'event';
  return inferCategory(kind, name);
}

export async function scrapeEndfield(): Promise<ScrapedEvent[]> {
  const res = await fetchWithTimeout(ARKPEDIA_ENDFIELD_URL, {
    headers: {
      Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
    },
  });

  if (!res.ok) {
    throw new Error(`Arkpedia Endfield HTTP ${res.status}`);
  }

  const html = await res.text();
  const $ = cheerio.load(html);
  const nextDataRaw = $('#__NEXT_DATA__').html();

  if (!nextDataRaw) {
    throw new Error('Tag #__NEXT_DATA__ tidak ditemukan di Arkpedia Endfield.');
  }

  const parsed = JSON.parse(nextDataRaw) as ArkpediaNextData;
  const versions = parsed.props?.pageProps?.calendar?.versions ?? [];

  if (versions.length === 0) {
    throw new Error('Data calendar.versions kosong di Arkpedia Endfield.');
  }

  const now = Date.now();
  const cutoff = now - RECENT_CUTOFF_MS;
  const events: ScrapedEvent[] = [];
  const seenIds = new Set<string>();

  for (const ver of versions) {
    const versionEnd = parseServerTs(ver.end);

    for (const entry of ver.entries ?? []) {
      const baseName = (entry.name ?? '').trim();
      if (!baseName) continue;

      const title = entry.part ? `${baseName} — ${entry.part}` : baseName;
      const startTime = parseServerTs(entry.start);
      const endTime = parseServerTs(entry.end) ?? versionEnd;

      if (!startTime || !endTime || endTime <= startTime) continue;
      // Abaikan event versi lama yang sudah berakhir > 7 hari lalu
      if (endTime < cutoff) continue;

      const rawId = entry.id ? slugify(entry.id) : slugify(title);
      const id = `endfield_${rawId}`;
      if (seenIds.has(id)) continue;
      seenIds.add(id);

      const descParts: string[] = [];
      if (entry.kind) descParts.push(entry.kind);
      const featuredOps = (entry.operators ?? [])
        .map((o) => o.name)
        .filter(Boolean);
      const featuredWeapons = (entry.weapons ?? [])
        .map((w) => w.name)
        .filter(Boolean);
      if (featuredOps.length > 0) {
        descParts.push(`Operator: ${featuredOps.join(', ')}`);
      }
      if (featuredWeapons.length > 0) {
        descParts.push(`Weapon: ${featuredWeapons.join(', ')}`);
      }

      const rawCover = entry.cover?.trim() ?? '';
      const imageUrl = /^https?:\/\//i.test(rawCover) ? rawCover : undefined;

      events.push({
        id,
        gameId: 'endfield',
        title,
        category: mapGroupToCategory(
          entry.group ?? '',
          entry.kind ?? '',
          title
        ),
        startTime,
        endTime,
        description: descParts.join(' · ') || undefined,
        sourceUrl:
          entry.notice?.trim() || ver.notice?.trim() || ARKPEDIA_ENDFIELD_URL,
        imageUrl,
      });
    }
  }

  if (events.length === 0) {
    throw new Error(
      'Tidak ditemukan event aktif/mendatang di Arkpedia Endfield.'
    );
  }

  return events;
}
