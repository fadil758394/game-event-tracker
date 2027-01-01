import crypto from 'node:crypto';
import { GameId } from '@/types/event';

export type HoYoAutoGameId = Extract<GameId, 'genshin' | 'hsr'>;
export type DailyCheckInGameId = Extract<GameId, 'genshin' | 'hsr' | 'endfield'>;

export interface HoYoAutomationCredentials {
  cookie?: string;
  genshinUid?: string;
  hsrUid?: string;
}

export type CheckInStatus =
  | 'claimed'
  | 'already_claimed'
  | 'captcha'
  | 'auth_error'
  | 'unconfigured'
  | 'error';

export interface HoYoCheckInResult {
  gameId: DailyCheckInGameId;
  gameLabel: string;
  status: CheckInStatus;
  message: string;
  retcode?: number;
}

export type RedeemOutcomeStatus =
  | 'claimed'
  | 'already_claimed'
  | 'expired'
  | 'invalid'
  | 'cooldown'
  | 'auth_error'
  | 'unconfigured'
  | 'unsupported'
  | 'error';

export interface HoYoRedeemItemInput {
  id?: string;
  gameId: GameId;
  code: string;
}

export interface HoYoRedeemItemResult {
  id?: string;
  gameId: GameId;
  code: string;
  status: RedeemOutcomeStatus;
  message: string;
  markAsClaimed: boolean;
  retcode?: number;
}

interface HoYoApiEnvelope<T = unknown> {
  retcode?: number;
  message?: string;
  data?: T;
}

interface HoYoCheckInData {
  code?: string;
  risk_code?: number;
  gt?: string;
  challenge?: string;
  success?: number;
  is_risk?: boolean;
  gt_result?: {
    is_risk?: boolean;
    risk_code?: number;
  };
}

interface GameRecordCardItem {
  game_id?: number;
  game_role_id?: string;
  region?: string;
  nickname?: string;
}

const HOYOLAB_OS_SALT = '6s25p5ox5y14umn1p61aqyyvbvvl3lrt';
const USER_AGENT =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

export const HOYO_CHECKIN_CONFIG: Record<
  HoYoAutoGameId,
  {
    label: string;
    actId: string;
    signUrl: string;
    signGameHeader?: string;
  }
> = {
  genshin: {
    label: 'Genshin Impact',
    actId: 'e202102251931481',
    signUrl: 'https://sg-hk4e-api.hoyolab.com/event/sol/sign?lang=en-us',
  },
  hsr: {
    label: 'Honkai: Star Rail',
    actId: 'e202303301540311',
    signUrl: 'https://sg-public-api.hoyolab.com/event/luna/os/sign?lang=en-us',
    signGameHeader: 'hkrpg',
  },
};

function generateDsHeader(): string {
  const t = Math.floor(Date.now() / 1000);
  const chars = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
  let r = '';
  for (let i = 0; i < 6; i++) {
    r += chars[crypto.randomInt(0, chars.length)];
  }
  const hash = crypto
    .createHash('md5')
    .update(`salt=${HOYOLAB_OS_SALT}&t=${t}&r=${r}`)
    .digest('hex');
  return `${t},${r},${hash}`;
}

function parseCookieValue(cookie: string, key: string): string | null {
  const escaped = key.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const match = cookie.match(new RegExp(`(?:^|;\\s*)${escaped}=([^;]+)`));
  return match ? match[1].trim() : null;
}

export function inferGenshinRegion(uid: string): string {
  const first = uid.trim()[0];
  if (first === '6') return 'os_usa';
  if (first === '7') return 'os_euro';
  if (first === '9') return 'os_cht';
  return 'os_asia';
}

export function inferHsrRegion(uid: string): string {
  const first = uid.trim()[0];
  if (first === '6') return 'prod_official_usa';
  if (first === '7') return 'prod_official_eur';
  if (first === '9') return 'prod_official_cht';
  return 'prod_official_asia';
}

