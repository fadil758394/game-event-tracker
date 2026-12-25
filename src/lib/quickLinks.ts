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
