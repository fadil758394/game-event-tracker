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
  lastScrapedAt?: number | null;
  createdAt: number;
  updatedAt: number;
}

export interface EventFormValues {
  gameId: GameId;
  title: string;
  category: EventCategory;
  startTime: number;
  endTime: number;
  description?: string;
  personalNote?: string;
  sourceUrl?: string;
  imageUrl?: string;
}

export interface ScraperStatus {
  gameId: GameId;
  status: 'success' | 'error';
  lastRunAt: number;
  lastSuccessAt: number | null;
  eventsSynced: number;
  errorMessage: string | null;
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

export type XPostTag =
  | 'redeem_code'
  | 'livestream'
  | 'announcement'
  | 'guide'
  | 'other';

export interface PinnedXPost {
  id: string;
  gameId: GameId;
  tweetId: string;
  url: string;
  authorHandle: string;
  tag: XPostTag;
  note: string;
  /** UTC epoch milliseconds */
  createdAt: number;
  /** UTC epoch milliseconds */
  updatedAt: number;
}

export interface PinnedXPostFormValues {
  gameId: GameId;
  tweetId: string;
  url: string;
  authorHandle: string;
  tag: XPostTag;
  note: string;
}

export type OfficialNewsCategory = 'notice' | 'event' | 'news';

export interface OfficialNewsItem {
  id: string;
  gameId: GameId;
  title: string;
  summary: string;
  url: string;
  imageUrl?: string;
  category: OfficialNewsCategory;
  sourceLabel: string;
  /** UTC epoch milliseconds */
  publishedAt: number;
}


