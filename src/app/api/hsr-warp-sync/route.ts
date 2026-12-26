import { NextRequest, NextResponse } from 'next/server';
import {
  HSR_BANNER_CONFIGS,
  HsrGachaTypeCode,
  ParsedHsrWarpUrl,
  RawHsrGachaRecord,
  buildHsrGachaLogUrl,
  normalizeHsrWarpRecords,
  parseHsrWarpUrl,
} from '@/lib/sync/hsrWarp';

export const maxDuration = 60;

const MAX_PAGES_PER_BANNER = 45;
const PAGE_SIZE = 20;
const PAGE_DELAY_MS = 320;

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

interface HoyoverseGachaResponse {
  retcode: number;
  message?: string;
  data?: {
    list?: RawHsrGachaRecord[];
    region?: string;
  } | null;
}

function mapHoyoverseError(retcode: number, message?: string): string {
  if (retcode === -101) {
    return 'Authkey HSR sudah kedaluwarsa. Buka kembali Warp -> View Details -> Records di dalam game HSR, lalu salin URL terbaru.';
  }
  if (retcode === -100) {
    return 'Format Authkey tidak valid. Pastikan menyalin seluruh URL tanpa terpotong.';
  }
  if (retcode === -110) {
    return 'Permintaan terlalu cepat (rate-limit HoYoverse). Tunggu beberapa detik lalu coba lagi.';
  }
  return `HoYoverse mengembalikan error (code ${retcode}${message ? `: ${message}` : ''}).`;
}

async function fetchBannerRecords(
  parsed: ParsedHsrWarpUrl,
  gachaType: HsrGachaTypeCode
): Promise<{ list: RawHsrGachaRecord[]; region?: string }> {
  const collected: RawHsrGachaRecord[] = [];
  let endId = '0';
  let detectedRegion = parsed.region || undefined;

  for (let page = 0; page < MAX_PAGES_PER_BANNER; page += 1) {
    const reqUrl = buildHsrGachaLogUrl(parsed, gachaType, endId, PAGE_SIZE);

    let json: HoyoverseGachaResponse | null = null;
    for (let attempt = 0; attempt < 2; attempt += 1) {
      const res = await fetch(reqUrl, {
        method: 'GET',
        headers: {
          'User-Agent': 'Mozilla/5.0',
          Accept: 'application/json',
        },
        cache: 'no-store',
      });

      if (!res.ok) {
        throw new Error(`Server HoYoverse merespons HTTP ${res.status}.`);
      }

      json = (await res.json()) as HoyoverseGachaResponse;
      if (json.retcode === -110 && attempt === 0) {
        await sleep(1200);
        continue;
      }
      break;
    }

    if (!json) {
      throw new Error('Respons kosong dari server HoYoverse.');
    }

    if (json.retcode !== 0) {
      throw new Error(mapHoyoverseError(json.retcode, json.message));
    }

    if (!detectedRegion && json.data?.region) {
      detectedRegion = json.data.region;
    }

    const list = Array.isArray(json.data?.list) ? json.data.list : [];
    if (list.length === 0) {
      break;
    }

    collected.push(...list);

    const last = list[list.length - 1];
    if (!last?.id || list.length < PAGE_SIZE) {
      break;
    }
    endId = String(last.id);

    await sleep(PAGE_DELAY_MS);
  }

  return { list: collected, region: detectedRegion };
}

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json().catch(() => null)) as {
      warpUrl?: unknown;
    } | null;

    const rawUrl = typeof body?.warpUrl === 'string' ? body.warpUrl : '';
    const parsed = parseHsrWarpUrl(rawUrl);

    const recordsByBanner: Partial<
      Record<HsrGachaTypeCode, RawHsrGachaRecord[]>
    > = {};
    let resolvedRegion = parsed.region || undefined;

    for (const cfg of HSR_BANNER_CONFIGS) {
      const { list, region } = await fetchBannerRecords(parsed, cfg.gachaType);
      recordsByBanner[cfg.gachaType] = list;
      if (!resolvedRegion && region) {
        resolvedRegion = region;
      }
      await sleep(PAGE_DELAY_MS);
    }

    const normalized = normalizeHsrWarpRecords(recordsByBanner, resolvedRegion);

    return NextResponse.json({
      ok: true,
      ...normalized,
    });
  } catch (err) {
    const message =
      err instanceof Error
        ? err.message
        : 'Gagal menyinkronkan riwayat Warp HSR.';
    return NextResponse.json({ ok: false, error: message }, { status: 400 });
  }
}
