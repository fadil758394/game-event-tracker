import { EventCategory, GameId } from '../types/event';

export interface GameConfig {
  id: GameId;
  name: string;
  shortName: string;
  accentHex: string;
  accentBg: string;
  accentBorder: string;
  redeemUrlBase: string;
}

export const GAME_ORDER: GameId[] = [
  'genshin',
  'hsr',
  'endfield',
  'silver_palace',
];

export const GAMES: Record<GameId, GameConfig> = {
  genshin: {
    id: 'genshin',
    name: 'Genshin Impact',
    shortName: 'Genshin',
    accentHex: '#38bdf8',
    accentBg: 'rgba(56, 189, 248, 0.14)',
    accentBorder: 'rgba(56, 189, 248, 0.35)',
    redeemUrlBase: 'https://genshin.hoyoverse.com/en/gift?code=',
  },
  hsr: {
    id: 'hsr',
    name: 'Honkai: Star Rail',
    shortName: 'HSR',
    accentHex: '#a855f7',
    accentBg: 'rgba(168, 85, 247, 0.14)',
    accentBorder: 'rgba(168, 85, 247, 0.35)',
    redeemUrlBase: 'https://hsr.hoyoverse.com/gift?code=',
  },
  endfield: {
    id: 'endfield',
    name: 'Arknights: Endfield',
    shortName: 'Endfield',
    accentHex: '#fbbf24',
    accentBg: 'rgba(251, 191, 36, 0.14)',
    accentBorder: 'rgba(251, 191, 36, 0.35)',
    redeemUrlBase: 'https://endfield.gryphline.com/',
  },
  silver_palace: {
    id: 'silver_palace',
    name: 'Silver Palace',
    shortName: 'Silver Palace',
    accentHex: '#f43f5e',
    accentBg: 'rgba(244, 63, 94, 0.14)',
    accentBorder: 'rgba(203, 213, 225, 0.35)',
    redeemUrlBase: 'https://silverpalacetracker.com/en/calendar',
  },
};

export const CATEGORY_LABELS: Record<EventCategory, string> = {
  event: 'Event',
  banner: 'Banner',
  endgame: 'Endgame',
  maintenance: 'Maintenance',
  other: 'Lainnya',
};
