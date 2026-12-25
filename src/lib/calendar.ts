import { GAMES } from '@/lib/games';
import { GameEvent } from '@/types/event';

function formatIcsUtc(ms: number): string {
  const d = new Date(ms);
  const yyyy = d.getUTCFullYear();
  const mm = String(d.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(d.getUTCDate()).padStart(2, '0');
  const hh = String(d.getUTCHours()).padStart(2, '0');
  const min = String(d.getUTCMinutes()).padStart(2, '0');
  const ss = String(d.getUTCSeconds()).padStart(2, '0');
  return `${yyyy}${mm}${dd}T${hh}${min}${ss}Z`;
}

function escapeIcsText(value: string): string {
  return value
    .replace(/\\/g, '\\\\')
    .replace(/\r?\n/g, '\\n')
    .replace(/,/g, '\\,')
    .replace(/;/g, '\\;');
}

function buildCalendarDetails(event: GameEvent): string {
  const parts: string[] = [];
  if (event.description?.trim()) {
    parts.push(event.description.trim());
  }
  if (event.personalNote?.trim()) {
    parts.push(`Catatan Pribadi: ${event.personalNote.trim()}`);
  }
  if (event.sourceUrl?.trim()) {
    parts.push(`Sumber: ${event.sourceUrl.trim()}`);
  }
  return parts.join('\n\n');
}

/**
 * Membuat URL "Add to Google Calendar" dengan waktu UTC agar akurat di semua zona waktu.
 */
export function buildGoogleCalendarUrl(event: GameEvent): string {
  const game = GAMES[event.gameId];
  const title = `[${game.shortName}] ${event.title}`;
  const start = formatIcsUtc(event.startTime);
  const end = formatIcsUtc(Math.max(event.endTime, event.startTime + 60_000));
  const details = buildCalendarDetails(event);

  const params = new URLSearchParams({
    action: 'TEMPLATE',
    text: title,
    dates: `${start}/${end}`,
    details,
  });

  return `https://calendar.google.com/calendar/render?${params.toString()}`;
}

/**
 * Menghasilkan konten file .ics (RFC 5545) lengkap dengan pengingat 24 jam sebelum berakhir.
 */
export function buildEventIcsContent(event: GameEvent): string {
  const game = GAMES[event.gameId];
  const title = `[${game.shortName}] ${event.title}`;
  const start = formatIcsUtc(event.startTime);
  const end = formatIcsUtc(Math.max(event.endTime, event.startTime + 60_000));
  const stamp = formatIcsUtc(Date.now());
  const details = buildCalendarDetails(event);
  const uid = `${event.id}@game-event-tracker`;

  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Game Event Tracker//ID',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'BEGIN:VEVENT',
    `UID:${escapeIcsText(uid)}`,
    `DTSTAMP:${stamp}`,
    `DTSTART:${start}`,
    `DTEND:${end}`,
    `SUMMARY:${escapeIcsText(title)}`,
  ];

  if (details) {
    lines.push(`DESCRIPTION:${escapeIcsText(details)}`);
  }
  if (event.sourceUrl?.trim()) {
    lines.push(`URL:${event.sourceUrl.trim()}`);
  }

  lines.push(
    'BEGIN:VALARM',
    'ACTION:DISPLAY',
    'TRIGGER;RELATED=END:-P1D',
    `DESCRIPTION:${escapeIcsText(`${title} berakhir dalam 24 jam!`)}`,
    'END:VALARM',
    'END:VEVENT',
    'END:VCALENDAR'
  );

  return `${lines.join('\r\n')}\r\n`;
}

export function downloadEventIcs(event: GameEvent): void {
  const content = buildEventIcsContent(event);
  const blob = new Blob([content], { type: 'text/calendar;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const slug = event.title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);

  const link = document.createElement('a');
  link.href = url;
  link.download = `${event.gameId}-${slug || 'event'}.ics`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

/**
 * Menghasilkan satu file .ics berisi beberapa event sekaligus.
 */
export function buildMultipleEventsIcsContent(events: GameEvent[]): string {
  const stamp = formatIcsUtc(Date.now());
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Game Event Tracker//ID',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'X-WR-CALNAME:Game Event Calendar',
  ];

  for (const event of events) {
    const game = GAMES[event.gameId];
    const title = `[${game.shortName}] ${event.title}`;
    const start = formatIcsUtc(event.startTime);
    const end = formatIcsUtc(Math.max(event.endTime, event.startTime + 60_000));
    const details = buildCalendarDetails(event);
    const uid = `${event.id}@game-event-tracker`;

    lines.push(
      'BEGIN:VEVENT',
      `UID:${escapeIcsText(uid)}`,
      `DTSTAMP:${stamp}`,
      `DTSTART:${start}`,
      `DTEND:${end}`,
      `SUMMARY:${escapeIcsText(title)}`
    );
    if (details) {
      lines.push(`DESCRIPTION:${escapeIcsText(details)}`);
    }
    if (event.sourceUrl?.trim()) {
      lines.push(`URL:${event.sourceUrl.trim()}`);
    }
    lines.push(
      'BEGIN:VALARM',
      'ACTION:DISPLAY',
      'TRIGGER;RELATED=END:-P1D',
      `DESCRIPTION:${escapeIcsText(`${title} berakhir dalam 24 jam!`)}`,
      'END:VALARM',
      'END:VEVENT'
    );
  }

  lines.push('END:VCALENDAR');
  return `${lines.join('\r\n')}\r\n`;
}

export function downloadAllEventsIcs(events: GameEvent[]): void {
  if (events.length === 0) return;
  const content = buildMultipleEventsIcsContent(events);
  const blob = new Blob([content], { type: 'text/calendar;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = 'game-events-calendar.ics';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

