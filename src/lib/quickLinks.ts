import { GameId } from '@/types/event';

export interface QuickLinkItem {
  id: string;
  gameId: GameId | 'all';
  label: string;
  url: string;
  category: 'checkin' | 'map' | 'redeem' | 'wiki' | 'guide' | 'custom';
  isCustom?: boolean;
}

export const QUICK_LINKS_STORAGE_KEY = 'game-event-tracker-custom-quick-links-v1';

export const DEFAULT_QUICK_LINKS: QuickLinkItem[] = [
  // Genshin Impact
  {
    id: 'builtin_genshin_checkin',
    gameId: 'genshin',
    label: 'HoYoLAB Check-In',
    url: 'https://act.hoyolab.com/ys/event/signin-sea-v3/index.html?act_id=e202102251931481',
    category: 'checkin',
  },
  {
    id: 'builtin_genshin_map',
    gameId: 'genshin',
    label: 'Interactive Map',
    url: 'https://act.hoyolab.com/ys/app/interactive-map/index.html',
    category: 'map',
  },
  {
    id: 'builtin_genshin_redeem',
    gameId: 'genshin',
    label: 'Redeem Portal',
    url: 'https://genshin.hoyoverse.com/en/gift',
    category: 'redeem',
  },
  {
    id: 'builtin_genshin_wiki',
    gameId: 'genshin',
    label: 'Genshin Wiki',
    url: 'https://genshin-impact.fandom.com/wiki/Genshin_Impact_Wiki',
    category: 'wiki',
  },
  {
    id: 'builtin_genshin_prydwen',
    gameId: 'genshin',
    label: 'Prydwen Build/Tier',
    url: 'https://www.prydwen.gg/genshin-impact/',
    category: 'guide',
  },

  // Honkai: Star Rail
  {
    id: 'builtin_hsr_checkin',
    gameId: 'hsr',
    label: 'HoYoLAB Check-In',
    url: 'https://act.hoyolab.com/bbs/event/signin/hkrpg/index.html?act_id=e202303301540311',
    category: 'checkin',
  },
  {
    id: 'builtin_hsr_prydwen',
    gameId: 'hsr',
    label: 'Prydwen Build/Tier',
    url: 'https://www.prydwen.gg/star-rail/',
    category: 'guide',
  },
  {
    id: 'builtin_hsr_redeem',
    gameId: 'hsr',
    label: 'Redeem Portal',
    url: 'https://hsr.hoyoverse.com/gift',
    category: 'redeem',
  },
  {
    id: 'builtin_hsr_wiki',
    gameId: 'hsr',
    label: 'HSR Wiki',
    url: 'https://honkai-star-rail.fandom.com/wiki/Honkai:_Star_Rail_Wiki',
    category: 'wiki',
  },

  // Arknights: Endfield
  {
    id: 'builtin_endfield_skport',
    gameId: 'endfield',
    label: 'SKPORT Portal',
    url: 'https://game.skport.com/endfield/sign-in',
    category: 'checkin',
  },
  {
    id: 'builtin_endfield_arkpedia',
    gameId: 'endfield',
    label: 'Arkpedia Calendar',
    url: 'https://www.arkpedia.net/endfield/calendar',
    category: 'wiki',
  },
  {
    id: 'builtin_endfield_prydwen',
    gameId: 'endfield',
    label: 'Prydwen Build/Tier',
    url: 'https://www.prydwen.gg/arknights-endfield/',
    category: 'guide',
  },
  {
    id: 'builtin_endfield_official',
    gameId: 'endfield',
    label: 'Endfield Official',
    url: 'https://endfield.gryphline.com/',
    category: 'guide',
  },

  // Silver Palace
  {
    id: 'builtin_silver_tracker',
    gameId: 'silver_palace',
    label: 'Silver Palace Tracker',
    url: 'https://silverpalacetracker.com/en/calendar',
    category: 'wiki',
  },
  {
    id: 'builtin_silver_prydwen',
    gameId: 'silver_palace',
    label: 'Prydwen Build/Tier',
    url: 'https://www.prydwen.gg/silver-palace/',
    category: 'guide',
  },
  {
    id: 'builtin_silver_x',
    gameId: 'silver_palace',
    label: 'Official X (ID)',
    url: 'https://x.com/SilverPalaceIDN',
    category: 'guide',
  },
];

