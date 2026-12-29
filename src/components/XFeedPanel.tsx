'use client';

import { useMemo, useState } from 'react';
import {
  AtSign,
  Camera,
  ChevronDown,
  ChevronUp,
  ExternalLink,
  Globe,
  LayoutGrid,
  Newspaper,
  Pin,
  Plus,
  Tv,
} from 'lucide-react';
import { AllOfficialFeeds } from '@/components/AllOfficialFeeds';
import { OfficialFacebookFeed } from '@/components/OfficialFacebookFeed';
import { OfficialInstagramFeed } from '@/components/OfficialInstagramFeed';
import { OfficialNewsFeed } from '@/components/OfficialNewsFeed';
import { OfficialXFeed } from '@/components/OfficialXFeed';
import { OfficialYoutubeFeed } from '@/components/OfficialYoutubeFeed';
import { PinXPostModal } from '@/components/PinXPostModal';
import { XTweetEmbedCard } from '@/components/XTweetEmbedCard';
import { GAMES, GAME_ORDER, X_POST_TAG_LABELS } from '@/lib/games';
import { GameId, PinnedXPost, PinnedXPostFormValues } from '@/types/event';

interface XFeedPanelProps {
  selectedGames: GameId[];
  searchQuery: string;
  posts: PinnedXPost[];
  error: string | null;
  onAddPost: (values: PinnedXPostFormValues) => Promise<void>;
  onDeletePost: (postId: string) => Promise<void>;
}

type ActiveSubTab = 'all' | 'news' | 'x' | 'instagram' | 'youtube' | 'facebook' | 'pinned';

