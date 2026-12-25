import {
  getAdminFirestore,
  recordScraperStatus,
  safeUpsertGameEvents,
} from './firebaseAdmin';
import {
  ScraperFailureItem,
  runUrgentEventNotifications,
  sendScraperErrorNotifications,
} from './notifier';
import { scrapeEndfield } from './sources/endfield';
import { scrapeGenshin } from './sources/genshin';
import { scrapeHsr } from './sources/hsr';
import { scrapeSilverPalace } from './sources/silverPalace';
import { GameId, ScrapedEvent, ScraperRunResult } from './types';

const DRY_RUN = process.argv.includes('--dry-run');

const SCRAPERS: Array<{
  gameId: GameId;
  label: string;
  run: () => Promise<ScrapedEvent[]>;
}> = [
  { gameId: 'genshin', label: 'Genshin Impact', run: scrapeGenshin },
  { gameId: 'hsr', label: 'Honkai: Star Rail', run: scrapeHsr },
  { gameId: 'endfield', label: 'Arknights: Endfield', run: scrapeEndfield },
  { gameId: 'silver_palace', label: 'Silver Palace', run: scrapeSilverPalace },
];

function formatWib(ms: number): string {
  return new Intl.DateTimeFormat('id-ID', {
    timeZone: 'Asia/Jakarta',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(new Date(ms));
}

async function main() {
  console.log(
    `[Scraper] Mulai menjalankan auto-scraper (${DRY_RUN ? 'DRY RUN' : 'FIRESTORE SYNC'}) — ${formatWib(Date.now())} WIB\n`
  );

  const settled = await Promise.allSettled(
    SCRAPERS.map(async (scraper): Promise<ScraperRunResult> => {
      try {
        const events = await scraper.run();
        return {
          gameId: scraper.gameId,
          ok: true,
          events,
          errorMessage: null,
        };
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        return {
          gameId: scraper.gameId,
          ok: false,
          events: [],
          errorMessage: message,
        };
      }
    })
  );

  const results: ScraperRunResult[] = settled.map((item, idx) => {
    if (item.status === 'fulfilled') return item.value;
    return {
      gameId: SCRAPERS[idx].gameId,
      ok: false,
      events: [],
      errorMessage:
        item.reason instanceof Error ? item.reason.message : String(item.reason),
    };
  });

  const db = DRY_RUN ? null : getAdminFirestore();
  let successCount = 0;

  for (const result of results) {
    const meta = SCRAPERS.find((s) => s.gameId === result.gameId)!;
    if (result.ok) {
      successCount += 1;
      const withBanner = result.events.filter((ev) => Boolean(ev.imageUrl)).length;
      console.log(
        `✅ [${meta.label}] Berhasil mengambil ${result.events.length} event (${withBanner} dengan gambar banner).`
      );

      if (DRY_RUN) {
        result.events.slice(0, 4).forEach((ev) => {
          console.log(
            `   • (${ev.category}) ${ev.title} | ${formatWib(ev.startTime)} -> ${formatWib(ev.endTime)} WIB${ev.imageUrl ? ' [banner]' : ''}`
          );
        });
        if (result.events.length > 4) {
          console.log(`   ... dan ${result.events.length - 4} event lainnya.`);
        }
      } else if (db) {
        const written = await safeUpsertGameEvents(db, result.gameId, result.events);
        await recordScraperStatus(db, result, written);
        console.log(`   ↳ Tersimpan/diperbarui di Firestore: ${written} dokumen.`);
      }
    } else {
      console.warn(
        `⚠️  [${meta.label}] Gagal: ${result.errorMessage}\n   ↳ Data lama untuk ${meta.label} di Firestore TIDAK dihapus.`
      );
      if (!DRY_RUN && db) {
        await recordScraperStatus(db, result, 0);
      }
    }
  }

  console.log(
    `\n[Scraper] Selesai: ${successCount}/${SCRAPERS.length} sumber berhasil.`
  );

  if (!DRY_RUN && db) {
    const failures: ScraperFailureItem[] = results
      .filter((r) => !r.ok || r.events.length === 0)
      .map((r) => ({
        gameId: r.gameId,
        reason: r.ok
          ? 'Mengembalikan 0 event (kemungkinan struktur halaman sumber berubah).'
          : r.errorMessage || 'Error tidak diketahui',
      }));

    if (failures.length > 0) {
      try {
        await sendScraperErrorNotifications(failures);
      } catch (err) {
        console.warn(
          `⚠️  [Notifier] Gagal mengirim alert error scraper: ${err instanceof Error ? err.message : String(err)}`
        );
      }
    }

    try {
      await runUrgentEventNotifications(db);
    } catch (err) {
      console.warn(
        `⚠️  [Notifier] Error tidak terduga: ${err instanceof Error ? err.message : String(err)}`
      );
    }
  }

  // Jangan gagalkan seluruh job jika minimal 1 sumber berhasil; hanya exit 1 jika semua 4 gagal total
  if (successCount === 0) {
    process.exitCode = 1;
  }
}

main().catch((err) => {
  console.error('[Scraper] Fatal error:', err);
  process.exit(1);
});
