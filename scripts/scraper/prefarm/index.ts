import { Firestore, Timestamp } from 'firebase-admin/firestore';
import type {
  GameId,
  PrefarmCharacterSummary,
} from '../../../src/types/event';
import { getAdminFirestore } from '../firebaseAdmin';
import { scrapeEndfieldPrefarm } from './endfield';
import { scrapeGenshinPrefarm } from './genshin';
import { scrapeHsrPrefarm } from './hsr';
import { scrapeSilverPalacePrefarm } from './silverPalace';
import { PrefarmGameScrapeResult, PrefarmSyncOptions } from './types';

const DRY_RUN = process.argv.includes('--dry-run');
const FORCE = process.argv.includes('--force');

const gameArg = process.argv
  .find((a) => a.startsWith('--game='))
  ?.split('=')[1] as GameId | undefined;

const limitArgRaw = process.argv
  .find((a) => a.startsWith('--limit='))
  ?.split('=')[1];
const LIMIT =
  limitArgRaw && Number.isFinite(Number(limitArgRaw)) && Number(limitArgRaw) > 0
    ? Math.floor(Number(limitArgRaw))
    : undefined;

const SCRAPERS: Array<{
  gameId: GameId;
  label: string;
  run: (opts: PrefarmSyncOptions) => Promise<PrefarmGameScrapeResult>;
}> = [
  { gameId: 'genshin', label: 'Genshin Impact', run: scrapeGenshinPrefarm },
  { gameId: 'hsr', label: 'Honkai: Star Rail', run: scrapeHsrPrefarm },
  { gameId: 'endfield', label: 'Arknights: Endfield', run: scrapeEndfieldPrefarm },
  {
    gameId: 'silver_palace',
    label: 'Silver Palace',
    run: scrapeSilverPalacePrefarm,
  },
];

function stripUndefinedDeep<T>(value: T): T {
  if (Array.isArray(value)) {
    return value.map((v) => stripUndefinedDeep(v)) as unknown as T;
  }
  if (value && typeof value === 'object' && !(value instanceof Timestamp)) {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (v !== undefined) {
        out[k] = stripUndefinedDeep(v);
      }
    }
    return out as T;
  }
  return value;
}

async function loadExistingSummaries(
  db: Firestore | null,
  gameId: GameId
): Promise<Map<string, PrefarmCharacterSummary>> {
  const map = new Map<string, PrefarmCharacterSummary>();
  if (!db) return map;
  try {
    const snap = await db.collection('prefarm_catalog').doc(gameId).get();
    if (!snap.exists) return map;
    const data = snap.data();
    if (Array.isArray(data?.characters)) {
      for (const c of data.characters as PrefarmCharacterSummary[]) {
        if (c && typeof c.id === 'string') {
          map.set(c.id, c);
        }
      }
    }
  } catch (err) {
    console.warn(
      `⚠️ [Pre-Farm] Gagal membaca cache prefarm_catalog/${gameId}: ${err instanceof Error ? err.message : String(err)}`
    );
  }
  return map;
}

async function savePrefarmCatalog(
  db: Firestore,
  result: PrefarmGameScrapeResult
): Promise<void> {
  const nowTs = Timestamp.now();
  const catalogRef = db.collection('prefarm_catalog').doc(result.gameId);

  if (!result.ok || result.summaries.length === 0) {
    // Anti-overwrite: jangan hapus `characters` lama jika gagal atau 0 hasil
    await catalogRef.set(
      {
        gameId: result.gameId,
        sourceLabel: result.sourceLabel,
        status: 'error',
        lastRunAt: nowTs,
        errorMessage:
          result.errorMessage ?? 'Mengembalikan 0 karakter (data lama dipertahankan).',
      },
      { merge: true }
    );
    return;
  }

  // 1. Tulis detail karakter yang baru/diperbarui secara batch (<= 400 per commit)
  const CHUNK_SIZE = 350;
  for (let i = 0; i < result.updatedDetails.length; i += CHUNK_SIZE) {
    const chunk = result.updatedDetails.slice(i, i + CHUNK_SIZE);
    const batch = db.batch();
    for (const detail of chunk) {
      const charRef = catalogRef.collection('characters').doc(detail.id.slice(0, 128));
      batch.set(
        charRef,
        stripUndefinedDeep({
          ...detail,
          updatedAt: nowTs,
        }),
        { merge: true }
      );
    }
    await batch.commit();
  }

  // 2. Perbarui dokumen index prefarm_catalog/{gameId}
  await catalogRef.set(
    stripUndefinedDeep({
      gameId: result.gameId,
      sourceLabel: result.sourceLabel,
      status: 'success',
      lastRunAt: nowTs,
      lastSuccessAt: nowTs,
      totalCharacters: result.summaries.length,
      updatedCount: result.updatedDetails.length,
      errorMessage: null,
      characters: result.summaries,
    }),
    { merge: true }
  );
}

