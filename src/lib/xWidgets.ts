import { GAMES, GAME_ORDER } from '@/lib/games';
import { GameId } from '@/types/event';

export interface ParsedXPostUrl {
  tweetId: string;
  authorHandle: string;
  canonicalUrl: string;
  detectedGameId: GameId | null;
}

const ALLOWED_X_HOSTS = new Set([
  'x.com',
  'www.x.com',
  'mobile.x.com',
  'twitter.com',
  'www.twitter.com',
  'mobile.twitter.com',
  'fxtwitter.com',
  'www.fxtwitter.com',
  'vxtwitter.com',
  'www.vxtwitter.com',
  'fixupx.com',
  'www.fixupx.com',
]);

/**
 * Parse a pasted X/Twitter status URL into a canonical x.com URL, tweet ID,
 * author handle, and optional auto-detected GameId.
 */
export function parseXPostUrl(rawInput: string): ParsedXPostUrl | null {
  const trimmed = rawInput.trim();
  if (!trimmed) return null;

  const withProtocol = /^https?:\/\//i.test(trimmed)
    ? trimmed
    : `https://${trimmed}`;

  let parsed: URL;
  try {
    parsed = new URL(withProtocol);
  } catch {
    return null;
  }

  const host = parsed.hostname.toLowerCase();
  if (!ALLOWED_X_HOSTS.has(host)) {
    return null;
  }

  // Supported paths:
  // /{handle}/status/{tweetId}
  // /{handle}/statuses/{tweetId}
  // /i/web/status/{tweetId}
  // /i/status/{tweetId}
  const segments = parsed.pathname.split('/').filter(Boolean);
  let tweetId = '';
  let authorHandle = '';

  const statusIdx = segments.findIndex(
    (seg) => seg.toLowerCase() === 'status' || seg.toLowerCase() === 'statuses'
  );

  if (statusIdx !== -1 && segments[statusIdx + 1]) {
    const candidateId = segments[statusIdx + 1].trim();
    if (/^[0-9]{1,25}$/.test(candidateId)) {
      tweetId = candidateId;
      if (statusIdx >= 1) {
        const candidateHandle = segments[statusIdx - 1];
        if (
          candidateHandle &&
          candidateHandle.toLowerCase() !== 'i' &&
          candidateHandle.toLowerCase() !== 'web' &&
          /^[A-Za-z0-9_]{1,50}$/.test(candidateHandle)
        ) {
          authorHandle = candidateHandle;
        }
      }
    }
  }

  if (!tweetId) return null;

  const canonicalUrl = authorHandle
    ? `https://x.com/${authorHandle}/status/${tweetId}`
    : `https://x.com/i/status/${tweetId}`;

  let detectedGameId: GameId | null = null;
  if (authorHandle) {
    const lowerHandle = authorHandle.toLowerCase();
    for (const id of GAME_ORDER) {
      if (GAMES[id].xHandle.toLowerCase() === lowerHandle) {
        detectedGameId = id;
        break;
      }
    }
  }

  return {
    tweetId,
    authorHandle,
    canonicalUrl,
    detectedGameId,
  };
}

export interface TwitterWidgetsApi {
  createTimeline: (
    dataSource: { sourceType: 'profile'; screenName: string },
    targetEl: HTMLElement,
    options?: Record<string, unknown>
  ) => Promise<HTMLElement | undefined>;
  createTweet: (
    tweetId: string,
    targetEl: HTMLElement,
    options?: Record<string, unknown>
  ) => Promise<HTMLElement | undefined>;
}

export interface TwttrGlobal {
  widgets?: TwitterWidgetsApi;
  ready?: (cb: (twttr: TwttrGlobal) => void) => void;
}

declare global {
  interface Window {
    twttr?: TwttrGlobal;
  }
}

const WIDGETS_SCRIPT_ID = 'x-platform-widgets-js';
const WIDGETS_SCRIPT_SRC = 'https://platform.twitter.com/widgets.js';

let widgetsLoaderPromise: Promise<TwitterWidgetsApi> | null = null;

/**
 * Lazily loads X's official widgets.js script once on the client.
 * Rejects cleanly on timeout or network/tracker blocking so callers can render fallbacks.
 */
export function loadTwitterWidgetsScript(
  timeoutMs = 8000
): Promise<TwitterWidgetsApi> {
  if (typeof window === 'undefined') {
    return Promise.reject(new Error('X widgets only run in the browser.'));
  }

  if (window.twttr?.widgets) {
    return Promise.resolve(window.twttr.widgets);
  }

  if (widgetsLoaderPromise) {
    return widgetsLoaderPromise;
  }

  widgetsLoaderPromise = new Promise<TwitterWidgetsApi>((resolve, reject) => {
    let settled = false;

    const finishResolve = (api: TwitterWidgetsApi) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      resolve(api);
    };

    const finishReject = (err: Error) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      // Reset cached promise on failure so the user can retry cleanly
      widgetsLoaderPromise = null;
      reject(err);
    };

    const timer = window.setTimeout(() => {
      finishReject(new Error('Timeout memuat widget X (kemungkinan diblokir browser/adblocker).'));
    }, timeoutMs);

    const resolveWhenReady = () => {
      if (window.twttr?.widgets) {
        finishResolve(window.twttr.widgets);
        return;
      }
      if (typeof window.twttr?.ready === 'function') {
        window.twttr.ready((twttr) => {
          if (twttr.widgets) {
            finishResolve(twttr.widgets);
          } else {
            finishReject(new Error('API widget X tidak tersedia.'));
          }
        });
        return;
      }
      finishReject(new Error('Script widget X gagal diinisialisasi.'));
    };

    const existing = document.getElementById(
      WIDGETS_SCRIPT_ID
    ) as HTMLScriptElement | null;

    if (existing) {
      if (window.twttr?.widgets) {
        finishResolve(window.twttr.widgets);
        return;
      }
      existing.addEventListener('load', resolveWhenReady, { once: true });
      existing.addEventListener(
        'error',
        () => finishReject(new Error('Gagal memuat script widget X.')),
        { once: true }
      );
      return;
    }

    const script = document.createElement('script');
    script.id = WIDGETS_SCRIPT_ID;
    script.src = WIDGETS_SCRIPT_SRC;
    script.async = true;
    script.charset = 'utf-8';
    script.onload = resolveWhenReady;
    script.onerror = () => {
      script.remove();
      finishReject(new Error('Gagal memuat script widget X.'));
    };
    document.body.appendChild(script);
  });

  return widgetsLoaderPromise;
}
