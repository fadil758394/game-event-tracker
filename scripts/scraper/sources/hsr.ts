import { ScrapedEvent } from '../types';
import { scrapeFandomEvents } from './fandomWiki';
import { mergeEventsWithoutOverlap, scrapeHoYoLabEvents } from './hoyolabEvents';

export async function scrapeHsr(): Promise<ScrapedEvent[]> {
  const [fandomRes, hoyoRes] = await Promise.allSettled([
    scrapeFandomEvents({
      gameId: 'hsr',
      wikiBaseUrl: 'https://honkai-star-rail.fandom.com',
      pageTitle: 'Events',
    }),
    scrapeHoYoLabEvents('hsr'),
  ]);

  const fandomEvents = fandomRes.status === 'fulfilled' ? fandomRes.value : [];
  const hoyoEvents = hoyoRes.status === 'fulfilled' ? hoyoRes.value : [];

  if (fandomRes.status === 'rejected') {
    console.warn(`[Scraper:hsr] Fandom Wiki gagal: ${String(fandomRes.reason)}`);
  }
  if (hoyoRes.status === 'rejected') {
    console.warn(`[Scraper:hsr] HoYoLAB resmi gagal: ${String(hoyoRes.reason)}`);
  }

  const merged = mergeEventsWithoutOverlap(fandomEvents, hoyoEvents);
  if (merged.length === 0) {
    throw new Error('Gagal mengambil jadwal Honkai: Star Rail dari Fandom Wiki maupun HoYoLAB.');
  }

  return merged;
}
