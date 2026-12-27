'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { doc, onSnapshot } from 'firebase/firestore';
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
import { db } from '@/lib/firebase';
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

interface GameFeedState {
  items: XPostItem[];
  fetchedAt: number | null;
  error: string | null;
}

function formatPublishedLabel(publishedAt: string | null): string | null {
  if (!publishedAt) return null;
  const parsed = Date.parse(publishedAt);
  if (Number.isFinite(parsed)) {
    return formatWibDateTime(parsed);
  }
  return publishedAt;
}

function sortXPosts(posts: XPostItem[]): XPostItem[] {
  return [...posts].sort((a, b) => {
    const ta = a.publishedAt ? Date.parse(a.publishedAt) : NaN;
    const tb = b.publishedAt ? Date.parse(b.publishedAt) : NaN;
    if (Number.isFinite(ta) && Number.isFinite(tb) && tb !== ta) return tb - ta;
    if (a.isOfficialAccount !== b.isOfficialAccount) {
      return a.isOfficialAccount ? -1 : 1;
    }
    if (Number.isFinite(tb)) return 1;
    if (Number.isFinite(ta)) return -1;
    return 0;
  });
}

export function OfficialXFeed({
  selectedGames,
  searchQuery,
  onQuickPin,
}: OfficialXFeedProps) {
  const visibleGames = useMemo(
    () => GAME_ORDER.filter((id) => selectedGames.includes(id)),
    [selectedGames]
  );

  const [activeFilter, setActiveFilter] = useState<GameId | 'all'>('all');
  const [configured, setConfigured] = useState<boolean>(true);
  const [fromFirestore, setFromFirestore] = useState<boolean>(false);
  const [firestoreChecked, setFirestoreChecked] = useState<boolean>(!db);
  const [byGame, setByGame] = useState<Partial<Record<GameId, GameFeedState>>>(
    {}
  );
  const [loadingGame, setLoadingGame] = useState<GameId | null>(null);
  const [refreshing, setRefreshing] = useState<boolean>(false);
  const [officialOnly, setOfficialOnly] = useState<boolean>(false);
  const [pinningId, setPinningId] = useState<string | null>(null);
  const [pinnedIds, setPinnedIds] = useState<Record<string, boolean>>({});

  // Jika filter game spesifik tidak lagi terpilih di filter global, kembali ke 'all'
  const resolvedFilter: GameId | 'all' =
    activeFilter === 'all' || visibleGames.includes(activeFilter)
      ? activeFilter
      : 'all';

  const fallbackTargetGame: GameId =
    resolvedFilter === 'all' ? visibleGames[0] ?? 'genshin' : resolvedFilter;

  const loadGameFeedFromApi = useCallback(
    async (gameId: GameId, force: boolean) => {
      const url = force
        ? `/api/x-feed?game=${gameId}&force=1`
        : `/api/x-feed?game=${gameId}`;
      const res = await fetch(url, {
        cache: force ? 'no-store' : 'default',
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return (await res.json()) as XFeedResponse;
    },
    []
  );

  // 1. Prioritaskan baca cache instan 4 game dari Firestore (disinkronkan GitHub Actions tiap 12 jam)
  useEffect(() => {
    if (!db) return;
    let cancelled = false;

    const unsubscribe = onSnapshot(
      doc(db, 'social_feeds', 'x'),
      (snap) => {
        if (cancelled) return;
        if (snap.exists()) {
          const data = snap.data();
          const syncedItems = Array.isArray(data.items)
            ? (data.items as XPostItem[])
            : [];
          const syncedAt =
            typeof data.fetchedAt === 'number' ? data.fetchedAt : null;
          const syncedErrors =
            (data.sourceErrors as Partial<Record<GameId, string>>) ?? {};

          if (syncedItems.length > 0) {
            const grouped: Partial<Record<GameId, GameFeedState>> = {};
            for (const gid of GAME_ORDER) {
              grouped[gid] = {
                items: syncedItems.filter((p) => p.gameId === gid),
                fetchedAt: syncedAt,
                error: syncedErrors[gid] ?? null,
              };
            }
            setByGame(grouped);
            setFromFirestore(true);
            setConfigured(true);
            setFirestoreChecked(true);
            return;
          }
        }
        setFirestoreChecked(true);
      },
      () => {
        if (!cancelled) setFirestoreChecked(true);
      }
    );

    return () => {
      cancelled = true;
      unsubscribe();
    };
  }, []);

  const hasLoadedFallbackTarget = byGame[fallbackTargetGame] !== undefined;

  // 2. Fallback ke API live (1 game) hanya jika Firestore belum punya data
  useEffect(() => {
    if (!firestoreChecked || hasLoadedFallbackTarget) return;
    let cancelled = false;

    const run = async () => {
      setLoadingGame(fallbackTargetGame);
      try {
        const data = await loadGameFeedFromApi(fallbackTargetGame, false);
        if (cancelled) return;
        setConfigured(Boolean(data.configured));
        setByGame((prev) => ({
          ...prev,
          [fallbackTargetGame]: {
            items: Array.isArray(data.items) ? data.items : [],
            fetchedAt: data.fetchedAt ?? null,
            error: data.sourceErrors?.[fallbackTargetGame] ?? null,
          },
        }));
      } catch {
        if (cancelled) return;
        setByGame((prev) => ({
          ...prev,
          [fallbackTargetGame]: {
            items: [],
            fetchedAt: Date.now(),
            error: `Gagal memuat feed X untuk ${GAMES[fallbackTargetGame].shortName}. Coba klik Muat Ulang.`,
          },
        }));
      } finally {
        if (!cancelled) setLoadingGame(null);
      }
    };

    void run();
    return () => {
      cancelled = true;
    };
  }, [
    fallbackTargetGame,
    firestoreChecked,
    hasLoadedFallbackTarget,
    loadGameFeedFromApi,
  ]);

  const handleRefresh = useCallback(async () => {
    setRefreshing(true);
    try {
      const target = fallbackTargetGame;
      const data = await loadGameFeedFromApi(target, true);
      setFromFirestore(false);
      setConfigured(Boolean(data.configured));
      setByGame((prev) => ({
        ...prev,
        [target]: {
          items: Array.isArray(data.items) ? data.items : [],
          fetchedAt: data.fetchedAt ?? null,
          error: data.sourceErrors?.[target] ?? null,
        },
      }));
    } catch {
      const target = fallbackTargetGame;
      setByGame((prev) => ({
        ...prev,
        [target]: {
          items: prev[target]?.items ?? [],
          fetchedAt: prev[target]?.fetchedAt ?? null,
          error: `Gagal memperbarui feed X untuk ${GAMES[target].shortName}. Coba beberapa saat lagi.`,
        },
      }));
    } finally {
      setRefreshing(false);
    }
  }, [fallbackTargetGame, loadGameFeedFromApi]);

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

  const allVisibleItems = useMemo(() => {
    const combined: XPostItem[] = [];
    for (const gid of visibleGames) {
      const st = byGame[gid];
      if (st?.items?.length) {
        combined.push(...st.items);
      }
    }
    return sortXPosts(combined);
  }, [byGame, visibleGames]);

  const activeItems = useMemo(() => {
    if (resolvedFilter === 'all') return allVisibleItems;
    return byGame[resolvedFilter]?.items ?? [];
  }, [allVisibleItems, byGame, resolvedFilter]);

  const fetchedAt = useMemo(() => {
    if (resolvedFilter !== 'all') {
      return byGame[resolvedFilter]?.fetchedAt ?? null;
    }
    let latest: number | null = null;
    for (const gid of visibleGames) {
      const ts = byGame[gid]?.fetchedAt ?? null;
      if (ts !== null && (latest === null || ts > latest)) {
        latest = ts;
      }
    }
    return latest;
  }, [byGame, resolvedFilter, visibleGames]);

  const errorEntries = useMemo(() => {
    const targetList =
      resolvedFilter === 'all' ? visibleGames : [resolvedFilter];
    const errs: Array<[GameId, string]> = [];
    for (const gid of targetList) {
      const msg = byGame[gid]?.error;
      if (msg) errs.push([gid, msg]);
    }
    return errs;
  }, [byGame, resolvedFilter, visibleGames]);

  const isLoading =
    !firestoreChecked ||
    (loadingGame === fallbackTargetGame && activeItems.length === 0);

  const normalizedSearch = searchQuery.trim().toLowerCase();

  const officialCount = useMemo(
    () => activeItems.filter((p) => p.isOfficialAccount).length,
    [activeItems]
  );

  const filteredItems = useMemo(() => {
    return activeItems.filter((post) => {
      if (officialOnly && !post.isOfficialAccount) {
        return false;
      }
      if (normalizedSearch) {
        const hay = `${post.text} ${post.authorHandle} ${post.authorName ?? ''} ${GAMES[post.gameId].name}`.toLowerCase();
        if (!hay.includes(normalizedSearch)) return false;
      }
      return true;
    });
  }, [activeItems, normalizedSearch, officialOnly]);

  return (
    <div className="space-y-3">
      {/* Top Game Switcher & Refresh Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setActiveFilter('all')}
            className={`rounded-lg border px-2.5 py-1 text-[11px] font-semibold transition ${
              resolvedFilter === 'all'
                ? 'border-sky-400/50 bg-sky-500/20 text-sky-100'
                : 'border-slate-800 bg-slate-950/60 text-slate-400 hover:text-slate-200'
            }`}
          >
            Semua ({allVisibleItems.length})
          </button>

          {visibleGames.map((gid) => {
            const cfg = GAMES[gid];
            const loaded = byGame[gid];
            const isActive = resolvedFilter === gid;
            return (
              <button
                key={gid}
                type="button"
                onClick={() => setActiveFilter(gid)}
                className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[11px] font-semibold transition ${
                  isActive
                    ? cfg.pillActiveClass
                    : 'border-slate-800 bg-slate-950/60 text-slate-400 hover:text-slate-200'
                }`}
              >
                <span className={`h-1.5 w-1.5 rounded-full ${cfg.dotClass}`} />
                {cfg.shortName}
                {loaded && (
                  <span className="font-mono text-[10px] opacity-75">
                    {loaded.items.length}
                  </span>
                )}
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
            {fromFirestore ? 'Sync Firestore • $0' : 'Monid $0 Free'}
          </span>
          {fetchedAt && (
            <span className="hidden text-[11px] text-slate-500 sm:inline">
              Update: {formatWibDateTime(fetchedAt)}
            </span>
          )}
          <button
            type="button"
            onClick={handleRefresh}
            disabled={refreshing || isLoading}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-800 bg-slate-950/70 px-2.5 py-1 text-[11px] font-medium text-slate-300 transition hover:border-slate-700 hover:text-slate-100 disabled:opacity-50"
          >
            <RefreshCw
              className={`h-3 w-3 ${refreshing || isLoading ? 'animate-spin' : ''}`}
            />
            Muat Ulang
          </button>
        </div>
      </div>

      {/* Info catatan kecil */}
      {configured && !isLoading && activeItems.length > 0 && (
        <p className="text-[11px] text-slate-500">
          {fromFirestore
            ? 'Dimuat instan dari cache Firestore (4 game disinkronkan otomatis tiap 12 jam via GitHub Actions). Klik Muat Ulang hanya jika butuh cek live.'
            : 'Belum ada cache Firestore — menampilkan hasil live sementara. Jalankan workflow Sync Game Events di GitHub Actions agar 4 game langsung muncul penuh di tab Semua.'}
        </p>
      )}

      {/* Unconfigured Setup Notice */}
      {!isLoading && !configured && (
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
                menarik post X secara otomatis (terkunci{' '}
                <code className="rounded bg-slate-950/70 px-1 py-0.5 font-mono text-[11px]">
                  maxCost: 0
                </code>{' '}
                / gratis).
              </p>
            </div>
          </div>
        </div>
      )}

      {errorEntries.length > 0 && configured && (
        <div className="flex items-center gap-2 rounded-xl border border-amber-500/35 bg-amber-500/10 px-3.5 py-2.5 text-xs text-amber-200">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>
            {errorEntries
              .map(([gid, msg]) => `${GAMES[gid].shortName}: ${msg}`)
              .join(' • ')}
          </span>
        </div>
      )}

      {/* Loading Skeleton */}
      {isLoading ? (
        <div className="space-y-2.5">
          <p className="text-xs text-slate-400">
            Menarik post X untuk{' '}
            <strong className="text-slate-200">
              {GAMES[fallbackTargetGame].name}
            </strong>{' '}
            via Monid...
          </p>
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            {Array.from({ length: 4 }).map((_, i) => (
              <div
                key={i}
                className="h-36 animate-pulse rounded-xl border border-slate-800/80 bg-slate-900/60"
              />
            ))}
          </div>
        </div>
      ) : filteredItems.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-800 bg-slate-950/40 px-4 py-8 text-center text-xs text-slate-400">
          {officialOnly
            ? 'Belum ada post dari akun resmi yang cocok di hasil saat ini. Matikan filter "Akun Resmi" atau buka profil X langsung di bawah.'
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
