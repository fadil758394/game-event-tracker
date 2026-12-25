import { NextRequest, NextResponse } from 'next/server';
import { verifyOwnerRequest } from '@/lib/sync/ownerAuth';

const DEFAULT_REPO = 'fadil758394/game-event-tracker';
const WORKFLOW_FILE = 'scrape-events.yml';

/**
 * Owner-only endpoint untuk memicu GitHub Actions `scrape-events.yml` secara manual dari UI.
 * Memerlukan env var `GITHUB_WORKFLOW_TOKEN` (PAT dengan scope `actions:write`) di Vercel.
 */
export async function POST(req: NextRequest) {
  const authResult = await verifyOwnerRequest(req);
  if (!authResult.ok) {
    return NextResponse.json(
      { error: authResult.error || 'Unauthorized' },
      { status: authResult.status }
    );
  }

  const token = process.env.GITHUB_WORKFLOW_TOKEN?.trim();
  const repo = process.env.GITHUB_REPO?.trim() || DEFAULT_REPO;
  const ref = process.env.GITHUB_WORKFLOW_REF?.trim() || 'main';

  if (!token) {
    return NextResponse.json(
      {
        error:
          'Env GITHUB_WORKFLOW_TOKEN (GitHub PAT dengan izin Actions: Read & Write) belum diatur di server/Vercel.',
      },
      { status: 503 }
    );
  }

  try {
    const ghRes = await fetch(
      `https://api.github.com/repos/${repo}/actions/workflows/${WORKFLOW_FILE}/dispatches`,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          Accept: 'application/vnd.github+json',
          'X-GitHub-Api-Version': '2022-11-28',
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ ref }),
      }
    );

    if (!ghRes.ok) {
      const body = await ghRes.text().catch(() => '');
      return NextResponse.json(
        {
          error: `GitHub Actions menolak dispatch (HTTP ${ghRes.status}): ${body.slice(0, 180)}`,
        },
        { status: 502 }
      );
    }

    return NextResponse.json({
      ok: true,
      message:
        'Auto-scraper berhasil dipicu di GitHub Actions! Hasil akan tersinkronisasi ke Firestore dalam 1–2 menit.',
    });
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : 'Gagal menghubungi GitHub Actions API.',
      },
      { status: 500 }
    );
  }
}
