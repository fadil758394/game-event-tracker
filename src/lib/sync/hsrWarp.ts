import {
  PullBannerType,
  PullHistoryFormValues,
  PullResultType,
} from '@/types/event';

const ALLOWED_HSR_HOSTS = new Set([
  'public-operation-hkrpg-sg.hoyoverse.com',
  'api-os-takumi.mihoyo.com',
  'public-operation-hkrpg.mihoyo.com',
  'api-takumi.mihoyo.com',
]);

export type HsrGachaTypeCode = '11' | '12' | '1';

export const HSR_BANNER_CONFIGS: Array<{
  gachaType: HsrGachaTypeCode;
  bannerType: PullBannerType;
  label: string;
}> = [
  { gachaType: '11', bannerType: 'character', label: 'Character Event Warp' },
  { gachaType: '12', bannerType: 'weapon', label: 'Light Cone Event Warp' },
  { gachaType: '1', bannerType: 'standard', label: 'Stellar Warp (Standard)' },
];

const HSR_LOSS_POOL_FIVE_STARS = new Set([
  // Standard 5-star characters
  'himeko',
  'welt',
  'bronya',
  'gepard',
  'clara',
  'yanqing',
  'bailu',
  // Celestial Invitation 50/50 loss pool
  'seele',
  'blade',
  'fu xuan',
]);

const HSR_STANDARD_LIGHT_CONES = new Set([
  'night on the milky way',
  'in the name of the world',
  "but the battle isn't over",
  'moment of victory',
  'something irreplaceable',
  'sleep like the dead',
  'time waits for no one',
]);

/**
 * Perintah PowerShell lokal (tidak mengeksekusi script remote) untuk mengekstrak
 * URL Warp History terbaru dari cache client HSR Windows ke clipboard.
 */
export const HSR_POWERSHELL_SCRIPT =
  "$log = Join-Path $env:USERPROFILE 'AppData\\LocalLow\\Cognosphere\\Star Rail\\Player.log'; " +
  "$path = (Select-String -Path $log -Pattern 'Loading player data from (.+?)data\\.unity3d' | Select-Object -First 1).Matches.Groups[1].Value; " +
  "$cacheDir = Get-ChildItem (Join-Path $path 'webCaches') -Directory | Sort-Object LastWriteTime -Descending | Select-Object -First 1; " +
  "$bytes = [IO.File]::ReadAllText((Join-Path $cacheDir.FullName 'Cache\\Cache_Data\\data_2')); " +
  "$url = [regex]::Matches($bytes, 'https://[^\\x00]+?getGachaLog[^\\x00\"'' ]+') | Select-Object -Last 1 -ExpandProperty Value; " +
  "if ($url) { Set-Clipboard $url; Write-Host 'URL HSR Warp berhasil disalin ke clipboard!' -ForegroundColor Green } else { Write-Host 'URL tidak ditemukan. Buka menu Warp -> View Details -> Records di dalam game dulu.' -ForegroundColor Yellow }";

export interface ParsedHsrWarpUrl {
  origin: string;
  pathname: string;
  authkey: string;
  authkeyVer: string;
  signType: string;
  authAppid: string;
  lang: string;
  gameBiz: string;
  region: string;
}

export function parseHsrWarpUrl(rawInput: string): ParsedHsrWarpUrl {
  const trimmed = rawInput.trim();
  if (!trimmed) {
    throw new Error('URL Warp History HSR wajib diisi.');
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    throw new Error('Format URL tidak valid. Pastikan menyalin URL lengkap dari https://...');
  }

  if (parsed.protocol !== 'https:') {
    throw new Error('URL Warp History harus menggunakan HTTPS.');
  }

  const host = parsed.hostname.toLowerCase();
  if (!ALLOWED_HSR_HOSTS.has(host)) {
    throw new Error(
      `Host "${host}" bukan endpoint resmi Warp History HoYoverse HSR.`
    );
  }

  const pathname = parsed.pathname;
  if (!pathname.includes('getGachaLog') && !pathname.includes('getLdGachaLog')) {
    throw new Error(
      'URL harus mengarah ke endpoint getGachaLog milik Honkai: Star Rail.'
    );
  }

  const authkey = parsed.searchParams.get('authkey')?.trim() ?? '';
  if (!authkey || authkey.length < 16) {
    throw new Error('Parameter authkey tidak ditemukan atau tidak lengkap di URL.');
  }

  return {
    origin: `https://${host}`,
    pathname: '/common/gacha_record/api/getGachaLog',
    authkey,
    authkeyVer: parsed.searchParams.get('authkey_ver') || '1',
    signType: parsed.searchParams.get('sign_type') || '2',
    authAppid: parsed.searchParams.get('auth_appid') || 'webview_gacha',
    lang: parsed.searchParams.get('lang') || 'en',
    gameBiz: parsed.searchParams.get('game_biz') || 'hkrpg_global',
    region: parsed.searchParams.get('region') || '',
  };
}

