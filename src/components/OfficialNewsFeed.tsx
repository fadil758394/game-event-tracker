'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  ExternalLink,
  Newspaper,
  RefreshCw,
} from 'lucide-react';
import { MasonryGrid } from '@/components/MasonryGrid';
import { GAMES, GAME_ORDER } from '@/lib/games';
import { formatWibDateTime } from '@/lib/time';
import {
  GameId,
  OfficialNewsCategory,
  OfficialNewsItem,
} from '@/types/event';

interface OfficialNewsFeedProps {
  selectedGames: GameId[];
  searchQuery: string;
}

interface NewsApiResponse {
  items: OfficialNewsItem[];
  fetchedAt: number;
  sourceErrors: Partial<Record<GameId, string>>;
}

const NEWS_CATEGORY_META: Record<
  OfficialNewsCategory,
  { label: string; className: string }
> = {
  notice: {
    label: 'Pengumuman',
    className: 'border-sky-500/35 bg-sky-500/15 text-sky-300',
  },
  event: {
    label: 'Event',
    className: 'border-emerald-500/35 bg-emerald-500/15 text-emerald-300',
  },
  news: {
    label: 'Berita',
    className: 'border-slate-700 bg-slate-800/80 text-slate-300',
  },
};

export function OfficialNewsFeed({
  selectedGames,
  searchQuery,
}: OfficialNewsFeedProps) {
  const [items, setItems] = useState<OfficialNewsItem[]>([]);
  const [fetchedAt, setFetchedAt] = useState<number | null>(null);
  const [sourceErrors, setSourceErrors] = useState<
    Partial<Record<GameId, string>>
  >({});
  const [loading, setLoading] = useState<boolean>(true);
  const [refreshing, setRefreshing] = useState<boolean>(false);
  const [fetchError, setFetchError] = useState<string | null>(null);
  const [activeGameFilter, setActiveGameFilter] = useState<GameId | 'all'>(
    'all'
  );
  const [failedImages, setFailedImages] = useState<Record<string, boolean>>({});

  const fetchNewsData = useCallback(async (noStore: boolean) => {
    const res = await fetch('/api/news', {
      cache: noStore ? 'no-store' : 'default',
    });
    if (!res.ok) {
      throw new Error(`HTTP ${res.status}`);
    }
    return (await res.json()) as NewsApiResponse;
  }, []);

  useEffect(() => {
    let cancelled = false;
    fetchNewsData(false)
      .then((data) => {
        if (cancelled) return;
        setItems(Array.isArray(data.items) ? data.items : []);
        setFetchedAt(data.fetchedAt ?? Date.now());
        setSourceErrors(data.sourceErrors ?? {});
        setFetchError(null);
      })
      .catch(() => {
        if (cancelled) return;
        setFetchError('Gagal memuat berita resmi. Coba klik Muat Ulang.');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [fetchNewsData]);

  const handleManualRefresh = useCallback(async () => {
    setRefreshing(true);
    setFetchError(null);
    try {
      const data = await fetchNewsData(true);
      setItems(Array.isArray(data.items) ? data.items : []);
      setFetchedAt(data.fetchedAt ?? Date.now());
      setSourceErrors(data.sourceErrors ?? {});
    } catch {
      setFetchError('Gagal memuat berita resmi. Coba klik Muat Ulang.');
    } finally {
      setRefreshing(false);
    }
  }, [fetchNewsData]);

  const visibleGameIds = useMemo(
    () => GAME_ORDER.filter((id) => selectedGames.includes(id)),
    [selectedGames]
  );

  const effectiveGameFilter: GameId | 'all' =
    activeGameFilter === 'all' || visibleGameIds.includes(activeGameFilter)
      ? activeGameFilter
      : 'all';

  const normalizedSearch = searchQuery.trim().toLowerCase();

  const filteredItems = useMemo(() => {
    return items.filter((item) => {
      if (!selectedGames.includes(item.gameId)) return false;
      if (effectiveGameFilter !== 'all' && item.gameId !== effectiveGameFilter) {
        return false;
      }
      if (normalizedSearch) {
        const game = GAMES[item.gameId];
        const haystack = `${game.name} ${item.title} ${item.summary} ${item.sourceLabel}`.toLowerCase();
        if (!haystack.includes(normalizedSearch)) return false;
      }
      return true;
    });
  }, [items, selectedGames, effectiveGameFilter, normalizedSearch]);

  const activeErrorEntries = useMemo(
    () =>
      Object.entries(sourceErrors).filter(([gid]) =>
        selectedGames.includes(gid as GameId)
      ),
    [sourceErrors, selectedGames]
  );

  return (
    <div className="space-y-3.5">
      {/* Bar filter game + tombol muat ulang */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setActiveGameFilter('all')}
            className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium transition ${
              effectiveGameFilter === 'all'
                ? 'border-sky-400/50 bg-sky-500/20 text-sky-200'
                : 'border-slate-800 bg-slate-950/60 text-slate-400 hover:border-slate-700 hover:text-slate-200'
            }`}
          >
            Semua ({items.filter((i) => selectedGames.includes(i.gameId)).length})
          </button>

          {visibleGameIds.map((id) => {
            const cfg = GAMES[id];
            const active = effectiveGameFilter === id;
            const count = items.filter((i) => i.gameId === id).length;
            return (
              <button
                key={id}
                type="button"
                onClick={() => setActiveGameFilter(id)}
                className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium transition ${
                  active
                    ? cfg.pillActiveClass
                    : 'border-slate-800 bg-slate-950/60 text-slate-400 hover:border-slate-700 hover:text-slate-200'
                }`}
              >
                <span className={`h-1.5 w-1.5 rounded-full ${cfg.dotClass}`} />
                <span>{cfg.shortName}</span>
                <span className="font-mono text-[10px] opacity-75">
                  {count}
                </span>
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-2">
          {fetchedAt && (
            <span className="hidden text-[11px] text-slate-500 sm:inline">
              Update: {formatWibDateTime(fetchedAt)}
            </span>
          )}
          <button
            type="button"
            disabled={refreshing || loading}
            onClick={() => void handleManualRefresh()}
            className="inline-flex items-center gap-1 rounded-lg border border-slate-700/80 bg-slate-900 px-2.5 py-1 text-[11px] font-medium text-slate-300 transition hover:border-slate-600 hover:text-slate-100 disabled:opacity-50"
          >
            <RefreshCw
              className={`h-3 w-3 ${refreshing ? 'animate-spin' : ''}`}
            />
            Muat Ulang
          </button>
        </div>
      </div>

      {/* Pintasan buka profil X resmi */}
      <div className="flex flex-wrap items-center gap-1.5 rounded-xl border border-slate-800/70 bg-slate-950/40 px-3 py-2">
        <span className="mr-1 text-[11px] text-slate-500">Buka X resmi:</span>
        {visibleGameIds.map((id) => {
          const cfg = GAMES[id];
          return (
            <a
              key={id}
              href={cfg.xProfileUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 rounded-full border border-slate-800 bg-slate-900/80 px-2.5 py-0.5 text-[11px] text-slate-300 transition hover:border-sky-500/40 hover:text-sky-200"
            >
              <span className={`h-1.5 w-1.5 rounded-full ${cfg.dotClass}`} />
              <span className="font-mono">@{cfg.xHandle}</span>
              <ExternalLink className="h-2.5 w-2.5 text-slate-500" />
            </a>
          );
        })}
      </div>

      {fetchError && (
        <div
          role="alert"
          className="flex items-center gap-2 rounded-xl border border-rose-500/35 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-200"
        >
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{fetchError}</span>
        </div>
      )}

      {activeErrorEntries.length > 0 && !loading && (
        <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 px-3.5 py-2 text-[11px] text-amber-200">
          Sebagian sumber sementara gagal dimuat:{' '}
          {activeErrorEntries
            .map(([gid]) => GAMES[gid as GameId].shortName)
            .join(', ')}
          .
        </div>
      )}

      {loading ? (
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          {Array.from({ length: 4 }).map((_, idx) => (
            <div
              key={idx}
              className="h-40 animate-pulse rounded-xl border border-slate-800/80 bg-[#0b0e15]"
            />
          ))}
        </div>
      ) : filteredItems.length === 0 ? (
        <div className="flex flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-slate-800 bg-slate-950/40 px-5 py-10 text-center">
          <Newspaper className="h-6 w-6 text-slate-500" />
          <p className="text-xs font-medium text-slate-300">
            Tidak ada berita resmi yang cocok dengan filter saat ini.
          </p>
        </div>
      ) : (
        <MasonryGrid
          items={filteredItems}
          getKey={(item) => item.id}
          renderItem={(item) => {
            const game = GAMES[item.gameId];
            const catMeta = NEWS_CATEGORY_META[item.category];
            const proxiedCover =
              item.imageUrl && !failedImages[item.id]
                ? `/api/banner?url=${encodeURIComponent(item.imageUrl)}`
                : null;

            return (
              <a
                href={item.url}
                target="_blank"
                rel="noopener noreferrer"
                className="group flex flex-col overflow-hidden rounded-xl border border-slate-800/85 bg-[#0b0e15] transition hover:border-slate-700 hover:bg-[#0f1420]"
              >
                {proxiedCover && (
                  <div className="relative w-full overflow-hidden border-b border-slate-800/70 bg-slate-950">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={proxiedCover}
                      alt={item.title}
                      loading="lazy"
                      onError={() =>
                        setFailedImages((prev) => ({ ...prev, [item.id]: true }))
                      }
                      className="h-auto w-full object-contain transition duration-300 group-hover:scale-[1.01]"
                    />
                  </div>
                )}

                <div className="flex flex-1 flex-col justify-between gap-2.5 p-3.5">
                  <div className="space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-1.5">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span
                          className={`inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-[10px] font-semibold ${game.badgeClass}`}
                        >
                          <span
                            className={`h-1.5 w-1.5 rounded-full ${game.dotClass}`}
                          />
                          {game.shortName}
                        </span>
                        <span
                          className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[10px] font-medium ${catMeta.className}`}
                        >
                          {catMeta.label}
                        </span>
                      </div>

                      <span className="font-mono text-[10px] text-slate-500">
                        {formatWibDateTime(item.publishedAt)}
                      </span>
                    </div>

                    <h3 className="line-clamp-2 text-sm font-semibold leading-snug text-slate-100 transition group-hover:text-sky-300">
                      {item.title}
                    </h3>

                    {item.summary && (
                      <p className="line-clamp-2 text-xs leading-relaxed text-slate-400">
                        {item.summary}
                      </p>
                    )}
                  </div>

                  <div className="flex items-center justify-between border-t border-slate-800/60 pt-2 text-[11px] text-slate-500">
                    <span>{item.sourceLabel}</span>
                    <span className="inline-flex items-center gap-1 font-medium text-sky-400 group-hover:text-sky-300">
                      Baca selengkapnya
                      <ExternalLink className="h-3 w-3" />
                    </span>
                  </div>
                </div>
              </a>
            );
          }}
        />
      )}
    </div>
  );
}
