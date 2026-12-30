import type {
  PrefarmCharacterDetail,
  PrefarmCharacterSummary,
  PrefarmCostEntry,
  PrefarmMaterialCategory,
  PrefarmMaterialMeta,
  PrefarmSkillTrack,
} from '../../../src/types/event';
import {
  PrefarmGameScrapeResult,
  PrefarmSyncOptions,
  computeContentHash,
  fetchJsonWithRetry,
  mapDomainDayNamesToNumbers,
  runWithConcurrency,
  shouldFetchCharacterDetail,
  sumCostEntries,
} from './types';

const GI_API_BASE = 'https://gi.yatta.moe/api/v2/en';
const GI_ASSET_BASE = 'https://gi.yatta.moe/assets/UI';
const GI_WEB_BASE = 'https://gi.yatta.moe/en/archive/avatar';

interface GiAvatarListResponse {
  response: number;
  data?: {
    items?: Record<
      string,
      {
        id: number | string;
        rank?: number;
        name?: string;
        element?: string;
        weaponType?: string;
        icon?: string;
        release?: number;
        beta?: boolean;
        route?: string;
      }
    >;
  };
}

interface GiMaterialListResponse {
  response: number;
  data?: {
    items?: Record<
      string,
      {
        id: number | string;
        name?: string;
        type?: string;
        icon?: string;
        rank?: number;
      }
    >;
  };
}

interface GiMaterialDetailResponse {
  response: number;
  data?: {
    id: number | string;
    name?: string;
    source?: Array<{
      name?: string;
      type?: string;
      days?: string[];
    }>;
  };
}

interface GiAvatarDetailResponse {
  response: number;
  data?: {
    id: number | string;
    rank?: number;
    name?: string;
    element?: string;
    weaponType?: string;
    icon?: string;
    release?: number;
    beta?: boolean;
    route?: string;
    upgrade?: {
      promote?: Array<{
        promoteLevel?: number;
        costItems?: Record<string, number>;
        coinCost?: number;
      }>;
    };
    talent?: Record<
      string,
      {
        name?: string;
        type?: number;
        promote?: Record<
          string,
          {
            level?: number;
            costItems?: Record<string, number>;
            coinCost?: number;
          }
        >;
      }
    >;
    items?: Record<
      string,
      {
        name?: string;
        rank?: number;
        icon?: string;
      }
    >;
  };
}

const ELEMENT_LABELS: Record<string, string> = {
  Fire: 'Pyro',
  Water: 'Hydro',
  Grass: 'Dendro',
  Electric: 'Electro',
  Wind: 'Anemo',
  Ice: 'Cryo',
  Rock: 'Geo',
};

const WEAPON_LABELS: Record<string, string> = {
  WEAPON_SWORD_ONE_HAND: 'Sword',
  WEAPON_CLAYMORE: 'Claymore',
  WEAPON_POLE: 'Polearm',
  WEAPON_BOW: 'Bow',
  WEAPON_CATALYST: 'Catalyst',
};

function classifyGenshinMaterial(
  id: string,
  name: string,
  apiType?: string,
  rank?: number
): PrefarmMaterialCategory {
  if (id === '202' || name.toLowerCase() === 'mora') return 'currency';
  if (id === '104001' || id === '104002' || id === '104003') return 'exp';
  if (id === '104319' || /crown of insight/i.test(name)) return 'talent';

  const t = (apiType ?? '').toLowerCase();
  if (t.includes('talent')) return 'talent';
  if (t.includes('localspecialty')) return 'specialty';

  // Elemental gems (Sliver/Fragment/Chunk/Gemstone, IDs 1041xx)
  if (/^1041\d{2}$/.test(id) || /(sliver|fragment|chunk|gemstone)$/i.test(name)) {
    return 'gem';
  }

  // Boss & Weekly boss materials (IDs 113xxx)
  if (/^113\d{3}$/.test(id) || t.includes('levelup') || t.includes('ascension')) {
    if ((rank ?? 0) >= 5) return 'weekly';
    return 'boss';
  }

  // Common enemy drops (IDs 112xxx)
  if (/^112\d{3}$/.test(id) || t.includes('characterweaponenhancement')) {
    return 'common';
  }

  if (/teachings of|guide to|philosophies of/i.test(name)) return 'talent';
  return 'other';
}