async function main() {
  const activeScrapers = gameArg
    ? SCRAPERS.filter((s) => s.gameId === gameArg)
    : SCRAPERS;

  if (activeScrapers.length === 0) {
    console.error(`Game tidak dikenal: ${gameArg}`);
    process.exit(1);
  }

  console.log(
    `[Pre-Farm Sync] Mulai (${DRY_RUN ? 'DRY RUN' : 'FIRESTORE SYNC'}${FORCE ? ' · FORCE' : ''}${LIMIT ? ` · LIMIT=${LIMIT}` : ''})\n`
  );

  const db = DRY_RUN ? null : getAdminFirestore();

  const settled = await Promise.allSettled(
    activeScrapers.map(async (scraper) => {
      const existingSummaries = await loadExistingSummaries(db, scraper.gameId);
      return scraper.run({
        existingSummaries,
        force: FORCE,
        limit: LIMIT,
      });
    })
  );

  let successCount = 0;

  for (let i = 0; i < settled.length; i += 1) {
    const meta = activeScrapers[i];
    const item = settled[i];
    const result: PrefarmGameScrapeResult =
      item.status === 'fulfilled'
        ? item.value
        : {
            gameId: meta.gameId,
            sourceLabel: meta.label,
            ok: false,
            summaries: [],
            updatedDetails: [],
            errorMessage:
              item.reason instanceof Error
                ? item.reason.message
                : String(item.reason),
          };

    if (result.ok) {
      successCount += 1;
      const completeCount = result.summaries.filter(
        (c) => c.hasCompleteMaterials
      ).length;
      console.log(
        `✅ [${meta.label}] ${result.summaries.length} karakter (${completeCount} material lengkap, ${result.updatedDetails.length} di-fetch ulang) — ${result.sourceLabel}`
      );

      if (DRY_RUN) {
        result.updatedDetails.slice(0, 2).forEach((d) => {
          console.log(
            `   • ${d.name} (${d.rarity}★${d.element ? ` ${d.element}` : ''}) | Asc stages: ${Object.keys(d.ascensionCosts).length} | Skills: ${d.skillTracks.length} | Materials: ${Object.keys(d.materials).length} | DomainDays: [${d.domainDays.join(',')}]`
          );
          const topMats = d.defaultMaxTotals
            .slice(0, 5)
            .map((e) => `${d.materials[e.materialId]?.name ?? e.materialId} ×${e.count}`)
            .join(', ');
          if (topMats) console.log(`     ↳ Sample: ${topMats}`);
        });
      } else if (db) {
        await savePrefarmCatalog(db, result);
        console.log(`   ↳ Tersimpan ke Firestore: prefarm_catalog/${result.gameId}`);
      }
    } else {
      console.warn(
        `⚠️  [${meta.label}] Gagal: ${result.errorMessage}\n   ↳ Data lama prefarm_catalog/${meta.gameId} TIDAK dihapus.`
      );
      if (!DRY_RUN && db) {
        await savePrefarmCatalog(db, result);
      }
    }
  }

  console.log(
    `\n[Pre-Farm Sync] Selesai: ${successCount}/${activeScrapers.length} game berhasil.`
  );
  if (successCount === 0) {
    process.exitCode = 1;
  }
}

main().catch((err) => {
  console.error('[Pre-Farm Sync] Fatal error:', err);
  process.exit(1);
});
