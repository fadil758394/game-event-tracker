'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { computeLiveStamina } from '@/hooks/useDailySync';
import { GAME_ORDER, GAMES } from '@/lib/games';
import { formatWibTime } from '@/lib/time';
import { DailySyncResponse, GameEvent, GameId } from '@/types/event';

const PREFS_STORAGE_KEY = 'game-event-tracker-browser-alerts-v1';
const SENT_LOG_STORAGE_KEY = 'game-event-tracker-browser-alerts-sent-v1';

export type BrowserAlertPermission =
  | 'default'
  | 'granted'
  | 'denied'
  | 'unsupported';

export interface BrowserAlertPrefs {
  enabled: boolean;
  /** Kirim pengingat ketika stamina penuh atau sisa waktu <= nilai ini (menit) */
  staminaLeadMinutes: number;
  /** Kirim pengingat ketika event belum selesai berakhir dalam <= nilai ini (jam) */
  eventLeadHours: number;
}

const DEFAULT_PREFS: BrowserAlertPrefs = {
  enabled: false,
  staminaLeadMinutes: 60,
  eventLeadHours: 3,
};

function readPrefs(): BrowserAlertPrefs {
  try {
    const raw = window.localStorage.getItem(PREFS_STORAGE_KEY);
    if (!raw) return DEFAULT_PREFS;
    const parsed = JSON.parse(raw) as Partial<BrowserAlertPrefs>;
    return {
      enabled: Boolean(parsed.enabled),
      staminaLeadMinutes:
        typeof parsed.staminaLeadMinutes === 'number' &&
        parsed.staminaLeadMinutes >= 15 &&
        parsed.staminaLeadMinutes <= 360
          ? Math.round(parsed.staminaLeadMinutes)
          : DEFAULT_PREFS.staminaLeadMinutes,
      eventLeadHours:
        typeof parsed.eventLeadHours === 'number' &&
        parsed.eventLeadHours >= 1 &&
        parsed.eventLeadHours <= 48
          ? Math.round(parsed.eventLeadHours)
          : DEFAULT_PREFS.eventLeadHours,
    };
  } catch {
    return DEFAULT_PREFS;
  }
}

