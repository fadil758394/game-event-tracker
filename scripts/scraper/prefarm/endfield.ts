import * as cheerio from 'cheerio';
import type { AnyNode } from 'domhandler';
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
  fetchTextWithRetry,
  runWithConcurrency,
  shouldFetchCharacterDetail,
  slugifyCharId,
  sumCostEntries,
} from './types';

const EF_BASE = 'https://endfieldtools.dev';
const EF_CHARS_URL = `${EF_BASE}/characters/`;

const ROMAN_TO_STAGE: Record<string, string> = {
  I: '1',
  II: '2',
  III: '3',
  IV: '4',
  V: '5',
  VI: '6',
};

function classifyEndfieldMaterial(
  name: string,
  iconUrl?: string
): PrefarmMaterialCategory {
  const n = name.toLowerCase();
  const ic = (iconUrl ?? '').toLowerCase();
  if (n.includes('t-cred') || ic.includes('item_gold')) return 'currency';
  if (n.includes('exp') || n.includes('record') || ic.includes('exp')) return 'exp';
  if (ic.includes('char_break') || /protodisk|protoset|break/.test(n)) return 'boss';
  if (ic.includes('char_skill') || /protoprism|protohedron|specialize|mark of perseverance/.test(n)) {
    return 'talent';
  }
  if (ic.includes('plant_') || /bolete|dendra|cosmagaric|radix|amber|reed|fungus/.test(n)) {
    return 'specialty';
  }
  if (/sample|lattice|aggela|fitting fluid|core|crystal/.test(n)) return 'weekly';
  return 'common';
}

function extractMaterialCards(
  $: cheerio.CheerioAPI,
  container: cheerio.Cheerio<AnyNode>,
  materials: Record<string, PrefarmMaterialMeta>
): PrefarmCostEntry[] {
  const entries: PrefarmCostEntry[] = [];
  const seenInBlock = new Set<string>();

  container.find('img').each((_, img) => {
    const src = ($(img).attr('src') ?? '').trim();
    if (!src || !/itemicon|walleticon/i.test(src) || /map_icon/i.test(src)) {
      return;
    }
    const fullIconUrl = src.startsWith('http') ? src : `${EF_BASE}${src}`;
    const card = $(img).closest('a, div, li');

    // Pisahkan teks anak (agar nama yang berakhir angka seperti "D96 Steel Sample 4" tidak menempel dengan jumlah "116")
    const leafTexts: string[] = [];
    card.find('*').each((__, child) => {
      if ($(child).children().length === 0) {
        const t = $(child).text().trim();
        if (t) leafTexts.push(t);
      }
    });

    let name = '';
    let count = 0;

    if (leafTexts.length >= 2) {
      // Cari token jumlah (angka murni / koma) dari belakang
      for (let i = leafTexts.length - 1; i >= 0; i -= 1) {
        const cleanedNum = leafTexts[i].replace(/[,x×\s]/gi, '');
        if (/^\d+$/.test(cleanedNum)) {
          count = Number(cleanedNum);
          name = leafTexts
            .slice(0, i)
            .join(' ')
            .replace(/\s+/g, ' ')
            .trim();
          break;
        }
      }
    }

    if (!name || !count) {
      const flat = card.text().replace(/\s+/g, ' ').trim();
      const m = flat.match(/^(.+?)\s*([\d,]+)$/);
      if (m) {
        name = m[1].trim();
        count = Number(m[2].replace(/,/g, ''));
      }
    }

    if (!name || !Number.isFinite(count) || count <= 0) return;

    const matId = slugifyCharId(name);
    const dedupeKey = `${matId}::${count}`;
    if (seenInBlock.has(dedupeKey)) return;
    seenInBlock.add(dedupeKey);

    entries.push({ materialId: matId, count });
    if (!materials[matId]) {
      materials[matId] = {
        id: matId,
        name,
        category: classifyEndfieldMaterial(name, fullIconUrl),
        iconUrl: fullIconUrl,
      };
    }
  });

  return entries;
}