export async function scrapeGenshinPrefarm(
  options: PrefarmSyncOptions
): Promise<PrefarmGameScrapeResult> {
  const sourceLabel = 'Project Amber (gi.yatta.moe)';
  try {
    const [avatarListRes, matListRes] = await Promise.all([
      fetchJsonWithRetry<GiAvatarListResponse>(`${GI_API_BASE}/avatar`),
      fetchJsonWithRetry<GiMaterialListResponse>(`${GI_API_BASE}/material`),
    ]);

    const avatarItems = avatarListRes.data?.items ?? {};
    const materialIndex = matListRes.data?.items ?? {};
    const rawEntries = Object.entries(avatarItems);

    if (rawEntries.length === 0) {
      throw new Error('gi.yatta.moe mengembalikan daftar karakter kosong.');
    }

    // Cache domain schedule per talent book material ID (~20 buku)
    const domainCache = new Map<
      string,
      { days: number[]; domainName?: string }
    >();

    async function getTalentDomainInfo(
      matId: string
    ): Promise<{ days: number[]; domainName?: string }> {
      if (domainCache.has(matId)) {
        return domainCache.get(matId)!;
      }
      try {
        const res = await fetchJsonWithRetry<GiMaterialDetailResponse>(
          `${GI_API_BASE}/material/${matId}`,
          1,
          10000
        );
        const domainSrc = res.data?.source?.find(
          (s) => s.type === 'domain' && Array.isArray(s.days) && s.days.length > 0
        );
        const info = {
          days: mapDomainDayNamesToNumbers(domainSrc?.days),
          domainName: domainSrc?.name,
        };
        domainCache.set(matId, info);
        return info;
      } catch {
        const fallback = { days: [] };
        domainCache.set(matId, fallback);
        return fallback;
      }
    }

    // Filter duplikat Traveler (pertahankan satu varian per elemen dari 10000005-*, lewati 10000007-*)
    const filteredEntries = rawEntries.filter(([key]) => !key.startsWith('10000007-'));

    const targets = options.limit
      ? filteredEntries.slice(0, options.limit)
      : filteredEntries;

    const toFetch: Array<[string, (typeof avatarItems)[string]]> = [];
    const preservedSummaries: PrefarmCharacterSummary[] = [];
    const nowMs = Date.now();

    for (const [key, item] of targets) {
      const charId = String(key);
      const releaseAt =
        typeof item.release === 'number' && item.release > 0
          ? item.release * 1000
          : null;
      const existing = options.existingSummaries.get(charId);

      if (
        shouldFetchCharacterDetail(existing, {
          isBeta: Boolean(item.beta),
          releaseAt,
          force: options.force,
          nowMs,
        })
      ) {
        toFetch.push([charId, item]);
      } else if (existing) {
        preservedSummaries.push(existing);
      }
    }

    const fetchedDetails = await runWithConcurrency(
      toFetch,
      5,
      async ([charId, listItem]): Promise<PrefarmCharacterDetail | null> => {
        try {
          const detailRes = await fetchJsonWithRetry<GiAvatarDetailResponse>(
            `${GI_API_BASE}/avatar/${charId}`,
            2,
            15000
          );
          const d = detailRes.data;
          if (!d) return null;

          const elementName =
            ELEMENT_LABELS[d.element ?? listItem.element ?? ''] ??
            d.element ??
            listItem.element;
          const baseName = (d.name ?? listItem.name ?? charId).trim();
          const displayName =
            baseName.toLowerCase() === 'traveler' && elementName
              ? `Traveler (${elementName})`
              : baseName;

          const ascensionCosts: Record<string, PrefarmCostEntry[]> = {};
          const allFlatCosts: PrefarmCostEntry[] = [];
          const usedMatIds = new Set<string>();

          // 1. Ascension (promoteLevel 1..6)
          for (const p of d.upgrade?.promote ?? []) {
            const stage = Number(p.promoteLevel ?? 0);
            if (stage <= 0) continue;
            const entries: PrefarmCostEntry[] = [];
            for (const [matId, count] of Object.entries(p.costItems ?? {})) {
              if (count > 0) {
                entries.push({ materialId: matId, count });
                usedMatIds.add(matId);
              }
            }
            if (typeof p.coinCost === 'number' && p.coinCost > 0) {
              entries.push({ materialId: '202', count: p.coinCost });
              usedMatIds.add('202');
            }
            if (entries.length > 0) {
              ascensionCosts[String(stage)] = entries;
              allFlatCosts.push(...entries);
            }
          }

          // 2. Talents (Normal Attack, Elemental Skill, Elemental Burst)
          const skillTracks: PrefarmSkillTrack[] = [];
          const rawTalents = Object.values(d.talent ?? {}).filter(
            (t) => t.promote && Object.keys(t.promote).length > 1
          );

          const trackLabels = ['Normal Attack', 'Elemental Skill', 'Elemental Burst'];
          rawTalents.slice(0, 3).forEach((t, idx) => {
            const levels: Record<string, PrefarmCostEntry[]> = {};
            let maxLvl = 1;
            for (const [lvlKey, lvlData] of Object.entries(t.promote ?? {})) {
              const lvl = Number(lvlData.level ?? lvlKey);
              if (lvl <= 1 || lvl > 10) continue;
              const entries: PrefarmCostEntry[] = [];
              for (const [matId, count] of Object.entries(
                lvlData.costItems ?? {}
              )) {
                if (count > 0) {
                  entries.push({ materialId: matId, count });
                  usedMatIds.add(matId);
                }
              }
              if (typeof lvlData.coinCost === 'number' && lvlData.coinCost > 0) {
                entries.push({ materialId: '202', count: lvlData.coinCost });
                usedMatIds.add('202');
              }
              if (entries.length > 0) {
                levels[String(lvl)] = entries;
                maxLvl = Math.max(maxLvl, lvl);
                allFlatCosts.push(...entries);
              }
            }

            if (Object.keys(levels).length > 0) {
              skillTracks.push({
                id: `talent_${idx + 1}`,
                label: trackLabels[idx] ?? t.name ?? `Talent ${idx + 1}`,
                maxLevel: maxLvl,
                levels,
              });
            }
          });

          // 3. Build material dictionary + detect talent domain days
          const materials: Record<string, PrefarmMaterialMeta> = {};
          let detectedDomainDays: number[] = [];
          let detectedDomainLabel: string | undefined;

          for (const matId of usedMatIds) {
            const fromChar = d.items?.[matId];
            const fromIndex = materialIndex[matId];
            const name =
              fromChar?.name ??
              fromIndex?.name ??
              (matId === '202' ? 'Mora' : `Item #${matId}`);
            const rank = fromChar?.rank ?? fromIndex?.rank;
            const iconKey = fromChar?.icon ?? fromIndex?.icon;
            const category = classifyGenshinMaterial(
              matId,
              name,
              fromIndex?.type,
              rank
            );

            let domainDays: number[] | undefined;
            let sourceLabel: string | undefined;

            if (category === 'talent' && matId !== '104319') {
              const info = await getTalentDomainInfo(matId);
              if (info.days.length > 0) {
                domainDays = info.days;
                sourceLabel = info.domainName;
                if (detectedDomainDays.length === 0) {
                  detectedDomainDays = info.days;
                  detectedDomainLabel = info.domainName;
                }
              }
            }

            materials[matId] = {
              id: matId,
              name,
              category,
              rarity: rank,
              iconUrl: iconKey ? `${GI_ASSET_BASE}/${iconKey}.png` : undefined,
              ...(sourceLabel ? { sourceLabel } : {}),
              ...(domainDays ? { domainDays } : {}),
            };
          }

          const defaultMaxTotals = sumCostEntries(allFlatCosts);
          const hasCompleteMaterials =
            Object.keys(ascensionCosts).length >= 6 && skillTracks.length >= 3;
          const releaseAt =
            typeof (d.release ?? listItem.release) === 'number' &&
            (d.release ?? listItem.release)! > 0
              ? (d.release ?? listItem.release)! * 1000
              : null;
          const iconKey = d.icon ?? listItem.icon;

          const contentHash = computeContentHash({
            ascensionCosts,
            skillTracks,
            detectedDomainDays,
          });

          return {
            id: charId,
            gameId: 'genshin',
            name: displayName,
            rarity: d.rank ?? listItem.rank ?? 5,
            element: elementName,
            role: WEAPON_LABELS[d.weaponType ?? listItem.weaponType ?? ''],
            iconUrl: iconKey ? `${GI_ASSET_BASE}/${iconKey}.png` : undefined,
            domainDays: detectedDomainDays,
            ...(detectedDomainLabel ? { domainLabel: detectedDomainLabel } : {}),
            isBeta: Boolean(d.beta ?? listItem.beta),
            releaseAt,
            hasCompleteMaterials,
            sourceUrl: `${GI_WEB_BASE}/${charId}`,
            contentHash,
            updatedAt: nowMs,
            ascensionCosts,
            skillTracks,
            extraCosts: [],
            materials,
            defaultMaxTotals,
          };
        } catch (err) {
          console.warn(
            `   ⚠️ [Genshin Pre-Farm] Gagal ambil detail ${charId}: ${err instanceof Error ? err.message : String(err)}`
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
      return (b.releaseAt ?? 0) - (a.releaseAt ?? 0) || a.name.localeCompare(b.name);
    });

    if (summaries.length === 0) {
      throw new Error('Tidak ada karakter Genshin yang berhasil di-parse.');
    }

    return {
      gameId: 'genshin',
      sourceLabel,
      ok: true,
      summaries,
      updatedDetails,
      errorMessage: null,
    };
  } catch (err) {
    return {
      gameId: 'genshin',
      sourceLabel,
      ok: false,
      summaries: [],
      updatedDetails: [],
      errorMessage: err instanceof Error ? err.message : String(err),
    };
  }
}
