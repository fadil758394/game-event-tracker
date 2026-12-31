'use client';

import { useEffect, useRef, useState } from 'react';
import {
  Check,
  Copy,
  ExternalLink,
  Trash2,
} from 'lucide-react';
import { GAMES, X_POST_TAG_LABELS } from '@/lib/games';
import { formatWibDateTime } from '@/lib/time';
import { loadTwitterWidgetsScript } from '@/lib/xWidgets';
import { PinnedXPost, XPostTag } from '@/types/event';

interface XTweetEmbedCardProps {
  post: PinnedXPost;
  onDelete: (postId: string) => Promise<void>;
}

const TAG_BADGE_CLASSES: Record<XPostTag, string> = {
  redeem_code: 'border-emerald-500/35 bg-emerald-500/15 text-emerald-300',
  livestream: 'border-rose-500/35 bg-rose-500/15 text-rose-300',
  announcement: 'border-sky-500/35 bg-sky-500/15 text-sky-300',
  guide: 'border-amber-500/35 bg-amber-500/15 text-amber-300',
  other: 'border-slate-700 bg-slate-800/80 text-slate-300',
};

type TweetEmbedStatus = 'loading' | 'ready' | 'fallback';

const TWEET_RENDER_TIMEOUT_MS = 7000;

function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = window.setTimeout(() => {
      reject(new Error('Tweet embed timeout'));
    }, ms);
    promise.then(
      (value) => {
        window.clearTimeout(timer);
        resolve(value);
      },
      (err) => {
        window.clearTimeout(timer);
        reject(err);
      }
    );
  });
}

export function XTweetEmbedCard({ post, onDelete }: XTweetEmbedCardProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [embedStatus, setEmbedStatus] = useState<TweetEmbedStatus>('loading');
  const [copied, setCopied] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const game = GAMES[post.gameId];

  useEffect(() => {
    let cancelled = false;
    const container = containerRef.current;
    if (!container) return;

    container.replaceChildren();

    const mountTweet = async () => {
      try {
        const widgets = await loadTwitterWidgetsScript(6000);
        if (cancelled || !containerRef.current) return;

        const el = await withTimeout(
          widgets.createTweet(post.tweetId, containerRef.current, {
            theme: 'dark',
            dnt: true,
            conversation: 'none',
            align: 'center',
          }),
          TWEET_RENDER_TIMEOUT_MS
        );

        if (cancelled) return;
        if (el && containerRef.current && containerRef.current.childElementCount > 0) {
          setEmbedStatus('ready');
        } else {
          setEmbedStatus('fallback');
        }
      } catch {
        if (!cancelled) {
          setEmbedStatus('fallback');
        }
      }
    };

    void mountTweet();

    return () => {
      cancelled = true;
      if (container) {
        container.replaceChildren();
      }
    };
  }, [post.tweetId]);

  const handleCopyNote = async () => {
    if (!post.note) return;
    try {
      await navigator.clipboard.writeText(post.note);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // ignore clipboard errors
    }
  };

  const handleDelete = async () => {
    if (deleting) return;
    setDeleting(true);
    try {
      await onDelete(post.id);
    } finally {
      setDeleting(false);
    }
  };

  return (
    <article className="flex flex-col overflow-hidden rounded-xl border border-slate-800/85 bg-[#0b0e15]">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800/80 bg-slate-950/60 px-3.5 py-2.5">
        <div className="flex flex-wrap items-center gap-1.5">
          <span
            className={`inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-[11px] font-semibold ${game.badgeClass}`}
          >
            <span className={`h-1.5 w-1.5 rounded-full ${game.dotClass}`} />
            {game.shortName}
          </span>
          <span
            className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[11px] font-medium ${TAG_BADGE_CLASSES[post.tag]}`}
          >
            {X_POST_TAG_LABELS[post.tag]}
          </span>
          {post.authorHandle && (
            <span className="font-mono text-[11px] text-slate-400">
              @{post.authorHandle}
            </span>
          )}
        </div>

        <div className="flex items-center gap-1">
          <a
            href={post.url}
            target="_blank"
            rel="noopener noreferrer"
            title="Buka postingan asli di X"
            className="inline-flex items-center gap-1 rounded-lg border border-slate-800 bg-slate-900 px-2 py-1 text-[11px] font-medium text-slate-300 transition hover:border-slate-700 hover:text-sky-300"
          >
            <ExternalLink className="h-3 w-3" />
            <span className="hidden sm:inline">X</span>
          </a>
          <button
            type="button"
            disabled={deleting}
            onClick={handleDelete}
            title="Hapus dari daftar pin"
            aria-label="Hapus postingan X dari daftar pin"
            className="inline-flex items-center justify-center rounded-lg border border-slate-800 bg-slate-900 p-1.5 text-slate-400 transition hover:border-rose-500/40 hover:bg-rose-500/15 hover:text-rose-300 disabled:opacity-50"
          >
            <Trash2 className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {post.note && (
        <div className="flex items-start justify-between gap-2 border-b border-slate-800/70 bg-slate-900/55 px-3.5 py-2.5">
          <p className="whitespace-pre-wrap break-words text-xs leading-relaxed text-slate-200">
            {post.note}
          </p>
          <button
            type="button"
            onClick={handleCopyNote}
            title="Salin catatan"
            className="inline-flex shrink-0 items-center gap-1 rounded-md border border-slate-700/80 bg-slate-800/80 px-2 py-1 text-[11px] font-medium text-slate-300 transition hover:border-slate-600 hover:text-slate-100"
          >
            {copied ? (
              <>
                <Check className="h-3 w-3 text-emerald-400" />
                Tersalin
              </>
            ) : (
              <>
                <Copy className="h-3 w-3" />
                Salin
              </>
            )}
          </button>
        </div>
      )}

      <div className="flex-1 p-3">
        {embedStatus === 'fallback' ? (
          <div className="flex flex-col items-start justify-between gap-2 rounded-lg border border-slate-800 bg-slate-900/60 p-3 text-xs">
            <p className="text-slate-400">
              Preview embed X tidak tersedia di browser ini. Klik tombol di bawah
              untuk membuka postingan langsung.
            </p>
            <a
              href={post.url}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 rounded-lg border border-sky-500/35 bg-sky-500/15 px-3 py-1.5 font-semibold text-sky-200 transition hover:bg-sky-500/25"
            >
              Buka Postingan di X
              <ExternalLink className="h-3.5 w-3.5" />
            </a>
          </div>
        ) : (
          <div className="relative min-h-[140px]">
            <div
              ref={containerRef}
              className={`transition-opacity duration-200 ${
                embedStatus === 'ready' ? 'opacity-100' : 'opacity-0'
              }`}
            />

            {embedStatus === 'loading' && (
              <div className="absolute inset-0 z-10 space-y-2.5 bg-[#0b0e15] py-2">
                <div className="h-3.5 w-32 animate-pulse rounded bg-slate-800/80" />
                <div className="h-28 animate-pulse rounded-lg bg-slate-800/50" />
              </div>
            )}
          </div>
        )}
      </div>

      <div className="border-t border-slate-800/70 px-3.5 py-1.5 text-[10px] text-slate-500">
        Disematkan: {formatWibDateTime(post.createdAt)}
      </div>
    </article>
  );
}
