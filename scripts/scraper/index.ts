import { autoRedeemUnclaimedHoYoCodes } from './autoRedeem';
import {
  getAdminFirestore,
  recordScraperStatus,
  safeUpsertGameEvents,
  safeUpsertPatchNotes,
  safeUpsertRedeemCodes,
} from './firebaseAdmin';
import {
  ScraperFailureItem,
  runUrgentEventNotifications,
  sendNewRedeemCodeNotifications,
  sendScraperErrorNotifications,
} from './notifier';
import { scrapeEndfield } from './sources/endfield';
import { scrapeGenshin } from './sources/genshin';
import { scrapeHsr } from './sources/hsr';
import { scrapeAllPatchNotes } from './sources/patchNotes';
import { scrapeAllRedeemCodes } from './sources/redeemCodes';
import { scrapeSilverPalace } from './sources/silverPalace';
import { syncSocialFeeds } from './sources/socialFeeds';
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
    `\n[Scraper] Selesai: ${successCount}/${SCRAPERS.length} sumber event berhasil.`
  );

  // Jalankan auto-scraper kode redeem secara independen (tidak menggagalkan sync event)
  try {
    const redeemReport = await scrapeAllRedeemCodes();
    for (const err of redeemReport.errors) {
      console.warn(
        `⚠️  [Redeem Scraper][${err.gameId}] Gagal: ${err.message}`
      );
    }

    if (redeemReport.codes.length > 0) {
      console.log(
        `🎁 [Redeem Scraper] Menemukan ${redeemReport.codes.length} kode redeem aktif.`
      );
      if (DRY_RUN) {
        redeemReport.codes.slice(0, 6).forEach((item) => {
          console.log(
            `   • [${item.gameId}] ${item.code} — ${item.rewards.slice(0, 70)}`
          );
        });
      } else if (db) {
        const { syncedCount, newCodes } = await safeUpsertRedeemCodes(
          db,
          redeemReport.codes
        );
        console.log(
          `   ↳ Kode redeem tersinkron: ${syncedCount} (${newCodes.length} kode baru).`
        );
        if (newCodes.length > 0) {
          await sendNewRedeemCodeNotifications(newCodes);
        }
      }
    } else {
      console.log('ℹ️  [Redeem Scraper] Tidak ada kode redeem aktif baru terdeteksi.');
    }
  } catch (err) {
    console.warn(
      `⚠️  [Redeem Scraper] Error tidak terduga: ${err instanceof Error ? err.message : String(err)}`
    );
  }

  // Jalankan auto-redeem HoYoLAB untuk kode Genshin & HSR yang belum diklaim di Firestore
  try {
    await autoRedeemUnclaimedHoYoCodes(db, { dryRun: DRY_RUN });
  } catch (err) {
    console.warn(
      `⚠️  [Auto-Redeem] Error tidak terduga: ${err instanceof Error ? err.message : String(err)}`
    );
  }

  // Jalankan sinkronisasi YouTube & X via Monid ke Firestore secara independen
  try {
    await syncSocialFeeds(db, { dryRun: DRY_RUN });
  } catch (err) {
    console.warn(
      `⚠️  [Social Feeds] Error tidak terduga: ${err instanceof Error ? err.message : String(err)}`
    );
  }

  // Jalankan auto-scraper rangkuman update / patch notes resmi secara independen
  try {
    const patchReport = await scrapeAllPatchNotes();
    for (const err of patchReport.errors) {
      console.warn(
        `⚠️  [Patch Notes][${err.gameId}] Gagal: ${err.message}`
      );
    }

    if (patchReport.notes.length > 0) {
      console.log(
        `📜 [Patch Notes] Menemukan ${patchReport.notes.length} rangkuman update resmi.`
      );
      if (DRY_RUN) {
        patchReport.notes.forEach((note) => {
          console.log(
            `   • [${note.gameId}][${note.versionLabel}] ${note.title} (${note.sections.length} bagian, ${note.highlights.length} highlight)`
          );
        });
      } else if (db) {
        const { syncedCount, newCount } = await safeUpsertPatchNotes(
          db,
          patchReport.notes
        );
        console.log(
          `   ↳ Patch notes tersinkron: ${syncedCount} (${newCount} artikel baru).`
        );
      }
    } else {
      console.log('ℹ️  [Patch Notes] Tidak ada artikel patch baru terdeteksi.');
    }
  } catch (err) {
    console.warn(
      `⚠️  [Patch Notes] Error tidak terduga: ${err instanceof Error ? err.message : String(err)}`
    );
  }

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
