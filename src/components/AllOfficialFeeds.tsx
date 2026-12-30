'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { doc, onSnapshot } from 'firebase/firestore';
import {
  AtSign,
  Camera,
  ExternalLink,
  Globe,
  LayoutGrid,
  Newspaper,
  Play,
  RefreshCw,
  Repeat2,
  Tv,
} from 'lucide-react';
import { MasonryGrid } from '@/components/MasonryGrid';
import { db } from '@/lib/firebase';
import { GAMES, GAME_ORDER } from '@/lib/games';
import { FacebookPostItem } from '@/lib/monidFacebook';
import { InstagramPostItem } from '@/lib/monidInstagram';
import { XPostItem, isOfficialXPostForGame } from '@/lib/monidX';
import { YoutubeVideoItem, formatVideoDuration } from '@/lib/monidYoutube';
import { formatWibDateTime } from '@/lib/time';
import { GameId, OfficialNewsItem } from '@/types/event';

interface AllOfficialFeedsProps {
  selectedGames: GameId[];
  searchQuery: string;
}

type UnifiedSource = 'news' | 'x' | 'instagram' | 'youtube' | 'facebook';

interface UnifiedFeedItem {
  key: string;
  source: UnifiedSource;
  gameId: GameId;
  title: string | null;
  text: string | null;
  url: string;
  imageUrl: string | null;
  authorLabel: string;
  publishedAtMs: number | null;
  publishedLabel: string | null;
  isRepost?: boolean;
  durationLabel?: string | null;
}

const SOURCE_META: Record<
  UnifiedSource,
  {
    label: string;
    icon: typeof Newspaper;
    badgeClass: string;
  }
> = {
  news: {
    label: 'Berita Resmi',
    icon: Newspaper,
    badgeClass: 'border-emerald-500/35 bg-emerald-500/15 text-emerald-300',
  },
  x: {
    label: 'X JP',
    icon: AtSign,
    badgeClass: 'border-sky-500/35 bg-sky-500/15 text-sky-300',
  },
  instagram: {
    label: 'IG',
    icon: Camera,
    badgeClass: 'border-pink-500/35 bg-pink-500/15 text-pink-300',
  },
  youtube: {
    label: 'YouTube',
    icon: Tv,
    badgeClass: 'border-rose-500/35 bg-rose-500/15 text-rose-300',
  },
  facebook: {
    label: 'Facebook ID',
    icon: Globe,
    badgeClass: 'border-blue-500/35 bg-blue-500/15 text-blue-300',
  },
};

const INITIAL_VISIBLE_COUNT = 24;
const LOAD_MORE_STEP = 24;
const ALL_SOURCES: UnifiedSource[] = ['news', 'x', 'instagram', 'youtube', 'facebook'];

function parseTimestampMs(raw: string | number | null | undefined): number | null {
  if (typeof raw === 'number' && Number.isFinite(raw)) return raw;
  if (typeof raw === 'string' && raw.trim()) {
    const parsed = Date.parse(raw);
    if (Number.isFinite(parsed)) return parsed;
  }
  return null;
}

function formatPublished(
  ms: number | null,
  fallbackRaw?: string | null
): string | null {
  if (ms !== null) return formatWibDateTime(ms);
  return fallbackRaw?.trim() || null;
}

