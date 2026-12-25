import { cert, getApps, initializeApp } from 'firebase-admin/app';
import { Firestore, Timestamp, getFirestore } from 'firebase-admin/firestore';
import { GameId, ScrapedEvent, ScraperRunResult } from './types';

let adminDb: Firestore | null = null;

export function getAdminFirestore(): Firestore {
  if (adminDb) return adminDb;

  const rawJson = process.env.FIREBASE_SERVICE_ACCOUNT_JSON;
  if (!rawJson) {
    throw new Error(
      'Environment variable FIREBASE_SERVICE_ACCOUNT_JSON belum disetel.'
    );
  }

  let parsed: Record<string, unknown>;
  try {
    const trimmed = rawJson.trim();
    const decoded = trimmed.startsWith('{')
      ? trimmed
      : Buffer.from(trimmed, 'base64').toString('utf8');
    parsed = JSON.parse(decoded) as Record<string, unknown>;
  } catch (err) {
    throw new Error(
      `Gagal mem-parse FIREBASE_SERVICE_ACCOUNT_JSON: ${(err as Error).message}`
    );
  }

  if (getApps().length === 0) {
    initializeApp({
      credential: cert(parsed),
    });
  }

  adminDb = getFirestore();
  return adminDb;
}

/**
 * Upsert aman ke Cloud Firestore:
 * - Tidak pernah menghapus data lama milik game tersebut.
 * - Tidak pernah menimpa field `completed`, `completedAt`, `isHidden`, atau event `source === "manual"`.
 */
export async function safeUpsertGameEvents(
  db: Firestore,
  gameId: GameId,
  events: ScrapedEvent[]
): Promise<number> {
  if (events.length === 0) return 0;

  const nowTs = Timestamp.now();
  const refs = events.map((ev) => db.collection('events').doc(ev.id));
  const existingDocs = await db.getAll(...refs);

  const batch = db.batch();
  let written = 0;

  events.forEach((ev, idx) => {
    const docSnap = existingDocs[idx];
    const ref = refs[idx];

    if (docSnap.exists) {
      const existing = docSnap.data();
      // Hormati event buatan manual jika kebetulan ID bertabrakan
      if (existing?.source === 'manual') {
        return;
      }

      // Merge HANYA metadata jadwal — completed, completedAt, isHidden tetap utuh!
      batch.set(
        ref,
        {
          gameId,
          title: ev.title,
          category: ev.category,
          startTime: Timestamp.fromMillis(ev.startTime),
          endTime: Timestamp.fromMillis(ev.endTime),
          description: ev.description ?? existing?.description ?? '',
          sourceUrl: ev.sourceUrl ?? existing?.sourceUrl ?? '',
          imageUrl: ev.imageUrl ?? existing?.imageUrl ?? '',
          source: 'scraper',
          lastScrapedAt: nowTs,
          updatedAt: nowTs,
        },
        { merge: true }
      );
      written += 1;
    } else {
      batch.set(ref, {
        gameId,
        title: ev.title,
        category: ev.category,
        startTime: Timestamp.fromMillis(ev.startTime),
        endTime: Timestamp.fromMillis(ev.endTime),
        description: ev.description ?? '',
        sourceUrl: ev.sourceUrl ?? '',
        imageUrl: ev.imageUrl ?? '',
        source: 'scraper',
        completed: false,
        completedAt: null,
        isHidden: false,
        lastScrapedAt: nowTs,
        createdAt: nowTs,
        updatedAt: nowTs,
      });
      written += 1;
    }
  });

  if (written > 0) {
    await batch.commit();
  }
  return written;
}

export async function recordScraperStatus(
  db: Firestore,
  result: ScraperRunResult,
  eventsSynced: number
): Promise<void> {
  const nowTs = Timestamp.now();
  const ref = db.collection('scraper_status').doc(result.gameId);

  const payload: Record<string, unknown> = {
    gameId: result.gameId,
    status: result.ok ? 'success' : 'error',
    lastRunAt: nowTs,
    eventsSynced,
    errorMessage: result.errorMessage,
  };

  if (result.ok) {
    payload.lastSuccessAt = nowTs;
  }

  await ref.set(payload, { merge: true });
}
