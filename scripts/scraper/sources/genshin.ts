import { ScrapedEvent } from '../types';
import { scrapeFandomEvents } from './fandomWiki';

export async function scrapeGenshin(): Promise<ScrapedEvent[]> {
  return scrapeFandomEvents({
    gameId: 'genshin',
    wikiBaseUrl: 'https://genshin-impact.fandom.com',
    pageTitle: 'Event',
  });
}