export function buildHoYoRedeemEndpointUrl(
  gameId: HoYoAutoGameId,
  uid: string,
  region: string,
  code: string
): string {
  const cleanCode = encodeURIComponent(code.trim().toUpperCase());
  const cleanUid = encodeURIComponent(uid.trim());
  const cleanRegion = encodeURIComponent(region.trim());

  if (gameId === 'genshin') {
    return `https://sg-hk4e-api.hoyoverse.com/common/apicdkey/api/webExchangeCdkey?uid=${cleanUid}&region=${cleanRegion}&lang=en&cdkey=${cleanCode}&game_biz=hk4e_global&sLangKey=en-us`;
  }

  return `https://sg-hkrpg-api.hoyoverse.com/common/apicdkey/api/webExchangeCdkeyHyl?uid=${cleanUid}&region=${cleanRegion}&lang=en&cdkey=${cleanCode}&game_biz=hkrpg_global&sLangKey=en-us`;
}

export function interpretCheckInResponse(
  gameId: HoYoAutoGameId,
  envelope: HoYoApiEnvelope<HoYoCheckInData>
): HoYoCheckInResult {
  const label = HOYO_CHECKIN_CONFIG[gameId].label;
  const retcode = envelope.retcode;
  const isRisk = Boolean(
    envelope.data?.is_risk ||
      envelope.data?.gt_result?.is_risk ||
      envelope.data?.risk_code === 375 ||
      retcode === 1034
  );

  if (isRisk) {
    return {
      gameId,
      gameLabel: label,
      status: 'captcha',
      message: 'HoYoLAB meminta verifikasi CAPTCHA sementara. Coba lagi nanti atau klaim manual di aplikasi HoYoLAB.',
      retcode,
    };
  }

  if (retcode === 0) {
    return {
      gameId,
      gameLabel: label,
      status: 'claimed',
      message: 'Berhasil klaim Daily Check-In hari ini!',
      retcode,
    };
  }

  if (retcode === -5003) {
    return {
      gameId,
      gameLabel: label,
      status: 'already_claimed',
      message: 'Daily Check-In hari ini sudah pernah diklaim.',
      retcode,
    };
  }

  if (retcode === -100 || retcode === 10001) {
    return {
      gameId,
      gameLabel: label,
      status: 'auth_error',
      message: 'Cookie HoYoLAB kedaluwarsa atau tidak valid. Perbarui HOYOLAB_COOKIE.',
      retcode,
    };
  }

  return {
    gameId,
    gameLabel: label,
    status: 'error',
    message: `Gagal check-in (${retcode ?? 'unknown'}): ${envelope.message || 'Respons tidak dikenal.'}`,
    retcode,
  };
}

export function interpretRedeemResponse(
  item: HoYoRedeemItemInput,
  envelope: HoYoApiEnvelope
): HoYoRedeemItemResult {
  const code = item.code.trim().toUpperCase();
  const retcode = envelope.retcode;

  if (retcode === 0) {
    return {
      id: item.id,
      gameId: item.gameId,
      code,
      status: 'claimed',
      message: 'Berhasil diklaim! Cek kotak masuk (in-game mail).',
      markAsClaimed: true,
      retcode,
    };
  }

  if (retcode === -2017 || retcode === -2018) {
    return {
      id: item.id,
      gameId: item.gameId,
      code,
      status: 'already_claimed',
      message: 'Kode sudah pernah diklaim sebelumnya di akun ini.',
      markAsClaimed: true,
      retcode,
    };
  }

  if (retcode === -2001) {
    return {
      id: item.id,
      gameId: item.gameId,
      code,
      status: 'expired',
      message: 'Kode redeem sudah kedaluwarsa.',
      markAsClaimed: false,
      retcode,
    };
  }

  if (retcode === -2003 || retcode === -2004) {
    return {
      id: item.id,
      gameId: item.gameId,
      code,
      status: 'invalid',
      message: 'Kode redeem tidak valid atau salah ketik.',
      markAsClaimed: false,
      retcode,
    };
  }

  if (retcode === -2016) {
    return {
      id: item.id,
      gameId: item.gameId,
      code,
      status: 'cooldown',
      message: 'Cooldown redeem HoYoverse (tunggu 5 detik lalu coba lagi).',
      markAsClaimed: false,
      retcode,
    };
  }

  if (retcode === -1071 || retcode === -100 || retcode === 10001) {
    return {
      id: item.id,
      gameId: item.gameId,
      code,
      status: 'auth_error',
      message:
        'Sesi login redeem tidak valid/kedaluwarsa. Pastikan cookie menyertakan cookie_token_v2 & account_id_v2 (atau gunakan tombol buka tab klaim).',
      markAsClaimed: false,
      retcode,
    };
  }

  return {
    id: item.id,
    gameId: item.gameId,
    code,
    status: 'error',
    message: `Redeem gagal (${retcode ?? 'unknown'}): ${envelope.message || 'Gagal menghubungi server.'}`,
    markAsClaimed: false,
    retcode,
  };
}

