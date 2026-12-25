'use client';

import {
  Calendar,
  Check,
  Clock,
  ExternalLink,
  Pencil,
  Trash2,
  X,
} from 'lucide-react';
import { CATEGORY_LABELS, GAMES } from '@/lib/games';
import { formatWibDateTime, getCountdown } from '@/lib/time';
import { GameEvent } from '@/types/event';
import { EventBannerImage } from './EventBannerImage';

interface EventDetailModalProps {
  event: GameEvent | null;
  now: number;
  onClose: () => void;
  onToggleComplete: (event: GameEvent) => void;
  onEdit: (event: GameEvent) => void;
  onDelete: (event: GameEvent) => void;
}

export function EventDetailModal({
  event,
  now,
  onClose,
  onToggleComplete,
  onEdit,
  onDelete,
}: EventDetailModalProps) {
  if (!event) return null;

  const game = GAMES[event.gameId];
  const countdown = getCountdown(event.endTime, now);

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 p-0 backdrop-blur-sm sm:items-center sm:p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="detail-modal-title"
    >
      <div
        className="w-full max-w-lg rounded-t-2xl border border-slate-800 bg-[#11151f] p-5 shadow-2xl sm:rounded-2xl sm:p-6"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <span
              className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-xs font-semibold ${game.badgeClass}`}
            >
              <span className={`h-2 w-2 rounded-full ${game.dotClass}`} />
              {game.name}
            </span>
            <span className="rounded-md border border-slate-800 bg-slate-900 px-2 py-1 text-[11px] font-medium text-slate-300">
              {CATEGORY_LABELS[event.category]}
            </span>
            <span className="rounded-md bg-slate-800/80 px-2 py-1 text-[10px] uppercase tracking-wider text-slate-400">
              {event.source === 'scraper' ? 'Auto-Sync' : 'Manual'}
            </span>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup detail"
            className="rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-800 hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {event.imageUrl && (
          <div className="mt-4 overflow-hidden rounded-xl border border-slate-800/90 bg-[#0c1018]">
            <EventBannerImage
              src={event.imageUrl}
              alt={event.title}
              className="max-h-44 w-full object-cover object-center"
            />
          </div>
        )}

        <h3
          id="detail-modal-title"
          className={`mt-4 text-lg font-bold text-slate-100 ${
            event.completed ? 'line-through text-slate-400' : ''
          }`}
        >
          {event.title}
        </h3>

        {event.description && (
          <p className="mt-2 text-sm leading-relaxed text-slate-300">
            {event.description}
          </p>
        )}

        {/* Schedule box */}
        <div className="mt-4 space-y-2.5 rounded-xl border border-slate-800/90 bg-[#0c1018] p-3.5">
          <div className="flex items-center justify-between gap-2 text-xs">
            <span className="inline-flex items-center gap-1.5 text-slate-400">
              <Calendar className="h-3.5 w-3.5" />
              Mulai
            </span>
            <span className="font-mono text-slate-200" suppressHydrationWarning>
              {formatWibDateTime(event.startTime)}
            </span>
          </div>
          <div className="flex items-center justify-between gap-2 text-xs">
            <span className="inline-flex items-center gap-1.5 text-slate-400">
              <Calendar className="h-3.5 w-3.5" />
              Berakhir
            </span>
            <span className="font-mono text-slate-200" suppressHydrationWarning>
              {formatWibDateTime(event.endTime)}
            </span>
          </div>
          <div className="flex items-center justify-between gap-2 border-t border-slate-800/80 pt-2.5 text-xs">
            <span className="inline-flex items-center gap-1.5 text-slate-400">
              <Clock className="h-3.5 w-3.5" />
              Sisa Waktu
            </span>
            <span
              suppressHydrationWarning
              className={`rounded-md px-2 py-0.5 font-mono font-bold ${
                event.completed
                  ? 'bg-emerald-500/15 text-emerald-300'
                  : countdown.urgency === 'critical'
                    ? 'bg-rose-500/20 text-rose-300'
                    : countdown.urgency === 'warning'
                      ? 'bg-amber-500/20 text-amber-300'
                      : 'bg-slate-800 text-slate-200'
              }`}
            >
              {event.completed ? 'Sudah Selesai' : countdown.label}
            </span>
          </div>
        </div>

        {event.sourceUrl && (
          <a
            href={event.sourceUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="mt-3 inline-flex items-center gap-1.5 text-xs font-medium text-sky-400 hover:text-sky-300 hover:underline"
          >
            <ExternalLink className="h-3.5 w-3.5" />
            Buka halaman sumber event
          </a>
        )}

        {/* Action buttons */}
        <div className="mt-6 flex flex-wrap items-center justify-between gap-2 border-t border-slate-800/80 pt-4">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => onEdit(event)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-xs font-medium text-slate-200 transition hover:border-slate-600 hover:bg-slate-800"
            >
              <Pencil className="h-3.5 w-3.5" />
              Edit
            </button>
            <button
              type="button"
              onClick={() => {
                onDelete(event);
                onClose();
              }}
              className="inline-flex items-center gap-1.5 rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs font-medium text-rose-300 transition hover:bg-rose-500/20"
            >
              <Trash2 className="h-3.5 w-3.5" />
              Hapus
            </button>
          </div>

          <button
            type="button"
            onClick={() => {
              onToggleComplete(event);
              onClose();
            }}
            className={`inline-flex items-center gap-1.5 rounded-lg px-4 py-2 text-xs font-semibold transition ${
              event.completed
                ? 'border border-slate-700 bg-slate-800 text-slate-200 hover:bg-slate-700'
                : 'bg-emerald-500 text-slate-950 hover:bg-emerald-400'
            }`}
          >
            <Check className="h-4 w-4 stroke-[2.5]" />
            {event.completed ? 'Tandai Belum Selesai' : 'Tandai Selesai'}
          </button>
        </div>
      </div>
    </div>
  );
}
