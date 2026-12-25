'use client';

import { useMemo, useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  ExternalLink,
  MessageSquareText,
  Pin,
  Plus,
} from 'lucide-react';
import { PinXPostModal } from '@/components/PinXPostModal';
import { XTimelineEmbed } from '@/components/XTimelineEmbed';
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

type ActiveSubTab = 'timeline' | 'pinned';

export function XFeedPanel({
  selectedGames,
  searchQuery,
  posts,
  error,
  onAddPost,
  onDeletePost,
}: XFeedPanelProps) {
  const [expanded, setExpanded] = useState(false);
  const [subTab, setSubTab] = useState<ActiveSubTab>('timeline');
  const [preferredGameId, setPreferredGameId] = useState<GameId>('genshin');
  const [pinModalOpen, setPinModalOpen] = useState(false);

  const visibleGameIds = useMemo(
    () => GAME_ORDER.filter((id) => selectedGames.includes(id)),
    [selectedGames]
  );

  const activeGameId: GameId = visibleGameIds.includes(preferredGameId)
    ? preferredGameId
    : (visibleGameIds[0] ?? 'genshin');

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

  const activeGameConfig = GAMES[activeGameId];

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
            <MessageSquareText className="h-4 w-4" />
          </div>
          <div className="min-w-0">
            <h2
              id="x-feed-heading"
              className="text-sm font-bold tracking-tight text-slate-100 sm:text-base"
            >
              Feed X Resmi &amp; Post Disematkan
            </h2>
            <p className="text-xs text-slate-400">
              Timeline 4 akun resmi X + simpan post penting (redeem code,
              livestream, pengumuman)
            </p>
          </div>
        </button>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex items-center gap-1.5 rounded-lg border border-slate-800 bg-slate-950/70 px-2.5 py-1 text-[11px]">
            <Pin className="h-3 w-3 text-emerald-400" />
            <span className="text-slate-400">Disematkan</span>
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
            aria-label={expanded ? 'Tutup panel Feed X' : 'Buka panel Feed X'}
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
          <span className="mr-1 text-[11px] text-slate-500">Akun resmi:</span>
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

          {/* Sub-tab switcher */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="inline-flex rounded-xl border border-slate-800 bg-slate-950/80 p-1">
              <button
                id="tab-x-timeline"
                type="button"
                onClick={() => setSubTab('timeline')}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                  subTab === 'timeline'
                    ? 'bg-slate-800 text-slate-100 shadow-sm'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                <MessageSquareText className="h-3.5 w-3.5" />
                Timeline Resmi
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

            {subTab === 'timeline' && (
              <div className="flex flex-wrap items-center gap-1.5">
                {visibleGameIds.map((id) => {
                  const cfg = GAMES[id];
                  const active = activeGameId === id;
                  return (
                    <button
                      key={id}
                      type="button"
                      onClick={() => setPreferredGameId(id)}
                      className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium transition ${
                        active
                          ? cfg.pillActiveClass
                          : 'border-slate-800 bg-slate-950/60 text-slate-400 hover:border-slate-700 hover:text-slate-200'
                      }`}
                    >
                      <span
                        className={`h-1.5 w-1.5 rounded-full ${cfg.dotClass}`}
                      />
                      <span>{cfg.shortName}</span>
                      <span className="hidden font-mono text-[10px] opacity-75 sm:inline">
                        @{cfg.xHandle}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {subTab === 'timeline' ? (
            <XTimelineEmbed
              key={activeGameConfig.xHandle}
              handle={activeGameConfig.xHandle}
              profileUrl={activeGameConfig.xProfileUrl}
              gameName={activeGameConfig.name}
            />
          ) : filteredPosts.length === 0 ? (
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

      {pinModalOpen && (
        <PinXPostModal
          defaultGameId={activeGameId}
          onClose={() => setPinModalOpen(false)}
          onSubmit={onAddPost}
        />
      )}
    </section>
  );
}