export function XFeedPanel({
  selectedGames,
  searchQuery,
  posts,
  error,
  onAddPost,
  onDeletePost,
}: XFeedPanelProps) {
  const [expanded, setExpanded] = useState(true);
  const [subTab, setSubTab] = useState<ActiveSubTab>('all');
  const [pinModalOpen, setPinModalOpen] = useState(false);

  const visibleGameIds = useMemo(
    () => GAME_ORDER.filter((id) => selectedGames.includes(id)),
    [selectedGames]
  );

  const defaultModalGameId: GameId = visibleGameIds[0] ?? 'genshin';

  const normalizedSearch = searchQuery.trim().toLowerCase();

  const filteredPosts = useMemo(() => {
    return posts.filter((post) => {
      if (!selectedGames.includes(post.gameId)) return false;
      if (normalizedSearch) {
        const game = GAMES[post.gameId];
        const haystack = `${game.name} ${game.xHandle} ${post.authorHandle} ${X_POST_TAG_LABELS[post.tag]} ${post.note}`.toLowerCase();
        if (!haystack.includes(normalizedSearch)) return false;
      }
      return true;
    });
  }, [posts, selectedGames, normalizedSearch]);

  return (
    <section
      aria-labelledby="x-feed-heading"
      className="rounded-2xl border border-slate-800/80 bg-[#11151f] p-4 sm:p-5"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          id="btn-toggle-x-feed"
          type="button"
          onClick={() => setExpanded((v) => !v)}
          className="flex flex-1 items-center gap-2.5 text-left"
          aria-expanded={expanded}
        >
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-sky-500/15 text-sky-400">
            <Newspaper className="h-4 w-4" />
          </div>
          <div className="min-w-0">
            <h2
              id="x-feed-heading"
              className="text-sm font-bold tracking-tight text-slate-100 sm:text-base"
            >
              Berita Resmi, X JP, IG, YouTube, Facebook &amp; Pin X
            </h2>
            <p className="text-xs text-slate-400">
              Feed pengumuman resmi 4 game, X JP (Litescrape), Instagram ($0
              Monid), YouTube ($0 Monid), Facebook ID (Litescrape), &amp; pin post X
            </p>
          </div>
        </button>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex items-center gap-1.5 rounded-lg border border-slate-800 bg-slate-950/70 px-2.5 py-1 text-[11px]">
            <Pin className="h-3 w-3 text-emerald-400" />
            <span className="text-slate-400">Pin X</span>
            <span className="rounded bg-slate-800 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-slate-200">
              {filteredPosts.length}
            </span>
          </div>

          <button
            id="btn-open-pin-x-modal"
            type="button"
            onClick={() => {
              setExpanded(true);
              setSubTab('pinned');
              setPinModalOpen(true);
            }}
            className="inline-flex items-center gap-1 rounded-lg border border-sky-500/35 bg-sky-500/15 px-2.5 py-1.5 text-[11px] font-semibold text-sky-200 transition hover:bg-sky-500/25"
          >
            <Plus className="h-3.5 w-3.5" />
            Pin Post X
          </button>

          <button
            type="button"
            onClick={() => setExpanded((v) => !v)}
            aria-label={expanded ? 'Tutup panel Feed Sosial' : 'Buka panel Feed Sosial'}
            className="inline-flex items-center justify-center rounded-lg border border-slate-800 bg-slate-950/70 p-1.5 text-slate-400 transition hover:border-slate-700 hover:text-slate-100"
          >
            {expanded ? (
              <ChevronUp className="h-4 w-4" />
            ) : (
              <ChevronDown className="h-4 w-4" />
            )}
          </button>
        </div>
      </div>

      {/* Pintasan cepat 4 akun X selalu mudah diakses meski panel di-collapse */}
      {!expanded && (
        <div className="mt-3 flex flex-wrap items-center gap-1.5 border-t border-slate-800/70 pt-3">
          <span className="mr-1 text-[11px] text-slate-500">Akun X resmi:</span>
          {visibleGameIds.map((id) => {
            const cfg = GAMES[id];
            return (
              <a
                key={id}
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
      )}

      {expanded && (
        <div className="mt-4 space-y-4 border-t border-slate-800/80 pt-4">
          {error && (
            <div
              role="alert"
              className="rounded-xl border border-amber-500/35 bg-amber-500/10 px-3.5 py-2.5 text-xs text-amber-200"
            >
              {error}
            </div>
          )}

          {/* Sub-tab switcher: Semua -> Berita Resmi -> X JP -> IG -> YT -> FB -> Pin X */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="inline-flex flex-wrap rounded-xl border border-slate-800 bg-slate-950/80 p-1">
              <button
                id="tab-official-all"
                type="button"
                onClick={() => setSubTab('all')}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                  subTab === 'all'
                    ? 'bg-slate-800 text-slate-100 shadow-sm'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                <LayoutGrid className="h-3.5 w-3.5 text-emerald-400" />
                Semua
              </button>
              <button
                id="tab-official-news"
                type="button"
                onClick={() => setSubTab('news')}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                  subTab === 'news'
                    ? 'bg-slate-800 text-slate-100 shadow-sm'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                <Newspaper className="h-3.5 w-3.5" />
                Berita Resmi
              </button>
              <button
                id="tab-official-x"
                type="button"
                onClick={() => setSubTab('x')}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                  subTab === 'x'
                    ? 'bg-slate-800 text-sky-200 shadow-sm'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                <AtSign className="h-3.5 w-3.5 text-sky-400" />
                X JP
              </button>
              <button
                id="tab-official-instagram"
                type="button"
                onClick={() => setSubTab('instagram')}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                  subTab === 'instagram'
                    ? 'bg-slate-800 text-pink-200 shadow-sm'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                <Camera className="h-3.5 w-3.5 text-pink-400" />
                IG
              </button>
              <button
                id="tab-official-youtube"
                type="button"
                onClick={() => setSubTab('youtube')}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                  subTab === 'youtube'
                    ? 'bg-slate-800 text-rose-200 shadow-sm'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                <Tv className="h-3.5 w-3.5 text-rose-400" />
                Video YouTube
              </button>
              <button
                id="tab-official-facebook"
                type="button"
                onClick={() => setSubTab('facebook')}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                  subTab === 'facebook'
                    ? 'bg-slate-800 text-blue-200 shadow-sm'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                <Globe className="h-3.5 w-3.5 text-blue-400" />
                Facebook ID
              </button>
              <button
                id="tab-x-pinned"
                type="button"
                onClick={() => setSubTab('pinned')}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                  subTab === 'pinned'
                    ? 'bg-slate-800 text-slate-100 shadow-sm'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                <Pin className="h-3.5 w-3.5" />
                Post Disematkan
                <span className="rounded-full bg-slate-900 px-1.5 py-0.5 font-mono text-[10px] text-slate-300">
                  {filteredPosts.length}
                </span>
              </button>
            </div>
          </div>

          {subTab === 'all' ? (
            <AllOfficialFeeds
              selectedGames={selectedGames}
              searchQuery={searchQuery}
            />
          ) : subTab === 'news' ? (
            <OfficialNewsFeed
              selectedGames={selectedGames}
              searchQuery={searchQuery}
            />
          ) : subTab === 'x' ? (
            <OfficialXFeed
              selectedGames={selectedGames}
              searchQuery={searchQuery}
            />
          ) : subTab === 'instagram' ? (
            <OfficialInstagramFeed
              selectedGames={selectedGames}
              searchQuery={searchQuery}
            />
          ) : subTab === 'youtube' ? (
            <OfficialYoutubeFeed
              selectedGames={selectedGames}
              searchQuery={searchQuery}
            />
          ) : subTab === 'facebook' ? (
            <OfficialFacebookFeed
              selectedGames={selectedGames}
              searchQuery={searchQuery}
            />
          ) : (
            <div className="space-y-3">
              {/* Pintasan langsung ke 4 akun X resmi versi JP */}
              <div className="flex flex-wrap items-center gap-1.5 rounded-xl border border-slate-800/70 bg-slate-950/60 px-3 py-2">
                <span className="mr-1 text-[11px] font-medium text-slate-400">
                  Buka profil X JP resmi:
                </span>
                {visibleGameIds.map((id) => {
                  const cfg = GAMES[id];
                  return (
                    <a
                      key={id}
                      href={cfg.xProfileUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 rounded-full border border-slate-800 bg-slate-900/80 px-2.5 py-1 text-[11px] text-slate-200 transition hover:border-sky-500/40 hover:text-white"
                    >
                      <span className={`h-1.5 w-1.5 rounded-full ${cfg.dotClass}`} />
                      <span className="font-mono">@{cfg.xHandle}</span>
                      <ExternalLink className="h-2.5 w-2.5 text-slate-500" />
                    </a>
                  );
                })}
              </div>

              {filteredPosts.length === 0 ? (
                <div className="flex flex-col items-center justify-center gap-3 rounded-xl border border-dashed border-slate-800 bg-slate-950/40 px-5 py-10 text-center">
                  <div className="flex h-10 w-10 items-center justify-center rounded-full bg-slate-800/80 text-slate-400">
                    <Pin className="h-5 w-5" />
                  </div>
                  <div className="max-w-sm space-y-1">
                    <p className="text-sm font-semibold text-slate-200">
                      Belum ada postingan X yang disematkan
                    </p>
                    <p className="text-xs text-slate-400">
                      Klik <strong className="text-slate-200">Pin Post X</strong>{' '}
                      untuk menyimpan link post penting (kode redeem, pengumuman
                      livestream, atau info maintenance) agar selalu sinkron di PC
                      &amp; HP.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setPinModalOpen(true)}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-sky-500 px-3.5 py-2 text-xs font-semibold text-slate-950 transition hover:bg-sky-400"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Pin Post X Pertama
                  </button>
                </div>
              ) : (
                <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
                  {filteredPosts.map((post) => (
                    <XTweetEmbedCard
                      key={post.id}
                      post={post}
                      onDelete={onDeletePost}
                    />
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {pinModalOpen && (
        <PinXPostModal
          defaultGameId={defaultModalGameId}
          onClose={() => setPinModalOpen(false)}
          onSubmit={onAddPost}
        />
      )}
    </section>
  );
}