export function AllOfficialFeeds({
  selectedGames,
  searchQuery,
}: AllOfficialFeedsProps) {
  const [newsItems, setNewsItems] = useState<OfficialNewsItem[]>([]);
  const [xItems, setXItems] = useState<XPostItem[]>([]);
  const [igItems, setIgItems] = useState<InstagramPostItem[]>([]);
  const [ytItems, setYtItems] = useState<YoutubeVideoItem[]>([]);
  const [fbItems, setFbItems] = useState<FacebookPostItem[]>([]);

  const [newsLoading, setNewsLoading] = useState<boolean>(true);
  const [refreshing, setRefreshing] = useState<boolean>(false);
  const [activeGameFilter, setActiveGameFilter] = useState<GameId | 'all'>(
    'all'
  );
  const [activeSources, setActiveSources] = useState<UnifiedSource[]>(ALL_SOURCES);
  const [visibleCount, setVisibleCount] = useState<number>(INITIAL_VISIBLE_COUNT);
  const [failedImages, setFailedImages] = useState<Record<string, boolean>>({});

  const toggleSource = useCallback((source: UnifiedSource) => {
    setActiveSources((prev) => {
      if (prev.includes(source)) {
        if (prev.length === 1) return prev;
        return prev.filter((s) => s !== source);
      }
      return [...prev, source];
    });
    setVisibleCount(INITIAL_VISIBLE_COUNT);
  }, []);

  const fetchNews = useCallback(async (noStore: boolean) => {
    const res = await fetch('/api/news', {
      cache: noStore ? 'no-store' : 'default',
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = (await res.json()) as { items?: OfficialNewsItem[] };
    return Array.isArray(data.items) ? data.items : [];
  }, []);

  useEffect(() => {
    let cancelled = false;
    fetchNews(false)
      .then((items) => {
        if (!cancelled) setNewsItems(items);
      })
      .catch(() => {
        // Biarkan feed sosial lain tetap tampil meski /api/news gagal
      })
      .finally(() => {
        if (!cancelled) setNewsLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [fetchNews]);

  useEffect(() => {
    if (!db) return;
    let cancelled = false;

    const unsubX = onSnapshot(
      doc(db, 'social_feeds', 'x'),
      (snap) => {
        if (cancelled || !snap.exists()) return;
        const data = snap.data();
        const raw = Array.isArray(data.items) ? (data.items as XPostItem[]) : [];
        setXItems(raw.filter((item) => isOfficialXPostForGame(item)));
      },
      () => {}
    );

    const unsubIg = onSnapshot(
      doc(db, 'social_feeds', 'instagram'),
      (snap) => {
        if (cancelled || !snap.exists()) return;
        const data = snap.data();
        setIgItems(
          Array.isArray(data.items) ? (data.items as InstagramPostItem[]) : []
        );
      },
      () => {}
    );

    const unsubYt = onSnapshot(
      doc(db, 'social_feeds', 'youtube'),
      (snap) => {
        if (cancelled || !snap.exists()) return;
        const data = snap.data();
        setYtItems(
          Array.isArray(data.items) ? (data.items as YoutubeVideoItem[]) : []
        );
      },
      () => {}
    );

    const unsubFb = onSnapshot(
      doc(db, 'social_feeds', 'facebook'),
      (snap) => {
        if (cancelled || !snap.exists()) return;
        const data = snap.data();
        setFbItems(
          Array.isArray(data.items) ? (data.items as FacebookPostItem[]) : []
        );
      },
      () => {}
    );

    return () => {
      cancelled = true;
      unsubX();
      unsubIg();
      unsubYt();
      unsubFb();
    };
  }, []);

  const handleRefreshNews = async () => {
    setRefreshing(true);
    try {
      const fresh = await fetchNews(true);
      setNewsItems(fresh);
    } catch {
      // ignore
    } finally {
      setRefreshing(false);
    }
  };

  const unifiedItems = useMemo<UnifiedFeedItem[]>(() => {
    const combined: UnifiedFeedItem[] = [];

    for (const item of newsItems) {
      const ms = parseTimestampMs(item.publishedAt);
      combined.push({
        key: `news:${item.id}`,
        source: 'news',
        gameId: item.gameId,
        title: item.title,
        text: item.summary || null,
        url: item.url,
        imageUrl: item.imageUrl || null,
        authorLabel: item.sourceLabel || GAMES[item.gameId].name,
        publishedAtMs: ms,
        publishedLabel: formatPublished(ms),
      });
    }

    for (const item of xItems) {
      const ms = parseTimestampMs(item.publishedAt);
      combined.push({
        key: `x:${item.gameId}:${item.id}`,
        source: 'x',
        gameId: item.gameId,
        title: null,
        text: item.text || null,
        url: item.url,
        imageUrl: item.imageUrl || null,
        authorLabel: item.authorHandle ? `@${item.authorHandle}` : GAMES[item.gameId].name,
        publishedAtMs: ms,
        publishedLabel: formatPublished(ms, item.publishedAt),
        isRepost: item.isRetweet,
      });
    }

    for (const item of igItems) {
      const ms = parseTimestampMs(item.publishedAt);
      combined.push({
        key: `instagram:${item.gameId}:${item.id}`,
        source: 'instagram',
        gameId: item.gameId,
        title: null,
        text: item.caption || null,
        url: item.url,
        imageUrl: item.imageUrl || null,
        authorLabel: item.handle ? `@${item.handle}` : GAMES[item.gameId].name,
        publishedAtMs: ms,
        publishedLabel: formatPublished(ms, item.publishedAt),
      });
    }

    for (const item of ytItems) {
      if (!item.gameId) continue;
      const ms = parseTimestampMs(item.publishedAt);
      combined.push({
        key: `youtube:${item.gameId}:${item.id}`,
        source: 'youtube',
        gameId: item.gameId,
        title: item.title,
        text: null,
        url: item.url,
        imageUrl: item.thumbnailUrl || null,
        authorLabel: item.channelName || GAMES[item.gameId].name,
        publishedAtMs: ms,
        publishedLabel: formatPublished(ms, item.publishedAt),
        durationLabel: formatVideoDuration(item.durationSeconds),
      });
    }

    for (const item of fbItems) {
      const ms = parseTimestampMs(item.publishedAt);
      combined.push({
        key: `facebook:${item.gameId}:${item.id}`,
        source: 'facebook',
        gameId: item.gameId,
        title: null,
        text: item.text || null,
        url: item.url,
        imageUrl: item.imageUrl || null,
        authorLabel: item.pageName || GAMES[item.gameId].name,
        publishedAtMs: ms,
        publishedLabel: formatPublished(ms, item.publishedAt),
      });
    }

    combined.sort((a, b) => {
      if (a.publishedAtMs !== null && b.publishedAtMs !== null) {
        return b.publishedAtMs - a.publishedAtMs;
      }
      if (b.publishedAtMs !== null) return 1;
      if (a.publishedAtMs !== null) return -1;
      return 0;
    });

    return combined;
  }, [newsItems, xItems, igItems, ytItems, fbItems]);

  const visibleGameIds = useMemo(
    () => GAME_ORDER.filter((id) => selectedGames.includes(id)),
    [selectedGames]
  );

  const normalizedSearch = searchQuery.trim().toLowerCase();

  const filteredItems = useMemo(() => {
    return unifiedItems.filter((item) => {
      if (!selectedGames.includes(item.gameId)) return false;
      if (!activeSources.includes(item.source)) return false;
      if (activeGameFilter !== 'all' && item.gameId !== activeGameFilter) {
        return false;
      }
      if (normalizedSearch) {
        const game = GAMES[item.gameId];
        const sourceLabel = SOURCE_META[item.source].label;
        const haystack = `${game.name} ${sourceLabel} ${item.authorLabel} ${item.title ?? ''} ${item.text ?? ''}`.toLowerCase();
        if (!haystack.includes(normalizedSearch)) return false;
      }
      return true;
    });
  }, [unifiedItems, selectedGames, activeSources, activeGameFilter, normalizedSearch]);

  const displayedItems = useMemo(
    () => filteredItems.slice(0, visibleCount),
    [filteredItems, visibleCount]
  );

  const hasMore = filteredItems.length > visibleCount;

  return (
    <div className="space-y-3">
      {/* Bar filter game, sumber & tombol muat ulang */}
      <div className="space-y-2 rounded-xl border border-slate-800/70 bg-slate-950/60 px-3 py-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => {
                setActiveGameFilter('all');
                setVisibleCount(INITIAL_VISIBLE_COUNT);
              }}
              className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-semibold transition ${
                activeGameFilter === 'all'
                  ? 'border-sky-500/50 bg-sky-500/15 text-sky-200'
                  : 'border-slate-800 bg-slate-900/70 text-slate-400 hover:border-slate-700 hover:text-slate-200'
              }`}
            >
              <LayoutGrid className="h-3 w-3" />
              Semua Game ({filteredItems.length})
            </button>

            {visibleGameIds.map((id) => {
              const cfg = GAMES[id];
              const active = activeGameFilter === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => {
                    setActiveGameFilter(id);
                    setVisibleCount(INITIAL_VISIBLE_COUNT);
                  }}
                  className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-medium transition ${
                    active
                      ? 'border-slate-600 bg-slate-800 text-slate-100'
                      : 'border-slate-800 bg-slate-900/70 text-slate-400 hover:border-slate-700 hover:text-slate-200'
                  }`}
                >
                  <span className={`h-1.5 w-1.5 rounded-full ${cfg.dotClass}`} />
                  {cfg.shortName}
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={handleRefreshNews}
            disabled={refreshing}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-800 bg-slate-900/80 px-2.5 py-1 text-[11px] font-medium text-slate-300 transition hover:border-slate-700 hover:text-white disabled:opacity-50"
          >
            <RefreshCw
              className={`h-3 w-3 ${refreshing ? 'animate-spin' : ''}`}
            />
            Muat Ulang
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 border-t border-slate-800/60 pt-2">
          <span className="mr-1 text-[10px] font-medium uppercase tracking-wide text-slate-500">
            Sumber:
          </span>
          {ALL_SOURCES.map((src) => {
            const meta = SOURCE_META[src];
            const Icon = meta.icon;
            const active = activeSources.includes(src);
            return (
              <button
                key={src}
                type="button"
                onClick={() => toggleSource(src)}
                aria-pressed={active}
                className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-semibold transition ${
                  active
                    ? meta.badgeClass
                    : 'border-slate-800 bg-slate-900/40 text-slate-500 opacity-60 hover:opacity-100'
                }`}
              >
                <Icon className="h-2.5 w-2.5" />
                {meta.label}
              </button>
            );
          })}
          {activeSources.length < ALL_SOURCES.length && (
            <button
              type="button"
              onClick={() => {
                setActiveSources(ALL_SOURCES);
                setVisibleCount(INITIAL_VISIBLE_COUNT);
              }}
              className="ml-1 text-[10px] font-semibold text-sky-400 transition hover:text-sky-300"
            >
              Reset
            </button>
          )}
        </div>
      </div>

      {newsLoading && displayedItems.length === 0 ? (
        <div className="grid grid-cols-1 gap-3.5 md:grid-cols-2">
          {[1, 2, 3, 4].map((n) => (
            <div
              key={n}
              className="h-44 animate-pulse rounded-xl border border-slate-800/80 bg-slate-900/50"
            />
          ))}
        </div>
      ) : displayedItems.length === 0 ? (
        <div className="flex flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-slate-800 bg-slate-950/40 px-5 py-10 text-center">
          <LayoutGrid className="h-6 w-6 text-slate-500" />
          <p className="text-sm font-semibold text-slate-300">
            Belum ada konten yang cocok
          </p>
          <p className="text-xs text-slate-500">
            Coba ubah filter game atau kata kunci pencarian.
          </p>
        </div>
      ) : (
        <>
          <MasonryGrid
            items={displayedItems}
            getKey={(item) => item.key}
            renderItem={(item) => {
              const game = GAMES[item.gameId];
              const sourceMeta = SOURCE_META[item.source];
              const SourceIcon = sourceMeta.icon;
              const showImage = Boolean(item.imageUrl && !failedImages[item.key]);

              return (
                <a
                  href={item.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="group flex flex-col overflow-hidden rounded-xl border border-slate-800/80 bg-slate-950/70 transition hover:border-slate-700 hover:bg-slate-900/80"
                >
                  {showImage && (
                    <div className="relative w-full overflow-hidden bg-slate-900/80">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={item.imageUrl!}
                        alt={item.title || item.text?.slice(0, 60) || sourceMeta.label}
                        loading="lazy"
                        referrerPolicy="no-referrer"
                        onError={() =>
                          setFailedImages((prev) => ({ ...prev, [item.key]: true }))
                        }
                        className="block h-auto w-full object-contain transition duration-300 group-hover:scale-[1.01]"
                      />
                      {item.source === 'youtube' && (
                        <div className="pointer-events-none absolute inset-0 flex items-center justify-center bg-black/20">
                          <span className="flex h-10 w-10 items-center justify-center rounded-full bg-rose-600/90 text-white shadow-lg">
                            <Play className="ml-0.5 h-4 w-4 fill-current" />
                          </span>
                        </div>
                      )}
                      {item.durationLabel && (
                        <span className="absolute right-2 bottom-2 rounded bg-black/80 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-white">
                          {item.durationLabel}
                        </span>
                      )}
                    </div>
                  )}

                  <div className="flex flex-1 flex-col gap-2 p-3.5">
                    <div className="flex flex-wrap items-center justify-between gap-1.5">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span
                          className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-semibold ${sourceMeta.badgeClass}`}
                        >
                          <SourceIcon className="h-2.5 w-2.5" />
                          {sourceMeta.label}
                        </span>
                        <span className="inline-flex items-center gap-1 rounded-full border border-slate-800 bg-slate-900 px-2 py-0.5 text-[10px] font-medium text-slate-300">
                          <span
                            className={`h-1.5 w-1.5 rounded-full ${game.dotClass}`}
                          />
                          {game.shortName}
                        </span>
                        {item.isRepost && (
                          <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/35 bg-emerald-500/10 px-2 py-0.5 text-[10px] font-medium text-emerald-300">
                            <Repeat2 className="h-2.5 w-2.5" />
                            Repost
                          </span>
                        )}
                      </div>

                      <ExternalLink className="h-3.5 w-3.5 shrink-0 text-slate-500 transition group-hover:text-slate-300" />
                    </div>

                    {item.title && (
                      <h3 className="line-clamp-2 text-xs font-semibold leading-snug text-slate-100 group-hover:text-white sm:text-sm">
                        {item.title}
                      </h3>
                    )}

                    {item.text && (
                      <p className="line-clamp-4 whitespace-pre-line text-xs leading-relaxed text-slate-300">
                        {item.text}
                      </p>
                    )}

                    <div className="mt-auto flex items-center justify-between gap-2 pt-1 text-[11px] text-slate-500">
                      <span className="truncate font-medium text-slate-400">
                        {item.authorLabel}
                      </span>
                      {item.publishedLabel && (
                        <span className="shrink-0 font-mono text-[10px]">
                          {item.publishedLabel}
                        </span>
                      )}
                    </div>
                  </div>
                </a>
              );
            }}
          />

          {hasMore && (
            <div className="flex justify-center pt-1">
              <button
                type="button"
                onClick={() => setVisibleCount((c) => c + LOAD_MORE_STEP)}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-800 bg-slate-900/80 px-4 py-2 text-xs font-semibold text-slate-200 transition hover:border-slate-700 hover:bg-slate-800"
              >
                Tampilkan Lebih Banyak ({filteredItems.length - visibleCount}{' '}
                tersisa)
              </button>
            </div>
          )}
        </>
      )}
    </div>
  );
}
