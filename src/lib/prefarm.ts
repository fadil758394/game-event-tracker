import { WIB_OFFSET_MS } from '@/lib/time';
import {
  GameId,
  PrefarmCharacterDetail,
  PrefarmCostEntry,
  PrefarmItem,
  PrefarmMaterialCategory,
} from '@/types/event';

/**
 * Mengembalikan hari dalam minggu menurut zona WIB (0 = Minggu, 1 = Senin, ..., 6 = Sabtu).
 * Catatan: Reset domain mengikuti 03:00 WIB (04:00 server Asia), jadi jam 00:00–02:59 WIB
 * masih terhitung jadwal domain hari sebelumnya.
 */
export function getWibDomainWeekday(nowMs: number): number {
  const RESET_SHIFT_MS = 3 * 60 * 60 * 1000;
  const d = new Date(nowMs + WIB_OFFSET_MS - RESET_SHIFT_MS);
  return d.getUTCDay();
}

export const DOMAIN_SCHEDULE_PRESETS: Array<{
  id: string;
  label: string;
  days: number[];
}> = [
  { id: 'every_day', label: 'Setiap Hari', days: [] },
  { id: 'mon_thu', label: 'Senin / Kamis (+ Minggu)', days: [1, 4] },
  { id: 'tue_fri', label: 'Selasa / Jumat (+ Minggu)', days: [2, 5] },
  { id: 'wed_sat', label: 'Rabu / Sabtu (+ Minggu)', days: [3, 6] },
];

const WEEKDAY_SHORT: Record<number, string> = {
  0: 'Min',
  1: 'Sen',
  2: 'Sel',
  3: 'Rab',
  4: 'Kam',
  5: 'Jum',
  6: 'Sab',
};

export function formatDomainDaysLabel(domainDays: number[]): string {
  if (!domainDays || domainDays.length === 0) return 'Buka setiap hari';
  const sorted = [...domainDays].sort((a, b) => a - b);
  return `${sorted.map((d) => WEEKDAY_SHORT[d] ?? '').filter(Boolean).join(' / ')} & Min`;
}

/**
 * Mengecek apakah domain/talent material untuk karakter ini buka hari ini (WIB).
 * Jika `domainDays` kosong -> selalu buka. Hari Minggu (0) selalu buka semua domain.
 */
export function isDomainOpenToday(domainDays: number[], nowMs: number): boolean {
  if (!domainDays || domainDays.length === 0) return true;
  const weekday = getWibDomainWeekday(nowMs);
  if (weekday === 0) return true;
  return domainDays.includes(weekday);
}

export type PrefarmBuildPresetId = 'full' | 'recommended' | 'ascension' | 'custom';

export interface PrefarmBuildOptions {
  preset: PrefarmBuildPresetId;
  /** Ascension stage target (0..6). Default 6 (Lv 80/90 atau Max). */
  maxAscension?: number;
  /** Target level per skill track (keyed by track.id, e.g. normal/skill/burst). */
  skillLevels?: Record<string, number>;
  /** Sertakan bonus/stat trace nodes (HSR) atau extraCosts. Default true kecuali preset 'ascension'. */
  includeExtra?: boolean;
  /** Sertakan EXP books standar (Hero's Wit / Traveler's Guide). Default true. */
  includeExp?: boolean;
}

export const PREFARM_CATEGORY_META: Record<
  PrefarmMaterialCategory,
  { label: string; order: number }
> = {
  boss: { label: 'Boss Drops', order: 1 },
  specialty: { label: 'Local Specialty', order: 2 },
  talent: { label: 'Talent / Trace / Skill', order: 3 },
  weekly: { label: 'Weekly Boss', order: 4 },
  gem: { label: 'Elemental Gems', order: 5 },
  common: { label: 'Enemy / Common Drops', order: 6 },
  exp: { label: 'EXP Material', order: 7 },
  currency: { label: 'Currency (Mora / Credit)', order: 8 },
  other: { label: 'Material Lainnya', order: 9 },
};

