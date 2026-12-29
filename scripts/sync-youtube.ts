import { getAdminFirestore } from './scraper/firebaseAdmin';
import { syncYoutubeFeed } from './scraper/sources/socialFeeds';

const DRY_RUN = process.argv.includes('--dry-run');

function formatWibNow(): string {
  return `${new Intl.DateTimeFormat('id-ID', {
    timeZone: 'Asia/Jakarta',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(new Date())} WIB`;
}

async function main() {
  console.log(
    `[YouTube Sync] Mulai sinkronisasi YouTube Official via Monid API (${DRY_RUN ? 'DRY RUN' : 'FIRESTORE SYNC'}) — ${formatWibNow()}`
  );
  const db = DRY_RUN ? null : getAdminFirestore();
  await syncYoutubeFeed(db, {
    dryRun: DRY_RUN,
    preferRss: false,
  });
  console.log('[YouTube Sync] Selesai.');
}

main().catch((err) => {
  console.error('[YouTube Sync] Fatal error:', err);
  process.exit(1);
});
