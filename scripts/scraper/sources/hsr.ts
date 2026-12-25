import { ScrapedEvent } from '../types';
import { scrapeFandomEvents } from './fandomWiki';

export async function scrapeHsr(): Promise<ScrapedEvent[]> {
  return scrapeFandomEvents({
    gameId: 'hsr',
    wikiBaseUrl: 'https://honkai-star-rail.fandom.com',
    pageTitle: 'Events',
  });
}
