import { cert, getApps, initializeApp } from 'firebase-admin/app';
import { Firestore, Timestamp, getFirestore } from 'firebase-admin/firestore';
import {
  GameId,
  ScrapedEvent,
  ScrapedRedeemCode,
  ScraperRunResult,
} from './types';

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

function sanitizeText(value: unknown, maxLen: number): string {
  if (typeof value !== 'string') return '';
  return value.trim().slice(0, maxLen);
}

function sanitizeUrl(value: unknown, maxLen: number): string {
  if (typeof value !== 'string') return '';
  const trimmed = value.trim().slice(0, maxLen);
  if (trimmed === '') return '';
  return /^https?:\/\//i.test(trimmed) ? trimmed : '';
}

/**
 * Upsert aman ke Cloud Firestore:
 * - Tidak pernah menghapus data lama milik game tersebut.
 * - Tidak pernah menimpa field `completed`, `completedAt`, `isHidden`, `personalNote`, atau event `source === "manual"`.
 */
export async function safeUpsertGameEvents(
  db: Firestore,
  gameId: GameId,
  events: ScrapedEvent[]
): Promise<number> {
  if (events.length === 0) return 0;

  const nowTs = Timestamp.now();
  const refs = events.map((ev) => db.collection('events').doc(ev.id.slice(0, 128)));
  const existingDocs = await db.getAll(...refs);

  const batch = db.batch();
  let written = 0;

  events.forEach((ev, idx) => {
    const docSnap = existingDocs[idx];
    const ref = refs[idx];
    const safeTitle = sanitizeText(ev.title, 200) || 'Tanpa Judul';
    const safeStartMs = ev.startTime;
    const safeEndMs = Math.max(ev.endTime, safeStartMs);

    if (docSnap.exists) {
      const existing = docSnap.data();
      // Hormati event buatan manual jika kebetulan ID bertabrakan
      if (existing?.source === 'manual') {
        return;
      }

      // Merge HANYA metadata jadwal — completed, completedAt, isHidden, personalNote tetap utuh!
      batch.set(
        ref,
        {
          gameId,
          title: safeTitle,
          category: ev.category,
          startTime: Timestamp.fromMillis(safeStartMs),
          endTime: Timestamp.fromMillis(safeEndMs),
          description: sanitizeText(ev.description ?? existing?.description ?? '', 2000),
          sourceUrl: sanitizeUrl(ev.sourceUrl ?? existing?.sourceUrl ?? '', 500),
          imageUrl: sanitizeUrl(ev.imageUrl ?? existing?.imageUrl ?? '', 1000),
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
        title: safeTitle,
        category: ev.category,
        startTime: Timestamp.fromMillis(safeStartMs),
        endTime: Timestamp.fromMillis(safeEndMs),
        description: sanitizeText(ev.description ?? '', 2000),
        sourceUrl: sanitizeUrl(ev.sourceUrl ?? '', 500),
        imageUrl: sanitizeUrl(ev.imageUrl ?? '', 1000),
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

export interface RedeemUpsertResult {
  syncedCount: number;
  newCodes: ScrapedRedeemCode[];
}

/**
 * Upsert aman kode redeem hasil scraper ke koleksi `redeem_codes`:
 * - Menulis tepat 9 field sesuai skema ketat `firestore.rules`.
 * - Tidak pernah menimpa status `claimed` / `claimedAt` milik pengguna.
 * - Tidak menduplikasi kode yang sudah diinput manual dengan (gameId, code) sama.
 */
export async function safeUpsertRedeemCodes(
  db: Firestore,
  codes: ScrapedRedeemCode[]
): Promise<RedeemUpsertResult> {
  if (codes.length === 0) {
    return { syncedCount: 0, newCodes: [] };
  }

  const nowTs = Timestamp.now();
  const existingSnapshot = await db.collection('redeem_codes').get();

  const existingById = new Map<string, FirebaseFirestore.DocumentData>();
  const existingKeySet = new Set<string>();

  existingSnapshot.forEach((docSnap) => {
    const data = docSnap.data();
    existingById.set(docSnap.id, data);
    const key = `${String(data.gameId ?? '')}::${String(data.code ?? '')
      .trim()
      .toUpperCase()}`;
    existingKeySet.add(key);
  });

  const batch = db.batch();
  let syncedCount = 0;
  const newCodes: ScrapedRedeemCode[] = [];

  for (const item of codes) {
    const safeId = item.id.slice(0, 128);
    const safeCode = sanitizeText(item.code, 64).toUpperCase();
    if (!safeCode) continue;

    const safeRewards = sanitizeText(item.rewards, 200) || 'Hadiah in-game';
    const safeSourceUrl = sanitizeUrl(item.sourceUrl, 500);
    const expiresTs = item.expiresAt ? Timestamp.fromMillis(item.expiresAt) : null;
    const dedupeKey = `${item.gameId}::${safeCode}`;

    const ref = db.collection('redeem_codes').doc(safeId);
    const existingDoc = existingById.get(safeId);

    if (existingDoc) {
      // Sudah ada: perbarui metadata saja, pertahankan claimed/claimedAt/createdAt
      batch.set(
        ref,
        {
          rewards: safeRewards,
          expiresAt: expiresTs,
          sourceUrl: safeSourceUrl,
          updatedAt: nowTs,
        },
        { merge: true }
      );
      syncedCount += 1;
    } else if (!existingKeySet.has(dedupeKey)) {
      // Kode benar-benar baru: tulis tepat 9 field sesuai firestore.rules
      batch.set(ref, {
        gameId: item.gameId,
        code: safeCode,
        rewards: safeRewards,
        expiresAt: expiresTs,
        claimed: false,
        claimedAt: null,
        sourceUrl: safeSourceUrl,
        createdAt: nowTs,
        updatedAt: nowTs,
      });
      existingKeySet.add(dedupeKey);
      syncedCount += 1;
      newCodes.push({
        ...item,
        id: safeId,
        code: safeCode,
        rewards: safeRewards,
        sourceUrl: safeSourceUrl,
      });
    }
  }

  if (syncedCount > 0) {
    await batch.commit();
  }

  return { syncedCount, newCodes };
}

export interface UpsertablePatchNote {
  id: string;
  gameId: GameId;
  versionLabel: string;
  title: string;
  summary: string;
  highlights: string[];
  sections: Array<{
    heading: string;
    body?: string;
    bullets: string[];
  }>;
  releaseDateText?: string;
  publishedAt: number;
  sourceUrl: string;
  imageUrl?: string;
}

/**
 * Upsert aman untuk koleksi `patch_notes`:
 * - Tidak pernah menghapus data lama.
 * - Tidak menimpa dokumen dengan `source === "manual"` atau `userEdited === true`.
 * - Mempertahankan `personalNote` milik owner jika dokumen sudah ada.
 */
export async function safeUpsertPatchNotes(
  db: Firestore,
  notes: UpsertablePatchNote[]
): Promise<{ syncedCount: number; newCount: number }> {
  if (notes.length === 0) return { syncedCount: 0, newCount: 0 };

  const nowTs = Timestamp.now();
  const refs = notes.map((n) => db.collection('patch_notes').doc(n.id.slice(0, 128)));
  const existingDocs = await db.getAll(...refs);

  const batch = db.batch();
  let syncedCount = 0;
  let newCount = 0;

  notes.forEach((note, idx) => {
    const docSnap = existingDocs[idx];
    const ref = refs[idx];

    const safeTitle = sanitizeText(note.title, 200) || 'Pembaruan Versi';
    const safeVersion = sanitizeText(note.versionLabel, 40) || 'Update';
    const safeSummary = sanitizeText(note.summary, 1000);
    const safeHighlights = (Array.isArray(note.highlights) ? note.highlights : [])
      .map((h) => sanitizeText(h, 200))
      .filter(Boolean)
      .slice(0, 10);
    const safeSections = (Array.isArray(note.sections) ? note.sections : [])
      .slice(0, 25)
      .map((sec) => {
        const heading = sanitizeText(sec.heading, 140) || 'Detail';
        const body = sanitizeText(sec.body ?? '', 1000);
        const bullets = (Array.isArray(sec.bullets) ? sec.bullets : [])
          .map((b) => sanitizeText(b, 500))
          .filter(Boolean)
          .slice(0, 20);
        return {
          heading,
          body,
          bullets,
        };
      });
    const safeReleaseDate = sanitizeText(note.releaseDateText ?? '', 60);
    const safeSourceUrl = sanitizeUrl(note.sourceUrl, 500);
    const safeImageUrl = sanitizeUrl(note.imageUrl ?? '', 1000);
    const publishedTs = Timestamp.fromMillis(
      Number.isFinite(note.publishedAt) && note.publishedAt > 0
        ? note.publishedAt
        : Date.now()
    );

    if (docSnap.exists) {
      const existing = docSnap.data();
      if (existing?.source === 'manual' || existing?.userEdited === true) {
        return;
      }

      batch.set(
        ref,
        {
          gameId: note.gameId,
          versionLabel: safeVersion,
          title: safeTitle,
          summary: safeSummary,
          highlights: safeHighlights,
          sections: safeSections,
          releaseDateText: safeReleaseDate,
          publishedAt: publishedTs,
          sourceUrl: safeSourceUrl,
          imageUrl: safeImageUrl,
          source: 'scraper',
          userEdited: false,
          updatedAt: nowTs,
        },
        { merge: true }
      );
      syncedCount += 1;
    } else {
      batch.set(ref, {
        gameId: note.gameId,
        versionLabel: safeVersion,
        title: safeTitle,
        summary: safeSummary,
        highlights: safeHighlights,
        sections: safeSections,
        releaseDateText: safeReleaseDate,
        publishedAt: publishedTs,
        sourceUrl: safeSourceUrl,
        imageUrl: safeImageUrl,
        source: 'scraper',
        userEdited: false,
        personalNote: '',
        createdAt: nowTs,
        updatedAt: nowTs,
      });
      syncedCount += 1;
      newCount += 1;
    }
  });

  if (syncedCount > 0) {
    await batch.commit();
  }

  return { syncedCount, newCount };
}
