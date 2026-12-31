'use client';

import {
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from 'react';
import {
  CalendarDays,
  CalendarRange,
  Check,
  Crosshair,
  Download,
  Eye,
  EyeOff,
  GanttChart,
  List,
  StickyNote,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { downloadAllEventsIcs } from '@/lib/calendar';
import { CATEGORY_LABELS, GAME_ORDER, GAMES } from '@/lib/games';
import {
  DAY_MS,
  formatWibDateTime,
  formatWibShortDate,
  formatWibWeekday,
  getCountdown,
  getWibDayStartMs,
} from '@/lib/time';
import { GameEvent, GameId } from '@/types/event';
import { EventBannerImage } from './EventBannerImage';
import { MonthlyCalendarView } from './MonthlyCalendarView';

interface TimelineGanttProps {
  events: GameEvent[];
  selectedGames: GameId[];
  now: number;
  onSelectEvent: (event: GameEvent) => void;
  onToggleComplete: (event: GameEvent) => void;
}

const PAST_DAYS = 3;
const ZOOM_WIDTHS = [40, 56, 84] as const;
const ZOOM_LABELS = ['Padat', 'Normal', 'Lebar'] as const;
const BAR_HEIGHT_PX = 38;
const BAR_GAP_PX = 8;
const HIDE_COMPLETED_STORAGE_KEY = 'timeline_hide_completed_v1';
const hideCompletedListeners = new Set<() => void>();

function subscribeHideCompleted(cb: () => void) {
  hideCompletedListeners.add(cb);
  const onStorage = (e: StorageEvent) => {
    if (e.key === HIDE_COMPLETED_STORAGE_KEY) cb();
  };
  window.addEventListener('storage', onStorage);
  return () => {
    hideCompletedListeners.delete(cb);
    window.removeEventListener('storage', onStorage);
  };
}

function getHideCompletedSnapshot(): boolean {
  try {
    return window.localStorage.getItem(HIDE_COMPLETED_STORAGE_KEY) === '1';
  } catch {
    return false;
  }
}

function getHideCompletedServerSnapshot(): boolean {
  return false;
}

function setHideCompletedPref(next: boolean) {
  try {
    window.localStorage.setItem(HIDE_COMPLETED_STORAGE_KEY, next ? '1' : '0');
  } catch {
    // Ignore storage quota/privacy errors
  }
  hideCompletedListeners.forEach((cb) => cb());
}

/**
 * Mengelompokkan event dalam satu game ke beberapa baris (lane)
 * agar bar yang waktunya tumpang tindih tersusun rapi tanpa saling menimpa.
 */
function packIntoLanes(gameEvents: GameEvent[]): GameEvent[][] {
  const sorted = gameEvents.toSorted((a, b) => a.startTime - b.startTime);
  const lanes: GameEvent[][] = [];

  for (const ev of sorted) {
    let placed = false;
    for (const lane of lanes) {
      const last = lane[lane.length - 1];
      if (last.endTime <= ev.startTime) {
        lane.push(ev);
        placed = true;
        break;
      }
    }
    if (!placed) {
      lanes.push([ev]);
    }
  }

  return lanes;
}

export function TimelineGantt({
  events,
  selectedGames,
  now,
  onSelectEvent,
  onToggleComplete,
}: TimelineGanttProps) {
  const [futureDays, setFutureDays] = useState<7 | 14 | 21 | 30>(14);
  const [zoomIndex, setZoomIndex] = useState<0 | 1 | 2>(1);
  const [viewMode, setViewMode] = useState<'gantt' | 'list' | 'calendar'>('gantt');
  const hideCompleted = useSyncExternalStore(
    subscribeHideCompleted,
    getHideCompletedSnapshot,
    getHideCompletedServerSnapshot
  );
  const scrollContainerRef = useRef<HTMLDivElement>(null);

  const completedCount = useMemo(
    () => events.filter((e) => e.completed).length,
    [events]
  );

  const visibleEvents = useMemo(
    () => (hideCompleted ? events.filter((e) => !e.completed) : events),
    [events, hideCompleted]
  );

  const dayWidthPx = ZOOM_WIDTHS[zoomIndex];
  const totalDays = PAST_DAYS + futureDays;
  const todayStartMs = useMemo(() => getWibDayStartMs(now), [now]);
  const rangeStartMs = todayStartMs - PAST_DAYS * DAY_MS;
  const rangeEndMs = rangeStartMs + totalDays * DAY_MS;
  const totalWidthPx = totalDays * dayWidthPx;

  const days = useMemo(() => {
    return Array.from({ length: totalDays }, (_, idx) => {
      const dayMs = rangeStartMs + idx * DAY_MS;
      return {
        ms: dayMs,
        isToday: dayMs === todayStartMs,
        shortDate: formatWibShortDate(dayMs),
        weekday: formatWibWeekday(dayMs),
      };
    });
  }, [rangeStartMs, todayStartMs, totalDays]);

  const nowOffsetPx = Math.max(
    0,
    Math.min(totalWidthPx, ((now - rangeStartMs) / DAY_MS) * dayWidthPx)
  );

  const visibleGameOrder = GAME_ORDER.filter((id) => selectedGames.includes(id));

  const scrollToToday = () => {
    const el = scrollContainerRef.current;
    if (!el) return;
    const target = Math.max(0, nowOffsetPx - 120);
    el.scrollTo({ left: target, behavior: 'smooth' });
  };

  useEffect(() => {
    if (viewMode === 'gantt') {
      const el = scrollContainerRef.current;
      if (el) {
        el.scrollLeft = Math.max(0, nowOffsetPx - 110);
      }
    }
    // Only auto-position on viewMode or zoom change
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [viewMode, zoomIndex]);

  const sortedForList = useMemo(
    () => visibleEvents.toSorted((a, b) => a.endTime - b.endTime),
    [visibleEvents]
  );

  return (
    <section
      aria-labelledby="timeline-heading"
      className="rounded-2xl border border-slate-800/80 bg-[#11151f] p-4 sm:p-5"
    >
      {/* Header Controls */}
      <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-sky-500/15 text-sky-400">
            <CalendarRange className="h-4 w-4" />
          </div>
          <div>
            <h2
              id="timeline-heading"
              className="text-sm font-bold tracking-tight text-slate-100 sm:text-base"
            >
              Timeline Event
            </h2>
            <p className="text-xs text-slate-400">
              Klik bar event untuk detail, catatan, kalender, atau tandai selesai
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* View mode switch (Gantt vs List untuk kenyamanan HP) */}
          <div className="inline-flex rounded-lg border border-slate-800 bg-slate-950/70 p-0.5">
            <button
              id="view-mode-gantt"
              type="button"
              onClick={() => setViewMode('gantt')}
              className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium transition ${
                viewMode === 'gantt'
                  ? 'bg-slate-800 text-white'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <GanttChart className="h-3.5 w-3.5" />
              Gantt
            </button>
            <button
              id="view-mode-list"
              type="button"
              onClick={() => setViewMode('list')}
              className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium transition ${
                viewMode === 'list'
                  ? 'bg-slate-800 text-white'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <List className="h-3.5 w-3.5" />
              Daftar
            </button>
            <button
              id="view-mode-calendar"
              type="button"
              onClick={() => setViewMode('calendar')}
              className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium transition ${
                viewMode === 'calendar'
                  ? 'bg-slate-800 text-white'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <CalendarDays className="h-3.5 w-3.5" />
              Kalender
            </button>
          </div>

          <button
            id="btn-toggle-hide-completed"
            type="button"
            aria-pressed={hideCompleted}
            onClick={() => setHideCompletedPref(!hideCompleted)}
            title={
              hideCompleted
                ? 'Tampilkan kembali event yang sudah ditandai selesai'
                : 'Sembunyikan event yang sudah ditandai selesai'
            }
            className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition ${
              hideCompleted
                ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-200 hover:bg-emerald-500/25'
                : 'border-slate-700/80 bg-slate-900 text-slate-300 hover:border-slate-600 hover:text-white'
            }`}
          >
            {hideCompleted ? (
              <EyeOff className="h-3.5 w-3.5" />
            ) : (
              <Eye className="h-3.5 w-3.5" />
            )}
            <span>{hideCompleted ? 'Selesai disembunyikan' : 'Sembunyikan selesai'}</span>
            {completedCount > 0 && (
              <span
                className={`rounded-full px-1.5 py-0.2 font-mono text-[10px] font-semibold ${
                  hideCompleted
                    ? 'bg-emerald-500/25 text-emerald-100'
                    : 'bg-slate-800 text-slate-300'
                }`}
              >
                {completedCount}
              </span>
            )}
          </button>

          {events.length > 0 && (
            <button
              id="btn-export-all-ics"
              type="button"
              onClick={() =>
                downloadAllEventsIcs(
                  events.filter((e) => !e.completed && e.endTime > now)
                )
              }
              title="Unduh semua event aktif yang tampil ke file kalender (.ics)"
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700/80 bg-slate-900 px-2.5 py-1.5 text-xs font-medium text-slate-300 transition hover:border-slate-600 hover:text-white"
            >
              <Download className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Export .ics</span>
            </button>
          )}

          {viewMode === 'gantt' && (
            <>
              {/* Range switcher (7H / 14H / 21H / 30H) */}
              <div className="inline-flex rounded-lg border border-slate-800 bg-slate-950/70 p-0.5">
                {([7, 14, 21, 30] as const).map((d) => (
                  <button
                    key={d}
                    type="button"
                    onClick={() => setFutureDays(d)}
                    className={`rounded-md px-2 py-1 font-mono text-[11px] font-medium transition ${
                      futureDays === d
                        ? 'bg-slate-800 text-sky-300'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {d}H
                  </button>
                ))}
              </div>

              {/* Zoom control */}
              <div
                className="inline-flex items-center rounded-lg border border-slate-800 bg-slate-950/70 p-0.5"
                title={`Zoom timeline: ${ZOOM_LABELS[zoomIndex]}`}
              >
                <button
                  type="button"
                  disabled={zoomIndex === 0}
                  onClick={() =>
                    setZoomIndex((z) => Math.max(0, z - 1) as 0 | 1 | 2)
                  }
                  aria-label="Perkecil zoom timeline"
                  className="rounded-md p-1 text-slate-400 transition hover:bg-slate-800 hover:text-white disabled:opacity-35"
                >
                  <ZoomOut className="h-3.5 w-3.5" />
                </button>
                <span className="px-1.5 font-mono text-[10px] text-slate-300">
                  {ZOOM_LABELS[zoomIndex]}
                </span>
                <button
                  type="button"
                  disabled={zoomIndex === 2}
                  onClick={() =>
                    setZoomIndex((z) => Math.min(2, z + 1) as 0 | 1 | 2)
                  }
                  aria-label="Perbesar zoom timeline"
                  className="rounded-md p-1 text-slate-400 transition hover:bg-slate-800 hover:text-white disabled:opacity-35"
                >
                  <ZoomIn className="h-3.5 w-3.5" />
                </button>
              </div>

              <button
                id="btn-jump-today"
                type="button"
                onClick={scrollToToday}
                className="inline-flex items-center gap-1.5 rounded-lg border border-rose-500/35 bg-rose-500/10 px-2.5 py-1.5 text-xs font-medium text-rose-300 transition hover:bg-rose-500/20"
              >
                <Crosshair className="h-3.5 w-3.5" />
                Hari Ini
              </button>
            </>
          )}
        </div>
      </div>

      {viewMode === 'gantt' ? (
        <div className="overflow-hidden rounded-xl border border-slate-800/90 bg-[#0c1018]">
          <div className="flex">
            {/* Sticky Left Column: Game Labels */}
            <div className="w-28 shrink-0 border-r border-slate-800/90 bg-[#101521] sm:w-44">
              {/* Top-left header cell */}
              <div className="flex h-12 items-center border-b border-slate-800/90 px-3 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                Game
              </div>

              {visibleGameOrder.map((gameId) => {
                const game = GAMES[gameId];
                const gameEvents = visibleEvents.filter(
                  (e) =>
                    e.gameId === gameId &&
                    e.endTime > rangeStartMs &&
                    e.startTime < rangeEndMs
                );
                const lanes = packIntoLanes(gameEvents);
                const laneCount = Math.max(1, lanes.length);
                const rowHeight =
                  laneCount * BAR_HEIGHT_PX + (laneCount - 1) * BAR_GAP_PX + 24;

                return (
                  <div
                    key={gameId}
                    style={{ height: `${rowHeight}px` }}
                    className="flex items-center gap-2 border-b border-slate-800/70 px-3 last:border-b-0"
                  >
                    <span
                      className={`h-2.5 w-2.5 shrink-0 rounded-full ${game.dotClass}`}
                    />
                    <div className="min-w-0">
                      <p className="truncate text-xs font-semibold text-slate-100 sm:text-sm">
                        <span className="sm:hidden">{game.shortName}</span>
                        <span className="hidden sm:inline">{game.name}</span>
                      </p>
                      <p className="text-[10px] text-slate-500">
                        {gameEvents.length} jadwal
                      </p>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Scrollable Gantt Grid */}
            <div
              ref={scrollContainerRef}
              className="timeline-scroll relative flex-1 overflow-x-auto"
            >
              <div style={{ width: `${totalWidthPx}px` }} className="relative">
                {/* Date Axis Header */}
                <div className="flex h-12 border-b border-slate-800/90 bg-[#101521]">
                  {days.map((d) => (
                    <div
                      key={d.ms}
                      style={{ width: `${dayWidthPx}px` }}
                      className={`flex shrink-0 flex-col items-center justify-center border-r border-slate-800/60 text-center ${
                        d.isToday ? 'bg-rose-500/15' : ''
                      }`}
                    >
                      <span
                        className={`text-[10px] uppercase ${
                          d.isToday
                            ? 'font-bold text-rose-300'
                            : 'text-slate-500'
                        }`}
                      >
                        {d.isToday ? 'Hari Ini' : d.weekday}
                      </span>
                      <span
                        className={`font-mono text-[11px] ${
                          d.isToday
                            ? 'font-bold text-rose-200'
                            : 'text-slate-300'
                        }`}
                      >
                        {d.shortDate}
                      </span>
                    </div>
                  ))}
                </div>

                {/* Vertical Day Grid Lines + Today Marker */}
                <div className="relative">
                  {/* Background vertical lines */}
                  <div className="pointer-events-none absolute inset-0 flex">
                    {days.map((d) => (
                      <div
                        key={d.ms}
                        style={{ width: `${dayWidthPx}px` }}
                        className={`h-full shrink-0 border-r border-slate-800/40 ${
                          d.isToday ? 'bg-rose-500/[0.04]' : ''
                        }`}
                      />
                    ))}
                  </div>

                  {/* Garis Penanda "Hari Ini / Sekarang (WIB)" */}
                  <div
                    style={{ left: `${nowOffsetPx}px` }}
                    className="pointer-events-none absolute bottom-0 top-0 z-20 w-[2px] bg-rose-500 shadow-[0_0_10px_rgba(244,63,94,0.8)]"
                  >
                    <div className="absolute -left-[4px] -top-1 h-2.5 w-2.5 rounded-full bg-rose-500 ring-2 ring-rose-300/60" />
                  </div>

                  {/* Game Rows */}
                  {visibleGameOrder.map((gameId) => {
                    const game = GAMES[gameId];
                    const gameEvents = visibleEvents.filter(
                      (e) =>
                        e.gameId === gameId &&
                        e.endTime > rangeStartMs &&
                        e.startTime < rangeEndMs
                    );
                    const hiddenCompletedInRange = hideCompleted
                      ? events.some(
                          (e) =>
                            e.completed &&
                            e.gameId === gameId &&
                            e.endTime > rangeStartMs &&
                            e.startTime < rangeEndMs
                        )
                      : false;
                    const lanes = packIntoLanes(gameEvents);
                    const laneCount = Math.max(1, lanes.length);
                    const rowHeight =
                      laneCount * BAR_HEIGHT_PX +
                      (laneCount - 1) * BAR_GAP_PX +
                      24;

                    return (
                      <div
                        key={gameId}
                        style={{ height: `${rowHeight}px` }}
                        className="relative border-b border-slate-800/70 last:border-b-0"
                      >
                        {lanes.length === 0 ? (
                          <div className="flex h-full items-center pl-4 text-xs italic text-slate-600">
                            {hiddenCompletedInRange
                              ? 'Semua jadwal di rentang ini sudah selesai (disembunyikan)'
                              : 'Tidak ada jadwal di rentang ini'}
                          </div>
                        ) : (
                          lanes.map((lane, laneIdx) =>
                            lane.map((ev) => {
                              const clampedStart = Math.max(
                                ev.startTime,
                                rangeStartMs
                              );
                              const clampedEnd = Math.min(
                                ev.endTime,
                                rangeEndMs
                              );
                              const leftPx =
                                ((clampedStart - rangeStartMs) / DAY_MS) *
                                dayWidthPx;
                              const rawWidthPx =
                                ((clampedEnd - clampedStart) / DAY_MS) *
                                dayWidthPx;
                              const widthPx = Math.max(rawWidthPx, 44);
                              const topPx =
                                12 + laneIdx * (BAR_HEIGHT_PX + BAR_GAP_PX);
                              const countdown = getCountdown(ev.endTime, now);

                                const hasBanner = Boolean(ev.imageUrl?.trim());
                                const bannerWidthPx = Math.min(
                                  Math.round(widthPx * 0.48),
                                  160
                                );

                                return (
                                  <button
                                    key={ev.id}
                                    type="button"
                                    onClick={() => onSelectEvent(ev)}
                                    style={{
                                      left: `${leftPx}px`,
                                      width: `${widthPx}px`,
                                      top: `${topPx}px`,
                                      height: `${BAR_HEIGHT_PX}px`,
                                    }}
                                    title={`${ev.title}\n${formatWibDateTime(ev.startTime)} — ${formatWibDateTime(ev.endTime)}`}
                                    className={`group absolute z-10 flex items-center gap-2 overflow-hidden rounded-lg border px-2.5 text-left text-xs font-semibold shadow-sm transition ${
                                      hasBanner ? 'justify-start' : 'justify-between'
                                    } ${
                                      ev.completed
                                        ? 'border-slate-700/80 bg-slate-800/65 text-slate-400 opacity-60 hover:opacity-85'
                                        : `${game.barBgClass} ${game.barHoverClass} ${game.barBorderClass}`
                                    }`}
                                  >
                                    {hasBanner && (
                                      <EventBannerImage
                                        src={ev.imageUrl}
                                        alt=""
                                        className={`pointer-events-none absolute bottom-0 right-0 top-0 h-full object-cover object-center transition-opacity ${
                                          ev.completed
                                            ? 'opacity-30 grayscale'
                                            : widthPx < 100
                                              ? 'opacity-45'
                                              : 'opacity-95 group-hover:opacity-100'
                                        }`}
                                        style={{
                                          width: `${bannerWidthPx}px`,
                                          WebkitMaskImage:
                                            'linear-gradient(to right, transparent 0%, rgba(0,0,0,0.45) 28%, black 72%, black 100%)',
                                          maskImage:
                                            'linear-gradient(to right, transparent 0%, rgba(0,0,0,0.45) 28%, black 72%, black 100%)',
                                        }}
                                      />
                                    )}
                                    <span
                                      className={`relative z-10 truncate ${
                                        ev.completed ? 'line-through' : ''
                                      }`}
                                    >
                                      {ev.completed ? '✓ ' : ''}
                                      {ev.title}
                                    </span>
                                    {widthPx > 140 && !ev.completed && (
                                      <span
                                        suppressHydrationWarning
                                        className={`relative z-10 shrink-0 rounded px-1.5 py-0.5 font-mono text-[10px] ${
                                          hasBanner
                                            ? 'bg-slate-950/60 text-white backdrop-blur-[2px]'
                                            : 'bg-black/20'
                                        }`}
                                      >
                                        {countdown.label}
                                      </span>
                                    )}
                                  </button>
                                );
                              })
                            )
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
            </div>
          </div>
        ) : viewMode === 'calendar' ? (
          <MonthlyCalendarView
            events={visibleEvents}
            now={now}
            onSelectEvent={onSelectEvent}
          />
        ) : (
          /* Compact List View (Sangat enak di HP) */
          <div className="space-y-2.5">
            {sortedForList.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-800 py-8 text-center text-xs text-slate-500">
                <p>
                  {hideCompleted && completedCount > 0
                    ? `Semua event pada filter ini sudah ditandai selesai (${completedCount} disembunyikan).`
                    : 'Tidak ada event yang cocok dengan filter saat ini.'}
                </p>
                {hideCompleted && completedCount > 0 && (
                  <button
                    type="button"
                    onClick={() => setHideCompletedPref(false)}
                    className="mt-2.5 inline-flex items-center gap-1.5 rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-3 py-1.5 text-xs font-medium text-emerald-200 transition hover:bg-emerald-500/20"
                  >
                    <Eye className="h-3.5 w-3.5" />
                    Tampilkan event selesai
                  </button>
                )}
              </div>
            ) : (
              sortedForList.map((ev) => {
                const game = GAMES[ev.gameId];
                const countdown = getCountdown(ev.endTime, now);
                return (
                  <div
                    key={ev.id}
                    onClick={() => onSelectEvent(ev)}
                    className={`relative flex cursor-pointer items-center justify-between gap-3 overflow-hidden rounded-xl border border-slate-800/80 bg-[#171c29] p-3.5 transition hover:border-slate-700 ${
                      ev.completed ? 'opacity-55' : ''
                    }`}
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onToggleComplete(ev);
                        }}
                        aria-label={
                          ev.completed ? 'Batalkan selesai' : 'Tandai selesai'
                        }
                        className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-md border transition ${
                          ev.completed
                            ? 'border-emerald-500 bg-emerald-500 text-slate-950'
                            : 'border-slate-600 bg-slate-900 text-transparent hover:border-emerald-400'
                        }`}
                      >
                        <Check className="h-3.5 w-3.5 stroke-[3]" />
                      </button>

                      {ev.imageUrl && (
                        <EventBannerImage
                          src={ev.imageUrl}
                          alt={ev.title}
                          className="h-11 w-20 shrink-0 rounded-lg border border-slate-700/70 object-cover object-center sm:h-12 sm:w-24"
                        />
                      )}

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
                        <p
                          className={`mt-1 truncate text-sm font-semibold text-slate-100 ${
                            ev.completed ? 'line-through text-slate-400' : ''
                          }`}
                        >
                          {ev.title}
                        </p>
                        <p
                          className="mt-0.5 font-mono text-[11px] text-slate-400"
                          suppressHydrationWarning
                        >
                          Sampai {formatWibDateTime(ev.endTime)}
                        </p>
                        {ev.personalNote && (
                          <p className="mt-1 inline-flex max-w-full items-center gap-1 rounded bg-amber-500/10 px-1.5 py-0.5 text-[11px] text-amber-200">
                            <StickyNote className="h-3 w-3 shrink-0 text-amber-300" />
                            <span className="truncate">{ev.personalNote}</span>
                          </p>
                        )}
                      </div>
                    </div>

                    <span
                      suppressHydrationWarning
                      className={`shrink-0 rounded-md px-2 py-1 font-mono text-[11px] font-semibold ${
                        ev.completed
                          ? 'bg-emerald-500/15 text-emerald-300'
                          : countdown.urgency === 'critical'
                            ? 'bg-rose-500/20 text-rose-300'
                            : countdown.urgency === 'warning'
                              ? 'bg-amber-500/20 text-amber-300'
                              : 'bg-slate-800 text-slate-300'
                      }`}
                    >
                      {ev.completed ? 'Selesai' : countdown.label}
                    </span>
                  </div>
                );
              })
            )}
          </div>
        )}
    </section>
  );
}
