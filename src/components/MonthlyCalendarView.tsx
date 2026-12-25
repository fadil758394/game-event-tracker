'use client';

import { useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { GAMES } from '@/lib/games';
import { DAY_MS, WIB_OFFSET_MS, getWibDayStartMs } from '@/lib/time';
import { GameEvent } from '@/types/event';

interface MonthlyCalendarViewProps {
  events: GameEvent[];
  now: number;
  onSelectEvent: (event: GameEvent) => void;
}

const WEEKDAYS_ID = ['Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab', 'Min'];
const MONTHS_ID = [
  'Januari',
  'Februari',
  'Maret',
  'April',
  'Mei',
  'Juni',
  'Juli',
  'Agustus',
  'September',
  'Oktober',
  'November',
  'Desember',
];

function getWibYearMonth(ms: number): { year: number; month: number } {
  const d = new Date(ms + WIB_OFFSET_MS);
  return { year: d.getUTCFullYear(), month: d.getUTCMonth() };
}

export function MonthlyCalendarView({
  events,
  now,
  onSelectEvent,
}: MonthlyCalendarViewProps) {
  const initialYm = getWibYearMonth(now);
  const [monthOffset, setMonthOffset] = useState(0);

  const { year, month } = useMemo(() => {
    const total = initialYm.year * 12 + initialYm.month + monthOffset;
    return {
      year: Math.floor(total / 12),
      month: ((total % 12) + 12) % 12,
    };
  }, [initialYm.month, initialYm.year, monthOffset]);

  const todayStartMs = useMemo(() => getWibDayStartMs(now), [now]);

  const cells = useMemo(() => {
    const firstDayWibUtcMs = Date.UTC(year, month, 1, 0, 0, 0, 0) - WIB_OFFSET_MS;
    const firstWeekdaySun0 = new Date(Date.UTC(year, month, 1)).getUTCDay();
    // Konversi ke Senin = 0 .. Minggu = 6
    const leadingBlanks = (firstWeekdaySun0 + 6) % 7;
    const daysInMonth = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
    const totalCells = Math.ceil((leadingBlanks + daysInMonth) / 7) * 7;

    return Array.from({ length: totalCells }, (_, idx) => {
      const dayNum = idx - leadingBlanks + 1;
      const dayStartMs = firstDayWibUtcMs + (dayNum - 1) * DAY_MS;
      const dayEndMs = dayStartMs + DAY_MS;
      const inCurrentMonth = dayNum >= 1 && dayNum <= daysInMonth;
      const wibDate = new Date(dayStartMs + WIB_OFFSET_MS);

      const dayEvents = events.filter(
        (ev) => ev.startTime < dayEndMs && ev.endTime > dayStartMs
      );

      return {
        key: `${dayStartMs}`,
        dayLabel: wibDate.getUTCDate(),
        inCurrentMonth,
        isToday: dayStartMs === todayStartMs,
        dayStartMs,
        dayEndMs,
        events: dayEvents,
      };
    });
  }, [events, month, todayStartMs, year]);

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <h3 className="text-sm font-bold text-slate-100">
            {MONTHS_ID[month]} {year}
          </h3>
          <span className="rounded bg-slate-800/80 px-1.5 py-0.5 font-mono text-[10px] text-slate-400">
            WIB
          </span>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setMonthOffset((m) => m - 1)}
            aria-label="Bulan sebelumnya"
            className="rounded-lg border border-slate-800 bg-slate-900 p-1.5 text-slate-300 transition hover:bg-slate-800 hover:text-white"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => setMonthOffset(0)}
            className="rounded-lg border border-slate-800 bg-slate-900 px-2.5 py-1 text-xs font-medium text-slate-300 transition hover:bg-slate-800 hover:text-white"
          >
            Bulan Ini
          </button>
          <button
            type="button"
            onClick={() => setMonthOffset((m) => m + 1)}
            aria-label="Bulan berikutnya"
            className="rounded-lg border border-slate-800 bg-slate-900 p-1.5 text-slate-300 transition hover:bg-slate-800 hover:text-white"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>
      </div>

      <div className="overflow-x-auto">
        <div className="min-w-[640px] overflow-hidden rounded-xl border border-slate-800/90 bg-[#0c1018]">
          {/* Weekday header */}
          <div className="grid grid-cols-7 border-b border-slate-800/80 bg-[#0e121c]">
            {WEEKDAYS_ID.map((day) => (
              <div
                key={day}
                className="px-2 py-2 text-center text-[11px] font-semibold uppercase tracking-wider text-slate-400"
              >
                {day}
              </div>
            ))}
          </div>

          {/* Days grid */}
          <div className="grid grid-cols-7 divide-x divide-y divide-slate-800/60">
            {cells.map((cell) => {
              const visibleEvents = cell.events.slice(0, 3);
              const overflowCount = Math.max(0, cell.events.length - 3);

              return (
                <div
                  key={cell.key}
                  className={`min-h-[92px] p-1.5 ${
                    cell.isToday
                      ? 'bg-rose-500/[0.08]'
                      : cell.inCurrentMonth
                        ? 'bg-[#0c1018]'
                        : 'bg-slate-950/60 opacity-45'
                  }`}
                >
                  <div className="mb-1 flex items-center justify-between">
                    <span
                      className={`inline-flex h-5 min-w-[20px] items-center justify-center rounded-full px-1 font-mono text-[11px] font-semibold ${
                        cell.isToday
                          ? 'bg-rose-500 text-white'
                          : 'text-slate-400'
                      }`}
                    >
                      {cell.dayLabel}
                    </span>
                    {cell.events.length > 0 && (
                      <span className="font-mono text-[9px] text-slate-500">
                        {cell.events.length}
                      </span>
                    )}
                  </div>

                  <div className="space-y-1">
                    {visibleEvents.map((ev) => {
                      const game = GAMES[ev.gameId];
                      const isEndingToday =
                        ev.endTime >= cell.dayStartMs &&
                        ev.endTime < cell.dayEndMs;
                      const isStartingToday =
                        ev.startTime >= cell.dayStartMs &&
                        ev.startTime < cell.dayEndMs;

                      return (
                        <button
                          key={ev.id}
                          type="button"
                          onClick={() => onSelectEvent(ev)}
                          title={`${game.shortName}: ${ev.title}`}
                          className={`flex w-full items-center gap-1 truncate rounded border px-1.5 py-0.5 text-left text-[10px] font-medium transition hover:brightness-110 ${
                            ev.completed
                              ? 'border-slate-800 bg-slate-900/70 text-slate-500 line-through'
                              : game.badgeClass
                          }`}
                        >
                          <span
                            className={`h-1.5 w-1.5 shrink-0 rounded-full ${game.dotClass}`}
                          />
                          <span className="truncate">
                            {isStartingToday ? '▶ ' : isEndingToday ? '■ ' : ''}
                            {ev.title}
                          </span>
                        </button>
                      );
                    })}

                    {overflowCount > 0 && (
                      <p className="px-1 text-[10px] font-medium text-slate-500">
                        +{overflowCount} lainnya
                      </p>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
