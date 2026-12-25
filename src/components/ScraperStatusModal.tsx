'use client';

import { useState } from 'react';
import {
  Activity,
  AlertCircle,
  CheckCircle2,
  Clock,
  HelpCircle,
  Play,
  X,
} from 'lucide-react';
import { GAME_ORDER, GAMES } from '@/lib/games';
import { formatWibDateTime } from '@/lib/time';
import { GameId, ScraperStatus } from '@/types/event';

interface ScraperStatusModalProps {
  statuses: Record<GameId, ScraperStatus | null>;
  mode: 'firestore' | 'local';
  canTrigger?: boolean;
  onTriggerScraper?: () => Promise<{ ok: boolean; message: string }>;
  onClose: () => void;
}

export function ScraperStatusModal({
  statuses,
  mode,
  canTrigger = false,
  onTriggerScraper,
  onClose,
}: ScraperStatusModalProps) {
  const [triggering, setTriggering] = useState(false);
  const [triggerResult, setTriggerResult] = useState<{
    ok: boolean;
    message: string;
  } | null>(null);

  const handleTrigger = async () => {
    if (!onTriggerScraper || triggering) return;
    setTriggering(true);
    setTriggerResult(null);
    try {
      const res = await onTriggerScraper();
      setTriggerResult(res);
    } catch (err) {
      setTriggerResult({
        ok: false,
        message:
          err instanceof Error ? err.message : 'Gagal memicu auto-scraper.',
      });
    } finally {
      setTriggering(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 p-0 backdrop-blur-sm sm:items-center sm:p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="scraper-status-title"
    >
      <div
        className="max-h-[88vh] w-full max-w-lg overflow-y-auto rounded-t-2xl border border-slate-800 bg-[#11151f] p-5 shadow-2xl sm:rounded-2xl sm:p-6"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-4 flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-sky-500/15 text-sky-400">
              <Activity className="h-4 w-4" />
            </div>
            <div>
              <h3
                id="scraper-status-title"
                className="text-base font-bold text-slate-100"
              >
                Status Auto-Scraper
              </h3>
              <p className="text-xs text-slate-400">
                Sinkronisasi otomatis setiap 12 jam (07:00 & 19:00 WIB)
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup status scraper"
            className="rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-800 hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {canTrigger && onTriggerScraper && (
          <div className="mb-4 space-y-2 rounded-xl border border-slate-800 bg-[#0c1018] p-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-[11px] text-slate-400">
                Ada event/banner mendadak? Picu GitHub Actions scraper sekarang.
              </p>
              <button
                id="btn-trigger-scraper-now"
                type="button"
                disabled={triggering}
                onClick={handleTrigger}
                className="inline-flex items-center gap-1.5 rounded-lg bg-sky-500 px-3 py-1.5 text-xs font-semibold text-slate-950 transition hover:bg-sky-400 disabled:opacity-50"
              >
                <Play className="h-3.5 w-3.5" />
                <span>{triggering ? 'Memicu...' : 'Jalankan Scraper'}</span>
              </button>
            </div>
            {triggerResult && (
              <p
                className={`rounded-lg border px-2.5 py-1.5 text-[11px] ${
                  triggerResult.ok
                    ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-200'
                    : 'border-amber-500/30 bg-amber-500/10 text-amber-200'
                }`}
              >
                {triggerResult.message}
              </p>
            )}
          </div>
        )}

        {mode === 'local' ? (
          <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-4 text-xs leading-relaxed text-amber-200">
            Saat ini aplikasi berjalan dalam <strong>Mode Demo Lokal</strong>.
            Hubungkan Firebase Firestore di <code>.env.local</code> atau Vercel
            untuk memantau log real-time dari GitHub Actions auto-scraper.
          </div>
        ) : (
          <div className="space-y-2.5">
            {GAME_ORDER.map((gameId) => {
              const game = GAMES[gameId];
              const st = statuses[gameId];

              return (
                <div
                  key={gameId}
                  className="rounded-xl border border-slate-800/90 bg-[#0c1018] p-3.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className={`inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 text-xs font-semibold ${game.badgeClass}`}
                    >
                      <span
                        className={`h-1.5 w-1.5 rounded-full ${game.dotClass}`}
                      />
                      {game.name}
                    </span>

                    {!st ? (
                      <span className="inline-flex items-center gap-1 rounded-full bg-slate-800 px-2 py-0.5 text-[11px] font-medium text-slate-400">
                        <HelpCircle className="h-3 w-3" />
                        Belum pernah jalan
                      </span>
                    ) : st.status === 'success' ? (
                      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-2 py-0.5 text-[11px] font-medium text-emerald-300">
                        <CheckCircle2 className="h-3 w-3" />
                        Sukses • {st.eventsSynced} event
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 rounded-full bg-rose-500/15 px-2 py-0.5 text-[11px] font-medium text-rose-300">
                        <AlertCircle className="h-3 w-3" />
                        Gagal (data lama aman)
                      </span>
                    )}
                  </div>

                  {st && (
                    <div className="mt-2.5 space-y-1 text-[11px] text-slate-400">
                      <div className="flex items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1">
                          <Clock className="h-3 w-3 text-slate-500" />
                          Terakhir dicek:
                        </span>
                        <span
                          className="font-mono text-slate-300"
                          suppressHydrationWarning
                        >
                          {st.lastRunAt > 0
                            ? formatWibDateTime(st.lastRunAt)
                            : '-'}
                        </span>
                      </div>
                      {st.lastSuccessAt && (
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-slate-500">
                            Sukses terakhir:
                          </span>
                          <span
                            className="font-mono text-slate-300"
                            suppressHydrationWarning
                          >
                            {formatWibDateTime(st.lastSuccessAt)}
                          </span>
                        </div>
                      )}
                      {st.errorMessage && (
                        <p className="mt-1.5 rounded-lg border border-rose-500/25 bg-rose-500/10 px-2.5 py-1.5 font-mono text-[11px] text-rose-200">
                          {st.errorMessage}
                        </p>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
