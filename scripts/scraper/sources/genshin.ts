import { ScrapedEvent } from '../types';
import { scrapeFandomEvents } from './fandomWiki';
import { mergeEventsWithoutOverlap, scrapeHoYoLabEvents } from './hoyolabEvents';

export async function scrapeGenshin(): Promise<ScrapedEvent[]> {
  const [fandomRes, hoyoRes] = await Promise.allSettled([
    scrapeFandomEvents({
      gameId: 'genshin',
      wikiBaseUrl: 'https://genshin-impact.fandom.com',
      pageTitle: 'Event',
    }),
    scrapeHoYoLabEvents('genshin'),
  ]);

  const fandomEvents = fandomRes.status === 'fulfilled' ? fandomRes.value : [];
  const hoyoEvents = hoyoRes.status === 'fulfilled' ? hoyoRes.value : [];

  if (fandomRes.status === 'rejected') {
    console.warn(`[Scraper:genshin] Fandom Wiki gagal: ${String(fandomRes.reason)}`);
  }
  if (hoyoRes.status === 'rejected') {
    console.warn(`[Scraper:genshin] HoYoLAB resmi gagal: ${String(hoyoRes.reason)}`);
  }

  const merged = mergeEventsWithoutOverlap(fandomEvents, hoyoEvents);
  if (merged.length === 0) {
    throw new Error('Gagal mengambil jadwal Genshin Impact dari Fandom Wiki maupun HoYoLAB.');
  }

  return merged;
}