export function buildHsrGachaLogUrl(
  parsed: ParsedHsrWarpUrl,
  gachaType: HsrGachaTypeCode,
  endId = '0',
  size = 20
): string {
  const url = new URL(`${parsed.origin}${parsed.pathname}`);
  url.searchParams.set('authkey_ver', parsed.authkeyVer);
  url.searchParams.set('sign_type', parsed.signType);
  url.searchParams.set('auth_appid', parsed.authAppid);
  url.searchParams.set('lang', parsed.lang);
  url.searchParams.set('game_biz', parsed.gameBiz);
  if (parsed.region) {
    url.searchParams.set('region', parsed.region);
  }
  url.searchParams.set('authkey', parsed.authkey);
  url.searchParams.set('gacha_type', gachaType);
  url.searchParams.set('size', String(size));
  url.searchParams.set('end_id', endId);
  return url.toString();
}

export interface RawHsrGachaRecord {
  id: string;
  uid?: string;
  gacha_type?: string;
  name: string;
  rank_type: string;
  item_type?: string;
  time: string;
}

export interface HsrWarpNormalizedResult {
  entries: PullHistoryFormValues[];
  totalPullsScanned: number;
  currentPityByBanner: Record<PullBannerType, number>;
  uid: string | null;
}

function compareNumericIdAsc(a: string, b: string): number {
  if (a.length !== b.length) return a.length - b.length;
  return a < b ? -1 : a > b ? 1 : 0;
}

function parseHsrServerTimeToUtcMs(rawTime: string, region?: string): number {
  const trimmed = rawTime.trim();
  if (!trimmed) return Date.now();
  // Default server Asia/TW/HK/MO = UTC+8; America = UTC-5; Europe = UTC+1
  const offset =
    region === 'prod_official_usa'
      ? '-05:00'
      : region === 'prod_official_eur'
        ? '+01:00'
        : '+08:00';
  const iso = `${trimmed.replace(' ', 'T')}${offset}`;
  const ms = Date.parse(iso);
  return Number.isFinite(ms) ? ms : Date.now();
}

export function normalizeHsrWarpRecords(
  recordsByBanner: Partial<Record<HsrGachaTypeCode, RawHsrGachaRecord[]>>,
  region?: string
): HsrWarpNormalizedResult {
  const entries: PullHistoryFormValues[] = [];
  let totalPullsScanned = 0;
  let detectedUid: string | null = null;
  const currentPityByBanner: Record<PullBannerType, number> = {
    character: 0,
    weapon: 0,
    standard: 0,
  };

  for (const cfg of HSR_BANNER_CONFIGS) {
    const rawList = recordsByBanner[cfg.gachaType] ?? [];
    if (rawList.length === 0) continue;

    // Deduplicate by record ID and sort chronologically (oldest -> newest)
    const uniqueMap = new Map<string, RawHsrGachaRecord>();
    for (const row of rawList) {
      if (row && row.id) {
        uniqueMap.set(String(row.id), row);
        if (!detectedUid && row.uid) detectedUid = String(row.uid);
      }
    }

    const chronological = Array.from(uniqueMap.values()).sort((a, b) =>
      compareNumericIdAsc(String(a.id), String(b.id))
    );

    totalPullsScanned += chronological.length;

    let runningPity = 0;
    let nextGuaranteed = false;

    for (const row of chronological) {
      runningPity += 1;
      if (String(row.rank_type) !== '5') {
        continue;
      }

      const itemName = String(row.name ?? '').trim().slice(0, 100);
      if (!itemName) {
        runningPity = 0;
        continue;
      }

      let result: PullResultType;
      if (cfg.bannerType === 'standard') {
        result = 'standard';
      } else if (cfg.bannerType === 'weapon') {
        const isStdLc = HSR_STANDARD_LIGHT_CONES.has(itemName.toLowerCase());
        if (isStdLc) {
          result = 'lost';
          nextGuaranteed = true;
        } else if (nextGuaranteed) {
          result = 'guaranteed';
          nextGuaranteed = false;
        } else {
          result = 'won';
        }
      } else {
        const isLossPool = HSR_LOSS_POOL_FIVE_STARS.has(itemName.toLowerCase());
        if (isLossPool) {
          result = 'lost';
          nextGuaranteed = true;
        } else if (nextGuaranteed) {
          result = 'guaranteed';
          nextGuaranteed = false;
        } else {
          result = 'won';
        }
      }

      entries.push({
        gameId: 'hsr',
        bannerType: cfg.bannerType,
        itemName,
        pity: Math.max(1, Math.min(200, runningPity)),
        result,
        pulledAt: parseHsrServerTimeToUtcMs(row.time, region),
        notes: 'Sync HSR Warp',
      });

      runningPity = 0;
    }

    currentPityByBanner[cfg.bannerType] = runningPity;
  }

  entries.sort((a, b) => b.pulledAt - a.pulledAt);

  return {
    entries,
    totalPullsScanned,
    currentPityByBanner,
    uid: detectedUid,
  };
}