/**
 * Perkiraan buku EXP yang dibutuhkan per tahap ascension (Genshin Hero's Wit & HSR Traveler's Guide).
 * Genshin Lv 1->90 = 419 Hero's Wit; HSR Lv 1->80 = 290 Traveler's Guide.
 */
const GENSHIN_EXP_BY_ASCENSION: Record<number, number> = {
  0: 0,
  1: 12,
  2: 40,
  3: 82,
  4: 142,
  5: 247,
  6: 419,
};

const HSR_EXP_BY_ASCENSION: Record<number, number> = {
  0: 0,
  1: 8,
  2: 24,
  3: 52,
  4: 98,
  5: 168,
  6: 290,
};

function addCost(map: Map<string, number>, entry: PrefarmCostEntry) {
  if (!entry.materialId || !Number.isFinite(entry.count) || entry.count <= 0) {
    return;
  }
  map.set(entry.materialId, (map.get(entry.materialId) ?? 0) + Math.floor(entry.count));
}

export function getPresetDefaultsForCharacter(
  detail: PrefarmCharacterDetail,
  preset: Exclude<PrefarmBuildPresetId, 'custom'>
): {
  maxAscension: number;
  skillLevels: Record<string, number>;
  includeExtra: boolean;
  includeExp: boolean;
  summary: string;
} {
  const maxAsc = Object.keys(detail.ascensionCosts)
    .map((k) => Number(k))
    .filter((n) => Number.isFinite(n) && n > 0)
    .reduce((acc, n) => Math.max(acc, n), 6);

  const skillLevels: Record<string, number> = {};

  if (preset === 'ascension') {
    for (const track of detail.skillTracks) {
      skillLevels[track.id] = 1;
    }
    return {
      maxAscension: maxAsc,
      skillLevels,
      includeExtra: false,
      includeExp: true,
      summary: detail.gameId === 'hsr' ? 'Ascension Only (Lv 80)' : 'Ascension Only (Lv 90)',
    };
  }

  if (preset === 'recommended') {
    for (const track of detail.skillTracks) {
      if (detail.gameId === 'genshin') {
        skillLevels[track.id] = Math.min(track.maxLevel, 9);
      } else if (detail.gameId === 'hsr') {
        skillLevels[track.id] =
          track.maxLevel <= 6
            ? Math.min(track.maxLevel, 5)
            : Math.min(track.maxLevel, 8);
      } else {
        skillLevels[track.id] = Math.max(1, track.maxLevel - 1);
      }
    }
    const label =
      detail.gameId === 'genshin'
        ? 'Recommended (Lv 90 · 9/9/9)'
        : detail.gameId === 'hsr'
          ? 'Recommended (Lv 80 · 5/8/8/8)'
          : 'Recommended Build';
    return {
      maxAscension: maxAsc,
      skillLevels,
      includeExtra: true,
      includeExp: true,
      summary: label,
    };
  }

  // 'full'
  for (const track of detail.skillTracks) {
    skillLevels[track.id] = track.maxLevel;
  }
  const label =
    detail.gameId === 'genshin'
      ? 'Full Max (Lv 90 · 10/10/10)'
      : detail.gameId === 'hsr'
        ? 'Full Max (Lv 80 · Max Traces)'
        : 'Full Max Build';
  return {
    maxAscension: maxAsc,
    skillLevels,
    includeExtra: true,
    includeExp: true,
    summary: label,
  };
}

/**
 * Menghitung daftar PrefarmItem lengkap dari PrefarmCharacterDetail berdasarkan preset atau konfigurasi custom.
 */