function readSentLog(): Record<string, number> {
  try {
    const raw = window.localStorage.getItem(SENT_LOG_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, number>;
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function writeSentLog(log: Record<string, number>, nowMs: number): void {
  try {
    const cutoff = nowMs - 7 * 24 * 60 * 60 * 1000;
    const pruned: Record<string, number> = {};
    for (const [k, ts] of Object.entries(log)) {
      if (typeof ts === 'number' && ts >= cutoff) {
        pruned[k] = ts;
      }
    }
    window.localStorage.setItem(SENT_LOG_STORAGE_KEY, JSON.stringify(pruned));
  } catch {
    // ignore storage quota errors
  }
}

async function dispatchBrowserNotification(
  title: string,
  body: string,
  tag: string
): Promise<boolean> {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return false;
  }
  if (Notification.permission !== 'granted') return false;

  const options: NotificationOptions = {
    body,
    tag,
    icon: '/icons/icon-192x192.png',
    badge: '/icons/icon-192x192.png',
    data: { url: '/' },
  };

  try {
    if ('serviceWorker' in navigator) {
      const reg = await navigator.serviceWorker.getRegistration();
      if (reg && typeof reg.showNotification === 'function') {
        await reg.showNotification(title, options);
        return true;
      }
    }
  } catch {
    // fallback ke Notification API standar
  }

  try {
    new Notification(title, options);
    return true;
  } catch {
    return false;
  }
}

export interface UseBrowserAlertsOptions {
  now: number;
  selectedGames: GameId[];
  events: GameEvent[];
  syncData: DailySyncResponse | null;
}

export interface UseBrowserAlertsResult {
  permission: BrowserAlertPermission;
  prefs: BrowserAlertPrefs;
  toggleEnabled: () => Promise<boolean>;
  updatePrefs: (patch: Partial<BrowserAlertPrefs>) => void;
  sendTestNotification: () => Promise<boolean>;
}

export function useBrowserAlerts({
  now,
  selectedGames,
  events,
  syncData,
}: UseBrowserAlertsOptions): UseBrowserAlertsResult {
  const [permission, setPermission] =
    useState<BrowserAlertPermission>('default');
  const [prefs, setPrefs] = useState<BrowserAlertPrefs>(DEFAULT_PREFS);
  const lastCheckMinuteRef = useRef<number>(0);

  // Hydrate permission & prefs di client setelah mount (React 19 compliant)
  useEffect(() => {
    const timer = setTimeout(() => {
      if (typeof window === 'undefined' || !('Notification' in window)) {
        setPermission('unsupported');
      } else {
        setPermission(Notification.permission as BrowserAlertPermission);
      }
      setPrefs(readPrefs());
    }, 0);
    return () => clearTimeout(timer);
  }, []);

  const persistPrefs = useCallback((next: BrowserAlertPrefs) => {
    setPrefs(next);
    try {
      window.localStorage.setItem(PREFS_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // ignore
    }
  }, []);

  const updatePrefs = useCallback(
    (patch: Partial<BrowserAlertPrefs>) => {
      setPrefs((prev) => {
        const next: BrowserAlertPrefs = {
          ...prev,
          ...patch,
        };
        try {
          window.localStorage.setItem(PREFS_STORAGE_KEY, JSON.stringify(next));
        } catch {
          // ignore
        }
        return next;
      });
    },
    []
  );

  const toggleEnabled = useCallback(async (): Promise<boolean> => {
    if (typeof window === 'undefined' || !('Notification' in window)) {
      setPermission('unsupported');
      return false;
    }

    if (prefs.enabled) {
      persistPrefs({ ...prefs, enabled: false });
      return false;
    }

    let currentPerm: NotificationPermission = Notification.permission;
    if (currentPerm === 'default') {
      try {
        currentPerm = await Notification.requestPermission();
      } catch {
        currentPerm = 'denied';
      }
    }
    setPermission(currentPerm as BrowserAlertPermission);

    if (currentPerm === 'granted') {
      persistPrefs({ ...prefs, enabled: true });
      return true;
    }

    persistPrefs({ ...prefs, enabled: false });
    return false;
  }, [persistPrefs, prefs]);

  const sendTestNotification = useCallback(async (): Promise<boolean> => {
    if (typeof window === 'undefined' || !('Notification' in window)) {
      return false;
    }
    let currentPerm: NotificationPermission = Notification.permission;
    if (currentPerm === 'default') {
      try {
        currentPerm = await Notification.requestPermission();
      } catch {
        currentPerm = 'denied';
      }
      setPermission(currentPerm as BrowserAlertPermission);
    }
    if (currentPerm !== 'granted') return false;

    return dispatchBrowserNotification(
      'Game Event Tracker — Notifikasi Aktif',
      'Pengingat stamina hampir penuh & event kritis (< 3 jam) sudah siap digunakan.',
      'game-event-tracker-test'
    );
  }, []);

  // Evaluasi pengingat tiap menit saat aktif & izin granted
  useEffect(() => {
    if (!prefs.enabled || permission !== 'granted' || now <= 0) return;

    const currentMinute = Math.floor(now / 60_000);
    if (currentMinute === lastCheckMinuteRef.current) return;
    lastCheckMinuteRef.current = currentMinute;

    const sentLog = readSentLog();
    let changed = false;

    // 1. Cek Stamina hampir penuh / sudah penuh
    if (syncData) {
      const leadMs = prefs.staminaLeadMinutes * 60_000;
      for (const gameId of GAME_ORDER) {
        if (!selectedGames.includes(gameId)) continue;
        const status = syncData.games[gameId];
        if (!status || status.status !== 'ok' || !status.stamina) continue;

        const live = computeLiveStamina(status.stamina, now);
        if (live.isFull || live.remainingMs <= leadMs) {
          // Deduplikasi per siklus fullAtMs (dibulatkan ke 30 menit agar stabil)
          const bucket = status.stamina.fullAtMs
            ? Math.round(status.stamina.fullAtMs / (30 * 60_000))
            : Math.floor(now / (4 * 60 * 60_000));
          const key = `stamina_${gameId}_${bucket}`;

          if (!sentLog[key]) {
            sentLog[key] = now;
            changed = true;
            const game = GAMES[gameId];
            const title = live.isFull
              ? `⚡ ${game.shortName}: ${status.stamina.label} PENUH!`
              : `⚡ ${game.shortName}: ${status.stamina.label} hampir penuh`;
            const body = live.isFull
              ? `${status.stamina.label} sudah ${live.current}/${live.max}. Saatnya login dan pakai stamina!`
              : `${live.current}/${live.max} — akan penuh sekitar pukul ${
                  status.stamina.fullAtMs
                    ? formatWibTime(status.stamina.fullAtMs)
                    : 'sebentar lagi'
                } WIB.`;
            void dispatchBrowserNotification(title, body, key);
          }
        }
      }
    }

    // 2. Cek Event kritis belum selesai (non-banner)
    const eventLeadMs = prefs.eventLeadHours * 60 * 60_000;
    for (const ev of events) {
      if (ev.completed || ev.isHidden || ev.category === 'banner') continue;
      if (!selectedGames.includes(ev.gameId)) continue;
      const remainingMs = ev.endTime - now;
      if (remainingMs > 0 && remainingMs <= eventLeadMs) {
        const key = `event_${ev.id}_${Math.floor(ev.endTime / 60_000)}`;
        if (!sentLog[key]) {
          sentLog[key] = now;
          changed = true;
          const game = GAMES[ev.gameId];
          const mins = Math.max(1, Math.round(remainingMs / 60_000));
          const remText =
            mins >= 60
              ? `${Math.floor(mins / 60)} jam ${mins % 60} menit lagi`
              : `${mins} menit lagi`;
          void dispatchBrowserNotification(
            `⏳ [${game.shortName}] Event segera berakhir!`,
            `${ev.title} berakhir dalam ${remText}.`,
            key
          );
        }
      }
    }

    if (changed) {
      writeSentLog(sentLog, now);
    }
  }, [events, now, permission, prefs, selectedGames, syncData]);

  return {
    permission,
    prefs,
    toggleEnabled,
    updatePrefs,
    sendTestNotification,
  };
}
