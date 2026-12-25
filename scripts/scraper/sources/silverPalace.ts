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
  if (t === 'banner') return 'banner';
  if (t === 'version' || t === 'maintenance' || t === 'code') return 'maintenance';
  if (t === 'event') return 'event';
  return inferCategory(laneType, title);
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
  const $ = cheerio.load(html);
  const events: ScrapedEvent[] = [];
  const seenIds = new Set<string>();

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
        // Tooltip biasanya berbentuk "Judul · Deskripsi detail"
        const descParts = rawTooltip.split('·');
        const description =
          descParts.length > 1 ? descParts.slice(1).join('·').trim() : undefined;

        const href = $bar.attr('href');
        const sourceUrl = href
          ? href.startsWith('http')
            ? href
            : `${SILVER_PALACE_BASE_URL}${href}`
          : SILVER_PALACE_CALENDAR_URL;

        const rawArtSrc =
          $bar.next('button.cal-art').find('img').attr('src')?.trim() ||
          $bar.find('img.cal-bar__image').attr('src')?.trim() ||
          '';
        const imageUrl = rawArtSrc
          ? rawArtSrc.startsWith('http')
            ? rawArtSrc
            : `${SILVER_PALACE_BASE_URL}${rawArtSrc.startsWith('/') ? '' : '/'}${rawArtSrc}`
          : undefined;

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

  if (events.length === 0) {
    throw new Error(
      'Tidak ditemukan elemen .cal-bar valid pada Silver Palace Tracker.'
    );
  }

  return events;
}
