import { EventCategory, GameId, XPostTag } from '@/types/event';

export interface GameConfig {
  id: GameId;
  name: string;
  shortName: string;
  xHandle: string;
  xProfileUrl: string;
  /** URL base untuk klaim kode redeem (jika berakhir dengan = maka kode di-append otomatis) */
  redeemUrlBase: string;
  currencyName: string;
  pullCost: number;
  dailyIncome: number;
  monthlyPassName: string;
  monthlyPassDailyIncome: number;
  endgameMonthlyIncome: number;
  accentHex: string;
  barBgClass: string;
  barHoverClass: string;
  barBorderClass: string;
  badgeClass: string;
  dotClass: string;
  pillActiveClass: string;
  ringClass: string;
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
    xHandle: 'Genshin_7',
    xProfileUrl: 'https://x.com/Genshin_7',
    redeemUrlBase: 'https://genshin.hoyoverse.com/en/gift?code=',
    currencyName: 'Primogem',
    pullCost: 160,
    dailyIncome: 60,
    monthlyPassName: 'Welkin Moon',
    monthlyPassDailyIncome: 90,
    endgameMonthlyIncome: 1600,
    accentHex: '#38bdf8',
    barBgClass: 'bg-sky-500/85 text-slate-950',
    barHoverClass: 'hover:bg-sky-400',
    barBorderClass: 'border-sky-300/40',
    badgeClass: 'bg-sky-500/15 text-sky-300 border-sky-500/30',
    dotClass: 'bg-sky-400',
    pillActiveClass: 'bg-sky-500/20 text-sky-200 border-sky-400/50',
    ringClass: 'focus:ring-sky-500/40',
  },
  hsr: {
    id: 'hsr',
    name: 'Honkai: Star Rail',
    shortName: 'HSR',
    xHandle: 'houkaistarrail',
    xProfileUrl: 'https://x.com/houkaistarrail',
    redeemUrlBase: 'https://hsr.hoyoverse.com/gift?code=',
    currencyName: 'Stellar Jade',
    pullCost: 160,
    dailyIncome: 60,
    monthlyPassName: 'Express Supply Pass',
    monthlyPassDailyIncome: 90,
    endgameMonthlyIncome: 2400,
    accentHex: '#a855f7',
    barBgClass: 'bg-purple-500/85 text-white',
    barHoverClass: 'hover:bg-purple-400',
    barBorderClass: 'border-purple-300/40',
    badgeClass: 'bg-purple-500/15 text-purple-300 border-purple-500/30',
    dotClass: 'bg-purple-400',
    pillActiveClass: 'bg-purple-500/20 text-purple-200 border-purple-400/50',
    ringClass: 'focus:ring-purple-500/40',
  },
  endfield: {
    id: 'endfield',
    name: 'Arknights: Endfield',
    shortName: 'Endfield',
    xHandle: 'AKEndfieldID',
    xProfileUrl: 'https://x.com/AKEndfieldID',
    redeemUrlBase: 'https://endfield.gryphline.com/',
    currencyName: 'Oroberyl',
    pullCost: 500,
    dailyIncome: 200,
    monthlyPassName: 'Monthly Card',
    monthlyPassDailyIncome: 200,
    endgameMonthlyIncome: 3000,
    accentHex: '#f59e0b',
    barBgClass: 'bg-amber-400/90 text-slate-950',
    barHoverClass: 'hover:bg-amber-300',
    barBorderClass: 'border-amber-200/50',
    badgeClass: 'bg-amber-500/15 text-amber-300 border-amber-500/30',
    dotClass: 'bg-amber-400',
    pillActiveClass: 'bg-amber-500/20 text-amber-200 border-amber-400/50',
    ringClass: 'focus:ring-amber-500/40',
  },
  silver_palace: {
    id: 'silver_palace',
    name: 'Silver Palace',
    shortName: 'Silver Palace',
    xHandle: 'SilverPalaceIDN',
    xProfileUrl: 'https://x.com/SilverPalaceIDN',
    redeemUrlBase: 'https://silverpalacetracker.com/en/calendar',
    currencyName: 'Silver Gem',
    pullCost: 160,
    dailyIncome: 60,
    monthlyPassName: 'Monthly Pass',
    monthlyPassDailyIncome: 90,
    endgameMonthlyIncome: 1600,
    accentHex: '#f43f5e',
    barBgClass: 'bg-gradient-to-r from-rose-500/90 to-slate-300/85 text-slate-950',
    barHoverClass: 'hover:from-rose-400 hover:to-slate-200',
    barBorderClass: 'border-slate-200/45',
    badgeClass: 'bg-rose-500/15 text-rose-200 border-slate-300/30',
    dotClass: 'bg-rose-400 ring-2 ring-slate-300/60',
    pillActiveClass: 'bg-rose-500/20 text-rose-100 border-rose-400/50',
    ringClass: 'focus:ring-rose-500/40',
  },
};

export function buildRedeemUrl(gameId: GameId, code: string): string {
  const base = GAMES[gameId].redeemUrlBase;
  if (base.endsWith('=')) {
    return `${base}${encodeURIComponent(code.trim())}`;
  }
  return base;
}

export const CATEGORY_LABELS: Record<EventCategory, string> = {
  event: 'Event',
  banner: 'Banner / Gacha',
  endgame: 'Endgame Reset',
  maintenance: 'Maintenance',
  other: 'Lainnya',
};

export const X_POST_TAG_LABELS: Record<XPostTag, string> = {
  redeem_code: 'Redeem Code',
  livestream: 'Livestream',
  announcement: 'Pengumuman',
  guide: 'Guide / Info',
  other: 'Lainnya',
};

