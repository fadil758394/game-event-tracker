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
