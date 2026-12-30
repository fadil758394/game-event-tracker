import type {
  PrefarmCharacterDetail,
  PrefarmCharacterSummary,
  PrefarmCostEntry,
  PrefarmMaterialCategory,
  PrefarmMaterialMeta,
} from '../../../src/types/event';
import {
  PrefarmGameScrapeResult,
  PrefarmSyncOptions,
  computeContentHash,
  fetchJsonWithRetry,
  runWithConcurrency,
  shouldFetchCharacterDetail,
  slugifyCharId,
  sumCostEntries,
} from './types';

const SP_WIKI_API = 'https://silverpalace.fandom.com/api.php';
const SP_WIKI_BASE = 'https://silverpalace.fandom.com/wiki';

interface FandomCategoryResponse {
  query?: {
    categorymembers?: Array<{
      pageid: number;
      title: string;
    }>;
  };
}

interface FandomParseResponse {
  parse?: {
    title?: string;
    wikitext?: {
      '*'?: string;
    };
  };
}

interface FandomImageInfoResponse {
  query?: {
    pages?: Record<
      string,
      {
        thumbnail?: {
          source?: string;
        };
      }
    >;
  };
}

function classifySilverPalaceMaterial(name: string): PrefarmMaterialCategory {
  const n = name.toLowerCase();
  if (/\b(ounces|coin|coins|gold|currency)\b/.test(n)) return 'currency';
  if (/\b(exp|record|manual|diary|journal)\b/.test(n)) return 'exp';
  if (/concentrate|essence|core|crystal/.test(n)) return 'boss';
  if (/mistletoe|flower|bloom|herb|petal|lily|rose/.test(n)) return 'specialty';
  if (/claw|fang|badge|emblem|shard|feather|gear/.test(n)) return 'common';
  if (/method|study|tome|scroll|guide|book/.test(n)) return 'talent';
  return 'other';
}

/**
 * Mem-parse baris "Potential Break (0 → 1): Item A × 1, Item B × 3, 6,000 Ounces"
 * dari wikitext Fandom Silver Palace.
 */
export function parseSilverPalacePotentialBreaks(wikitext: string): {
  ascensionCosts: Record<string, PrefarmCostEntry[]>;
  materials: Record<string, PrefarmMaterialMeta>;
} {
  const ascensionCosts: Record<string, PrefarmCostEntry[]> = {};
  const materials: Record<string, PrefarmMaterialMeta> = {};

  // Mendukung 3 format Fandom Wiki:
  // 1) '''Potential Break (0 → 1):''' Item × 1, ...
  // 2) Potential Break (0 → 1)<br>[[Item]] x 1, ..., 6,000 [[Ounce]]s
  // 3) Potential Break (0 → 1)\nItem x 1, ...
  const lineRegex =
    /Potential Break\s*\(\s*(\d+)\s*(?:→|->|to)\s*(\d+)\s*\)\s*(?::\s*'''?|'''?\s*:?|<br\s*\/?>|\r?\n)+\s*([^\n|]+)/gi;

  let match: RegExpExecArray | null;
  while ((match = lineRegex.exec(wikitext)) !== null) {
    const toStage = match[2];
    const rawList = match[3]
      .replace(/<br\s*\/?>/gi, ', ')
      .replace(/\[\[(?:[^|\]]+\|)?([^\]]+)\]\]/g, '$1')
      .replace(/'''?/g, '')
      .trim();

    const entries: PrefarmCostEntry[] = [];
    // Pisahkan koma yang diikuti spasi agar pemisah ribuan seperti "6,000 Ounces" tetap utuh
    const parts = rawList.split(/,\s+/);

    for (const part of parts) {
      const cleaned = part.trim();
      if (!cleaned) continue;

      // Format 1: "Item Name × 12" atau "Item Name x 12"
      const multMatch = cleaned.match(/^(.+?)\s*[×x]\s*([\d,]+)$/i);
      if (multMatch) {
        const name = multMatch[1].trim();
        const count = Number(multMatch[2].replace(/,/g, ''));
        if (name && Number.isFinite(count) && count > 0) {
          const matId = slugifyCharId(name);
          entries.push({ materialId: matId, count });
          if (!materials[matId]) {
            materials[matId] = {
              id: matId,
              name,
              category: classifySilverPalaceMaterial(name),
            };
          }
          continue;
        }
      }

      // Format 2: "6,000 Ounces"
      const currencyMatch = cleaned.match(/^([\d,]+)\s+([A-Za-z][A-Za-z\s-]+)$/);
      if (currencyMatch) {
        const count = Number(currencyMatch[1].replace(/,/g, ''));
        const name = currencyMatch[2].trim();
        if (name && Number.isFinite(count) && count > 0) {
          const matId = slugifyCharId(name);
          entries.push({ materialId: matId, count });
          if (!materials[matId]) {
            materials[matId] = {
              id: matId,
              name,
              category: classifySilverPalaceMaterial(name),
            };
          }
        }
      }
    }

    if (entries.length > 0) {
      ascensionCosts[toStage] = entries;
    }
  }

  return { ascensionCosts, materials };
}

function parseInfoboxField(wikitext: string, field: string): string | undefined {
  const re = new RegExp(`^\\|\\s*${field}\\s*=\\s*(.+)$`, 'mi');
  const m = wikitext.match(re);
  if (!m) return undefined;
  return m[1]
    .replace(/\[\[(?:[^|\]]+\|)?([^\]]+)\]\]/g, '$1')
    .replace(/\{\{[^}]+\}\}/g, '')
    .replace(/'''?/g, '')
    .replace(/^"|"$/g, '')
    .trim();
}

