export type GameId = 'genshin' | 'hsr' | 'endfield' | 'silver_palace';

export type EventCategory =
  | 'event'
  | 'banner'
  | 'endgame'
  | 'maintenance'
  | 'other';

export type EventSource = 'scraper' | 'manual';

export interface GameEvent {
  id: string;
  gameId: GameId;
  title: string;
  category: EventCategory;
  /** UTC epoch milliseconds */
  startTime: number;
  /** UTC epoch milliseconds */
  endTime: number;
  description?: string;
  personalNote?: string;
  sourceUrl?: string;
  imageUrl?: string;
  source: EventSource;
  completed: boolean;
  completedAt?: number | null;
  isHidden?: boolean;
  createdAt: number;
  updatedAt: number;
}

export type ResetCadence = 'daily' | 'weekly';

export interface ResetTaskDefinition {
  id: string;
  gameId: GameId;
  cadence: ResetCadence;
  label: string;
  hint: string;
}

export type ChecklistTimestamps = Record<string, number>;

export interface RedeemCode {
  id: string;
  gameId: GameId;
  code: string;
  rewards: string;
  /** UTC epoch milliseconds, or null if no known expiry */
  expiresAt: number | null;
  claimed: boolean;
  claimedAt: number | null;
  sourceUrl?: string;
  createdAt: number;
  updatedAt: number;
}

export interface GachaPlan {
  id: string;
  gameId: GameId;
  targetName: string;
  targetDate: number;
  currentCurrency: number;
  currentPulls: number;
  pityCount: number;
  guaranteed: boolean;
  monthlyPass: boolean;
  targetPulls: number;
  createdAt: number;
  updatedAt: number;
}

export type PullResult = 'won_5050' | 'lost_5050' | 'guaranteed';

export interface PullRecord {
  id: string;
  gameId: GameId;
  itemName: string;
  pity: number;
  result: PullResult;
  pulledAt: number;
}

export interface OfficialNewsItem {
  id: string;
  gameId: GameId;
  title: string;
  summary: string;
  url: string;
  imageUrl?: string;
  category: 'notice' | 'event' | 'news';
  sourceLabel: string;
  publishedAt: number;
}

export interface YoutubeVideoItem {
  id: string;
  gameId: GameId;
  title: string;
  url: string;
  thumbnailUrl?: string;
  channelTitle?: string;
  publishedAt?: string;
  duration?: string;
  viewCount?: number;
}

export interface XPostItem {
  id: string;
  gameId: GameId;
  text: string;
  url: string;
  authorHandle?: string;
  publishedAt?: string;
  mediaUrl?: string;
  likeCount?: number;
  retweetCount?: number;
}