function resolveCookie(credentials?: HoYoAutomationCredentials): string {
  return credentials !== undefined
    ? (credentials.cookie ?? '').trim()
    : (process.env.HOYOLAB_COOKIE ?? '').trim();
}

async function discoverHoYoRoles(
  cookie: string,
  fetchImpl: typeof fetch
): Promise<{ genshin?: GameRecordCardItem; hsr?: GameRecordCardItem }> {
  const ltuid =
    parseCookieValue(cookie, 'ltuid_v2') ||
    parseCookieValue(cookie, 'account_id_v2') ||
    parseCookieValue(cookie, 'ltuid') ||
    parseCookieValue(cookie, 'account_id');

  if (!ltuid) return {};

  try {
    const res = await fetchImpl(
      `https://bbs-api-os.hoyolab.com/game_record/card/wapi/getGameRecordCard?uid=${encodeURIComponent(ltuid)}`,
      {
        headers: {
          Cookie: cookie,
          DS: generateDsHeader(),
          'x-rpc-app_version': '1.5.0',
          'x-rpc-client_type': '5',
          'x-rpc-language': 'en-us',
          Origin: 'https://act.hoyolab.com',
          Referer: 'https://act.hoyolab.com/',
          'User-Agent': USER_AGENT,
          Accept: 'application/json',
        },
        signal: AbortSignal.timeout(10_000),
      }
    );
    if (!res.ok) return {};
    const json = (await res.json()) as HoYoApiEnvelope<{
      list?: GameRecordCardItem[];
    }>;
    if (json.retcode !== 0 || !Array.isArray(json.data?.list)) return {};
    return {
      genshin: json.data.list.find((item) => item.game_id === 2),
      hsr: json.data.list.find((item) => item.game_id === 6),
    };
  } catch {
    return {};
  }
}

export async function claimHoYoDailyCheckIn(
  gameId: HoYoAutoGameId,
  credentials?: HoYoAutomationCredentials,
  fetchImpl: typeof fetch = fetch
): Promise<HoYoCheckInResult> {
  const cfg = HOYO_CHECKIN_CONFIG[gameId];
  const cookie = resolveCookie(credentials);
  if (!cookie) {
    return {
      gameId,
      gameLabel: cfg.label,
      status: 'unconfigured',
      message: 'HOYOLAB_COOKIE belum dikonfigurasi.',
    };
  }

  try {
    const headers: Record<string, string> = {
      Cookie: cookie,
      'Content-Type': 'application/json;charset=UTF-8',
      Accept: 'application/json, text/plain, */*',
      Origin: 'https://act.hoyolab.com',
      Referer: 'https://act.hoyolab.com/',
      'User-Agent': USER_AGENT,
    };
    if (cfg.signGameHeader) {
      headers['x-rpc-signgame'] = cfg.signGameHeader;
    }

    const res = await fetchImpl(cfg.signUrl, {
      method: 'POST',
      headers,
      body: JSON.stringify({ act_id: cfg.actId }),
      signal: AbortSignal.timeout(10_000),
    });

    if (!res.ok) {
      return {
        gameId,
        gameLabel: cfg.label,
        status: 'error',
        message: `HoYoLAB HTTP ${res.status}`,
      };
    }

    const envelope = (await res.json()) as HoYoApiEnvelope<HoYoCheckInData>;
    return interpretCheckInResponse(gameId, envelope);
  } catch (err) {
    return {
      gameId,
      gameLabel: cfg.label,
      status: 'error',
      message:
        err instanceof Error ? err.message : 'Gagal menghubungi server HoYoLAB.',
    };
  }
}