export async function scrapeEndfieldPrefarm(
  options: PrefarmSyncOptions
): Promise<PrefarmGameScrapeResult> {
  const sourceLabel = 'EndfieldTools (endfieldtools.dev)';
  try {
    const listHtml = await fetchTextWithRetry(EF_CHARS_URL);
    const $list = cheerio.load(listHtml);

    const slugMap = new Map<
      string,
      {
        slug: string;
        name?: string;
        rarity?: number;
        element?: string;
        iconUrl?: string;
      }
    >();

    $list('a[href^="/characters/"]').each((_, el) => {
      const href = ($list(el).attr('href') ?? '').trim();
      const m = href.match(/^\/characters\/([a-z0-9-]+)\/?$/i);
      if (!m) return;
      const slug = m[1].toLowerCase();
      if (slug === 'portraits' || slug.startsWith('page-')) return;
      if (slugMap.has(slug)) return;

      const text = $list(el).text().replace(/\s+/g, ' ').trim();
      const rarityMatch = text.match(/([456])\s*★/);
      const elMatch = text.match(/\b(Nature|Heat|Cryo|Electric|Physical)\b/i);

      let portraitUrl: string | undefined;
      $list(el)
        .find('img')
        .each((__, img) => {
          if (portraitUrl) return;
          const src = ($list(img).attr('src') ?? '').trim();
          if (/\/characters\/portraits\//i.test(src)) {
            portraitUrl = src.startsWith('http') ? src : `${EF_BASE}${src}`;
          }
        });

      slugMap.set(slug, {
        slug,
        rarity: rarityMatch ? Number(rarityMatch[1]) : undefined,
        element: elMatch ? elMatch[1] : undefined,
        iconUrl: portraitUrl,
      });
    });

    const allEntries = Array.from(slugMap.values());
    if (allEntries.length === 0) {
      throw new Error('Tidak ditemukan daftar operator di endfieldtools.dev/characters/.');
    }

    const targets = options.limit ? allEntries.slice(0, options.limit) : allEntries;
    const nowMs = Date.now();
    const toFetch: typeof targets = [];
    const preservedSummaries: PrefarmCharacterSummary[] = [];

    for (const item of targets) {
      const existing = options.existingSummaries.get(item.slug);
      const missingIcon = !existing?.iconUrl && Boolean(item.iconUrl);
      if (
        missingIcon ||
        shouldFetchCharacterDetail(existing, {
          force: options.force,
          nowMs,
        })
      ) {
        toFetch.push(item);
      } else if (existing) {
        preservedSummaries.push(existing);
      }
    }

    const fetchedDetails = await runWithConcurrency(
      toFetch,
      4,
      async (item): Promise<PrefarmCharacterDetail | null> => {
        const url = `${EF_BASE}/characters/${item.slug}/`;
        try {
          const html = await fetchTextWithRetry(url, 2, 15000);
          const $ = cheerio.load(html);

          // Nama karakter dari H1 atau title
          const h1 = $('h1').first().text().replace(/\s+/g, ' ').trim();
          const titleRaw = $('title').text().trim();
          const name =
            h1 ||
            titleRaw.replace(/\s+Endfield\s+Build.*$/i, '').trim() ||
            item.slug;

          // Rarity, Element, Role dari FAQ JSON-LD / meta description
          const descText =
            $('meta[name="description"]').attr('content') ??
            html.slice(0, 6000);
          const rarityMatch = descText.match(/([456])-star/i);
          const rarity =
            item.rarity ?? (rarityMatch ? Number(rarityMatch[1]) : 6);
          const roleMatch = descText.match(
            /\b(Guard|Vanguard|Defender|Caster|Striker|Supporter|Medic|Specialist)\b/i
          );
          const elemMatch = descText.match(
            /\b(Nature|Heat|Cryo|Electric|Physical)\b/i
          );

          // Icon portrait: prioritaskan portrait dari halaman daftar /characters/
          let iconUrl: string | undefined = item.iconUrl;
          if (!iconUrl) {
            $('img').each((_, img) => {
              if (iconUrl) return;
              const src = ($(img).attr('src') ?? '').trim();
              if (/\/characters\/portraits\/|charsplash\/chr_/i.test(src)) {
                iconUrl = src.startsWith('http') ? src : `${EF_BASE}${src}`;
              }
            });
          }

          const materials: Record<string, PrefarmMaterialMeta> = {};
          const ascensionCosts: Record<string, PrefarmCostEntry[]> = {};
          const extraFlat: PrefarmCostEntry[] = [];

          // 1. Promotion I..IV sections
          $('h4').each((_, el) => {
            const txt = $(el).text().replace(/\s+/g, ' ').trim();
            const promoMatch = txt.match(/^Promotion\s+([IV]+)\b/i);
            if (promoMatch) {
              const stage = ROMAN_TO_STAGE[promoMatch[1].toUpperCase()];
              if (stage) {
                const entries = extractMaterialCards(
                  $,
                  $(el).parent(),
                  materials
                );
                if (entries.length > 0) {
                  ascensionCosts[stage] = entries;
                }
              }
              return;
            }

            // 2. Skill Upgrade Total Materials ("Materials" heading inside Skills section)
            if (/^Materials$/i.test(txt)) {
              const entries = extractMaterialCards(
                $,
                $(el).parent().parent(),
                materials
              );
              if (entries.length > 0) {
                extraFlat.push(...entries);
              }
            }
          });

          const extraCosts = sumCostEntries(extraFlat);
          const allFlat = [
            ...Object.values(ascensionCosts).flat(),
            ...extraCosts,
          ];
          const defaultMaxTotals = sumCostEntries(allFlat);
          const hasCompleteMaterials =
            Object.keys(ascensionCosts).length >= 4 && defaultMaxTotals.length >= 4;

          const contentHash = computeContentHash({
            ascensionCosts,
            extraCosts,
          });

          return {
            id: item.slug,
            gameId: 'endfield',
            name,
            rarity,
            element: item.element ?? elemMatch?.[1],
            role: roleMatch?.[1],
            ...(iconUrl ? { iconUrl } : {}),
            domainDays: [],
            hasCompleteMaterials,
            sourceUrl: url,
            contentHash,
            updatedAt: nowMs,
            ascensionCosts,
            skillTracks: [],
            extraCosts,
            materials,
            defaultMaxTotals,
          };
        } catch (err) {
          console.warn(
            `   ⚠️ [Endfield Pre-Farm] Gagal ambil detail ${item.slug}: ${err instanceof Error ? err.message : String(err)}`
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
      throw new Error('Tidak ada operator Endfield yang berhasil di-parse.');
    }

    return {
      gameId: 'endfield',
      sourceLabel,
      ok: true,
      summaries,
      updatedDetails,
      errorMessage: null,
    };
  } catch (err) {
    return {
      gameId: 'endfield',
      sourceLabel,
      ok: false,
      summaries: [],
      updatedDetails: [],
      errorMessage: err instanceof Error ? err.message : String(err),
    };
  }
}
