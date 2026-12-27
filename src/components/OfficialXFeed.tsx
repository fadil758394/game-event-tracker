'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  BadgeCheck,
  Eye,
  ExternalLink,
  Heart,
  KeyRound,
  MessageCircle,
  Pin,
  RefreshCw,
  Repeat2,
} from 'lucide-react';
import { GAMES, GAME_ORDER } from '@/lib/games';
import {
  XFeedResponse,
  XPostItem,
  formatCompactCount,
} from '@/lib/monidX';
import { formatWibDateTime } from '@/lib/time';
import { parseXPostUrl } from '@/lib/xWidgets';
import { GameId, PinnedXPostFormValues } from '@/types/event';

interface OfficialXFeedProps {
  selectedGames: GameId[];
  searchQuery: string;
  onQuickPin?: (values: PinnedXPostFormValues) => Promise<void>;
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
  onQuickPin,
}: OfficialXFeedProps) {
  const [items, setItems] = useState<XPostItem[]>([]);
  const [configured, setConfigured] = useState<boolean>(true);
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
  const [officialOnly, setOfficialOnly] = useState<boolean>(false);
  const [pinningId, setPinningId] = useState<string | null>(null);
  const [pinnedIds, setPinnedIds] = useState<Record<string, boolean>>({});

  const loadFeed = useCallback(async (force: boolean) => {
    const url = force ? '/api/x-feed?force=1' : '/api/x-feed';
    const res = await fetch(url, {
      cache: force ? 'no-store' : 'default',
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return (await res.json()) as XFeedResponse;
  }, []);

  useEffect(() => {
    let cancelled = false;
    loadFeed(false)
      .then((data) => {
        if (cancelled) return;
        setConfigured(Boolean(data.configured));
        setItems(Array.isArray(data.items) ? data.items : []);
        setFetchedAt(data.fetchedAt ?? null);
        setSourceErrors(data.sourceErrors ?? {});
        setFetchError(null);
      })
      .catch(() => {
        if (cancelled) return;
        setFetchError('Gagal memuat feed X via Monid. Coba klik Muat Ulang.');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [loadFeed]);

  const handleRefresh = useCallback(async () => {
    setRefreshing(true);
    setFetchError(null);
    try {
      const data = await loadFeed(true);
      setConfigured(Boolean(data.configured));
      setItems(Array.isArray(data.items) ? data.items : []);
      setFetchedAt(data.fetchedAt ?? null);
      setSourceErrors(data.sourceErrors ?? {});
    } catch {
      setFetchError('Gagal memperbarui feed X. Coba beberapa saat lagi.');
    } finally {
      setRefreshing(false);
    }
  }, [loadFeed]);

  const handleQuickPin = useCallback(
    async (post: XPostItem) => {
      if (!onQuickPin || pinningId) return;
      setPinningId(post.id);
      try {
        const cleanNote = post.text.replace(/\s+/g, ' ').trim().slice(0, 120);
        const parsed = parseXPostUrl(post.url);
        await onQuickPin({
          gameId: post.gameId,
          tweetId: parsed?.tweetId ?? post.id,
          url: parsed?.canonicalUrl ?? post.url,
          authorHandle: parsed?.authorHandle || post.authorHandle,
          tag: 'announcement',
          note: cleanNote,
        });
        setPinnedIds((prev) => ({ ...prev, [post.id]: true }));
      } finally {
        setPinningId(null);
      }
    },
    [onQuickPin, pinningId]
  );

  const visibleGames = useMemo(
    () => GAME_ORDER.filter((id) => selectedGames.includes(id)),
    [selectedGames]
  );

  const normalizedSearch = searchQuery.trim().toLowerCase();

  const officialCount = useMemo(
    () =>
      items.filter(
        (p) => selectedGames.includes(p.gameId) && p.isOfficialAccount
      ).length,
    [items, selectedGames]
  );

  const filteredItems = useMemo(() => {
    return items.filter((post) => {
      if (!selectedGames.includes(post.gameId)) return false;
      if (activeGameFilter !== 'all' && post.gameId !== activeGameFilter) {
        return false;
      }
      if (officialOnly && !post.isOfficialAccount) {
        return false;
      }
      if (normalizedSearch) {
        const hay = `${post.text} ${post.authorHandle} ${post.authorName ?? ''} ${GAMES[post.gameId].name}`.toLowerCase();
        if (!hay.includes(normalizedSearch)) return false;
      }
      return true;
    });
  }, [activeGameFilter, items, normalizedSearch, officialOnly, selectedGames]);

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
                ? 'border-sky-400/50 bg-sky-500/20 text-sky-100'
                : 'border-slate-800 bg-slate-950/60 text-slate-400 hover:text-slate-200'
            }`}
          >
            Semua ({items.length})
          </button>
          {visibleGames.map((gid) => {
            const cfg = GAMES[gid];
            const count = items.filter((p) => p.gameId === gid).length;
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

          <button
            type="button"
            onClick={() => setOfficialOnly((v) => !v)}
            className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-[11px] font-semibold transition ${
              officialOnly
                ? 'border-emerald-400/50 bg-emerald-500/20 text-emerald-100'
                : 'border-slate-800 bg-slate-950/60 text-slate-400 hover:text-slate-200'
            }`}
          >
            <BadgeCheck className="h-3 w-3 text-emerald-400" />
            Akun Resmi ({officialCount})
          </button>
        </div>

        <div className="flex items-center gap-2">
          <span className="rounded-md border border-emerald-500/30 bg-emerald-500/10 px-2 py-0.5 font-mono text-[10px] font-semibold text-emerald-300">
            Monid $0 Free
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

      {/* Info catatan kecil tentang sifat /free/x/search */}
      {configured && !loading && items.length > 0 && (
        <p className="text-[11px] text-slate-500">
          Menggunakan pencarian publik gratis Monid (
          <code className="font-mono text-slate-400">/free/x/search</code>
          ). Hasil dapat mencakup post akun resmi maupun mention terkait — pakai
          tombol <span className="text-slate-300">Akun Resmi</span> untuk
          menyaring.
        </p>
      )}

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
                ke{' '}
                <code className="rounded bg-slate-950/70 px-1.5 py-0.5 font-mono text-[11px]">
                  .env.local
                </code>{' '}
                / Vercel Environment Variables untuk menarik post X secara
                otomatis (terkunci{' '}
                <code className="rounded bg-slate-950/70 px-1 py-0.5 font-mono text-[11px]">
                  maxCost: 0
                </code>{' '}
                / gratis).
              </p>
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
          Sebagian pencarian X gagal dimuat:{' '}
          {errorEntries
            .map(([gid, msg]) => `${GAMES[gid].shortName} (${msg})`)
            .join(' • ')}
        </div>
      )}

      {/* Loading Skeleton */}
      {loading ? (
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          {Array.from({ length: 4 }).map((_, i) => (
            <div
              key={i}
              className="h-36 animate-pulse rounded-xl border border-slate-800/80 bg-slate-900/60"
            />
          ))}
        </div>
      ) : filteredItems.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-800 bg-slate-950/40 px-4 py-8 text-center text-xs text-slate-400">
          {officialOnly
            ? 'Belum ada post dari akun resmi yang cocok di hasil pencarian saat ini. Matikan filter "Akun Resmi" atau buka profil X langsung di bawah.'
            : 'Tidak ada post X yang cocok dengan filter saat ini.'}
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          {filteredItems.map((post) => {
            const game = GAMES[post.gameId];
            const publishedLabel = formatPublishedLabel(post.publishedAt);
            const likesLabel = formatCompactCount(post.likes);
            const repostsLabel = formatCompactCount(post.reposts);
            const commentsLabel = formatCompactCount(post.comments);
            const viewsLabel = formatCompactCount(post.views);
            const isPinned = Boolean(pinnedIds[post.id]);

            return (
              <article
                key={`${post.gameId}-${post.id}`}
                className="flex flex-col justify-between gap-3 rounded-xl border border-slate-800/80 bg-slate-950/60 p-3.5 transition hover:border-slate-700"
              >
                <div className="space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span
                        className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[10px] font-semibold ${game.badgeClass}`}
                      >
                        <span className={`h-1.5 w-1.5 rounded-full ${game.dotClass}`} />
                        {game.shortName}
                      </span>
                      <span className="font-mono text-[11px] font-medium text-slate-200">
                        @{post.authorHandle}
                      </span>
                      {post.isOfficialAccount && (
                        <span className="inline-flex items-center gap-0.5 rounded-full border border-emerald-500/35 bg-emerald-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-300">
                          <BadgeCheck className="h-3 w-3" />
                          Resmi
                        </span>
                      )}
                    </div>
                    {publishedLabel && (
                      <span className="text-[10px] text-slate-500">
                        {publishedLabel}
                      </span>
                    )}
                  </div>

                  <p className="line-clamp-4 whitespace-pre-line text-xs leading-relaxed text-slate-200">
                    {post.text}
                  </p>

                  {post.thumbnailUrl && (
                    <a
                      href={post.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="block overflow-hidden rounded-lg border border-slate-800/80 bg-slate-900"
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={post.thumbnailUrl}
                        alt={`Lampiran post @${post.authorHandle}`}
                        loading="lazy"
                        className="max-h-44 w-full object-cover transition hover:opacity-90"
                      />
                    </a>
                  )}
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-800/70 pt-2.5">
                  <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-400">
                    {likesLabel && (
                      <span className="inline-flex items-center gap-1">
                        <Heart className="h-3 w-3 text-rose-400/80" />
                        {likesLabel}
                      </span>
                    )}
                    {repostsLabel && (
                      <span className="inline-flex items-center gap-1">
                        <Repeat2 className="h-3 w-3 text-emerald-400/80" />
                        {repostsLabel}
                      </span>
                    )}
                    {commentsLabel && (
                      <span className="inline-flex items-center gap-1">
                        <MessageCircle className="h-3 w-3 text-sky-400/80" />
                        {commentsLabel}
                      </span>
                    )}
                    {viewsLabel && (
                      <span className="inline-flex items-center gap-1">
                        <Eye className="h-3 w-3 text-slate-400" />
                        {viewsLabel}
                      </span>
                    )}
                  </div>

                  <div className="flex items-center gap-1.5">
                    {onQuickPin && (
                      <button
                        type="button"
                        onClick={() => handleQuickPin(post)}
                        disabled={isPinned || pinningId === post.id}
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-800 bg-slate-900/80 px-2 py-1 text-[11px] font-medium text-slate-300 transition hover:border-sky-500/40 hover:text-sky-200 disabled:opacity-50"
                      >
                        <Pin className="h-3 w-3" />
                        {isPinned ? 'Disematkan' : pinningId === post.id ? '...' : 'Pin'}
                      </button>
                    )}
                    <a
                      href={post.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 rounded-lg border border-sky-500/30 bg-sky-500/10 px-2.5 py-1 text-[11px] font-semibold text-sky-200 transition hover:bg-sky-500/20"
                    >
                      Buka di X
                      <ExternalLink className="h-3 w-3" />
                    </a>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Pintasan langsung ke 4 akun X resmi */}
      <div className="flex flex-wrap items-center gap-1.5 border-t border-slate-800/70 pt-3">
        <span className="mr-1 text-[11px] text-slate-500">Akun X resmi:</span>
        {visibleGames.map((gid) => {
          const cfg = GAMES[gid];
          return (
            <a
              key={gid}
              href={cfg.xProfileUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 rounded-full border border-slate-800 bg-slate-950/70 px-2.5 py-1 text-[11px] text-slate-300 transition hover:border-slate-700 hover:text-slate-100"
            >
              <span className={`h-1.5 w-1.5 rounded-full ${cfg.dotClass}`} />
              <span className="font-mono">@{cfg.xHandle}</span>
              <ExternalLink className="h-2.5 w-2.5 text-slate-500" />
            </a>
          );
        })}
      </div>
    </div>
  );
}
