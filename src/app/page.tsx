'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  CalendarRange,
  ExternalLink,
  Gift,
  LayoutGrid,
  ListChecks,
  LogIn,
  Newspaper,
  ShieldAlert,
  Trophy,
  X,
} from 'lucide-react';
import { AccountConnectModal } from '@/components/AccountConnectModal';
import { DailyResetPanel } from '@/components/DailyResetPanel';
import { DailyStreakBar } from '@/components/DailyStreakBar';
import { EndgameTrackerPanel } from '@/components/EndgameTrackerPanel';
import { EventDetailModal } from '@/components/EventDetailModal';
import { EventFormModal } from '@/components/EventFormModal';
import { FilterBar } from '@/components/FilterBar';
import { GachaPlannerPanel } from '@/components/GachaPlannerPanel';
import { GameProfilePanel } from '@/components/GameProfilePanel';
import { Header } from '@/components/Header';
import { HiddenEventsModal } from '@/components/HiddenEventsModal';
import { MetaGuidesPanel } from '@/components/MetaGuidesPanel';
import { MobileBottomNav } from '@/components/MobileBottomNav';
import { PatchCyclePanel } from '@/components/PatchCyclePanel';
import { PrefarmTrackerPanel } from '@/components/PrefarmTrackerPanel';
import { PriorityPanel } from '@/components/PriorityPanel';
import { PullHistoryPanel } from '@/components/PullHistoryPanel';
import { QuickLinksBar } from '@/components/QuickLinksBar';
import { RedeemCodesPanel } from '@/components/RedeemCodesPanel';
import { ScraperStatusModal } from '@/components/ScraperStatusModal';
import {
  AppBackupPayload,
  SettingsBackupModal,
} from '@/components/SettingsBackupModal';
import { TimelineGantt } from '@/components/TimelineGantt';
import { TodayFocusStrip } from '@/components/TodayFocusStrip';
import { XFeedPanel } from '@/components/XFeedPanel';
import { useAuth } from '@/hooks/useAuth';
import { useBrowserAlerts } from '@/hooks/useBrowserAlerts';
import { useDailyChecklist } from '@/hooks/useDailyChecklist';
import { useDailyStreak } from '@/hooks/useDailyStreak';
import { useDailySync } from '@/hooks/useDailySync';
import { useEndgameSync } from '@/hooks/useEndgameSync';
import { useEndgameTracker } from '@/hooks/useEndgameTracker';
import { useEvents } from '@/hooks/useEvents';
import { useGachaPlans } from '@/hooks/useGachaPlans';
import { useGameProfiles } from '@/hooks/useGameProfiles';
import { useMetaGuides } from '@/hooks/useMetaGuides';
import { usePatchOverrides } from '@/hooks/usePatchOverrides';
import { usePinnedXPosts } from '@/hooks/usePinnedXPosts';
import { usePrefarmPlans } from '@/hooks/usePrefarmPlans';
import { usePullHistory } from '@/hooks/usePullHistory';
import { useRedeemCodes } from '@/hooks/useRedeemCodes';
import { useScraperStatus } from '@/hooks/useScraperStatus';
import { ENDGAME_MODES, getEndgameCycleInfo } from '@/lib/endgame';
import { OWNER_EMAIL, isFirebaseConfigured } from '@/lib/firebase';
import { GAME_ORDER } from '@/lib/games';
import {
  EMPTY_QUICK_LINK_OVERRIDES,
  QUICK_LINKS_STORAGE_KEY,
  QUICK_LINK_OVERRIDES_STORAGE_KEY,
  QuickLinkBuiltinOverrides,
  QuickLinkItem,
  sanitizeCustomQuickLinks,
  sanitizeQuickLinkOverrides,
} from '@/lib/quickLinks';
import {
  UserSyncCredentials,
  readUserSyncCredentials,
  writeUserSyncCredentials,
} from '@/lib/sync/userCredentials';
import { DAY_MS } from '@/lib/time';
import {
  DashboardTab,
  EventCategory,
  EventFormValues,
  GameEvent,
  GameId,
} from '@/types/event';

const ALL_CATEGORIES: EventCategory[] = [
  'event',
  'banner',
  'endgame',
  'maintenance',
  'other',
];

const HIATUS_STORAGE_KEY = 'game-event-tracker-hiatus-games-v1';

const DASHBOARD_TABS: Array<{
  id: DashboardTab;
  label: string;
  icon: typeof LayoutGrid;
}> = [
  { id: 'all', label: 'Semua', icon: LayoutGrid },
  { id: 'overview', label: 'Ringkasan', icon: ListChecks },
  { id: 'timeline', label: 'Timeline', icon: CalendarRange },
  { id: 'planner', label: 'Planner & Kode', icon: Gift },
  { id: 'meta', label: 'Meta & Build', icon: Trophy },
  { id: 'feed', label: 'Berita & X', icon: Newspaper },
];