export async function scrapeSilverPalacePrefarm(
  options: PrefarmSyncOptions
): Promise<PrefarmGameScrapeResult> {
  const sourceLabel = 'Silver Palace Wiki (silverpalace.fandom.com)';
  try {
    const catUrl = `${SP_WIKI_API}?action=query&list=categorymembers&cmtitle=Category:Playable_Characters&cmlimit=100&format=json`;
    const catRes = await fetchJsonWithRetry<FandomCategoryResponse>(catUrl);
    const members = (catRes.query?.categorymembers ?? []).filter(
      (m) => m.title && !m.title.includes(':')
    );

    if (members.length === 0) {
      throw new Error('Daftar Category:Playable_Characters kosong di Silver Palace Wiki.');
    }

    const targets = options.limit ? members.slice(0, options.limit) : members;
    const nowMs = Date.now();
    const toFetch: typeof targets = [];
    const preservedSummaries: PrefarmCharacterSummary[] = [];

    for (const m of targets) {
      const charId = slugifyCharId(m.title);
      const existing = options.existingSummaries.get(charId);
      if (
        shouldFetchCharacterDetail(existing, {
          force: options.force,
          nowMs,
        })
      ) {
        toFetch.push(m);
      } else if (existing) {
        preservedSummaries.push(existing);
      }
    }

    const fetchedDetails = await runWithConcurrency(
      toFetch,
      4,
      async (member): Promise<PrefarmCharacterDetail | null> => {
        const charId = slugifyCharId(member.title);
        try {
          const [parseRes, thumbRes] = await Promise.all([
            fetchJsonWithRetry<FandomParseResponse>(
              `${SP_WIKI_API}?action=parse&page=${encodeURIComponent(member.title)}&prop=wikitext&format=json`,
              2,
              12000
            ),
            fetchJsonWithRetry<FandomImageInfoResponse>(
              `${SP_WIKI_API}?action=query&titles=${encodeURIComponent(member.title)}&prop=pageimages&pithumbsize=240&format=json`,
              1,
              10000
            ).catch(() => ({} as FandomImageInfoResponse)),
          ]);

          const wt = parseRes.parse?.wikitext?.['*'] ?? '';
          if (!wt) return null;

          const rarityStr = parseInfoboxField(wt, 'rarity') ?? '';
          const rarityNum = Number(rarityStr.replace(/[^0-9]/g, '')) || 5;
          const element =
            parseInfoboxField(wt, 'attribute') ??
            parseInfoboxField(wt, 'element');
          const role =
            parseInfoboxField(wt, 'role') ??
            parseInfoboxField(wt, 'identity');

          const pages = thumbRes.query?.pages ?? {};
          const iconUrl = Object.values(pages)[0]?.thumbnail?.source;

          const { ascensionCosts, materials } =
            parseSilverPalacePotentialBreaks(wt);
          const allFlat = Object.values(ascensionCosts).flat();
          const defaultMaxTotals = sumCostEntries(allFlat);
          const hasCompleteMaterials = Object.keys(ascensionCosts).length >= 3;

          const contentHash = computeContentHash({ ascensionCosts });

          return {
            id: charId,
            gameId: 'silver_palace',
            name: member.title.trim(),
            rarity: rarityNum >= 3 && rarityNum <= 6 ? rarityNum : 5,
            ...(element ? { element } : {}),
            ...(role ? { role } : {}),
            ...(iconUrl ? { iconUrl } : {}),
            domainDays: [],
            hasCompleteMaterials,
            sourceUrl: `${SP_WIKI_BASE}/${encodeURIComponent(member.title.replace(/\s+/g, '_'))}`,
            contentHash,
            updatedAt: nowMs,
            ascensionCosts,
            skillTracks: [],
            extraCosts: [],
            materials,
            defaultMaxTotals,
          };
        } catch (err) {
          console.warn(
            `   ⚠️ [Silver Palace Pre-Farm] Gagal ambil detail ${member.title}: ${err instanceof Error ? err.message : String(err)}`
          );
          return null;
        }
      }
    );

    const updatedDetails = fetchedDetails.filter(
      (item): item is PrefarmCharacterDetail => item !== null
    );

    const summaryMap = new Map<string, PrefarmCharacterSummary>();
    for (const s of preservedSummaries) {
      summaryMap.set(s.id, s);
    }
    for (const detail of updatedDetails) {
      const {
        ascensionCosts: _a,
        skillTracks: _s,
        extraCosts: _e,
        materials: _m,
        defaultMaxTotals: _d,
        ...summary
      } = detail;
      summaryMap.set(summary.id, summary);
    }

    const summaries = Array.from(summaryMap.values()).sort((a, b) => {
      if (b.rarity !== a.rarity) return b.rarity - a.rarity;
      return a.name.localeCompare(b.name);
    });

    if (summaries.length === 0) {
      throw new Error('Tidak ada karakter Silver Palace yang berhasil di-parse.');
    }

    return {
      gameId: 'silver_palace',
      sourceLabel,
      ok: true,
      summaries,
      updatedDetails,
      errorMessage: null,
    };
  } catch (err) {
    return {
      gameId: 'silver_palace',
      sourceLabel,
      ok: false,
      summaries: [],
      updatedDetails: [],
      errorMessage: err instanceof Error ? err.message : String(err),
    };
  }
}
