'use client';

import type { User } from 'firebase/auth';
import { GachaPlannerPanel } from '@/components/GachaPlannerPanel';
import { GachaSimulatorPanel } from '@/components/GachaSimulatorPanel';
import { PrefarmTrackerPanel } from '@/components/PrefarmTrackerPanel';
import { PullHistoryPanel } from '@/components/PullHistoryPanel';
import { RedeemCodesPanel } from '@/components/RedeemCodesPanel';
import { DashboardPanelId, isPanelVisible } from '@/lib/dashboardLayout';
import { PullItemIconMap } from '@/lib/pullIcons';
import { UserSyncCredentials } from '@/lib/sync/userCredentials';
import {
  GachaPlan,
  GachaPlanFormValues,
  GameEvent,
  GameId,
  GameMetaGuide,
  PrefarmCharacterDetail,
  PrefarmGameCatalog,
  PrefarmItem,
  PrefarmPlan,
  PrefarmPlanFormValues,
  PullHistoryEntry,
  PullHistoryFormValues,
  RedeemCode,
  RedeemCodeFormValues,
} from '@/types/event';

interface PlannerSectionProps {
  now: number;
  selectedGames: GameId[];
  user?: User | null;
  canSyncCloud?: boolean;
  userCredentials?: UserSyncCredentials;
  hiddenPanels: DashboardPanelId[];
  events: GameEvent[];
  redeemCodes: RedeemCode[];
  redeemCodesError: string | null;
  onAddRedeemCode: (values: RedeemCodeFormValues) => Promise<void>;
  onToggleRedeemClaimed: (item: RedeemCode) => Promise<void>;
  onDeleteRedeemCode: (id: string) => Promise<void>;
  gachaPlans: GachaPlan[];
  gachaPlansError: string | null;
  onAddGachaPlan: (values: GachaPlanFormValues) => Promise<void>;
  onUpdateGachaPlan: (
    id: string,
    values: GachaPlanFormValues
  ) => Promise<void>;
  onDeleteGachaPlan: (id: string) => Promise<void>;
  prefarmPlans: PrefarmPlan[];
  prefarmError: string | null;
  prefarmCatalogs: Partial<Record<GameId, PrefarmGameCatalog>>;
  prefarmCatalogLoading?: boolean;
  onGetPrefarmCharacterDetail: (
    gameId: GameId,
    charId: string
  ) => Promise<PrefarmCharacterDetail | null>;
  onAddPrefarmPlan: (values: PrefarmPlanFormValues) => Promise<void>;
  onUpdatePrefarmItems: (
    plan: PrefarmPlan,
    items: PrefarmItem[]
  ) => Promise<void>;
  onRefreshPrefarmPlanMaterials: (
    plan: PrefarmPlan,
    nextItems: PrefarmItem[],
    nextDomainDays: number[],
    targetSummary?: string,
    characterIconUrl?: string
  ) => Promise<void>;
  onDeletePrefarmPlan: (id: string) => Promise<void>;
  pullHistory: PullHistoryEntry[];
  pullHistoryError: string | null;
  pullItemIconMap?: PullItemIconMap;
  metaGuides: Record<GameId, GameMetaGuide>;
  onAddPullEntry: (values: PullHistoryFormValues) => Promise<void>;
  onUpdatePullEntry: (
    id: string,
    values: PullHistoryFormValues
  ) => Promise<void>;
  onImportPullEntries: (items: PullHistoryFormValues[]) => Promise<number>;
  onDeletePullEntry: (id: string) => Promise<void>;
}

export function PlannerSection({
  now,
  selectedGames,
  user,
  canSyncCloud,
  userCredentials,
  hiddenPanels,
  events,
  redeemCodes,
  redeemCodesError,
  onAddRedeemCode,
  onToggleRedeemClaimed,
  onDeleteRedeemCode,
  gachaPlans,
  gachaPlansError,
  onAddGachaPlan,
  onUpdateGachaPlan,
  onDeleteGachaPlan,
  prefarmPlans,
  prefarmError,
  prefarmCatalogs,
  prefarmCatalogLoading,
  onGetPrefarmCharacterDetail,
  onAddPrefarmPlan,
  onUpdatePrefarmItems,
  onRefreshPrefarmPlanMaterials,
  onDeletePrefarmPlan,
  pullHistory,
  pullHistoryError,
  pullItemIconMap,
  metaGuides,
  onAddPullEntry,
  onUpdatePullEntry,
  onImportPullEntries,
  onDeletePullEntry,
}: PlannerSectionProps) {
  return (
    <>
      {isPanelVisible('redeem_codes', hiddenPanels) && (
        <RedeemCodesPanel
          codes={redeemCodes}
          selectedGames={selectedGames}
          now={now}
          error={redeemCodesError}
          user={user}
          canSyncCloud={canSyncCloud}
          userCredentials={userCredentials}
          onAddCode={onAddRedeemCode}
          onToggleClaimed={onToggleRedeemClaimed}
          onDeleteCode={onDeleteRedeemCode}
        />
      )}

      {isPanelVisible('gacha_planner', hiddenPanels) && (
        <GachaPlannerPanel
          plans={gachaPlans}
          events={events}
          selectedGames={selectedGames}
          now={now}
          error={gachaPlansError}
          onAddPlan={onAddGachaPlan}
          onUpdatePlan={onUpdateGachaPlan}
          onDeletePlan={onDeleteGachaPlan}
        />
      )}

      {isPanelVisible('gacha_simulator', hiddenPanels) && (
        <GachaSimulatorPanel
          selectedGames={selectedGames}
          gachaPlans={gachaPlans}
          pullHistory={pullHistory}
          metaGuides={metaGuides}
          itemIconMap={pullItemIconMap}
        />
      )}

      {isPanelVisible('prefarm_tracker', hiddenPanels) && (
        <PrefarmTrackerPanel
          plans={prefarmPlans}
          selectedGames={selectedGames}
          now={now}
          error={prefarmError}
          catalogs={prefarmCatalogs}
          catalogLoading={prefarmCatalogLoading}
          onGetCharacterDetail={onGetPrefarmCharacterDetail}
          onAddPlan={onAddPrefarmPlan}
          onUpdateItems={onUpdatePrefarmItems}
          onRefreshPlanMaterials={onRefreshPrefarmPlanMaterials}
          onDeletePlan={onDeletePrefarmPlan}
        />
      )}

      {isPanelVisible('pull_history', hiddenPanels) && (
        <PullHistoryPanel
          entries={pullHistory}
          selectedGames={selectedGames}
          now={now}
          error={pullHistoryError}
          itemIconMap={pullItemIconMap}
          onAddEntry={onAddPullEntry}
          onUpdateEntry={onUpdatePullEntry}
          onImportEntries={onImportPullEntries}
          onDeleteEntry={onDeletePullEntry}
        />
      )}
    </>
  );
}