export function buildPrefarmItemsFromCharacter(
  detail: PrefarmCharacterDetail,
  options: PrefarmBuildOptions = { preset: 'full' }
): { items: PrefarmItem[]; targetSummary: string } {
  const totals = new Map<string, number>();

  const hasGranularData =
    Object.keys(detail.ascensionCosts).length > 0 || detail.skillTracks.length > 0;

  let targetSummary = 'Full Max Build';

  if (!hasGranularData && detail.defaultMaxTotals.length > 0) {
    for (const entry of detail.defaultMaxTotals) {
      addCost(totals, entry);
    }
  } else {
    const base =
      options.preset === 'custom'
        ? getPresetDefaultsForCharacter(detail, 'full')
        : getPresetDefaultsForCharacter(detail, options.preset);

    const maxAscension =
      options.preset === 'custom' && typeof options.maxAscension === 'number'
        ? Math.max(0, Math.min(6, Math.floor(options.maxAscension)))
        : base.maxAscension;

    const skillLevels =
      options.preset === 'custom' && options.skillLevels
        ? options.skillLevels
        : base.skillLevels;

    const includeExtra =
      options.preset === 'custom' && typeof options.includeExtra === 'boolean'
        ? options.includeExtra
        : base.includeExtra;

    const includeExp =
      typeof options.includeExp === 'boolean' ? options.includeExp : base.includeExp;

    // 1. Ascension stages 1..maxAscension
    for (let stage = 1; stage <= maxAscension; stage += 1) {
      const costs = detail.ascensionCosts[String(stage)] ?? [];
      for (const entry of costs) {
        addCost(totals, entry);
      }
    }

    // 2. Skill / Talent / Trace tracks
    for (const track of detail.skillTracks) {
      const targetLvl = Math.max(
        1,
        Math.min(track.maxLevel, Math.floor(skillLevels[track.id] ?? 1))
      );
      for (let lvl = 2; lvl <= targetLvl; lvl += 1) {
        const costs = track.levels[String(lvl)] ?? [];
        for (const entry of costs) {
          addCost(totals, entry);
        }
      }
    }

    // 3. Extra fixed costs (e.g. HSR bonus/stat trace nodes)
    if (includeExtra) {
      for (const entry of detail.extraCosts) {
        addCost(totals, entry);
      }
    }

    // 4. EXP Books standar bila belum ada item kategori 'exp'
    if (includeExp && maxAscension > 0) {
      const hasExpAlready = Array.from(totals.keys()).some(
        (id) => detail.materials[id]?.category === 'exp'
      );
      if (!hasExpAlready) {
        if (detail.gameId === 'genshin') {
          const expCount = GENSHIN_EXP_BY_ASCENSION[maxAscension] ?? 419;
          if (expCount > 0) {
            addCost(totals, { materialId: '104003', count: expCount });
          }
        } else if (detail.gameId === 'hsr') {
          const expCount = HSR_EXP_BY_ASCENSION[maxAscension] ?? 290;
          if (expCount > 0) {
            addCost(totals, { materialId: '211', count: expCount });
          }
        }
      }
    }

    if (options.preset === 'custom') {
      const skillStr = detail.skillTracks
        .map((t) => skillLevels[t.id] ?? 1)
        .join('/');
      targetSummary = skillStr
        ? `Custom (Asc ${maxAscension} · ${skillStr})`
        : `Custom (Asc ${maxAscension})`;
    } else {
      targetSummary = base.summary;
    }
  }

  const items: PrefarmItem[] = [];
  for (const [materialId, target] of totals.entries()) {
    if (target <= 0) continue;
    const meta = detail.materials[materialId];
    const fallbackLabel =
      materialId === '104003'
        ? "Hero's Wit"
        : materialId === '211'
          ? "Traveler's Guide"
          : `Material #${materialId}`;
    const fallbackCategory: PrefarmMaterialCategory =
      materialId === '104003' || materialId === '211' ? 'exp' : 'other';
    const fallbackIcon =
      materialId === '104003'
        ? 'https://gi.yatta.moe/assets/UI/UI_ItemIcon_104003.png'
        : materialId === '211'
          ? 'https://sr.yatta.moe/hsr/assets/UI/item/211.png'
          : undefined;

    items.push({
      id: materialId.slice(0, 64),
      label: (meta?.name ?? fallbackLabel).slice(0, 100),
      current: 0,
      target: Math.min(99_999_999, Math.max(1, target)),
      iconUrl: meta?.iconUrl ?? fallbackIcon,
      rarity: meta?.rarity,
      category: meta?.category ?? fallbackCategory,
      sourceLabel: meta?.sourceLabel,
    });
  }

  // Urutkan berdasarkan kategori, lalu rarity tertinggi, lalu nama
  items.sort((a, b) => {
    const orderA = PREFARM_CATEGORY_META[a.category ?? 'other'].order;
    const orderB = PREFARM_CATEGORY_META[b.category ?? 'other'].order;
    if (orderA !== orderB) return orderA - orderB;
    const rarA = a.rarity ?? 0;
    const rarB = b.rarity ?? 0;
    if (rarA !== rarB) return rarB - rarA;
    return a.label.localeCompare(b.label);
  });

  return { items: items.slice(0, 40), targetSummary };
}

