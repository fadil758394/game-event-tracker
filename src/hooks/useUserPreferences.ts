'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { Timestamp, doc, onSnapshot, setDoc } from 'firebase/firestore';
import {
  DashboardPanelId,
  HIDDEN_PANELS_STORAGE_KEY,
  sanitizeHiddenPanels,
} from '@/lib/dashboardLayout';
import { OperationType, db, logFirestoreError } from '@/lib/firebase';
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
import { GameId } from '@/types/event';

export const HIATUS_STORAGE_KEY = 'game-event-tracker-hiatus-games-v1';
export const TIMELINE_HIDE_COMPLETED_STORAGE_KEY = 'timeline_hide_completed_v1';

export interface UserPreferencesState {
  hiatusGames: GameId[];
  customQuickLinks: QuickLinkItem[];
  quickLinkOverrides: QuickLinkBuiltinOverrides;
  hiddenPanels: DashboardPanelId[];
  hideCompletedEvents: boolean;
}

const DEFAULT_PREFERENCES: UserPreferencesState = {
  hiatusGames: [],
  customQuickLinks: [],
  quickLinkOverrides: EMPTY_QUICK_LINK_OVERRIDES,
  hiddenPanels: [],
  hideCompletedEvents: false,
};

function sanitizeHiatusGames(raw: unknown): GameId[] {
  if (!Array.isArray(raw)) return [];
  const valid = Array.from(
    new Set(
      raw.filter(
        (id): id is GameId =>
          typeof id === 'string' && GAME_ORDER.includes(id as GameId)
      )
    )
  );
  // Minimal 1 game harus tetap aktif
  return valid.length < GAME_ORDER.length ? valid : [];
}

function readLocalPreferences(): UserPreferencesState {
  if (typeof window === 'undefined') return DEFAULT_PREFERENCES;
  let hiatusGames: GameId[] = [];
  let customQuickLinks: QuickLinkItem[] = [];
  let quickLinkOverrides: QuickLinkBuiltinOverrides =
    EMPTY_QUICK_LINK_OVERRIDES;
  let hiddenPanels: DashboardPanelId[] = [];
  let hideCompletedEvents = false;

  try {
    const rawHiatus = window.localStorage.getItem(HIATUS_STORAGE_KEY);
    if (rawHiatus) hiatusGames = sanitizeHiatusGames(JSON.parse(rawHiatus));
  } catch {
    // ignore
  }
  try {
    const rawLinks = window.localStorage.getItem(QUICK_LINKS_STORAGE_KEY);
    if (rawLinks) {
      customQuickLinks = sanitizeCustomQuickLinks(JSON.parse(rawLinks));
    }
  } catch {
    // ignore
  }
  try {
    const rawOverrides = window.localStorage.getItem(
      QUICK_LINK_OVERRIDES_STORAGE_KEY
    );
    if (rawOverrides) {
      quickLinkOverrides = sanitizeQuickLinkOverrides(JSON.parse(rawOverrides));
    }
  } catch {
    // ignore
  }
  try {
    const rawHidden = window.localStorage.getItem(HIDDEN_PANELS_STORAGE_KEY);
    if (rawHidden) {
      hiddenPanels = sanitizeHiddenPanels(JSON.parse(rawHidden));
    }
  } catch {
    // ignore
  }
  try {
    const rawHideCompleted = window.localStorage.getItem(
      TIMELINE_HIDE_COMPLETED_STORAGE_KEY
    );
    if (rawHideCompleted === '1' || rawHideCompleted === 'true') {
      hideCompletedEvents = true;
    }
  } catch {
    // ignore
  }

  return {
    hiatusGames,
    customQuickLinks,
    quickLinkOverrides,
    hiddenPanels,
    hideCompletedEvents,
  };
}

function writeLocalPreferences(prefs: UserPreferencesState): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(
      HIATUS_STORAGE_KEY,
      JSON.stringify(prefs.hiatusGames)
    );
    window.localStorage.setItem(
      QUICK_LINKS_STORAGE_KEY,
      JSON.stringify(prefs.customQuickLinks)
    );
    window.localStorage.setItem(
      QUICK_LINK_OVERRIDES_STORAGE_KEY,
      JSON.stringify(prefs.quickLinkOverrides)
    );
    window.localStorage.setItem(
      HIDDEN_PANELS_STORAGE_KEY,
      JSON.stringify(prefs.hiddenPanels)
    );
    window.localStorage.setItem(
      TIMELINE_HIDE_COMPLETED_STORAGE_KEY,
      prefs.hideCompletedEvents ? '1' : '0'
    );
  } catch {
    // ignore storage quota errors
  }
}

function hasAnyCustomPreference(prefs: UserPreferencesState): boolean {
  return (
    prefs.hiatusGames.length > 0 ||
    prefs.customQuickLinks.length > 0 ||
    prefs.quickLinkOverrides.hiddenIds.length > 0 ||
    Object.keys(prefs.quickLinkOverrides.edited).length > 0 ||
    prefs.hiddenPanels.length > 0 ||
    prefs.hideCompletedEvents
  );
}

