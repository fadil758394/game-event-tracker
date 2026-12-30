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
  runWithConcurrency,
  shouldFetchCharacterDetail,
  sumCostEntries,
} from './types';

const SR_API_BASE = 'https://sr.yatta.moe/api/v2/en';
const SR_AVATAR_ICON_BASE = 'https://sr.yatta.moe/hsr/assets/UI/avatar/medium';
const SR_ITEM_ICON_BASE = 'https://sr.yatta.moe/hsr/assets/UI/item';
const SR_WEB_BASE = 'https://sr.yatta.moe/en/archive/avatar';

interface SrAvatarListResponse {
  response: number;
  data?: {
    items?: Record<
      string,
      {
        id: number | string;
        name?: string;
        rank?: number;
        types?: {
          pathType?: string;
          combatType?: string;
        };
        icon?: string;
        release?: number;
        beta?: boolean;
      }
    >;
  };
}

interface SrItemListResponse {
  response: number;
  data?: {
    items?: Record<
      string,
      {
        id: number | string;
        name?: string;
        rank?: number;
        type?: number;
        tags?: string[];
        icon?: string;
      }
    >;
  };
}

interface SrTraceSkill {
  name?: string;
  type?: string;
  maxLevel?: number;
  promote?: Record<
    string,
    {
      costItems?: Record<string, number>;
    }
  >;
}

interface SrSubSkill {
  name?: string;
  statusList?: unknown[];
  costItems?: Record<string, number>;
  pointList?: Array<{ costItems?: Record<string, number> }>;
}

interface SrAvatarDetailResponse {
  response: number;
  data?: {
    id: number | string;
    name?: string;
    rank?: number;
    types?: {
      pathType?: string;
      combatType?: string;
    };
    icon?: string;
    release?: number;
    beta?: boolean;
    upgrade?: Array<{
      level?: number;
      costItems?: Record<string, number>;
    }>;
    traces?: {
      mainSkills?: Record<string, SrTraceSkill>;
      servantSkills?: Record<string, SrTraceSkill>;
      subSkills?: Record<string, SrSubSkill>;
    };
  };
}

const PATH_LABELS: Record<string, string> = {
  Warrior: 'Destruction',
  Rogue: 'The Hunt',
  Mage: 'Erudition',
  Shaman: 'Harmony',
  Warlock: 'Nihility',
  Knight: 'Preservation',
  Priest: 'Abundance',
  Memory: 'Remembrance',
  Elation: 'Elation',
};

function classifyHsrItem(
  id: string,
  name: string,
  tags?: string[],
  rank?: number
): PrefarmMaterialCategory {
  if (id === '2' || name.toLowerCase() === 'credit') return 'currency';
  if (id === '211' || id === '212' || id === '213') return 'exp';
  if (id === '241' || /tracks of destiny/i.test(name)) return 'talent';

  const tagSet = new Set((tags ?? []).map((t) => t.toLowerCase()));
  if (tagSet.has('tracepath')) return 'talent';
  if (tagSet.has('commonmonsterdrop')) return 'common';
  if (tagSet.has('bossdrop') || tagSet.has('stagnantshadow')) return 'boss';
  if (tagSet.has('weeklyboss') || tagSet.has('echoofwar')) return 'weekly';

  // Heuristik ID HSR:
  // 1104xx = Stagnant Shadow (Ascension Boss)
  // 1105xx = Echo of War (Weekly Boss)
  // 1101xx / 1102xx / 1103xx = Trace Path (Calyx Crimson)
  // 111xxx / 112xxx / 113xxx / 114xxx / 115xxx = Common Monster Drops
  if (/^1104\d{2}$/.test(id)) return 'boss';
  if (/^1105\d{2}$/.test(id)) return 'weekly';
  if (/^110[123]\d{2}$/.test(id)) return 'talent';
  if (/^11[1-9]\d{3}$/.test(id)) return 'common';
  if ((rank ?? 0) >= 4 && /regret|echo|shadow|remnant/i.test(name)) return 'weekly';

  return 'other';
}

