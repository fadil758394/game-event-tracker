'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { doc, onSnapshot } from 'firebase/firestore';
import {
  AlertCircle,
  ExternalLink,
  Heart,
  KeyRound,
  MessageCircle,
  RefreshCw,
  Repeat2,
} from 'lucide-react';
import { MasonryGrid } from '@/components/MasonryGrid';
import { auth, db } from '@/lib/firebase';
import { GAMES, GAME_ORDER } from '@/lib/games';
import {
  OFFICIAL_X_ACCOUNTS,
  XFeedResponse,
  XPostItem,
  formatCompactXCount,
  isOfficialXPostForGame,
} from '@/lib/monidX';
import { formatWibDateTime } from '@/lib/time';
import { GameId } from '@/types/event';

interface OfficialXFeedProps {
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

export function OfficialXFeed({
  selectedGames,
  searchQuery,
}: OfficialXFeedProps) {
  const [items, setItems] = useState<XPostItem[]>([]);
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
  const [expandedPostIds, setExpandedPostIds] = useState<
    Record<string, boolean>
  >({});

  const loadFeedFromApi = useCallback(async (force: boolean) => {
    const headers: Record<string, string> = {};
    let shouldForce = force;
    if (shouldForce && auth?.currentUser) {
      const token = await auth.currentUser.getIdToken();
      headers.Authorization = `Bearer ${token}`;
    } else if (shouldForce && !auth?.currentUser) {
      shouldForce = false;
    }
    const url = shouldForce ? '/api/x-feed?force=1' : '/api/x-feed';
    const res = await fetch(url, {
      cache: shouldForce ? 'no-store' : 'default',
      headers,
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return (await res.json()) as XFeedResponse;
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
          setFromFirestore(Boolean(data.savedToFirestore));
          setConfigured(Boolean(data.configured));
          setItems(Array.isArray(data.items) ? data.items : []);
          setFetchedAt(data.fetchedAt ?? null);
          setSourceErrors(data.sourceErrors ?? {});
          setFetchError(null);
        })
        .catch(() => {
          if (cancelled) return;
          setFetchError('Gagal memuat feed X JP resmi. Coba klik Muat Ulang.');
        })
        .finally(() => {
          if (!cancelled) setLoading(false);
        });
    };

    if (db) {
      const unsubscribe = onSnapshot(
        doc(db, 'social_feeds', 'x'),
        (snap) => {
          if (cancelled) return;
          if (snap.exists()) {
            const data = snap.data();
            const syncedItems = Array.isArray(data.items)
              ? (data.items as XPostItem[]).filter((item) =>
                  isOfficialXPostForGame(item)
                )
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
          triggerApiFallback();
        },
        () => {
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
      setFetchError('Gagal memperbarui feed X JP. Coba beberapa saat lagi.');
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
    return items.filter((post) => {
      if (!selectedGames.includes(post.gameId)) return false;
      if (!isOfficialXPostForGame(post)) return false;
      if (activeGameFilter !== 'all' && post.gameId !== activeGameFilter) {
        return false;
      }
      if (normalizedSearch) {
        const hay = `${post.text} ${post.authorName} ${post.authorHandle} ${GAMES[post.gameId].name}`.toLowerCase();
        if (!hay.includes(normalizedSearch)) return false;
      }
      return true;
    });
  }, [activeGameFilter, items, normalizedSearch, selectedGames]);

  const errorEntries = Object.entries(sourceErrors) as Array<[GameId, string]>;

  return (
    <div className="space-y-3.5">
      {/* Filter per game & tombol refresh */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setActiveGameFilter('all')}
            className={`rounded-lg border px-2.5 py-1 text-[11px] font-semibold transition ${
              activeGameFilter === 'all'
                ? 'border-sky-500/45 bg-sky-500/15 text-sky-200'
                : 'border-slate-800 bg-slate-950/60 text-slate-400 hover:border-slate-700 hover:text-slate-200'
            }`}
          >
            Semua ({items.filter((i) => selectedGames.includes(i.gameId)).length})
          </button>
          {visibleGames.map((gameId) => {
            const cfg = GAMES[gameId];
            const count = items.filter((i) => i.gameId === gameId).length;
            const active = activeGameFilter === gameId;
            return (
              <button
                key={gameId}
                type="button"
                onClick={() => setActiveGameFilter(gameId)}
                className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[11px] font-medium transition ${
                  active
                    ? 'border-sky-500/45 bg-sky-500/15 text-sky-100'
                    : 'border-slate-800 bg-slate-950/60 text-slate-400 hover:border-slate-700 hover:text-slate-200'
                }`}
              >
                <span className={`h-1.5 w-1.5 rounded-full ${cfg.dotClass}`} />
                <span>{cfg.shortName}</span>
                <span className="font-mono text-[10px] opacity-75">{count}</span>
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-2">
          {fetchedAt && (
            <span className="text-[11px] text-slate-500">
              {fromFirestore ? 'Sinkron' : 'Live'} {formatWibDateTime(fetchedAt)}
            </span>
          )}
          <button
            type="button"
            onClick={handleRefresh}
            disabled={refreshing || loading}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-800 bg-slate-950/70 px-2.5 py-1 text-[11px] font-medium text-slate-300 transition hover:border-slate-700 hover:text-white disabled:opacity-50"
          >
            <RefreshCw
              className={`h-3 w-3 ${refreshing ? 'animate-spin' : ''}`}
            />
            Muat Ulang
          </button>
        </div>
      </div>

      {/* Pintasan 4 akun X JP resmi */}
      <div className="flex flex-wrap items-center gap-1.5 rounded-xl border border-slate-800/70 bg-slate-950/60 px-3 py-2">
        <span className="mr-1 text-[11px] font-medium text-slate-400">
          Akun X JP resmi:
        </span>
        {visibleGames.map((gameId) => {
          const game = GAMES[gameId];
          const acc = OFFICIAL_X_ACCOUNTS[gameId];
          return (
            <a
              key={gameId}
              href={acc.profileUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 rounded-full border border-slate-800 bg-slate-900/80 px-2.5 py-1 text-[11px] text-slate-200 transition hover:border-sky-500/40 hover:text-white"
            >
              <span className={`h-1.5 w-1.5 rounded-full ${game.dotClass}`} />
              <span className="font-mono">@{acc.handle}</span>
              <ExternalLink className="h-2.5 w-2.5 text-slate-500" />
            </a>
          );
        })}
      </div>

      {!configured && !loading && (
        <div className="flex items-start gap-2.5 rounded-xl border border-amber-500/35 bg-amber-500/10 p-3.5 text-xs text-amber-200">
          <KeyRound className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
          <div className="space-y-1">
            <p className="font-semibold">MONID_API_KEY belum terpasang</p>
            <p className="text-amber-200/80">
              Tambahkan <code className="rounded bg-slate-900 px-1 py-0.5">MONID_API_KEY</code>{' '}
              di <code className="rounded bg-slate-900 px-1 py-0.5">.env.local</code>, Vercel,
              dan GitHub Secrets agar feed X JP via Monid Litescrape bisa ditarik otomatis.
            </p>
          </div>
        </div>
      )}

      {fetchError && (
        <div className="flex items-center gap-2 rounded-xl border border-rose-500/35 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-200">
          <AlertCircle className="h-4 w-4 shrink-0 text-rose-400" />
          <span>{fetchError}</span>
        </div>
      )}

      {errorEntries.length > 0 && (
        <div className="rounded-xl border border-amber-500/25 bg-amber-500/5 px-3 py-2 text-[11px] text-amber-200/90">
          Sebagian akun belum merespons:{' '}
          {errorEntries
            .map(([g, msg]) => `${GAMES[g].shortName} (${msg})`)
            .join(' • ')}
        </div>
      )}

      {loading ? (
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          {[1, 2, 3, 4].map((idx) => (
            <div
              key={idx}
              className="h-44 animate-pulse rounded-xl border border-slate-800/80 bg-slate-900/60 p-4"
            />
          ))}
        </div>
      ) : filteredItems.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-800 bg-slate-950/40 px-5 py-10 text-center text-xs text-slate-400">
          Belum ada postingan X JP resmi yang cocok dengan filter saat ini.
        </div>
      ) : (
        <MasonryGrid
          items={filteredItems}
          getKey={(post) => `${post.gameId}:${post.id}`}
          renderItem={(post) => {
            const game = GAMES[post.gameId];
            const publishedLabel = formatPublishedLabel(post.publishedAt);
            const isLong = post.text.length > 260;
            const isExpanded = Boolean(expandedPostIds[post.id]);
            const displayText =
              isLong && !isExpanded
                ? `${post.text.slice(0, 260).trimEnd()}…`
                : post.text;
            const likesLabel = formatCompactXCount(post.likes);
            const rtLabel = formatCompactXCount(post.retweets);
            const repliesLabel = formatCompactXCount(post.replies);

            return (
              <article className="flex flex-col overflow-hidden rounded-xl border border-slate-800/80 bg-slate-950/75 transition hover:border-sky-500/35">
                <div className="space-y-3 p-3.5">
                  {post.isRetweet && (
                    <div className="flex items-center gap-1.5 text-[11px] font-medium text-emerald-400/90">
                      <Repeat2 className="h-3 w-3 shrink-0" />
                      <span>
                        Di-repost oleh @
                        {post.retweetedByHandle ||
                          OFFICIAL_X_ACCOUNTS[post.gameId].handle}
                      </span>
                    </div>
                  )}

                  <div className="flex items-start justify-between gap-2">
                    <div className="flex min-w-0 items-center gap-2">
                      <span
                        className={`h-2.5 w-2.5 shrink-0 rounded-full ${game.dotClass}`}
                      />
                      <div className="min-w-0">
                        <p className="truncate text-xs font-semibold text-slate-100">
                          {post.authorName}{' '}
                          <span className="font-mono font-normal text-slate-400">
                            @{post.authorHandle}
                          </span>
                        </p>
                        {publishedLabel && (
                          <p className="text-[11px] text-slate-400">
                            {publishedLabel}
                          </p>
                        )}
                      </div>
                    </div>
                    <span className="shrink-0 rounded-md border border-slate-800 bg-slate-900 px-2 py-0.5 text-[10px] font-semibold text-slate-300">
                      {game.shortName}
                    </span>
                  </div>

                  <p className="whitespace-pre-line text-xs leading-relaxed text-slate-200">
                    {displayText}
                  </p>

                  {isLong && (
                    <button
                      type="button"
                      onClick={() =>
                        setExpandedPostIds((prev) => ({
                          ...prev,
                          [post.id]: !prev[post.id],
                        }))
                      }
                      className="text-[11px] font-semibold text-sky-400 hover:text-sky-300"
                    >
                      {isExpanded ? 'Tampilkan ringkas' : 'Baca selengkapnya'}
                    </button>
                  )}

                  {post.imageUrl && (
                    <a
                      href={post.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="block overflow-hidden rounded-lg border border-slate-800/80 bg-slate-900"
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={post.imageUrl}
                        alt={`Post X @${post.authorHandle}`}
                        loading="lazy"
                        referrerPolicy="no-referrer"
                        className="h-auto w-full object-contain transition hover:scale-[1.01]"
                      />
                    </a>
                  )}
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-800/70 bg-slate-900/40 px-3.5 py-2">
                  <div className="flex items-center gap-3 text-[11px] text-slate-400">
                    {likesLabel && (
                      <span className="inline-flex items-center gap-1">
                        <Heart className="h-3 w-3 text-rose-400" />
                        {likesLabel}
                      </span>
                    )}
                    {rtLabel && (
                      <span className="inline-flex items-center gap-1">
                        <Repeat2 className="h-3 w-3 text-emerald-400" />
                        {rtLabel}
                      </span>
                    )}
                    {repliesLabel && (
                      <span className="inline-flex items-center gap-1">
                        <MessageCircle className="h-3 w-3 text-slate-400" />
                        {repliesLabel}
                      </span>
                    )}
                  </div>

                  <a
                    href={post.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-[11px] font-semibold text-sky-400 transition hover:text-sky-300"
                  >
                    Buka di X
                    <ExternalLink className="h-3 w-3" />
                  </a>
                </div>
              </article>
            );
          }}
        />
      )}
    </div>
  );
}
