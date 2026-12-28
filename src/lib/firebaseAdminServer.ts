import { cert, getApps, initializeApp } from 'firebase-admin/app';
import { Firestore, getFirestore } from 'firebase-admin/firestore';

let cachedAdminDb: Firestore | null = null;

/**
 * Mengembalikan instance Firestore Admin SDK untuk Next.js API Routes.
 * Mengembalikan null secara aman jika FIREBASE_SERVICE_ACCOUNT_JSON belum disetel.
 */
export function getServerAdminFirestore(): Firestore | null {
  if (cachedAdminDb) return cachedAdminDb;

  const rawJson = process.env.FIREBASE_SERVICE_ACCOUNT_JSON?.trim();
  if (!rawJson) return null;

  try {
    const decoded = rawJson.startsWith('{')
      ? rawJson
      : Buffer.from(rawJson, 'base64').toString('utf8');
    const parsed = JSON.parse(decoded) as Record<string, unknown>;

    if (getApps().length === 0) {
      initializeApp({
        credential: cert(parsed),
      });
    }

    cachedAdminDb = getFirestore();
    return cachedAdminDb;
  } catch (err) {
    console.warn(
      '[FirebaseAdminServer] Gagal inisialisasi FIREBASE_SERVICE_ACCOUNT_JSON:',
      err instanceof Error ? err.message : err
    );
    return null;
  }
}
