'use client';

import { DailyResetPanel } from '@/components/DailyResetPanel';
import { DailyStreakBar } from '@/components/DailyStreakBar';
import { EndgameTrackerPanel } from '@/components/EndgameTrackerPanel';
import { GameProfilePanel } from '@/components/GameProfilePanel';
import { PatchCyclePanel } from '@/components/PatchCyclePanel';
import { PriorityPanel } from '@/components/PriorityPanel';
import { QuickLinksBar } from '@/components/QuickLinksBar';
import { EndgameProgressMap } from '@/hooks/useEndgameTracker';
import { ManualProfilesMap } from '@/hooks/useGameProfiles';
import { DashboardPanelId, isPanelVisible } from '@/lib/dashboardLayout';
import { PatchCycleOverride, PatchOverridesMap } from '@/lib/patches';
import { QuickLinkBuiltinOverrides, QuickLinkItem } from '@/lib/quickLinks';
import {
  ChecklistTimestamps,
  DailySyncResponse,
  EndgameSyncResponse,
  GameEvent,
  GameId,
  GameProfilesResponse,
  ManualGameProfile,
} from '@/types/event';

interface OverviewSectionProps {
  now: number;
  selectedGames: GameId[];
  hiddenPanels: DashboardPanelId[];
  events: GameEvent[];
  filteredEvents: GameEvent[];
  streakCount: number;
  completedDailyToday: boolean;
  endgameProgressMap: EndgameProgressMap;
  endgameError: string | null;
  endgameSyncData: EndgameSyncResponse | null;
  syncingEndgame: boolean;
  endgameSyncError: string | null;
  canFetchEndgameSync: boolean;
  onRefreshEndgameSync: (force?: boolean) => Promise<void>;
  onUpdateEndgameProgress: (params: {
    gameId: GameId;
    modeKey: string;
    cycleKey: string;
    stars: number;
    maxStars: number;
  }) => Promise<void>;
  customQuickLinks: QuickLinkItem[];
  quickLinkOverrides: QuickLinkBuiltinOverrides;
  onAddCustomLink: (
    link: Omit<QuickLinkItem, 'id' | 'category' | 'isCustom'>
  ) => void;
  onEditLink: (
    item: QuickLinkItem,
    updated: Omit<QuickLinkItem, 'id' | 'category' | 'isCustom'>
  ) => void;
  onDeleteLink: (item: QuickLinkItem) => void;
  onResetBuiltinLinks: () => void;
  profilePanelExpanded: boolean;
  onToggleProfileExpanded: () => void;
  profilesData: GameProfilesResponse | null;
  loadingProfiles: boolean;
  profilesError: string | null;
  canFetchProfiles: boolean;
  usingPersonalCredentials: boolean;
  onRefreshProfiles: (force?: boolean) => Promise<void>;
  onOpenConnectModal: () => void;
  manualProfiles: ManualProfilesMap;
  onSaveManualProfile: (gameId: GameId, profile: ManualGameProfile) => void;
  onClearManualProfile: (gameId: GameId) => void;
  checkedMap: ChecklistTimestamps;
  onToggleTask: (taskId: string, currentlyChecked: boolean) => void;
  syncData: DailySyncResponse | null;
  dailySyncing: boolean;
  dailySyncError: string | null;
  canFetchSync: boolean;
  onRefreshSync: (force?: boolean) => Promise<void>;
  onToggleComplete: (event: GameEvent) => void;
  onSelectEvent: (event: GameEvent) => void;
  patchOverrides: PatchOverridesMap;
  patchCloudSyncedGames: GameId[];
  isOwner: boolean;
  onSavePatchOverride: (
    gameId: GameId,
    override: PatchCycleOverride
  ) => Promise<void>;
  onResetPatchOverride: (gameId: GameId) => Promise<void>;
}