export default function HomePage() {
  const {
    user,
    authLoading,
    signingIn,
    authError,
    showBrowserFallback,
    isOwner,
    canSyncCloud,
    signInWithGoogle,
    signOutUser,
    clearAuthError,
  } = useAuth();

  const {
    events,
    hiddenEvents,
    loading,
    error,
    mode,
    toggleComplete,
    addEvent,
    updateEvent,
    savePersonalNote,
    saveSubtasks,
    deleteEvent,
    restoreEvent,
    seedDummyData,
    replaceAllLocal: replaceLocalEvents,
  } = useEvents(canSyncCloud);

  const [userSyncCredentials, setUserSyncCredentials] =
    useState<UserSyncCredentials>({});
  const [connectModalOpen, setConnectModalOpen] = useState<boolean>(false);

  const {
    overrides: patchOverrides,
    cloudSyncedGames: patchCloudSyncedGames,
    saveOverride: handleSavePatchOverride,
    resetOverride: handleResetPatchOverride,
    replaceLocalOverrides: replaceLocalPatchOverrides,
  } = usePatchOverrides(canSyncCloud);

  const { statuses: scraperStatuses } = useScraperStatus(canSyncCloud);
  const { checkedMap, toggleTask, markTasksDone } =
    useDailyChecklist(canSyncCloud);
  const {
    syncData,
    syncing: dailySyncing,
    syncError: dailySyncError,
    canFetchSync,
    refreshSync,
    clearCachedSync,
  } = useDailySync({
    user,
    canSyncCloud,
    userCredentials: userSyncCredentials,
    onTasksAutoCompleted: (taskIds, syncedAt) => {
      void markTasksDone(taskIds, syncedAt);
    },
  });
  const {
    profilesData,
    loadingProfiles,
    profilesError,
    canFetchProfiles,
    usingPersonalCredentials,
    refreshProfiles,
    clearCachedProfiles,
    manualProfiles,
    saveManualProfile,
    clearManualProfile,
  } = useGameProfiles({
    user,
    canSyncCloud,
    userCredentials: userSyncCredentials,
  });
  const {
    guides: metaGuides,
    customGames: metaCustomGames,
    error: metaGuidesError,
    upsertCharacter: upsertMetaCharacter,
    deleteCharacter: deleteMetaCharacter,
    upsertTeam: upsertMetaTeam,
    deleteTeam: deleteMetaTeam,
    importGuide: importMetaGuide,
    resetGameToStarter: resetMetaGame,
  } = useMetaGuides(canSyncCloud);
  const {
    posts: pinnedXPosts,
    error: pinnedXError,
    addPinnedPost,
    deletePinnedPost,
  } = usePinnedXPosts(canSyncCloud);
  const {
    codes: redeemCodes,
    error: redeemCodesError,
    addCode: addRedeemCode,
    toggleClaimed: toggleRedeemClaimed,
    deleteCode: deleteRedeemCode,
    replaceAllLocal: replaceLocalRedeemCodes,
  } = useRedeemCodes(canSyncCloud);
  const {
    plans: gachaPlans,
    error: gachaPlansError,
    addPlan: addGachaPlan,
    updatePlan: updateGachaPlan,
    deletePlan: deleteGachaPlan,
    replaceAllLocal: replaceLocalGachaPlans,
  } = useGachaPlans(canSyncCloud);
  const {
    progressMap: endgameProgressMap,
    error: endgameError,
    updateProgress: updateEndgameProgress,
    replaceAllLocal: replaceLocalEndgameProgress,
  } = useEndgameTracker(canSyncCloud);

  const endgameProgressRef = useRef(endgameProgressMap);
  useEffect(() => {
    endgameProgressRef.current = endgameProgressMap;
  }, [endgameProgressMap]);

  const {
    endgameSyncData,
    syncingEndgame,
    endgameSyncError,
    canFetchEndgameSync,
    refreshEndgameSync,
    clearCachedEndgameSync,
  } = useEndgameSync({
    user,
    canSyncCloud,
    userCredentials: userSyncCredentials,
    onEndgameSynced: (items) => {
      const nowMs = Date.now();
      const currentMap = endgameProgressRef.current;
      for (const mode of ENDGAME_MODES) {
        const synced = items[mode.modeKey];
        if (!synced || synced.status !== 'ok') continue;
        const cycle = getEndgameCycleInfo(mode, nowMs);
        const existing = currentMap[mode.modeKey];
        if (
          existing &&
          existing.cycleKey === cycle.cycleKey &&
          existing.stars === synced.stars
        ) {
          continue;
        }
        // Jangan timpa progres manual yang sudah lebih tinggi dengan 0 (misal saat awal siklus/API delay)
        if (
          existing &&
          existing.cycleKey === cycle.cycleKey &&
          synced.stars === 0 &&
          existing.stars > 0
        ) {
          continue;
        }
        void updateEndgameProgress({
          gameId: mode.gameId,
          modeKey: mode.modeKey,
          cycleKey: cycle.cycleKey,
          stars: synced.stars,
          maxStars: mode.maxStars,
        });
      }
    },
  });
  const {
    plans: prefarmPlans,
    error: prefarmError,
    addPlan: addPrefarmPlan,
    updateItems: updatePrefarmItems,
    deletePlan: deletePrefarmPlan,
    replaceAllLocal: replaceLocalPrefarmPlans,
  } = usePrefarmPlans(canSyncCloud);
  const {
    entries: pullHistory,
    error: pullHistoryError,
    addEntry: addPullEntry,
    deleteEntry: deletePullEntry,
    replaceAllLocal: replaceLocalPullHistory,
  } = usePullHistory(canSyncCloud);

  const [now, setNow] = useState<number>(0);
  const [hiatusGames, setHiatusGames] = useState<GameId[]>([]);
  const [customQuickLinks, setCustomQuickLinks] = useState<QuickLinkItem[]>([]);
  const [quickLinkOverrides, setQuickLinkOverrides] =
    useState<QuickLinkBuiltinOverrides>(EMPTY_QUICK_LINK_OVERRIDES);
  const [selectedGames, setSelectedGames] = useState<GameId[]>([...GAME_ORDER]);
  const [selectedCategories, setSelectedCategories] = useState<EventCategory[]>(
    [...ALL_CATEGORIES]
  );
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [showCompleted, setShowCompleted] = useState<boolean>(true);
  const [activeTab, setActiveTab] = useState<DashboardTab>('all');
  const [profilePanelExpanded, setProfilePanelExpanded] = useState<boolean>(true);
  const [detailEventId, setDetailEventId] = useState<string | null>(null);
  const [formOpen, setFormOpen] = useState<boolean>(false);
  const [editingEvent, setEditingEvent] = useState<GameEvent | null>(null);
  const [scraperModalOpen, setScraperModalOpen] = useState<boolean>(false);
  const [hiddenModalOpen, setHiddenModalOpen] = useState<boolean>(false);
  const [settingsModalOpen, setSettingsModalOpen] = useState<boolean>(false);

  const handleJumpToProfile = useCallback(() => {
    setProfilePanelExpanded(true);
    setActiveTab((prev) =>
      prev === 'all' || prev === 'overview' ? prev : 'overview'
    );
    setTimeout(() => {
      document
        .getElementById('game-profile-panel')
        ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 60);
  }, []);

  const handleSaveUserCredentials = useCallback(
    (creds: UserSyncCredentials) => {
      writeUserSyncCredentials(creds);
      setUserSyncCredentials(readUserSyncCredentials());
      clearCachedProfiles();
      clearCachedSync();
      clearCachedEndgameSync();
    },
    [clearCachedEndgameSync, clearCachedProfiles, clearCachedSync]
  );

  const handleClearUserCredentials = useCallback(() => {
    writeUserSyncCredentials({});
    setUserSyncCredentials({});
    clearCachedProfiles();
    clearCachedSync();
    clearCachedEndgameSync();
  }, [clearCachedEndgameSync, clearCachedProfiles, clearCachedSync]);

  const {
    permission: alertPermission,
    prefs: alertPrefs,
    toggleEnabled: handleToggleBrowserAlert,
    updatePrefs: handleUpdateAlertPrefs,
    sendTestNotification: handleTestBrowserAlert,
  } = useBrowserAlerts({
    now,
    selectedGames,
    events,
    syncData,
  });

  // Real-time 1-second ticker untuk countdown WIB (dimulai di client setelah mount)
  useEffect(() => {
    const initialTick = setTimeout(() => {
      setNow(Date.now());
      setUserSyncCredentials(readUserSyncCredentials());
      try {
        const raw = window.localStorage.getItem(HIATUS_STORAGE_KEY);
        if (raw) {
          const parsed = JSON.parse(raw) as GameId[];
          if (Array.isArray(parsed)) {
            const valid = parsed.filter((id) => GAME_ORDER.includes(id));
            if (valid.length < GAME_ORDER.length) {
              setHiatusGames(valid);
              setSelectedGames(GAME_ORDER.filter((id) => !valid.includes(id)));
            }
          }
        }
      } catch {
        // ignore
      }
      try {
        const rawLinks = window.localStorage.getItem(QUICK_LINKS_STORAGE_KEY);
        if (rawLinks) {
          setCustomQuickLinks(sanitizeCustomQuickLinks(JSON.parse(rawLinks)));
        }
      } catch {
        // ignore
      }
      try {
        const rawLinkOverrides = window.localStorage.getItem(
          QUICK_LINK_OVERRIDES_STORAGE_KEY
        );
        if (rawLinkOverrides) {
          setQuickLinkOverrides(
            sanitizeQuickLinkOverrides(JSON.parse(rawLinkOverrides))
          );
        }
      } catch {
        // ignore
      }
    }, 0);
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => {
      clearTimeout(initialTick);
      clearInterval(timer);
    };
  }, []);

  const handleAddCustomQuickLink = useCallback(
    (link: Omit<QuickLinkItem, 'id' | 'category' | 'isCustom'>) => {
      setCustomQuickLinks((prev) => {
        const newItem: QuickLinkItem = {
          ...link,
          id: `custom_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          category: 'custom',
          isCustom: true,
        };
        const next: QuickLinkItem[] = [...prev, newItem].slice(0, 30);
        try {
          window.localStorage.setItem(
            QUICK_LINKS_STORAGE_KEY,
            JSON.stringify(next)
          );
        } catch {
          // ignore
        }
        return next;
      });
    },
    []
  );

  const handleEditQuickLink = useCallback(
    (
      item: QuickLinkItem,
      updated: Omit<QuickLinkItem, 'id' | 'category' | 'isCustom'>
    ) => {
      if (item.isCustom) {
        setCustomQuickLinks((prev) => {
          const next = prev.map((entry) =>
            entry.id === item.id
              ? {
                  ...entry,
                  gameId: updated.gameId,
                  label: updated.label,
                  url: updated.url,
                }
              : entry
          );
          try {
            window.localStorage.setItem(
              QUICK_LINKS_STORAGE_KEY,
              JSON.stringify(next)
            );
          } catch {
            // ignore
          }
          return next;
        });
      } else {
        setQuickLinkOverrides((prev) => {
          const next: QuickLinkBuiltinOverrides = {
            ...prev,
            edited: {
              ...prev.edited,
              [item.id]: {
                gameId: updated.gameId,
                label: updated.label,
                url: updated.url,
              },
            },
          };
          try {
            window.localStorage.setItem(
              QUICK_LINK_OVERRIDES_STORAGE_KEY,
              JSON.stringify(next)
            );
          } catch {
            // ignore
          }
          return next;
        });
      }
    },
    []
  );

  const handleDeleteQuickLink = useCallback((item: QuickLinkItem) => {
    if (item.isCustom) {
      setCustomQuickLinks((prev) => {
        const next = prev.filter((entry) => entry.id !== item.id);
        try {
          window.localStorage.setItem(
            QUICK_LINKS_STORAGE_KEY,
            JSON.stringify(next)
          );
        } catch {
          // ignore
        }
        return next;
      });
    } else {
      setQuickLinkOverrides((prev) => {
        const nextHidden = prev.hiddenIds.includes(item.id)
          ? prev.hiddenIds
          : [...prev.hiddenIds, item.id];
        const next: QuickLinkBuiltinOverrides = {
          ...prev,
          hiddenIds: nextHidden,
        };
        try {
          window.localStorage.setItem(
            QUICK_LINK_OVERRIDES_STORAGE_KEY,
            JSON.stringify(next)
          );
        } catch {
          // ignore
        }
        return next;
      });
    }
  }, []);

  const handleResetBuiltinQuickLinks = useCallback(() => {
    setQuickLinkOverrides(EMPTY_QUICK_LINK_OVERRIDES);
    try {
      window.localStorage.removeItem(QUICK_LINK_OVERRIDES_STORAGE_KEY);
    } catch {
      // ignore
    }
  }, []);

  const availableGames = useMemo(
    () => GAME_ORDER.filter((id) => !hiatusGames.includes(id)),
    [hiatusGames]
  );

  const handleToggleHiatusGame = useCallback((gameId: GameId) => {
    setHiatusGames((prev) => {
      const exists = prev.includes(gameId);
      const next = exists
        ? prev.filter((id) => id !== gameId)
        : prev.length >= GAME_ORDER.length - 1
          ? prev
          : [...prev, gameId];
      try {
        window.localStorage.setItem(HIATUS_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // ignore
      }
      const nextAvailable = GAME_ORDER.filter((id) => !next.includes(id));
      setSelectedGames((cur) => {
        if (exists) {
          return Array.from(new Set([...cur, gameId]));
        }
        const filtered = cur.filter((id) => id !== gameId);
        return filtered.length > 0 ? filtered : nextAvailable;
      });
      return next;
    });
  }, []);

  const handleToggleGame = useCallback(
    (gameId: GameId) => {
      if (!availableGames.includes(gameId)) return;
      setSelectedGames((prev) => {
        if (prev.includes(gameId)) {
          if (prev.length === 1) return [...availableGames];
          return prev.filter((id) => id !== gameId);
        }
        return [...prev, gameId];
      });
    },
    [availableGames]
  );

  const handleSelectAllGames = () => {
    setSelectedGames([...availableGames]);
  };

  const handleToggleCategory = (category: EventCategory) => {
    setSelectedCategories((prev) => {
      if (prev.includes(category)) {
        if (prev.length === 1) return [...ALL_CATEGORIES];
        return prev.filter((c) => c !== category);
      }
      return [...prev, category];
    });
  };

  const handleSelectAllCategories = () => {
    setSelectedCategories([...ALL_CATEGORIES]);
  };

  // Global keyboard shortcuts (Desktop)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isEditable =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable);

      if (e.key === 'Escape') {
        setDetailEventId(null);
        setFormOpen(false);
        setEditingEvent(null);
        setScraperModalOpen(false);
        setHiddenModalOpen(false);
        setSettingsModalOpen(false);
        setConnectModalOpen(false);
        return;
      }

      if (isEditable || e.metaKey || e.ctrlKey || e.altKey) return;

      if (e.key === '/') {
        e.preventDefault();
        document.getElementById('input-search-events')?.focus();
      } else if (e.key === 'n' || e.key === 'N') {
        e.preventDefault();
        setEditingEvent(null);
        setFormOpen(true);
      } else if (e.key === '?') {
        e.preventDefault();
        setSettingsModalOpen((v) => !v);
      } else if (e.key >= '1' && e.key <= '4') {
        const idx = Number(e.key) - 1;
        const gameId = GAME_ORDER[idx];
        if (gameId && availableGames.includes(gameId)) {
          e.preventDefault();
          handleToggleGame(gameId);
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [availableGames, handleToggleGame]);

  const countsByGame = useMemo(() => {
    const counts: Record<GameId, number> = {
      genshin: 0,
      hsr: 0,
      endfield: 0,
      silver_palace: 0,
    };
    for (const ev of events) {
      if (!ev.completed && ev.endTime > now) {
        counts[ev.gameId] = (counts[ev.gameId] ?? 0) + 1;
      }
    }
    return counts;
  }, [events, now]);

  const countsByCategory = useMemo(() => {
    const counts: Record<EventCategory, number> = {
      event: 0,
      banner: 0,
      endgame: 0,
      maintenance: 0,
      other: 0,
    };
    for (const ev of events) {
      if (
        selectedGames.includes(ev.gameId) &&
        !ev.completed &&
        ev.endTime > now
      ) {
        counts[ev.category] = (counts[ev.category] ?? 0) + 1;
      }
    }
    return counts;
  }, [events, selectedGames, now]);

  const completedCount = useMemo(
    () => events.filter((e) => e.completed).length,
    [events]
  );

  const normalizedSearch = searchQuery.trim().toLowerCase();

  const filteredEvents = useMemo(() => {
    return events.filter((ev) => {
      if (!selectedGames.includes(ev.gameId)) return false;
      if (!selectedCategories.includes(ev.category)) return false;
      if (normalizedSearch) {
        const haystack =
          `${ev.title} ${ev.description ?? ''} ${ev.personalNote ?? ''}`.toLowerCase();
        if (!haystack.includes(normalizedSearch)) return false;
      }
      return true;
    });
  }, [events, selectedGames, selectedCategories, normalizedSearch]);

  const visibleTimelineEvents = useMemo(
    () =>
      filteredEvents.filter((ev) => (showCompleted ? true : !ev.completed)),
    [filteredEvents, showCompleted]
  );

  const selectedDetailEvent = useMemo(
    () => events.find((e) => e.id === detailEventId) ?? null,
    [events, detailEventId]
  );

  const handleOpenAdd = () => {
    setEditingEvent(null);
    setFormOpen(true);
  };

  const handleOpenEdit = (ev: GameEvent) => {
    setDetailEventId(null);
    setEditingEvent(ev);
    setFormOpen(true);
  };

  const handleFormSubmit = async (
    values: EventFormValues,
    editingId?: string
  ) => {
    if (editingId) {
      await updateEvent(editingId, values);
    } else {
      await addEvent(values);
    }
  };

  const handleTriggerScraper = async (): Promise<{
    ok: boolean;
    message: string;
  }> => {
    if (!user) {
      return {
        ok: false,
        message: 'Harus login sebagai owner untuk memicu scraper.',
      };
    }
    const idToken = await user.getIdToken();
    const res = await fetch('/api/trigger-scraper', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${idToken}`,
      },
    });
    const data = (await res.json().catch(() => ({}))) as {
      ok?: boolean;
      message?: string;
      error?: string;
    };
    if (!res.ok) {
      return {
        ok: false,
        message: data.error || `Gagal memicu scraper (HTTP ${res.status}).`,
      };
    }
    return {
      ok: true,
      message: data.message || 'Auto-scraper berhasil dipicu!',
    };
  };

  const handleImportBackup = async (
    payload: AppBackupPayload
  ): Promise<string> => {
    if (payload.hiatusGames.length < GAME_ORDER.length) {
      const validHiatus = payload.hiatusGames.filter((id) =>
        GAME_ORDER.includes(id)
      );
      setHiatusGames(validHiatus);
      setSelectedGames(GAME_ORDER.filter((id) => !validHiatus.includes(id)));
      try {
        window.localStorage.setItem(
          HIATUS_STORAGE_KEY,
          JSON.stringify(validHiatus)
        );
      } catch {
        // ignore
      }
    }

    if (payload.customQuickLinks && payload.customQuickLinks.length > 0) {
      const sanitizedLinks = sanitizeCustomQuickLinks(payload.customQuickLinks);
      setCustomQuickLinks(sanitizedLinks);
      try {
        window.localStorage.setItem(
          QUICK_LINKS_STORAGE_KEY,
          JSON.stringify(sanitizedLinks)
        );
      } catch {
        // ignore
      }
    }

    if (
      payload.patchOverrides &&
      Object.keys(payload.patchOverrides).length > 0
    ) {
      replaceLocalPatchOverrides(payload.patchOverrides);
    }

    if (mode === 'local') {
      if (payload.events.length > 0) replaceLocalEvents(payload.events);
      if (payload.redeemCodes.length > 0)
        replaceLocalRedeemCodes(payload.redeemCodes);
      if (payload.gachaPlans.length > 0)
        replaceLocalGachaPlans(payload.gachaPlans);
      if (Object.keys(payload.endgameProgress).length > 0)
        replaceLocalEndgameProgress(payload.endgameProgress);
      if (payload.prefarmPlans && payload.prefarmPlans.length > 0)
        replaceLocalPrefarmPlans(payload.prefarmPlans);
      if (payload.pullHistory && payload.pullHistory.length > 0)
        replaceLocalPullHistory(payload.pullHistory);
      return `Backup lokal dipulihkan (${payload.events.length} event, ${payload.redeemCodes.length} kode, ${payload.gachaPlans.length} gacha plan, ${payload.prefarmPlans?.length ?? 0} pre-farm, ${payload.pullHistory?.length ?? 0} pull B5).`;
    }

    // Mode Firestore: impor secara aman lewat API client tervalidasi
    let importedEvents = 0;
    for (const ev of payload.events) {
      if (ev.source === 'manual') {
        await addEvent({
          gameId: ev.gameId,
          title: ev.title,
          category: ev.category,
          startTime: ev.startTime,
          endTime: ev.endTime,
          description: ev.description,
          personalNote: ev.personalNote,
          sourceUrl: ev.sourceUrl,
          imageUrl: ev.imageUrl,
        });
        importedEvents += 1;
      }
    }
    for (const code of payload.redeemCodes) {
      await addRedeemCode({
        gameId: code.gameId,
        code: code.code,
        rewards: code.rewards,
        expiresAt: code.expiresAt,
        sourceUrl: code.sourceUrl,
      });
    }
    for (const plan of payload.gachaPlans) {
      await addGachaPlan({
        gameId: plan.gameId,
        targetName: plan.targetName,
        targetDate: plan.targetDate,
        currentCurrency: plan.currentCurrency,
        currentPulls: plan.currentPulls,
        pityCount: plan.pityCount,
        guaranteed: plan.guaranteed,
        targetPulls: plan.targetPulls,
        monthlyPass: plan.monthlyPass,
        notes: plan.notes,
      });
    }
    for (const prog of Object.values(payload.endgameProgress)) {
      await updateEndgameProgress({
        gameId: prog.gameId,
        modeKey: prog.modeKey,
        cycleKey: prog.cycleKey,
        stars: prog.stars,
        maxStars: prog.maxStars,
      });
    }
    for (const pf of payload.prefarmPlans ?? []) {
      await addPrefarmPlan({
        gameId: pf.gameId,
        characterName: pf.characterName,
        domainDays: pf.domainDays,
        items: pf.items,
        notes: pf.notes,
      });
    }
    for (const pull of payload.pullHistory ?? []) {
      await addPullEntry({
        gameId: pull.gameId,
        bannerType: pull.bannerType,
        itemName: pull.itemName,
        pity: pull.pity,
        result: pull.result,
        pulledAt: pull.pulledAt,
        notes: pull.notes,
      });
    }
    return `Import Firestore selesai (${importedEvents} event manual, ${payload.redeemCodes.length} kode, ${payload.gachaPlans.length} gacha plan).`;
  };

  const { streakCount, completedToday: completedDailyToday } = useDailyStreak(
    now,
    availableGames,
    checkedMap
  );

  const urgentBadgeCount = useMemo(() => {
    if (now <= 0) return 0;
    return events.filter(
      (ev) =>
        selectedGames.includes(ev.gameId) &&
        !ev.completed &&
        ev.endTime > now &&
        ev.endTime - now <= DAY_MS
    ).length;
  }, [events, now, selectedGames]);

  const redeemBadgeCount = useMemo(() => {
    if (now <= 0) return 0;
    return redeemCodes.filter(
      (c) =>
        selectedGames.includes(c.gameId) &&
        !c.claimed &&
        (!c.expiresAt || c.expiresAt > now)
    ).length;
  }, [now, redeemCodes, selectedGames]);

  const currentHref =
    typeof window !== 'undefined' ? window.location.href : '/';

  const ownedCharacterNamesByGame = useMemo<Record<GameId, string[]>>(() => {
    const map: Record<GameId, string[]> = {
      genshin: [],
      hsr: [],
      endfield: [],
      silver_palace: [],
    };
    if (!profilesData?.profiles) return map;
    for (const gid of GAME_ORDER) {
      const profile = profilesData.profiles[gid];
      if (profile?.characters) {
        map[gid] = profile.characters.map((c) => c.name).filter(Boolean);
      }
    }
    return map;
  }, [profilesData]);

  const showOverview = activeTab === 'all' || activeTab === 'overview';
  const showTimeline = activeTab === 'all' || activeTab === 'timeline';
  const showPlanner = activeTab === 'all' || activeTab === 'planner';
  const showMeta = activeTab === 'all' || activeTab === 'meta';
  const showFeed = activeTab === 'all' || activeTab === 'feed';

  return (
    <div className="min-h-screen bg-[#090b10] pb-24 md:pb-14">
      <Header
        now={now}
        mode={mode}
        user={user}
        isOwner={isOwner}
        authLoading={authLoading}
        signingIn={signingIn}
        onSignIn={signInWithGoogle}
        onSignOut={signOutUser}
        scraperStatuses={scraperStatuses}
        onOpenScraperStatus={() => setScraperModalOpen(true)}
        onOpenProfile={handleJumpToProfile}
        onOpenSettings={() => setSettingsModalOpen(true)}
        onAddClick={handleOpenAdd}
        onSeedDummy={seedDummyData}
      />

      <main className="mx-auto max-w-7xl space-y-5 px-4 pt-5 sm:px-6">
        {/* Banner prompt login Google jika Firebase aktif & user belum login */}
        {isFirebaseConfigured && !authLoading && !user && (
          <div className="flex flex-col gap-3 rounded-2xl border border-sky-500/30 bg-sky-500/10 px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between">
            <div className="text-xs leading-relaxed text-sky-100">
              <p className="font-semibold text-sky-200">
                Masuk dengan Google untuk Sinkronisasi Cloud Firestore
              </p>
              <p className="mt-0.5 text-sky-200/80">
                Saat ini menampilkan data lokal. Login dengan akun owner untuk
                memuat jadwal auto-scraper, catatan pribadi, &amp; checklist
                real-time antar PC dan HP.
              </p>
            </div>
            <button
              type="button"
              disabled={signingIn}
              onClick={signInWithGoogle}
              className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-xl bg-sky-500 px-4 py-2 text-xs font-semibold text-slate-950 transition hover:bg-sky-400 disabled:opacity-60"
            >
              <LogIn className="h-3.5 w-3.5" />
              {signingIn ? 'Menghubungkan...' : 'Masuk dengan Google'}
            </button>
          </div>
        )}

        {/* Banner peringatan jika login dengan akun bukan owner */}
        {isFirebaseConfigured && !authLoading && user && !isOwner && (
          <div className="flex flex-col gap-2 rounded-2xl border border-amber-500/35 bg-amber-500/10 px-4 py-3 text-xs text-amber-200 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-start gap-2">
              <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-amber-300" />
              <p>
                Kamu masuk sebagai <strong>{user.email}</strong>, tetapi akses
                Cloud Firestore dikunci khusus untuk akun owner (
                <code className="font-mono">{OWNER_EMAIL}</code>). Saat ini
                berjalan dalam mode lokal.
              </p>
            </div>
            <button
              type="button"
              onClick={signOutUser}
              className="shrink-0 rounded-lg border border-amber-400/40 bg-amber-500/15 px-3 py-1.5 text-xs font-semibold text-amber-100 hover:bg-amber-500/25"
            >
              Ganti Akun
            </button>
          </div>
        )}

        {/* Error autentikasi + link fallback buka di browser */}
        {authError && (
          <div
            role="alert"
            className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-rose-500/35 bg-rose-500/10 px-4 py-3 text-xs text-rose-200"
          >
            <div className="flex flex-wrap items-center gap-2">
              <span>{authError}</span>
              {showBrowserFallback && (
                <a
                  href={currentHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 rounded-md border border-rose-400/40 bg-rose-500/20 px-2.5 py-1 font-semibold text-rose-100 hover:bg-rose-500/30"
                >
                  <ExternalLink className="h-3 w-3" />
                  Open in Browser to Sign In
                </a>
              )}
            </div>
            <button
              type="button"
              onClick={clearAuthError}
              aria-label="Tutup pesan error login"
              className="rounded p-1 text-rose-300 hover:bg-rose-500/20"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}

        {error && (
          <div
            role="alert"
            className="rounded-xl border border-rose-500/35 bg-rose-500/10 px-4 py-3 text-xs text-rose-200"
          >
            {error}
          </div>
        )}

        <FilterBar
          availableGames={availableGames}
          selectedGames={selectedGames}
          onToggleGame={handleToggleGame}
          onSelectAllGames={handleSelectAllGames}
          selectedCategories={selectedCategories}
          onToggleCategory={handleToggleCategory}
          onSelectAllCategories={handleSelectAllCategories}
          searchQuery={searchQuery}
          onSearchChange={setSearchQuery}
          showCompleted={showCompleted}
          onToggleShowCompleted={() => setShowCompleted((v) => !v)}
          countsByGame={countsByGame}
          countsByCategory={countsByCategory}
          completedCount={completedCount}
          hiddenCount={hiddenEvents.length}
          onOpenHiddenEvents={() => setHiddenModalOpen(true)}
        />

        {/* Navigation Tabs (Desktop; di mobile digantikan oleh MobileBottomNav) */}
        <nav
          aria-label="Tab bagian dashboard"
          className="hidden items-center gap-1.5 overflow-x-auto rounded-2xl border border-slate-800/80 bg-[#11151f] p-1.5 md:flex"
        >
          {DASHBOARD_TABS.map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                id={`tab-${tab.id}`}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`inline-flex shrink-0 items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold transition ${
                  active
                    ? 'bg-sky-500/20 text-sky-200 ring-1 ring-sky-400/40'
                    : 'text-slate-400 hover:bg-slate-800/70 hover:text-slate-200'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </nav>

        {loading || authLoading || now === 0 ? (
          <div className="space-y-4">
            <div className="h-20 animate-pulse rounded-2xl border border-slate-800/80 bg-[#11151f]" />
            <div className="h-44 animate-pulse rounded-2xl border border-slate-800/80 bg-[#11151f]" />
            <div className="h-80 animate-pulse rounded-2xl border border-slate-800/80 bg-[#11151f]" />
          </div>
        ) : (
          <>
            <TodayFocusStrip
              now={now}
              selectedGames={selectedGames}
              events={events}
              redeemCodes={redeemCodes}
              checkedMap={checkedMap}
              syncData={syncData}
              alertEnabled={alertPrefs.enabled}
              alertPermission={alertPermission}
              onToggleAlert={handleToggleBrowserAlert}
              onNavigateTab={setActiveTab}
            />

            {showOverview && (
              <>
                <DailyStreakBar
                  now={now}
                  selectedGames={selectedGames}
                  events={events}
                  streakCount={streakCount}
                  completedDailyToday={completedDailyToday}
                  endgameProgressMap={endgameProgressMap}
                />

                <QuickLinksBar
                  selectedGames={selectedGames}
                  customLinks={customQuickLinks}
                  builtinOverrides={quickLinkOverrides}
                  onAddCustomLink={handleAddCustomQuickLink}
                  onEditLink={handleEditQuickLink}
                  onDeleteLink={handleDeleteQuickLink}
                  onResetBuiltinLinks={handleResetBuiltinQuickLinks}
                />

                <GameProfilePanel
                  now={now}
                  selectedGames={selectedGames}
                  expanded={profilePanelExpanded}
                  onToggleExpanded={() => setProfilePanelExpanded((v) => !v)}
                  profilesData={profilesData}
                  loading={loadingProfiles}
                  error={profilesError}
                  canFetch={canFetchProfiles}
                  usingPersonalCredentials={usingPersonalCredentials}
                  onRefresh={refreshProfiles}
                  onOpenConnectModal={() => setConnectModalOpen(true)}
                  manualProfiles={manualProfiles}
                  onSaveManualProfile={saveManualProfile}
                  onClearManualProfile={clearManualProfile}
                />

                <DailyResetPanel
                  now={now}
                  selectedGames={selectedGames}
                  checkedMap={checkedMap}
                  onToggleTask={toggleTask}
                  syncData={syncData}
                  syncing={dailySyncing}
                  syncError={dailySyncError}
                  canFetchSync={canFetchSync}
                  onRefreshSync={refreshSync}
                />

                <PriorityPanel
                  events={filteredEvents}
                  now={now}
                  onToggleComplete={toggleComplete}
                  onSelectEvent={(ev) => setDetailEventId(ev.id)}
                />

                <PatchCyclePanel
                  now={now}
                  selectedGames={selectedGames}
                  events={events}
                  overrides={patchOverrides}
                  cloudSyncedGames={patchCloudSyncedGames}
                  isOwner={canSyncCloud}
                  onSaveOverride={handleSavePatchOverride}
                  onResetOverride={handleResetPatchOverride}
                />

                <EndgameTrackerPanel
                  now={now}
                  selectedGames={selectedGames}
                  progressMap={endgameProgressMap}
                  error={endgameError}
                  endgameSyncData={endgameSyncData}
                  syncingEndgame={syncingEndgame}
                  endgameSyncError={endgameSyncError}
                  canFetchEndgameSync={canFetchEndgameSync}
                  onRefreshEndgameSync={refreshEndgameSync}
                  onOpenConnectModal={() => setConnectModalOpen(true)}
                  onUpdateProgress={updateEndgameProgress}
                />
              </>
            )}

            {showTimeline && (
              <>
                {activeTab === 'timeline' && (
                  <PatchCyclePanel
                    now={now}
                    selectedGames={selectedGames}
                    events={events}
                    overrides={patchOverrides}
                    cloudSyncedGames={patchCloudSyncedGames}
                    isOwner={canSyncCloud}
                    onSaveOverride={handleSavePatchOverride}
                    onResetOverride={handleResetPatchOverride}
                  />
                )}
                <TimelineGantt
                  events={visibleTimelineEvents}
                  selectedGames={selectedGames}
                  now={now}
                  onSelectEvent={(ev) => setDetailEventId(ev.id)}
                  onToggleComplete={toggleComplete}
                />
              </>
            )}

            {showPlanner && (
              <>
                <RedeemCodesPanel
                  codes={redeemCodes}
                  selectedGames={selectedGames}
                  now={now}
                  error={redeemCodesError}
                  onAddCode={addRedeemCode}
                  onToggleClaimed={toggleRedeemClaimed}
                  onDeleteCode={deleteRedeemCode}
                />

                <GachaPlannerPanel
                  plans={gachaPlans}
                  events={events}
                  selectedGames={selectedGames}
                  now={now}
                  error={gachaPlansError}
                  onAddPlan={addGachaPlan}
                  onUpdatePlan={updateGachaPlan}
                  onDeletePlan={deleteGachaPlan}
                />

                <PrefarmTrackerPanel
                  plans={prefarmPlans}
                  selectedGames={selectedGames}
                  now={now}
                  error={prefarmError}
                  onAddPlan={addPrefarmPlan}
                  onUpdateItems={updatePrefarmItems}
                  onDeletePlan={deletePrefarmPlan}
                />

                <PullHistoryPanel
                  entries={pullHistory}
                  selectedGames={selectedGames}
                  now={now}
                  error={pullHistoryError}
                  onAddEntry={addPullEntry}
                  onDeleteEntry={deletePullEntry}
                />
              </>
            )}

            {showMeta && (
              <MetaGuidesPanel
                guides={metaGuides}
                customGames={metaCustomGames}
                selectedGames={selectedGames}
                ownedCharacterNamesByGame={ownedCharacterNamesByGame}
                error={metaGuidesError}
                onUpsertCharacter={upsertMetaCharacter}
                onDeleteCharacter={deleteMetaCharacter}
                onUpsertTeam={upsertMetaTeam}
                onDeleteTeam={deleteMetaTeam}
                onImportGuide={importMetaGuide}
                onResetGame={resetMetaGame}
              />
            )}

            {showFeed && (
              <XFeedPanel
                selectedGames={selectedGames}
                searchQuery={searchQuery}
                posts={pinnedXPosts}
                error={pinnedXError}
                onAddPost={addPinnedPost}
                onDeletePost={deletePinnedPost}
              />
            )}
          </>
        )}
      </main>

      <MobileBottomNav
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        urgentBadgeCount={urgentBadgeCount}
        redeemBadgeCount={redeemBadgeCount}
      />

      <EventDetailModal
        event={selectedDetailEvent}
        now={now}
        onClose={() => setDetailEventId(null)}
        onToggleComplete={toggleComplete}
        onSaveNote={savePersonalNote}
        onSaveSubtasks={saveSubtasks}
        onEdit={handleOpenEdit}
        onDelete={deleteEvent}
      />

      {formOpen && (
        <EventFormModal
          key={editingEvent?.id ?? 'new-event'}
          editingEvent={editingEvent}
          onClose={() => {
            setFormOpen(false);
            setEditingEvent(null);
          }}
          onSubmit={handleFormSubmit}
        />
      )}

      {scraperModalOpen && (
        <ScraperStatusModal
          statuses={scraperStatuses}
          mode={mode}
          canTrigger={canSyncCloud}
          onTriggerScraper={handleTriggerScraper}
          onClose={() => setScraperModalOpen(false)}
        />
      )}

      {hiddenModalOpen && (
        <HiddenEventsModal
          events={hiddenEvents}
          onRestore={restoreEvent}
          onClose={() => setHiddenModalOpen(false)}
        />
      )}

      {settingsModalOpen && (
        <SettingsBackupModal
          mode={mode}
          hiatusGames={hiatusGames}
          onToggleHiatusGame={handleToggleHiatusGame}
          alertPermission={alertPermission}
          alertPrefs={alertPrefs}
          onToggleAlert={handleToggleBrowserAlert}
          onUpdateAlertPrefs={handleUpdateAlertPrefs}
          onTestAlert={handleTestBrowserAlert}
          backupData={{
            events: [...events, ...hiddenEvents],
            redeemCodes,
            gachaPlans,
            endgameProgress: endgameProgressMap,
            pinnedXPosts,
            prefarmPlans,
            pullHistory,
            hiatusGames,
            customQuickLinks,
            patchOverrides,
          }}
          onImportBackup={handleImportBackup}
          onClose={() => setSettingsModalOpen(false)}
        />
      )}

      {connectModalOpen && (
        <AccountConnectModal
          initialCredentials={userSyncCredentials}
          isOwner={canSyncCloud}
          onSave={handleSaveUserCredentials}
          onClear={handleClearUserCredentials}
          onClose={() => setConnectModalOpen(false)}
        />
      )}
    </div>
  );
}
