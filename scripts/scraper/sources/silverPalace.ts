import * as cheerio from 'cheerio';
import {
  EventCategory,
  ScrapedEvent,
  buildEventId,
  fetchWithTimeout,
  inferCategory,
} from '../types';

const SILVER_PALACE_BASE_URL = 'https://silverpalacetracker.com';
const SILVER_PALACE_CALENDAR_URL = `${SILVER_PALACE_BASE_URL}/en/calendar`;

function mapLaneTypeToCategory(laneType: string, title: string): EventCategory {
  const t = laneType.toLowerCase();
  if (t.includes('banner') || t.includes('repertoire')) return 'banner';
  if (t.includes('version') || t.includes('maintenance') || t.includes('code')) {
    return 'maintenance';
  }
  if (t.includes('endgame') || t.includes('abyss') || t.includes('brainstorm')) {
    return 'endgame';
  }
  if (t.includes('event')) return 'event';
  return inferCategory(laneType, title);
}

function resolveSilverPalaceUrl(raw: string | undefined, fallback?: string): string | undefined {
  const trimmed = (raw ?? '').trim();
  if (!trimmed) return fallback;
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  return `${SILVER_PALACE_BASE_URL}${trimmed.startsWith('/') ? '' : '/'}${trimmed}`;
}

export function parseSilverPalaceCalendarHtml(html: string): ScrapedEvent[] {
  const $ = cheerio.load(html);
  const events: ScrapedEvent[] = [];
  const seenIds = new Set<string>();

  // Format baru (2026+): <dialog class="cal-dialog"> dengan .cal-dialog__when time[datetime]
  $('dialog.cal-dialog').each((_, dlgEl) => {
    const $dlg = $(dlgEl);
    const title = $dlg.find('.cal-dialog__title').text().replace(/\s+/g, ' ').trim();
    if (!title) return;

    const timeEls = $dlg.find('.cal-dialog__when time[datetime]');
    if (timeEls.length < 2) return;

    const startIso = $(timeEls[0]).attr('datetime') ?? '';
    const endIso = $(timeEls[1]).attr('datetime') ?? '';
    const startTime = Date.parse(startIso);
    const endTime = Date.parse(endIso);
    if (Number.isNaN(startTime) || Number.isNaN(endTime) || endTime <= startTime) {
      return;
    }

    const groupText = $dlg.find('.cal-dialog__group').text().replace(/\s+/g, ' ').trim();
    const descText = $dlg
      .find('.cal-dialog__desc, .cal-dialog__body, .cal-dialog__summary')
      .first()
      .text()
      .replace(/\s+/g, ' ')
      .trim();
    const description = descText || (groupText ? `Tipe: ${groupText}` : undefined);

    const href = $dlg.find('a[href]').first().attr('href');
    const sourceUrl = resolveSilverPalaceUrl(href, SILVER_PALACE_CALENDAR_URL);

    const rawImgSrc = $dlg.find('img.cal-dialog__image').first().attr('src');
    const imageUrl = resolveSilverPalaceUrl(rawImgSrc);

    const id = buildEventId('silver_palace', title, startTime);
    if (seenIds.has(id)) return;
    seenIds.add(id);

    events.push({
      id,
      gameId: 'silver_palace',
      title,
      category: mapLaneTypeToCategory(groupText, title),
      startTime,
      endTime,
      description,
      sourceUrl,
      imageUrl,
    });
  });

  if (events.length > 0) {
    return events;
  }

  // Fallback format lama: li.cal-lane > .cal-bar > .cal-bar__when time[datetime]
  $('li.cal-lane').each((_, laneEl) => {
    const laneType = $(laneEl).attr('data-type') ?? 'event';

    $(laneEl)
      .find('.cal-bar')
      .each((__, barEl) => {
        const $bar = $(barEl);
        const title = $bar.find('.cal-bar__title').text().replace(/\s+/g, ' ').trim();
        if (!title) return;

        const timeEls = $bar.find('.cal-bar__when time[datetime]');
        if (timeEls.length < 2) return;

        const startIso = $(timeEls[0]).attr('datetime') ?? '';
        const endIso = $(timeEls[1]).attr('datetime') ?? '';

        const startTime = Date.parse(startIso);
        const endTime = Date.parse(endIso);

        if (Number.isNaN(startTime) || Number.isNaN(endTime) || endTime <= startTime) {
          return;
        }

        const rawTooltip = ($bar.attr('title') ?? '').trim();
        const descParts = rawTooltip.split('·');
        const description =
          descParts.length > 1 ? descParts.slice(1).join('·').trim() : undefined;

        const sourceUrl = resolveSilverPalaceUrl(
          $bar.attr('href'),
          SILVER_PALACE_CALENDAR_URL
        );

        const rawArtSrc =
          $bar.next('button.cal-art').find('img').attr('src')?.trim() ||
          $bar.find('img.cal-bar__image').attr('src')?.trim() ||
          '';
        const imageUrl = resolveSilverPalaceUrl(rawArtSrc);

        const id = buildEventId('silver_palace', title, startTime);
        if (seenIds.has(id)) return;
        seenIds.add(id);

        events.push({
          id,
          gameId: 'silver_palace',
          title,
          category: mapLaneTypeToCategory(laneType, title),
          startTime,
          endTime,
          description,
          sourceUrl,
          imageUrl,
        });
      });
  });

  return events;
}

export async function scrapeSilverPalace(): Promise<ScrapedEvent[]> {
  const res = await fetchWithTimeout(SILVER_PALACE_CALENDAR_URL, {
    headers: {
      Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
    },
  });

  if (!res.ok) {
    throw new Error(`Silver Palace Tracker HTTP ${res.status}`);
  }

  const html = await res.text();
  const events = parseSilverPalaceCalendarHtml(html);

  if (events.length === 0) {
    throw new Error(
      'Tidak ditemukan event valid pada Silver Palace Tracker (cal-dialog / cal-bar).'
    );
  }

  return events;
}