export function OverviewSection({
  now,
  selectedGames,
  hiddenPanels,
  events,
  filteredEvents,
  streakCount,
  completedDailyToday,
  endgameProgressMap,
  endgameError,
  endgameSyncData,
  syncingEndgame,
  endgameSyncError,
  canFetchEndgameSync,
  onRefreshEndgameSync,
  onUpdateEndgameProgress,
  customQuickLinks,
  quickLinkOverrides,
  onAddCustomLink,
  onEditLink,
  onDeleteLink,
  onResetBuiltinLinks,
  profilePanelExpanded,
  onToggleProfileExpanded,
  profilesData,
  loadingProfiles,
  profilesError,
  canFetchProfiles,
  usingPersonalCredentials,
  onRefreshProfiles,
  onOpenConnectModal,
  manualProfiles,
  onSaveManualProfile,
  onClearManualProfile,
  checkedMap,
  onToggleTask,
  syncData,
  dailySyncing,
  dailySyncError,
  canFetchSync,
  onRefreshSync,
  onToggleComplete,
  onSelectEvent,
  patchOverrides,
  patchCloudSyncedGames,
  isOwner,
  onSavePatchOverride,
  onResetPatchOverride,
}: OverviewSectionProps) {
  return (
    <>
      {isPanelVisible('daily_streak', hiddenPanels) && (
        <DailyStreakBar
          now={now}
          selectedGames={selectedGames}
          events={events}
          streakCount={streakCount}
          completedDailyToday={completedDailyToday}
          endgameProgressMap={endgameProgressMap}
        />
      )}

      {isPanelVisible('quick_links', hiddenPanels) && (
        <QuickLinksBar
          selectedGames={selectedGames}
          customLinks={customQuickLinks}
          builtinOverrides={quickLinkOverrides}
          onAddCustomLink={onAddCustomLink}
          onEditLink={onEditLink}
          onDeleteLink={onDeleteLink}
          onResetBuiltinLinks={onResetBuiltinLinks}
        />
      )}

      {isPanelVisible('game_profile', hiddenPanels) && (
        <GameProfilePanel
          now={now}
          selectedGames={selectedGames}
          expanded={profilePanelExpanded}
          onToggleExpanded={onToggleProfileExpanded}
          profilesData={profilesData}
          loading={loadingProfiles}
          error={profilesError}
          canFetch={canFetchProfiles}
          usingPersonalCredentials={usingPersonalCredentials}
          onRefresh={onRefreshProfiles}
          onOpenConnectModal={onOpenConnectModal}
          manualProfiles={manualProfiles}
          onSaveManualProfile={onSaveManualProfile}
          onClearManualProfile={onClearManualProfile}
        />
      )}

      {isPanelVisible('daily_reset', hiddenPanels) && (
        <DailyResetPanel
          now={now}
          selectedGames={selectedGames}
          checkedMap={checkedMap}
          onToggleTask={onToggleTask}
          syncData={syncData}
          syncing={dailySyncing}
          syncError={dailySyncError}
          canFetchSync={canFetchSync}
          onRefreshSync={onRefreshSync}
        />
      )}

      {isPanelVisible('priority_events', hiddenPanels) && (
        <PriorityPanel
          events={filteredEvents}
          now={now}
          onToggleComplete={onToggleComplete}
          onSelectEvent={onSelectEvent}
        />
      )}

      {isPanelVisible('patch_cycle', hiddenPanels) && (
        <PatchCyclePanel
          now={now}
          selectedGames={selectedGames}
          events={events}
          overrides={patchOverrides}
          cloudSyncedGames={patchCloudSyncedGames}
          isOwner={isOwner}
          onSaveOverride={onSavePatchOverride}
          onResetOverride={onResetPatchOverride}
        />
      )}

      {isPanelVisible('endgame_tracker', hiddenPanels) && (
        <EndgameTrackerPanel
          now={now}
          selectedGames={selectedGames}
          progressMap={endgameProgressMap}
          error={endgameError}
          endgameSyncData={endgameSyncData}
          syncingEndgame={syncingEndgame}
          endgameSyncError={endgameSyncError}
          canFetchEndgameSync={canFetchEndgameSync}
          onRefreshEndgameSync={onRefreshEndgameSync}
          onOpenConnectModal={onOpenConnectModal}
          onUpdateProgress={onUpdateEndgameProgress}
        />
      )}
    </>
  );
}
