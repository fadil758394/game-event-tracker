export type GameId = 'genshin' | 'hsr' | 'endfield' | 'silver_palace';

export type EventCategory =
  | 'event'
  | 'banner'
  | 'endgame'
  | 'maintenance'
  | 'other';

export type EventSource = 'scraper' | 'manual';

export interface EventSubtask {
  id: string;
  label: string;
  done: boolean;
}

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
  subtasks?: EventSubtask[];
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

export interface StaminaStatus {
  label: string;
  current: number;
  max: number;
  /** UTC epoch milliseconds when stamina reaches max, or null if already full */
  fullAtMs: number | null;
  /** Seconds needed to regenerate 1 stamina point (e.g. 480 for Resin, 360 for Trailblaze Power / Sanity) */
  regenIntervalSec: number;
  reserve?: {
    label: string;
    current: number;
    max: number;
  };
}

export interface DailyProgressStatus {
  label: string;
  current: number;
  max: number;
  completed: boolean;
  extraRewardClaimed?: boolean;
}

export interface WeeklyProgressDetail {
  label: string;
  current: number;
  max: number;
}

export interface WeeklyProgressStatus {
  completed: boolean;
  summary: string;
  details: WeeklyProgressDetail[];
}

export type GameSyncStatus = 'ok' | 'unconfigured' | 'unsupported' | 'error';

export interface GameDailyAccountStatus {
  gameId: GameId;
  status: GameSyncStatus;
  errorMessage?: string;
  playerName?: string;
  uid?: string;
  serverName?: string;
  stamina?: StaminaStatus;
  dailyProgress?: DailyProgressStatus;
  weeklyProgress?: WeeklyProgressStatus;
  /** UTC epoch milliseconds */
  fetchedAt: number;
}

export interface DailySyncResponse {
  /** UTC epoch milliseconds */
  syncedAt: number;
  cached: boolean;
  /** UTC epoch milliseconds */
  nextAllowedSyncAt: number;
  games: Record<GameId, GameDailyAccountStatus>;
}

export interface GameProfileStat {
  label: string;
  value: string;
}

export interface GameProfileCharacter {
  id: string;
  name: string;
  level: number;
  rarity: number;
  element?: string;
  rank?: number;
  rankPrefix?: 'C' | 'E' | 'P';
  iconUrl?: string;
}

export interface GameProfileData {
  gameId: GameId;
  status: GameSyncStatus;
  errorMessage?: string;
  detailWarning?: string;
  nickname?: string;
  uid?: string;
  serverName?: string;
  level?: number;
  levelLabel?: string;
  worldLevel?: number;
  avatarUrl?: string;
  bannerUrl?: string;
  stats: GameProfileStat[];
  characters: GameProfileCharacter[];
  totalCharacters?: number;
  fetchedAt: number;
}

export interface GameProfilesResponse {
  /** UTC epoch milliseconds */
  syncedAt: number;
  cached: boolean;
  /** UTC epoch milliseconds */
  nextAllowedSyncAt: number;
  profiles: Record<GameId, GameProfileData>;
}

export interface ManualGameProfile {
  nickname: string;
  uid: string;
  serverName: string;
  level: string;
  note?: string;
}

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

export interface RedeemCodeFormValues {
  gameId: GameId;
  code: string;
  rewards: string;
  expiresAt: number | null;
  sourceUrl?: string;
}

export interface GachaPlan {
  id: string;
  gameId: GameId;
  targetName: string;
  /** UTC epoch milliseconds (target banner end/release) */
  targetDate: number;
  currentCurrency: number;
  currentPulls: number;
  pityCount: number;
  guaranteed: boolean;
  targetPulls: number;
  monthlyPass: boolean;
  notes?: string;
  createdAt: number;
  updatedAt: number;
}

export interface GachaPlanFormValues {
  gameId: GameId;
  targetName: string;
  targetDate: number;
  currentCurrency: number;
  currentPulls: number;
  pityCount: number;
  guaranteed: boolean;
  targetPulls: number;
  monthlyPass: boolean;
  notes?: string;
}

export interface EndgameProgress {
  id: string;
  gameId: GameId;
  modeKey: string;
  cycleKey: string;
  stars: number;
  maxStars: number;
  cleared: boolean;
  updatedAt: number;
}

export interface EndgameSyncItem {
  modeKey: string;
  gameId: GameId;
  stars: number;
  maxStars: number;
  detail?: string;
  status: 'ok' | 'unconfigured' | 'error';
  errorMessage?: string;
}

export interface EndgameSyncResponse {
  /** UTC epoch milliseconds */
  syncedAt: number;
  cached: boolean;
  /** UTC epoch milliseconds */
  nextAllowedSyncAt: number;
  items: Record<string, EndgameSyncItem>;
}

export type DashboardTab =
  | 'all'
  | 'overview'
  | 'timeline'
  | 'planner'
  | 'meta'
  | 'updates'
  | 'feed';

export type MetaTier =
  | 'T0'
  | 'T0.5'
  | 'T1'
  | 'T1.5'
  | 'T2'
  | 'T3'
  | 'T4'
  | 'T5'
  | 'Unranked';

export interface MetaCharacterBuild {
  weapons: string[];
  sets: string[];
  mainStats: string[];
  substats: string[];
  skillPriority: string;
  notes: string;
}

export interface MetaCharacterRolePlacement {
  role: string;
  tier: MetaTier;
  tierNote?: string;
}

export interface MetaCharacterEntry {
  id: string;
  name: string;
  rarity: number;
  element: string;
  role: string;
  weaponType?: string;
  tier: MetaTier;
  tierNote?: string;
  /** Role tambahan jika karakter tampil di lebih dari 1 kolom Tier List (misal DPS & Sub-DPS) */
  secondaryRoles?: MetaCharacterRolePlacement[];
  prydwenSlug?: string;
  imageUrl?: string;
  build: MetaCharacterBuild;
}