export interface UseUserPreferencesResult extends UserPreferencesState {
  prefsLoaded: boolean;
  cloudSynced: boolean;
  toggleHiatusGame: (gameId: GameId) => GameId[];
  addCustomQuickLink: (
    link: Omit<QuickLinkItem, 'id' | 'category' | 'isCustom'>
  ) => void;
  editQuickLink: (
    item: QuickLinkItem,
    updated: Omit<QuickLinkItem, 'id' | 'category' | 'isCustom'>
  ) => void;
  deleteQuickLink: (item: QuickLinkItem) => void;
  resetBuiltinQuickLinks: () => void;
  toggleHiddenPanel: (panelId: DashboardPanelId) => void;
  resetHiddenPanels: () => void;
  toggleHideCompletedEvents: () => void;
  setHideCompletedEvents: (next: boolean) => void;
  replacePreferences: (patch: Partial<UserPreferencesState>) => void;
}

export function useUserPreferences(
  canSyncCloud: boolean
): UseUserPreferencesResult {
  const [prefs, setPrefs] = useState<UserPreferencesState>(DEFAULT_PREFERENCES);
  const [prefsLoaded, setPrefsLoaded] = useState(false);
  const [cloudSynced, setCloudSynced] = useState(false);
  const prefsRef = useRef<UserPreferencesState>(DEFAULT_PREFERENCES);
  const migratedLocalRef = useRef(false);
  const mode: 'firestore' | 'local' = canSyncCloud && db ? 'firestore' : 'local';

  useEffect(() => {
    prefsRef.current = prefs;
  }, [prefs]);

  const persistToCloud = useCallback(
    async (next: UserPreferencesState) => {
      if (mode !== 'firestore' || !db) return;
      try {
        await setDoc(doc(db, 'user_preferences', 'default'), {
          hiatusGames: next.hiatusGames,
          customQuickLinks: next.customQuickLinks,
          quickLinkOverrides: next.quickLinkOverrides,
          hiddenPanels: next.hiddenPanels,
          hideCompletedEvents: next.hideCompletedEvents,
          updatedAt: Timestamp.fromMillis(Date.now()),
        });
      } catch (err) {
        logFirestoreError(err, OperationType.WRITE, 'user_preferences/default');
      }
    },
    [mode]
  );

  // Hydrate localStorage terlebih dahulu saat mount
  useEffect(() => {
    let cancelled = false;
    const timer = setTimeout(() => {
      if (cancelled) return;
      const local = readLocalPreferences();
      setPrefs(local);
      prefsRef.current = local;
      setPrefsLoaded(true);
    }, 0);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, []);

  // Sinkronisasi real-time Firestore untuk owner
  useEffect(() => {
    if (mode !== 'firestore' || !db) {
      const resetTimer = setTimeout(() => setCloudSynced(false), 0);
      return () => clearTimeout(resetTimer);
    }

    const ref = doc(db, 'user_preferences', 'default');
    const unsub = onSnapshot(
      ref,
      (snap) => {
        if (snap.exists()) {
          const data = snap.data();
          const remote: UserPreferencesState = {
            hiatusGames: sanitizeHiatusGames(data.hiatusGames),
            customQuickLinks: sanitizeCustomQuickLinks(data.customQuickLinks),
            quickLinkOverrides: sanitizeQuickLinkOverrides(
              data.quickLinkOverrides
            ),
            hiddenPanels: sanitizeHiddenPanels(data.hiddenPanels),
            hideCompletedEvents: Boolean(data.hideCompletedEvents),
          };
          setPrefs(remote);
          prefsRef.current = remote;
          writeLocalPreferences(remote);
          setCloudSynced(true);
          setPrefsLoaded(true);
        } else {
          // Dokumen cloud belum ada — migrasi sekali dari localStorage jika ada isi
          setCloudSynced(true);
          if (!migratedLocalRef.current) {
            migratedLocalRef.current = true;
            const local = readLocalPreferences();
            if (hasAnyCustomPreference(local)) {
              void persistToCloud(local);
            }
          }
        }
      },
      (err) => {
        logFirestoreError(err, OperationType.GET, 'user_preferences/default');
        setCloudSynced(false);
      }
    );

    return () => unsub();
  }, [mode, persistToCloud]);

  const applyUpdate = useCallback(
    (updater: (prev: UserPreferencesState) => UserPreferencesState) => {
      const next = updater(prefsRef.current);
      prefsRef.current = next;
      setPrefs(next);
      writeLocalPreferences(next);
      void persistToCloud(next);
      return next;
    },
    [persistToCloud]
  );

  const toggleHiatusGame = useCallback(
    (gameId: GameId): GameId[] => {
      const next = applyUpdate((prev) => {
        const exists = prev.hiatusGames.includes(gameId);
        const hiatusGames = exists
          ? prev.hiatusGames.filter((id) => id !== gameId)
          : prev.hiatusGames.length >= GAME_ORDER.length - 1
            ? prev.hiatusGames
            : [...prev.hiatusGames, gameId];
        return { ...prev, hiatusGames };
      });
      return next.hiatusGames;
    },
    [applyUpdate]
  );

  const addCustomQuickLink = useCallback(
    (link: Omit<QuickLinkItem, 'id' | 'category' | 'isCustom'>) => {
      applyUpdate((prev) => {
        const newItem: QuickLinkItem = {
          ...link,
          id: `custom_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          category: 'custom',
          isCustom: true,
        };
        return {
          ...prev,
          customQuickLinks: [...prev.customQuickLinks, newItem].slice(0, 30),
        };
      });
    },
    [applyUpdate]
  );

  const editQuickLink = useCallback(
    (
      item: QuickLinkItem,
      updated: Omit<QuickLinkItem, 'id' | 'category' | 'isCustom'>
    ) => {
      applyUpdate((prev) => {
        if (item.isCustom) {
          return {
            ...prev,
            customQuickLinks: prev.customQuickLinks.map((entry) =>
              entry.id === item.id
                ? {
                    ...entry,
                    gameId: updated.gameId,
                    label: updated.label,
                    url: updated.url,
                  }
                : entry
            ),
          };
        }
        return {
          ...prev,
          quickLinkOverrides: {
            ...prev.quickLinkOverrides,
            edited: {
              ...prev.quickLinkOverrides.edited,
              [item.id]: {
                gameId: updated.gameId,
                label: updated.label,
                url: updated.url,
              },
            },
          },
        };
      });
    },
    [applyUpdate]
  );

  const deleteQuickLink = useCallback(
    (item: QuickLinkItem) => {
      applyUpdate((prev) => {
        if (item.isCustom) {
          return {
            ...prev,
            customQuickLinks: prev.customQuickLinks.filter(
              (entry) => entry.id !== item.id
            ),
          };
        }
        const nextHidden = prev.quickLinkOverrides.hiddenIds.includes(item.id)
          ? prev.quickLinkOverrides.hiddenIds
          : [...prev.quickLinkOverrides.hiddenIds, item.id];
        return {
          ...prev,
          quickLinkOverrides: {
            ...prev.quickLinkOverrides,
            hiddenIds: nextHidden,
          },
        };
      });
    },
    [applyUpdate]
  );

  const resetBuiltinQuickLinks = useCallback(() => {
    applyUpdate((prev) => ({
      ...prev,
      quickLinkOverrides: EMPTY_QUICK_LINK_OVERRIDES,
    }));
  }, [applyUpdate]);

  const toggleHiddenPanel = useCallback(
    (panelId: DashboardPanelId) => {
      applyUpdate((prev) => {
        const exists = prev.hiddenPanels.includes(panelId);
        const hiddenPanels = exists
          ? prev.hiddenPanels.filter((id) => id !== panelId)
          : [...prev.hiddenPanels, panelId];
        return { ...prev, hiddenPanels };
      });
    },
    [applyUpdate]
  );

  const resetHiddenPanels = useCallback(() => {
    applyUpdate((prev) => ({
      ...prev,
      hiddenPanels: [],
    }));
  }, [applyUpdate]);

  const toggleHideCompletedEvents = useCallback(() => {
    applyUpdate((prev) => ({
      ...prev,
      hideCompletedEvents: !prev.hideCompletedEvents,
    }));
  }, [applyUpdate]);

  const setHideCompletedEvents = useCallback(
    (next: boolean) => {
      applyUpdate((prev) => ({
        ...prev,
        hideCompletedEvents: Boolean(next),
      }));
    },
    [applyUpdate]
  );

  const replacePreferences = useCallback(
    (patch: Partial<UserPreferencesState>) => {
      applyUpdate((prev) => ({
        hiatusGames:
          patch.hiatusGames !== undefined
            ? sanitizeHiatusGames(patch.hiatusGames)
            : prev.hiatusGames,
        customQuickLinks:
          patch.customQuickLinks !== undefined
            ? sanitizeCustomQuickLinks(patch.customQuickLinks)
            : prev.customQuickLinks,
        quickLinkOverrides:
          patch.quickLinkOverrides !== undefined
            ? sanitizeQuickLinkOverrides(patch.quickLinkOverrides)
            : prev.quickLinkOverrides,
        hiddenPanels:
          patch.hiddenPanels !== undefined
            ? sanitizeHiddenPanels(patch.hiddenPanels)
            : prev.hiddenPanels,
        hideCompletedEvents:
          patch.hideCompletedEvents !== undefined
            ? Boolean(patch.hideCompletedEvents)
            : prev.hideCompletedEvents,
      }));
    },
    [applyUpdate]
  );

  return {
    ...prefs,
    prefsLoaded,
    cloudSynced,
    toggleHiatusGame,
    addCustomQuickLink,
    editQuickLink,
    deleteQuickLink,
    resetBuiltinQuickLinks,
    toggleHiddenPanel,
    resetHiddenPanels,
    toggleHideCompletedEvents,
    setHideCompletedEvents,
    replacePreferences,
  };
}
