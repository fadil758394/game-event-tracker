'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { doc, onSnapshot } from 'firebase/firestore';
import {
  AlertCircle,
  ExternalLink,
  KeyRound,
  Play,
  RefreshCw,
  Video,
} from 'lucide-react';
import { auth, db } from '@/lib/firebase';
import { GAMES, GAME_ORDER } from '@/lib/games';
import {
  OFFICIAL_YOUTUBE_CHANNELS,
  YoutubeFeedResponse,
  YoutubeVideoItem,
  formatCompactViews,
  formatVideoDuration,
} from '@/lib/monidYoutube';
import { formatWibDateTime } from '@/lib/time';
import { GameId } from '@/types/event';

interface OfficialYoutubeFeedProps {
  selectedGames: GameId[];
  searchQuery: string;
}

function formatPublishedLabel(publishedAt: string | null): string | null {
  if (!publishedAt) return null;
  const parsed = Date.parse(publishedAt);
  if (Number.isFinite(parsed)) {
    return formatWibDateTime(parsed);
  }
  return publishedAt;
}

export function OfficialYoutubeFeed({
  selectedGames,
  searchQuery,
}: OfficialYoutubeFeedProps) {
  const [items, setItems] = useState<YoutubeVideoItem[]>([]);
  const [configured, setConfigured] = useState<boolean>(true);
  const [fetchedAt, setFetchedAt] = useState<number | null>(null);
  const [fromFirestore, setFromFirestore] = useState<boolean>(false);
  const [sourceErrors, setSourceErrors] = useState<
    Partial<Record<GameId, string>>
  >({});
  const [loading, setLoading] = useState<boolean>(true);
  const [refreshing, setRefreshing] = useState<boolean>(false);
  const [fetchError, setFetchError] = useState<string | null>(null);
  const [activeGameFilter, setActiveGameFilter] = useState<GameId | 'all'>(
    'all'
  );

  const loadFeedFromApi = useCallback(async (force: boolean) => {
    const headers: Record<string, string> = {};
    let shouldForce = force;
    if (shouldForce && auth?.currentUser) {
      const token = await auth.currentUser.getIdToken();
      headers.Authorization = `Bearer ${token}`;
    } else if (shouldForce && !auth?.currentUser) {
      shouldForce = false;
    }
    const url = shouldForce ? '/api/youtube-feed?force=1' : '/api/youtube-feed';
    const res = await fetch(url, {
      cache: shouldForce ? 'no-store' : 'default',
      headers,
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return (await res.json()) as YoutubeFeedResponse;
  }, []);

  useEffect(() => {
    let cancelled = false;
    let fallbackTriggered = false;

    const triggerApiFallback = () => {
      if (fallbackTriggered || cancelled) return;
      fallbackTriggered = true;
      loadFeedFromApi(false)
        .then((data) => {
          if (cancelled) return;
          setFromFirestore(false);
          setConfigured(Boolean(data.configured));
          setItems(Array.isArray(data.items) ? data.items : []);
          setFetchedAt(data.fetchedAt ?? null);
          setSourceErrors(data.sourceErrors ?? {});
          setFetchError(null);
        })
        .catch(() => {
          if (cancelled) return;
          setFetchError(
            'Gagal memuat feed YouTube resmi. Coba klik Muat Ulang.'
          );
        })
        .finally(() => {
          if (!cancelled) setLoading(false);
        });
    };

    // Prioritaskan baca cache instan dari Firestore (disinkronkan GitHub Actions tiap 12 jam)
    if (db) {
      const unsubscribe = onSnapshot(
        doc(db, 'social_feeds', 'youtube'),
        (snap) => {
          if (cancelled) return;
          if (snap.exists()) {
            const data = snap.data();
            const syncedItems = Array.isArray(data.items)
              ? (data.items as YoutubeVideoItem[])
              : [];
            if (syncedItems.length > 0) {
              setFromFirestore(true);
              setConfigured(true);
              setItems(syncedItems);
              setFetchedAt(
                typeof data.fetchedAt === 'number' ? data.fetchedAt : null
              );
              setSourceErrors(
                (data.sourceErrors as Partial<Record<GameId, string>>) ?? {}
              );
              setFetchError(null);
              setLoading(false);
              return;
            }
          }
          // Belum pernah di-sync oleh GitHub Actions -> fallback ke API live
          triggerApiFallback();
        },
        () => {
          // Permission denied (belum login/deploy rules) -> fallback ke API live
          triggerApiFallback();
        }
      );

      return () => {
        cancelled = true;
        unsubscribe();
      };
    }

    triggerApiFallback();
    return () => {
      cancelled = true;
    };
  }, [loadFeedFromApi]);

  const handleRefresh = useCallback(async () => {
    setRefreshing(true);
    setFetchError(null);
    try {
      const data = await loadFeedFromApi(true);
      setFromFirestore(Boolean(data.savedToFirestore));
      setConfigured(Boolean(data.configured));
      setItems(Array.isArray(data.items) ? data.items : []);
      setFetchedAt(data.fetchedAt ?? null);
      setSourceErrors(data.sourceErrors ?? {});
    } catch {
      setFetchError('Gagal memperbarui feed YouTube. Coba beberapa saat lagi.');
    } finally {
      setRefreshing(false);
    }
  }, [loadFeedFromApi]);

  const visibleGames = useMemo(
    () => GAME_ORDER.filter((id) => selectedGames.includes(id)),
    [selectedGames]
  );

  const normalizedSearch = searchQuery.trim().toLowerCase();

  const filteredItems = useMemo(() => {
    return items.filter((video) => {
      if (video.gameId && !selectedGames.includes(video.gameId)) return false;
      if (activeGameFilter !== 'all' && video.gameId !== activeGameFilter) {
        return false;
      }
      if (normalizedSearch) {
        const hay = `${video.title} ${video.channelName}`.toLowerCase();
        if (!hay.includes(normalizedSearch)) return false;
      }
      return true;
    });
  }, [activeGameFilter, items, normalizedSearch, selectedGames]);

  const errorEntries = Object.entries(sourceErrors) as Array<[GameId, string]>;

  return (
    <div className="space-y-3">
      {/* Top Filter & Refresh Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setActiveGameFilter('all')}
            className={`rounded-lg border px-2.5 py-1 text-[11px] font-semibold transition ${
              activeGameFilter === 'all'
                ? 'border-rose-400/50 bg-rose-500/20 text-rose-100'
                : 'border-slate-800 bg-slate-950/60 text-slate-400 hover:text-slate-200'
            }`}
          >
            Semua ({items.length})
          </button>
          {visibleGames.map((gid) => {
            const cfg = GAMES[gid];
            const count = items.filter((v) => v.gameId === gid).length;
            return (
              <button
                key={gid}
                type="button"
                onClick={() => setActiveGameFilter(gid)}
                className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[11px] font-semibold transition ${
                  activeGameFilter === gid
                    ? cfg.pillActiveClass
                    : 'border-slate-800 bg-slate-950/60 text-slate-400 hover:text-slate-200'
                }`}
              >
                <span className={`h-1.5 w-1.5 rounded-full ${cfg.dotClass}`} />
                {cfg.shortName}
                <span className="font-mono text-[10px] opacity-75">
                  {count}
                </span>
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-2">
          <span className="rounded-md border border-emerald-500/30 bg-emerald-500/10 px-2 py-0.5 font-mono text-[10px] font-semibold text-emerald-300">
            {fromFirestore ? 'Sync Firestore • Monid $0' : 'Monid YouTube • $0'}
          </span>
          {fetchedAt && (
            <span className="hidden text-[11px] text-slate-500 sm:inline">
              Update: {formatWibDateTime(fetchedAt)}
            </span>
          )}
          <button
            type="button"
            onClick={handleRefresh}
            disabled={refreshing}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-800 bg-slate-950/70 px-2.5 py-1 text-[11px] font-medium text-slate-300 transition hover:border-slate-700 hover:text-slate-100 disabled:opacity-50"
          >
            <RefreshCw
              className={`h-3 w-3 ${refreshing ? 'animate-spin' : ''}`}
            />
            Muat Ulang
          </button>
        </div>
      </div>

      {/* Unconfigured Setup Notice */}
      {!loading && !configured && (
        <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-4 text-xs text-amber-100">
          <div className="flex items-start gap-2.5">
            <KeyRound className="mt-0.5 h-4 w-4 shrink-0 text-amber-300" />
            <div className="space-y-1.5">
              <p className="font-semibold text-amber-200">
                MONID_API_KEY belum dipasang
              </p>
              <p className="leading-relaxed text-amber-100/85">
                Tambahkan{' '}
                <code className="rounded bg-slate-950/70 px-1.5 py-0.5 font-mono text-[11px]">
                  MONID_API_KEY
                </code>{' '}
                gratis dari{' '}
                <a
                  href="https://app.monid.ai"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="underline hover:text-white"
                >
                  app.monid.ai
                </a>{' '}
                ke GitHub Actions Secrets / Vercel Environment Variables untuk
                menarik video YouTube resmi secara otomatis (terkunci{' '}
                <code className="rounded bg-slate-950/70 px-1 py-0.5 font-mono text-[11px]">
                  maxCost: 0
                </code>{' '}
                / gratis).
              </p>
              <div className="flex flex-wrap gap-1.5 pt-1">
                {visibleGames.map((gid) => {
                  const ch = OFFICIAL_YOUTUBE_CHANNELS[gid];
                  return (
                    <a
                      key={gid}
                      href={ch.channelUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 rounded-lg border border-amber-400/30 bg-slate-950/60 px-2.5 py-1 text-[11px] font-medium text-slate-200 hover:border-amber-300/60 hover:text-white"
                    >
                      <Video className="h-3 w-3 text-rose-400" />
                      {ch.channelName}
                      <ExternalLink className="h-2.5 w-2.5 opacity-60" />
                    </a>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      )}

      {fetchError && (
        <div className="flex items-center gap-2 rounded-xl border border-rose-500/35 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-200">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{fetchError}</span>
        </div>
      )}

      {errorEntries.length > 0 && configured && (
        <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-[11px] text-amber-200">
          Sebagian channel gagal dimuat:{' '}
          {errorEntries
            .map(([gid, msg]) => `${GAMES[gid].shortName} (${msg})`)
            .join(' • ')}
        </div>
      )}

      {/* Loading Skeleton */}
      {loading ? (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 6 }).map((_, i) => (
            <div
              key={i}
              className="animate-pulse overflow-hidden rounded-xl border border-slate-800 bg-slate-950/70"
            >
              <div className="aspect-video w-full bg-slate-800/70" />
              <div className="space-y-2 p-3">
                <div className="h-3 w-20 rounded bg-slate-800" />
                <div className="h-4 w-full rounded bg-slate-800" />
                <div className="h-3 w-28 rounded bg-slate-800" />
              </div>
            </div>
          ))}
        </div>
      ) : configured && filteredItems.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-800 p-8 text-center text-xs text-slate-400">
          Belum ada video yang cocok dengan filter saat ini.
        </div>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {filteredItems.map((video) => {
            const gameCfg = video.gameId ? GAMES[video.gameId] : null;
            const durationLabel = formatVideoDuration(video.durationSeconds);
            const viewsLabel = formatCompactViews(video.views);
            const dateLabel = formatPublishedLabel(video.publishedAt);

            return (
              <a
                key={video.id}
                href={video.url}
                target="_blank"
                rel="noopener noreferrer"
                className="group flex flex-col overflow-hidden rounded-xl border border-slate-800/90 bg-slate-950/70 transition hover:border-rose-500/45 hover:bg-slate-900/90"
              >
                <div className="relative aspect-video w-full overflow-hidden bg-slate-900">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={video.thumbnailUrl}
                    alt={video.title}
                    loading="lazy"
                    referrerPolicy="no-referrer"
                    className="h-full w-full object-cover transition duration-300 group-hover:scale-[1.03]"
                  />
                  <div className="absolute inset-0 flex items-center justify-center bg-black/20 opacity-0 transition group-hover:opacity-100">
                    <span className="flex h-10 w-10 items-center justify-center rounded-full bg-rose-600/90 text-white shadow-lg">
                      <Play className="h-4 w-4 fill-white" />
                    </span>
                  </div>
                  {durationLabel && (
                    <span className="absolute bottom-2 right-2 rounded bg-black/80 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-white">
                      {durationLabel}
                    </span>
                  )}
                </div>

                <div className="flex flex-1 flex-col justify-between p-3">
                  <div>
                    <div className="mb-1.5 flex items-center justify-between gap-2">
                      {gameCfg ? (
                        <span
                          className={`inline-flex items-center gap-1 rounded border px-1.5 py-0.5 text-[10px] font-semibold ${gameCfg.badgeClass}`}
                        >
                          <span
                            className={`h-1.5 w-1.5 rounded-full ${gameCfg.dotClass}`}
                          />
                          {gameCfg.shortName}
                        </span>
                      ) : (
                        <span className="text-[10px] text-slate-400">
                          {video.channelName}
                        </span>
                      )}
                      <ExternalLink className="h-3 w-3 text-slate-500 transition group-hover:text-rose-300" />
                    </div>
                    <h3 className="line-clamp-2 text-xs font-bold leading-snug text-slate-100 group-hover:text-white">
                      {video.title}
                    </h3>
                  </div>

                  <div className="mt-2.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-slate-400">
                    {viewsLabel && <span>{viewsLabel}</span>}
                    {viewsLabel && dateLabel && <span>•</span>}
                    {dateLabel && <span>{dateLabel}</span>}
                  </div>
                </div>
              </a>
            );
          })}
        </div>
      )}
    </div>
  );
}
