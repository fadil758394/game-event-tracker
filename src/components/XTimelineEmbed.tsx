'use client';

import { useEffect, useRef, useState } from 'react';
import { ExternalLink, RefreshCw, AlertCircle } from 'lucide-react';
import { loadTwitterWidgetsScript } from '@/lib/xWidgets';

interface XTimelineEmbedProps {
  handle: string;
  profileUrl: string;
  gameName: string;
}

type EmbedStatus = 'loading' | 'ready' | 'fallback';

const RENDER_TIMEOUT_MS = 7000;

function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = window.setTimeout(() => {
      reject(new Error('Embed render timeout'));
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

export function XTimelineEmbed({
  handle,
  profileUrl,
  gameName,
}: XTimelineEmbedProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [status, setStatus] = useState<EmbedStatus>('loading');
  const [retrySeed, setRetrySeed] = useState(0);

  useEffect(() => {
    let cancelled = false;
    const container = containerRef.current;
    if (!container) return;

    container.innerHTML = '';

    const mountTimeline = async () => {
      try {
        const widgets = await loadTwitterWidgetsScript(6000);
        if (cancelled || !containerRef.current) return;

        const el = await withTimeout(
          widgets.createTimeline(
            { sourceType: 'profile', screenName: handle },
            containerRef.current,
            {
              theme: 'dark',
              height: 540,
              dnt: true,
              chrome: 'nofooter noborders transparent',
            }
          ),
          RENDER_TIMEOUT_MS
        );

        if (cancelled) return;

        // Pastikan elemen iframe benar-benar ter-render (bukan kosong/ditolak X)
        if (el && containerRef.current && containerRef.current.childElementCount > 0) {
          setStatus('ready');
        } else {
          setStatus('fallback');
        }
      } catch {
        if (!cancelled) {
          setStatus('fallback');
        }
      }
    };

    void mountTimeline();

    return () => {
      cancelled = true;
      if (container) {
        container.innerHTML = '';
      }
    };
  }, [handle, retrySeed]);

  const handleRetry = () => {
    setStatus('loading');
    setRetrySeed((n) => n + 1);
  };

  return (
    <div className="relative overflow-hidden rounded-xl border border-slate-800/80 bg-[#0b0e15]">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800/80 bg-slate-950/60 px-3.5 py-2.5">
        <div className="flex items-center gap-2 text-xs">
          <span className="font-semibold text-slate-100">{gameName}</span>
          <span className="font-mono text-slate-400">@{handle}</span>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleRetry}
            className="inline-flex items-center gap-1 rounded-lg border border-slate-700/80 bg-slate-900 px-2.5 py-1 text-[11px] font-medium text-slate-300 transition hover:border-slate-600 hover:text-slate-100"
          >
            <RefreshCw className="h-3 w-3" />
            Muat Ulang
          </button>
          <a
            href={profileUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 rounded-lg border border-sky-500/30 bg-sky-500/15 px-2.5 py-1 text-[11px] font-semibold text-sky-200 transition hover:bg-sky-500/25"
          >
            Buka di X
            <ExternalLink className="h-3 w-3" />
          </a>
        </div>
      </div>

      {status === 'fallback' ? (
        <div className="flex flex-col items-center justify-center gap-3 px-5 py-10 text-center">
          <div className="flex h-10 w-10 items-center justify-center rounded-full bg-amber-500/15 text-amber-300">
            <AlertCircle className="h-5 w-5" />
          </div>
          <div className="max-w-md space-y-1">
            <p className="text-sm font-semibold text-slate-100">
              Timeline embed @{handle} tidak merespons
            </p>
            <p className="text-xs leading-relaxed text-slate-400">
              Widget timeline profil X sering dibatasi jika belum login X di
              browser ini atau diblokir tracker blocker/jaringan. Kamu tetap
              bisa membuka akun langsung di X, atau simpan post penting di tab{' '}
              <strong className="text-slate-200">Post Disematkan</strong>.
            </p>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
            <a
              href={profileUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 rounded-xl bg-sky-500 px-3.5 py-2 text-xs font-semibold text-slate-950 transition hover:bg-sky-400"
            >
              Buka @{handle} di X
              <ExternalLink className="h-3.5 w-3.5" />
            </a>
            <button
              type="button"
              onClick={handleRetry}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-900 px-3.5 py-2 text-xs font-semibold text-slate-200 transition hover:border-slate-600 hover:bg-slate-800"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Coba Lagi
            </button>
          </div>
        </div>
      ) : (
        <div className="relative min-h-[280px]">
          {/* Container tetap visible di layout (bukan display:none) agar widgets.js bisa mengukur dimensi */}
          <div
            ref={containerRef}
            className={`px-2 py-2 transition-opacity duration-200 ${
              status === 'ready' ? 'opacity-100' : 'opacity-0'
            }`}
          />

          {status === 'loading' && (
            <div className="absolute inset-0 z-10 flex flex-col justify-center space-y-3 bg-[#0b0e15] p-4">
              <div className="h-4 w-40 animate-pulse rounded bg-slate-800/80" />
              <div className="h-24 animate-pulse rounded-xl bg-slate-800/60" />
              <div className="h-24 animate-pulse rounded-xl bg-slate-800/60" />
              <p className="text-center text-[11px] text-slate-500">
                Memuat timeline resmi @{handle} dari X...
              </p>
            </div>
          )}
        </div>
      )}

      {status === 'ready' && (
        <div className="border-t border-slate-800/70 bg-slate-950/40 px-3.5 py-2 text-[11px] text-slate-500">
          Jika postingan tidak tampil terbaru (kebijakan login X), klik{' '}
          <a
            href={profileUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="text-sky-400 underline-offset-2 hover:underline"
          >
            Buka di X
          </a>{' '}
          atau sematkan post penting di tab Post Disematkan.
        </div>
      )}
    </div>
  );
}