/**
 * Menggabungkan progres `current` milik user dari daftar item lama ke daftar item baru
 * (misal saat karakter beta diperbarui atau preset diubah).
 */
export function mergePrefarmProgress(
  existingItems: PrefarmItem[],
  nextItems: PrefarmItem[]
): PrefarmItem[] {
  const byId = new Map<string, number>();
  const byLabel = new Map<string, number>();
  for (const item of existingItems) {
    byId.set(item.id, item.current);
    byLabel.set(item.label.trim().toLowerCase(), item.current);
  }

  return nextItems.map((item) => {
    const prevCurrent =
      byId.get(item.id) ?? byLabel.get(item.label.trim().toLowerCase()) ?? 0;
    return {
      ...item,
      current: Math.max(0, Math.min(item.target, Math.floor(prevCurrent))),
    };
  });
}

export function groupPrefarmItemsByCategory(
  items: PrefarmItem[]
): Array<{ category: PrefarmMaterialCategory; label: string; items: PrefarmItem[] }> {
  const groups = new Map<PrefarmMaterialCategory, PrefarmItem[]>();
  for (const item of items) {
    const cat = item.category ?? 'other';
    const arr = groups.get(cat) ?? [];
    arr.push(item);
    groups.set(cat, arr);
  }

  return Array.from(groups.entries())
    .sort(
      (a, b) =>
        PREFARM_CATEGORY_META[a[0]].order - PREFARM_CATEGORY_META[b[0]].order
    )
    .map(([category, list]) => ({
      category,
      label: PREFARM_CATEGORY_META[category].label,
      items: list,
    }));
}

export function createPresetPrefarmItems(gameId: GameId): PrefarmItem[] {
  if (gameId === 'genshin') {
    return [
      { id: 'boss', label: 'World Boss Drops', current: 0, target: 46, category: 'boss' },
      { id: 'local', label: 'Local Specialty', current: 0, target: 168, category: 'specialty' },
      { id: 'talent_gold', label: 'Talent Books (Gold)', current: 0, target: 114, category: 'talent' },
      { id: 'weekly', label: 'Weekly Boss Drops', current: 0, target: 18, category: 'weekly' },
      { id: 'xp', label: "Hero's Wit", current: 0, target: 419, category: 'exp' },
    ];
  }
  if (gameId === 'hsr') {
    return [
      { id: 'stagnant', label: 'Stagnant Shadow Drops', current: 0, target: 65, category: 'boss' },
      { id: 'trace_purple', label: 'Trace Material (Purple)', current: 0, target: 139, category: 'talent' },
      { id: 'echo', label: 'Echo of War Drops', current: 0, target: 12, category: 'weekly' },
      { id: 'xp', label: "Traveler's Guide", current: 0, target: 290, category: 'exp' },
    ];
  }
  if (gameId === 'endfield') {
    return [
      { id: 'ascension', label: 'Ascension Material', current: 0, target: 40, category: 'boss' },
      { id: 'skill', label: 'Skill Upgrade Modules', current: 0, target: 80, category: 'talent' },
      { id: 'boss', label: 'Weekly Boss Material', current: 0, target: 12, category: 'weekly' },
    ];
  }
  return [
    { id: 'ascension', label: 'Ascension Material', current: 0, target: 40, category: 'boss' },
    { id: 'skill', label: 'Skill Material', current: 0, target: 60, category: 'talent' },
    { id: 'xp', label: 'EXP Material', current: 0, target: 200, category: 'exp' },
  ];
}
