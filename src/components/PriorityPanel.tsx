'use client';

import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Clock,
  Download,
  ExternalLink,
  StickyNote,
} from 'lucide-react';
import { downloadAllEventsIcs } from '@/lib/calendar';
import { CATEGORY_LABELS, GAMES } from '@/lib/games';
import { PRIORITY_WINDOW_MS, formatWibDateTime, getCountdown } from '@/lib/time';
import { GameEvent } from '@/types/event';
import { EventBannerImage } from './EventBannerImage';

interface PriorityPanelProps {
  events: GameEvent[];
  now: number;
  onToggleComplete: (event: GameEvent) => void;
  onSelectEvent: (event: GameEvent) => void;
}

export function PriorityPanel({
  events,
  now,
  onToggleComplete,
  onSelectEvent,
}: PriorityPanelProps) {
  const urgentEvents = events
    .filter((ev) => {
      if (ev.category === 'banner') return false;
      const remaining = ev.endTime - now;
      return !ev.completed && remaining > 0 && remaining <= PRIORITY_WINDOW_MS;
    })
    .sort((a, b) => a.endTime - b.endTime);

  return (
    <section
      aria-labelledby="priority-heading"
      className="rounded-2xl border border-slate-800/80 bg-[#11151f] p-4 sm:p-5"
    >
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-rose-500/15 text-rose-400">
            <AlertTriangle className="h-4 w-4" />
          </div>
          <div>
            <h2
              id="priority-heading"
              className="text-sm font-bold tracking-tight text-slate-100 sm:text-base"
            >
              Prioritas / Mepet
            </h2>
            <p className="text-xs text-slate-400">
              Event belum selesai (non-banner) dengan sisa waktu kurang dari 3 hari (WIB)
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {urgentEvents.length > 0 && (
            <button
              type="button"
              onClick={() => downloadAllEventsIcs(urgentEvents)}
              title="Export semua event mepet ke file kalender (.ics)"
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700/80 bg-slate-900 px-2.5 py-1 text-[11px] font-semibold text-slate-200 transition hover:border-slate-600 hover:bg-slate-800 hover:text-white"
            >
              <Download className="h-3 w-3" />
              Export .ics
            </button>
          )}
          <span
            className={`rounded-full px-2.5 py-1 font-mono text-xs font-semibold ${
              urgentEvents.length > 0
                ? 'bg-rose-500/15 text-rose-300'
                : 'bg-emerald-500/15 text-emerald-300'
            }`}
          >
            {urgentEvents.length} event mepet
          </span>
        </div>
      </div>

      {urgentEvents.length === 0 ? (
        <div className="flex flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-slate-800 bg-slate-950/40 px-4 py-8 text-center">
          <CheckCircle2 className="h-8 w-8 text-emerald-400/80" />
          <p className="text-sm font-medium text-slate-200">
            Aman! Tidak ada event yang mepet (&lt; 3 hari).
          </p>
          <p className="text-xs text-slate-400">
            Semua event mendesak sudah selesai atau jadwal masih cukup panjang.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3">
          {urgentEvents.map((ev) => {
            const game = GAMES[ev.gameId];
            const countdown = getCountdown(ev.endTime, now);
            const isCritical = countdown.urgency === 'critical';

            return (
              <article
                key={ev.id}
                onClick={() => onSelectEvent(ev)}
                className="group relative flex cursor-pointer flex-col justify-between gap-3 overflow-hidden rounded-xl border border-slate-800/90 bg-[#171c29] p-4 transition hover:border-slate-700 hover:bg-[#1b2131]"
              >
                {ev.imageUrl && (
                  <EventBannerImage
                    src={ev.imageUrl}
                    alt=""
                    className="pointer-events-none absolute right-0 top-0 h-24 w-44 object-cover object-center opacity-35 transition-opacity group-hover:opacity-50"
                    style={{
                      WebkitMaskImage:
                        'linear-gradient(215deg, black 0%, rgba(0,0,0,0.65) 45%, transparent 90%)',
                      maskImage:
                        'linear-gradient(215deg, black 0%, rgba(0,0,0,0.65) 45%, transparent 90%)',
                    }}
                  />
                )}

                {/* Top row: Game badge + Countdown */}
                <div className="relative z-10 flex items-start justify-between gap-2">
                  <span
                    className={`inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 text-[11px] font-semibold backdrop-blur-[2px] ${game.badgeClass}`}
                  >
                    <span className={`h-1.5 w-1.5 rounded-full ${game.dotClass}`} />
                    {game.shortName}
                  </span>

                  <span
                    suppressHydrationWarning
                    className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 font-mono text-xs font-bold backdrop-blur-[2px] ${
                      isCritical
                        ? 'bg-rose-500/25 text-rose-200'
                        : 'bg-amber-500/25 text-amber-200'
                    }`}
                  >
                    <Clock className="h-3 w-3" />
                    {countdown.label}
                  </span>
                </div>

                {/* Middle: Title & description */}
                <div>
                  <h3 className="line-clamp-2 text-sm font-semibold text-slate-100 group-hover:text-white">
                    {ev.title}
                  </h3>
                  {ev.description && (
                    <p className="mt-1 line-clamp-2 text-xs text-slate-400">
                      {ev.description}
                    </p>
                  )}
                  {ev.personalNote && (
                    <p className="mt-1.5 inline-flex max-w-full items-center gap-1 rounded-md border border-amber-500/25 bg-amber-500/10 px-2 py-0.5 text-[11px] text-amber-200">
                      <StickyNote className="h-3 w-3 shrink-0 text-amber-300" />
                      <span className="truncate">{ev.personalNote}</span>
                    </p>
                  )}
                </div>

                {/* Bottom: End time + quick check button */}
                <div className="flex items-center justify-between gap-2 border-t border-slate-800/80 pt-3">
                  <div className="min-w-0">
                    <p className="text-[10px] uppercase tracking-wider text-slate-500">
                      Berakhir ({CATEGORY_LABELS[ev.category]})
                    </p>
                    <p
                      className="truncate font-mono text-[11px] text-slate-300"
                      suppressHydrationWarning
                    >
                      {formatWibDateTime(ev.endTime)}
                    </p>
                  </div>

                  <div className="flex shrink-0 items-center gap-1.5">
                    {ev.sourceUrl && (
                      <a
                        href={ev.sourceUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={(e) => e.stopPropagation()}
                        className="rounded-lg border border-slate-700/80 bg-slate-900/80 p-1.5 text-slate-400 transition hover:border-slate-600 hover:text-slate-100"
                        title="Buka halaman sumber"
                      >
                        <ExternalLink className="h-3.5 w-3.5" />
                      </a>
                    )}
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onToggleComplete(ev);
                      }}
                      className="inline-flex items-center gap-1 rounded-lg border border-emerald-500/40 bg-emerald-500/15 px-2.5 py-1.5 text-xs font-semibold text-emerald-200 transition hover:bg-emerald-500 hover:text-slate-950"
                      title="Tandai event ini selesai"
                    >
                      <Check className="h-3.5 w-3.5 stroke-[2.5]" />
                      <span>Selesai</span>
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}
