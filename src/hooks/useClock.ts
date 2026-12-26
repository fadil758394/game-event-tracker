'use client';

import { useEffect, useState } from 'react';

/**
 * Clock bertempo lambat (default 60 detik) untuk level dashboard agar komponen berat
 * tidak ikut re-render setiap detik. Diinisialisasi di client via setTimeout(0)
 * agar aman terhadap prerender Next.js 16 & ESLint react-hooks/set-state-in-effect.
 */
export function useMinuteClock(intervalMs = 60_000): number {
  const [now, setNow] = useState<number>(0);

  useEffect(() => {
    const initialTick = setTimeout(() => {
      setNow(Date.now());
    }, 0);

    const timer = setInterval(() => {
      setNow(Date.now());
    }, intervalMs);

    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        setNow(Date.now());
      }
    };

    document.addEventListener('visibilitychange', handleVisibility);
    return () => {
      clearTimeout(initialTick);
      clearInterval(timer);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [intervalMs]);

  return now;
}

/**
 * Ticker 1-detik terisolasi khusus untuk komponen yang menampilkan countdown detik
 * atau jam WIB real-time (Header, PriorityPanel, DailyResetPanel).
 */
export function useLiveSecond(fallbackNow = 0, enabled = true): number {
  const [liveNow, setLiveNow] = useState<number>(fallbackNow);

  useEffect(() => {
    if (!enabled) return;

    const initialTick = setTimeout(() => {
      setLiveNow(Date.now());
    }, 0);

    const timer = setInterval(() => {
      setLiveNow(Date.now());
    }, 1000);

    return () => {
      clearTimeout(initialTick);
      clearInterval(timer);
    };
  }, [enabled]);

  return liveNow > 0 ? liveNow : fallbackNow;
}
