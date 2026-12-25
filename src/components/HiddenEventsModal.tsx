'use client';

import { ArchiveRestore, EyeOff, RotateCcw, X } from 'lucide-react';
import { CATEGORY_LABELS, GAMES } from '@/lib/games';
import { formatWibDateTime } from '@/lib/time';
import { GameEvent } from '@/types/event';

interface HiddenEventsModalProps {
  events: GameEvent[];
  onRestore: (event: GameEvent) => Promise<void>;
  onClose: () => void;
}

export function HiddenEventsModal({
  events,
  onRestore,
  onClose,
}: HiddenEventsModalProps) {
  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 p-0 backdrop-blur-sm sm:items-center sm:p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="hidden-events-title"
    >
      <div
        className="max-h-[85vh] w-full max-w-lg overflow-y-auto rounded-t-2xl border border-slate-800 bg-[#11151f] p-5 shadow-2xl sm:rounded-2xl sm:p-6"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-4 flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-slate-800 text-slate-300">
              <ArchiveRestore className="h-4 w-4" />
            </div>
            <div>
              <h3
                id="hidden-events-title"
                className="text-base font-bold text-slate-100"
              >
                Event Tersembunyi ({events.length})
              </h3>
              <p className="text-xs text-slate-400">
                Event auto-sync yang sempat dihapus (soft-delete) bisa dipulihkan kembali
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup daftar event tersembunyi"
            className="rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-800 hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {events.length === 0 ? (
          <div className="flex flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-slate-800 bg-slate-950/40 px-4 py-8 text-center">
            <EyeOff className="h-7 w-7 text-slate-600" />
            <p className="text-xs text-slate-400">
              Tidak ada event tersembunyi saat ini.
            </p>
          </div>
        ) : (
          <div className="space-y-2.5">
            {events.map((ev) => {
              const game = GAMES[ev.gameId];
              return (
                <div
                  key={ev.id}
                  className="flex items-center justify-between gap-3 rounded-xl border border-slate-800/90 bg-[#0c1018] p-3"
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span
                        className={`inline-flex items-center gap-1 rounded border px-1.5 py-0.5 text-[10px] font-semibold ${game.badgeClass}`}
                      >
                        <span
                          className={`h-1.5 w-1.5 rounded-full ${game.dotClass}`}
                        />
                        {game.shortName}
                      </span>
                      <span className="text-[10px] text-slate-500">
                        {CATEGORY_LABELS[ev.category]}
                      </span>
                    </div>
                    <p className="mt-1 truncate text-sm font-medium text-slate-200">
                      {ev.title}
                    </p>
                    <p
                      className="mt-0.5 font-mono text-[11px] text-slate-500"
                      suppressHydrationWarning
                    >
                      Berakhir {formatWibDateTime(ev.endTime)}
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() => onRestore(ev)}
                    className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-sky-500/40 bg-sky-500/15 px-3 py-1.5 text-xs font-semibold text-sky-200 transition hover:bg-sky-500 hover:text-slate-950"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    Pulihkan
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