export interface MetaTeamMember {
  name: string;
  role: string;
}

export interface MetaTeamEntry {
  id: string;
  name: string;
  tier: MetaTier;
  archetype: string;
  members: MetaTeamMember[];
  substitutes?: string;
  notes?: string;
}

export interface GameMetaGuide {
  gameId: GameId;
  sourceLabel: string;
  sourceVersion: string;
  characters: MetaCharacterEntry[];
  teams: MetaTeamEntry[];
  /** UTC epoch milliseconds */
  updatedAt: number;
}

export type PrefarmMaterialCategory =
  | 'boss'
  | 'specialty'
  | 'talent'
  | 'weekly'
  | 'common'
  | 'gem'
  | 'exp'
  | 'currency'
  | 'other';

export interface PrefarmMaterialMeta {
  id: string;
  name: string;
  category: PrefarmMaterialCategory;
  rarity?: number;
  iconUrl?: string;
  sourceLabel?: string;
  domainDays?: number[];
}

export interface PrefarmCostEntry {
  materialId: string;
  count: number;
}

export interface PrefarmSkillTrack {
  id: string;
  label: string;
  maxLevel: number;
  /** Keyed by target level (e.g. "2".."10") -> costs to upgrade to that level */
  levels: Record<string, PrefarmCostEntry[]>;
}

export interface PrefarmCharacterSummary {
  id: string;
  gameId: GameId;
  name: string;
  rarity: number;
  element?: string;
  role?: string;
  iconUrl?: string;
  domainDays: number[];
  domainLabel?: string;
  isBeta?: boolean;
  releaseAt?: number | null;
  hasCompleteMaterials: boolean;
  sourceUrl?: string;
  contentHash?: string;
  updatedAt?: number;
}

export interface PrefarmCharacterDetail extends PrefarmCharacterSummary {
  /** Keyed by promotion/ascension stage ("1".."6") */
  ascensionCosts: Record<string, PrefarmCostEntry[]>;
  /** Skill / talent / trace tracks (Genshin: Normal/Skill/Burst; HSR: Basic/Skill/Ult/Talent/Memosprite) */
  skillTracks: PrefarmSkillTrack[];
  /** Extra fixed costs (e.g., HSR bonus/stat trace nodes or flat totals for Endfield/Silver Palace) */
  extraCosts: PrefarmCostEntry[];
  /** Material metadata dictionary keyed by materialId */
  materials: Record<string, PrefarmMaterialMeta>;
  /** Precomputed full-max totals for quick display or games without granular stage tables */
  defaultMaxTotals: PrefarmCostEntry[];
}

export interface PrefarmGameCatalog {
  gameId: GameId;
  sourceLabel: string;
  status: 'success' | 'error';
  lastRunAt: number;
  lastSuccessAt: number | null;
  totalCharacters: number;
  updatedCount: number;
  errorMessage: string | null;
  characters: PrefarmCharacterSummary[];
}

export interface PrefarmItem {
  id: string;
  label: string;
  current: number;
  target: number;
  iconUrl?: string;
  rarity?: number;
  category?: PrefarmMaterialCategory;
  sourceLabel?: string;
}

export interface PrefarmPlan {
  id: string;
  gameId: GameId;
  characterName: string;
  characterId?: string;
  characterIconUrl?: string;
  targetSummary?: string;
  /** Hari domain buka (1=Senin .. 6=Sabtu). Kosong = buka setiap hari. Minggu selalu buka semua. */
  domainDays: number[];
  items: PrefarmItem[];
  notes?: string;
  createdAt: number;
  updatedAt: number;
}

export interface PrefarmPlanFormValues {
  gameId: GameId;
  characterName: string;
  characterId?: string;
  characterIconUrl?: string;
  targetSummary?: string;
  domainDays: number[];
  items: PrefarmItem[];
  notes?: string;
}

export type PullBannerType = 'character' | 'weapon' | 'standard';
export type PullResultType = 'won' | 'lost' | 'guaranteed' | 'standard';

export interface PullHistoryEntry {
  id: string;
  gameId: GameId;
  bannerType: PullBannerType;
  itemName: string;
  pity: number;
  result: PullResultType;
  /** UTC epoch milliseconds */
  pulledAt: number;
  notes?: string;
  createdAt: number;
  updatedAt: number;
}

export interface PullHistoryFormValues {
  gameId: GameId;
  bannerType: PullBannerType;
  itemName: string;
  pity: number;
  result: PullResultType;
  pulledAt: number;
  notes?: string;
}

export type PatchNoteSource = 'scraper' | 'manual';

export interface PatchNoteSection {
  heading: string;
  body?: string;
  bullets: string[];
}

export interface PatchNote {
  id: string;
  gameId: GameId;
  versionLabel: string;
  title: string;
  summary: string;
  highlights: string[];
  sections: PatchNoteSection[];
  releaseDateText?: string;
  /** UTC epoch milliseconds */
  publishedAt: number;
  sourceUrl: string;
  imageUrl?: string;
  source: PatchNoteSource;
  userEdited?: boolean;
  personalNote?: string;
  /** UTC epoch milliseconds */
  createdAt: number;
  /** UTC epoch milliseconds */
  updatedAt: number;
}

export interface PatchNoteFormValues {
  gameId: GameId;
  versionLabel: string;
  title: string;
  summary: string;
  highlights: string[];
  sections: PatchNoteSection[];
  releaseDateText?: string;
  publishedAt: number;
  sourceUrl: string;
  imageUrl?: string;
  personalNote?: string;
}