export async function claimAllHoYoDailyCheckIn(
  credentials?: HoYoAutomationCredentials,
  fetchImpl: typeof fetch = fetch
): Promise<HoYoCheckInResult[]> {
  const [genshin, hsr] = await Promise.all([
    claimHoYoDailyCheckIn('genshin', credentials, fetchImpl),
    claimHoYoDailyCheckIn('hsr', credentials, fetchImpl),
  ]);
  return [genshin, hsr];
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export async function redeemHoYoCodesBatch(
  items: HoYoRedeemItemInput[],
  credentials?: HoYoAutomationCredentials,
  options?: {
    fetchImpl?: typeof fetch;
    delayMs?: number;
  }
): Promise<HoYoRedeemItemResult[]> {
  const fetchImpl = options?.fetchImpl ?? fetch;
  const delayMs = options?.delayMs ?? 5_200;
  const cookie = resolveCookie(credentials);

  const safeBatch = items.slice(0, 5);
  if (safeBatch.length === 0) return [];

  if (!cookie) {
    return safeBatch.map((item) => ({
      id: item.id,
      gameId: item.gameId,
      code: item.code.trim().toUpperCase(),
      status: 'unconfigured',
      message: 'HOYOLAB_COOKIE belum dikonfigurasi.',
      markAsClaimed: false,
    }));
  }

  const hasHoYoItems = safeBatch.some(
    (item) => item.gameId === 'genshin' || item.gameId === 'hsr'
  );
  const roles = hasHoYoItems
    ? await discoverHoYoRoles(cookie, fetchImpl)
    : {};

  const genshinOverride = (
    credentials?.genshinUid ?? process.env.HOYOLAB_GENSHIN_UID ?? ''
  ).trim();
  const hsrOverride = (
    credentials?.hsrUid ?? process.env.HOYOLAB_HSR_UID ?? ''
  ).trim();

  const results: HoYoRedeemItemResult[] = [];
  let hoyoRequestCount = 0;

  for (const item of safeBatch) {
    const cleanCode = item.code.trim().toUpperCase();
    if (item.gameId !== 'genshin' && item.gameId !== 'hsr') {
      results.push({
        id: item.id,
        gameId: item.gameId,
        code: cleanCode,
        status: 'unsupported',
        message: 'Auto-Redeem API saat ini hanya mendukung Genshin Impact & Honkai: Star Rail.',
        markAsClaimed: false,
      });
      continue;
    }

    const uid =
      item.gameId === 'genshin'
        ? genshinOverride || roles.genshin?.game_role_id?.trim() || ''
        : hsrOverride || roles.hsr?.game_role_id?.trim() || '';

    const region =
      item.gameId === 'genshin'
        ? (genshinOverride
            ? inferGenshinRegion(genshinOverride)
            : roles.genshin?.region?.trim()) ||
          (uid ? inferGenshinRegion(uid) : 'os_asia')
        : (hsrOverride
            ? inferHsrRegion(hsrOverride)
            : roles.hsr?.region?.trim()) ||
          (uid ? inferHsrRegion(uid) : 'prod_official_asia');

    if (!uid) {
      results.push({
        id: item.id,
        gameId: item.gameId,
        code: cleanCode,
        status: 'error',
        message: `UID ${HOYO_CHECKIN_CONFIG[item.gameId].label} tidak terdeteksi dari cookie. Isi UID manual di Pengaturan Akun / env.`,
        markAsClaimed: false,
      });
      continue;
    }

    // HoYoverse mewajibkan jeda ~5 detik antar kode redeem
    if (hoyoRequestCount > 0 && delayMs > 0) {
      await sleep(delayMs);
    }
    hoyoRequestCount += 1;

    try {
      const url = buildHoYoRedeemEndpointUrl(item.gameId, uid, region, cleanCode);
      const origin =
        item.gameId === 'genshin'
          ? 'https://genshin.hoyoverse.com'
          : 'https://hsr.hoyoverse.com';

      const res = await fetchImpl(url, {
        method: 'GET',
        headers: {
          Cookie: cookie,
          Accept: 'application/json, text/plain, */*',
          Origin: origin,
          Referer: `${origin}/`,
          'User-Agent': USER_AGENT,
        },
        signal: AbortSignal.timeout(10_000),
      });

      if (!res.ok) {
        results.push({
          id: item.id,
          gameId: item.gameId,
          code: cleanCode,
          status: 'error',
          message: `Server redeem HTTP ${res.status}`,
          markAsClaimed: false,
        });
        continue;
      }

      const envelope = (await res.json()) as HoYoApiEnvelope;
      results.push(interpretRedeemResponse(item, envelope));
    } catch (err) {
      results.push({
        id: item.id,
        gameId: item.gameId,
        code: cleanCode,
        status: 'error',
        message:
          err instanceof Error
            ? err.message
            : 'Gagal menghubungi server redeem HoYoverse.',
        markAsClaimed: false,
      });
    }
  }

  return results;
}