export async function scrapeHsrPrefarm(
  options: PrefarmSyncOptions
): Promise<PrefarmGameScrapeResult> {
  const sourceLabel = 'Project Yatta (sr.yatta.moe)';
  try {
    const [avatarListRes, itemListRes] = await Promise.all([
      fetchJsonWithRetry<SrAvatarListResponse>(`${SR_API_BASE}/avatar`),
      fetchJsonWithRetry<SrItemListResponse>(`${SR_API_BASE}/item`),
    ]);

    const avatarItems = avatarListRes.data?.items ?? {};
    const itemIndex = itemListRes.data?.items ?? {};
    const rawEntries = Object.entries(avatarItems);

    if (rawEntries.length === 0) {
      throw new Error('sr.yatta.moe mengembalikan daftar karakter kosong.');
    }

    // Lewati duplikat gender Trailblazer (8002, 8004, 8006, 8008, 8010 — genap = Stelle, ganjil = Caelus)
    // Pertahankan 1 per path (ID ganjil: 8001, 8003, 8005, 8007, 8009)
    const filteredEntries = rawEntries.filter(([key]) => {
      const n = Number(key);
      if (n >= 8001 && n <= 8020 && n % 2 === 0) return false;
      return true;
    });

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
          const detailRes = await fetchJsonWithRetry<SrAvatarDetailResponse>(
            `${SR_API_BASE}/avatar/${charId}`,
            2,
            15000
          );
          const d = detailRes.data;
          if (!d) return null;

          const extractTypeName = (
            val: string | { id?: string; name?: string } | undefined
          ): string | undefined => {
            if (!val) return undefined;
            if (typeof val === 'string') return val;
            return val.name ?? val.id;
          };

          const rawPath = extractTypeName(
            d.types?.pathType as string | { id?: string; name?: string } | undefined
          ) ?? extractTypeName(listItem.types?.pathType);
          const pathLabel = (rawPath && PATH_LABELS[rawPath]) || rawPath;
          const elementName =
            extractTypeName(
              d.types?.combatType as string | { id?: string; name?: string } | undefined
            ) ?? extractTypeName(listItem.types?.combatType);
          const baseName = (d.name ?? listItem.name ?? charId).trim();
          const displayName =
            baseName.toLowerCase() === 'trailblazer' && pathLabel
              ? `Trailblazer (${pathLabel})`
              : baseName;

          const ascensionCosts: Record<string, PrefarmCostEntry[]> = {};
          const allFlatCosts: PrefarmCostEntry[] = [];
          const usedMatIds = new Set<string>();

          // 1. Ascension (sr.yatta.moe uses 0-indexed level 0..5 for Ascension 1..6; level 6 has empty costItems)
          for (const up of d.upgrade ?? []) {
            const rawLevel = Number(up.level ?? -1);
            if (rawLevel < 0 || rawLevel > 5) continue;
            const entries: PrefarmCostEntry[] = [];
            for (const [matId, count] of Object.entries(up.costItems ?? {})) {
              if (count > 0) {
                entries.push({ materialId: matId, count });
                usedMatIds.add(matId);
              }
            }
            if (entries.length > 0) {
              ascensionCosts[String(rawLevel + 1)] = entries;
              allFlatCosts.push(...entries);
            }
          }

          // 2. Main Skills + Servant Skills (Remembrance Memosprite)
          const skillTracks: PrefarmSkillTrack[] = [];
          const rawSkills: Array<{ key: string; skill: SrTraceSkill }> = [
            ...Object.entries(d.traces?.mainSkills ?? {}).map(([k, v]) => ({
              key: `main_${k}`,
              skill: v,
            })),
            ...Object.entries(d.traces?.servantSkills ?? {}).map(([k, v]) => ({
              key: `servant_${k}`,
              skill: v,
            })),
          ];

          for (const { key, skill } of rawSkills) {
            if (!skill.promote) continue;
            const levels: Record<string, PrefarmCostEntry[]> = {};
            let maxLvl = 1;
            for (const [lvlKey, lvlData] of Object.entries(skill.promote)) {
              const lvl = Number(lvlKey);
              if (lvl <= 1) continue;
              const entries: PrefarmCostEntry[] = [];
              for (const [matId, count] of Object.entries(
                lvlData.costItems ?? {}
              )) {
                if (count > 0) {
                  entries.push({ materialId: matId, count });
                  usedMatIds.add(matId);
                }
              }
              if (entries.length > 0) {
                levels[String(lvl)] = entries;
                maxLvl = Math.max(maxLvl, lvl);
                allFlatCosts.push(...entries);
              }
            }
            if (Object.keys(levels).length > 0) {
              skillTracks.push({
                id: key,
                label: skill.type || skill.name || key,
                maxLevel: maxLvl,
                levels,
              });
            }
          }

          // 3. Bonus & Stat Trace Nodes (`subSkills`)
          const extraFlat: PrefarmCostEntry[] = [];
          for (const sub of Object.values(d.traces?.subSkills ?? {})) {
            for (const [matId, count] of Object.entries(sub.costItems ?? {})) {
              if (count > 0) {
                extraFlat.push({ materialId: matId, count });
                usedMatIds.add(matId);
              }
            }
            for (const pt of sub.pointList ?? []) {
              for (const [matId, count] of Object.entries(pt.costItems ?? {})) {
                if (count > 0) {
                  extraFlat.push({ materialId: matId, count });
                  usedMatIds.add(matId);
                }
              }
            }
          }
          const extraCosts = sumCostEntries(extraFlat);
          allFlatCosts.push(...extraCosts);

          // 4. Material dictionary
          const materials: Record<string, PrefarmMaterialMeta> = {};
          for (const matId of usedMatIds) {
            const meta = itemIndex[matId];
            const name =
              meta?.name ?? (matId === '2' ? 'Credit' : `Item #${matId}`);
            const category = classifyHsrItem(
              matId,
              name,
              meta?.tags,
              meta?.rank
            );
            materials[matId] = {
              id: matId,
              name,
              category,
              rarity: meta?.rank,
              iconUrl: meta?.icon
                ? `${SR_ITEM_ICON_BASE}/${meta.icon}.png`
                : `${SR_ITEM_ICON_BASE}/${matId}.png`,
            };
          }

          const defaultMaxTotals = sumCostEntries(allFlatCosts);
          const hasCompleteMaterials =
            Object.keys(ascensionCosts).length >= 6 && skillTracks.length >= 4;
          const releaseAt =
            typeof (d.release ?? listItem.release) === 'number' &&
            (d.release ?? listItem.release)! > 0
              ? (d.release ?? listItem.release)! * 1000
              : null;
          const iconKey = d.icon ?? listItem.icon ?? charId;

          const contentHash = computeContentHash({
            ascensionCosts,
            skillTracks,
            extraCosts,
          });

          return {
            id: charId,
            gameId: 'hsr',
            name: displayName,
            rarity: d.rank ?? listItem.rank ?? 5,
            element: elementName,
            role: pathLabel || undefined,
            iconUrl: `${SR_AVATAR_ICON_BASE}/${iconKey}.png`,
            domainDays: [],
            isBeta: Boolean(d.beta ?? listItem.beta),
            releaseAt,
            hasCompleteMaterials,
            sourceUrl: `${SR_WEB_BASE}/${charId}`,
            contentHash,
            updatedAt: nowMs,
            ascensionCosts,
            skillTracks,
            extraCosts,
            materials,
            defaultMaxTotals,
          };
        } catch (err) {
          console.warn(
            `   ⚠️ [HSR Pre-Farm] Gagal ambil detail ${charId}: ${err instanceof Error ? err.message : String(err)}`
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
      throw new Error('Tidak ada karakter HSR yang berhasil di-parse.');
    }

    return {
      gameId: 'hsr',
      sourceLabel,
      ok: true,
      summaries,
      updatedDetails,
      errorMessage: null,
    };
  } catch (err) {
    return {
      gameId: 'hsr',
      sourceLabel,
      ok: false,
      summaries: [],
      updatedDetails: [],
      errorMessage: err instanceof Error ? err.message : String(err),
    };
  }
}
