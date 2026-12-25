import { NextRequest } from 'next/server';

const OWNER_EMAIL = (
  process.env.NEXT_PUBLIC_OWNER_EMAIL || 'kirigayayuki94@gmail.com'
)
  .trim()
  .toLowerCase();

export interface OwnerAuthResult {
  ok: boolean;
  status: number;
  error?: string;
}

/**
 * Memverifikasi bahwa request berasal dari akun owner yang login lewat Firebase Auth.
 * Menggunakan Firebase Auth REST `accounts:lookup` dengan Web API key agar tidak perlu
 * mengunggah Service Account JSON ke Vercel hanya untuk verifikasi ID token.
 * Pada mode demo lokal (tanpa Firebase config di non-production), akses lokal diizinkan.
 */
export async function verifyOwnerRequest(
  req: NextRequest
): Promise<OwnerAuthResult> {
  const apiKey = process.env.NEXT_PUBLIC_FIREBASE_API_KEY?.trim();
  const projectId = process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID?.trim();
  const firebaseConfigured = Boolean(apiKey && projectId);

  if (!firebaseConfigured) {
    if (process.env.NODE_ENV !== 'production') {
      return { ok: true, status: 200 };
    }
    return {
      ok: false,
      status: 503,
      error: 'Autentikasi Firebase belum dikonfigurasi di server.',
    };
  }

  const authHeader = req.headers.get('authorization') || '';
  const match = authHeader.match(/^Bearer\s+(.+)$/i);
  const idToken = match?.[1]?.trim();

  if (!idToken) {
    return {
      ok: false,
      status: 401,
      error: 'Silakan masuk dengan akun Google owner terlebih dahulu.',
    };
  }

  try {
    const res = await fetch(
      `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(apiKey!)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ idToken }),
        signal: AbortSignal.timeout(8000),
      }
    );

    if (!res.ok) {
      return {
        ok: false,
        status: 401,
        error: 'Sesi login tidak valid atau kedaluwarsa. Muat ulang halaman.',
      };
    }

    const json = (await res.json()) as {
      users?: Array<{ email?: string; emailVerified?: boolean }>;
    };
    const account = json.users?.[0];
    const email = account?.email?.trim().toLowerCase();
    const verified = account?.emailVerified === true;

    if (!email || !verified || email !== OWNER_EMAIL) {
      return {
        ok: false,
        status: 403,
        error: 'Akses sinkronisasi akun hanya diizinkan untuk owner.',
      };
    }

    return { ok: true, status: 200 };
  } catch {
    return {
      ok: false,
      status: 502,
      error: 'Gagal memverifikasi sesi login ke Firebase Auth.',
    };
  }
}