export function sanitizeCustomQuickLinks(raw: unknown): QuickLinkItem[] {
  if (!Array.isArray(raw)) return [];
  const validGames = new Set<string>([
    'all',
    'genshin',
    'hsr',
    'endfield',
    'silver_palace',
  ]);
  const out: QuickLinkItem[] = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const obj = item as Partial<QuickLinkItem>;
    const label = typeof obj.label === 'string' ? obj.label.trim().slice(0, 60) : '';
    const url = typeof obj.url === 'string' ? obj.url.trim().slice(0, 500) : '';
    const gameId =
      typeof obj.gameId === 'string' && validGames.has(obj.gameId)
        ? (obj.gameId as GameId | 'all')
        : 'all';
    if (!label || !/^https?:\/\//i.test(url)) continue;
    out.push({
      id:
        typeof obj.id === 'string' && obj.id.trim()
          ? obj.id.trim().slice(0, 80)
          : `custom_${out.length}_${Date.now()}`,
      gameId,
      label,
      url,
      category: 'custom',
      isCustom: true,
    });
    if (out.length >= 30) break;
  }
  return out;
}

export const QUICK_LINK_OVERRIDES_STORAGE_KEY =
  'game-event-tracker-quick-link-overrides-v1';

export interface BuiltinQuickLinkEdit {
  gameId: GameId | 'all';
  label: string;
  url: string;
}

export interface QuickLinkBuiltinOverrides {
  edited: Record<string, BuiltinQuickLinkEdit>;
  hiddenIds: string[];
}

export const EMPTY_QUICK_LINK_OVERRIDES: QuickLinkBuiltinOverrides = {
  edited: {},
  hiddenIds: [],
};

const BUILTIN_IDS = new Set(DEFAULT_QUICK_LINKS.map((item) => item.id));
const VALID_LINK_GAMES = new Set<string>([
  'all',
  'genshin',
  'hsr',
  'endfield',
  'silver_palace',
]);

export function sanitizeQuickLinkOverrides(
  raw: unknown
): QuickLinkBuiltinOverrides {
  if (!raw || typeof raw !== 'object') {
    return { edited: {}, hiddenIds: [] };
  }
  const obj = raw as {
    edited?: Record<string, unknown>;
    hiddenIds?: unknown;
  };

  const edited: Record<string, BuiltinQuickLinkEdit> = {};
  if (obj.edited && typeof obj.edited === 'object') {
    for (const [id, entry] of Object.entries(obj.edited)) {
      if (!BUILTIN_IDS.has(id) || !entry || typeof entry !== 'object') continue;
      const e = entry as Partial<BuiltinQuickLinkEdit>;
      const label =
        typeof e.label === 'string' ? e.label.trim().slice(0, 60) : '';
      const url = typeof e.url === 'string' ? e.url.trim().slice(0, 500) : '';
      const gameId =
        typeof e.gameId === 'string' && VALID_LINK_GAMES.has(e.gameId)
          ? (e.gameId as GameId | 'all')
          : 'all';
      if (!label || !/^https?:\/\//i.test(url)) continue;
      edited[id] = { gameId, label, url };
    }
  }

  const hiddenIds: string[] = [];
  if (Array.isArray(obj.hiddenIds)) {
    for (const id of obj.hiddenIds) {
      if (typeof id === 'string' && BUILTIN_IDS.has(id) && !hiddenIds.includes(id)) {
        hiddenIds.push(id);
      }
    }
  }

  return { edited, hiddenIds };
}

export function resolveQuickLinks(
  customLinks: QuickLinkItem[],
  overrides?: QuickLinkBuiltinOverrides
): QuickLinkItem[] {
  const hiddenSet = new Set(overrides?.hiddenIds ?? []);
  const editedMap = overrides?.edited ?? {};

  const builtins = DEFAULT_QUICK_LINKS.filter(
    (item) => !hiddenSet.has(item.id)
  ).map((item) => {
    const patch = editedMap[item.id];
    if (!patch) return item;
    return {
      ...item,
      gameId: patch.gameId,
      label: patch.label,
      url: patch.url,
    };
  });

  return [...builtins, ...customLinks];
}

