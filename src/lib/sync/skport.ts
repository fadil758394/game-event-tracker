import crypto from 'node:crypto';
import {
  GameDailyAccountStatus,
  GameProfileCharacter,
  GameProfileData,
  GameProfileStat,
} from '@/types/event';
import { HoYoCheckInResult } from './hoyoAutomation';

const SKPORT_APP_CODE = '6eb76d4e13aa36e6';
const USER_AGENT =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

interface SkportBindingRole {
  roleId?: string;
  serverId?: string;
  nickname?: string;
  serverName?: string;
}

export interface SkportCredentials {
  accountToken?: string;
  gameRole?: string;
}

interface SkportBindingResponse {
  code?: number;
  message?: string;
  data?: {
    list?: Array<{
      appCode?: string;
      bindingList?: Array<{
        defaultRole?: SkportBindingRole;
        roles?: SkportBindingRole[];
      }>;
    }>;
  };
}

export interface SkportEnumValue {
  key?: string;
  value?: string;
}

export interface SkportCharEntry {
  id?: string;
  level?: number | string;
  evolvePhase?: number | string;
  potentialLevel?: number | string;
  charData?: {
    id?: string;
    name?: string;
    avatarSqUrl?: string;
    avatarRtUrl?: string;
    rarity?: SkportEnumValue | number | string;
    profession?: SkportEnumValue | string;
    property?: SkportEnumValue | string;
  };
}

export interface SkportCardDetail {
  base?: {
    roleId?: string;
    name?: string;
    serverName?: string;
    level?: number | string;
    worldLevel?: number | string;
    avatarUrl?: string;
    charNum?: number | string;
    weaponNum?: number | string;
    docNum?: number | string;
    createTime?: number | string;
    mainMission?: {
      description?: string;
    };
  };
  dungeon?: {
    curStamina?: number | string;
    maxStamina?: number | string;
    maxTs?: number | string;
  };
  dailyMission?: {
    dailyActivation?: number | string;
    maxDailyActivation?: number | string;
  };
  achieve?: {
    count?: number | string;
  };
  bpSystem?: {
    curLevel?: number | string;
    maxLevel?: number | string;
  };
  chars?: SkportCharEntry[];
}

interface SkportCardDetailResponse {
  code?: number;
  message?: string;
  data?: {
    detail?: SkportCardDetail;
  };
}

function normalizeAccountToken(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed.includes('%')) return trimmed;
  try {
    return decodeURIComponent(trimmed);
  } catch {
    return trimmed;
  }
}

function createV2SignedHeaders(
  path: string,
  bodyOrQuery: string,
  cred: string,
  salt: string,
  extraHeaders?: Record<string, string>
): Record<string, string> {
  const timestamp = String(Math.floor(Date.now() / 1000));
  const headerObj = {
    platform: '3',
    timestamp,
    dId: '',
    vName: '1.0.0',
  };
  const payload = `${path}${bodyOrQuery}${timestamp}${JSON.stringify(headerObj)}`;
  const hmacHex = crypto.createHmac('sha256', salt).update(payload).digest('hex');
  const sign = crypto.createHash('md5').update(hmacHex).digest('hex');

  return {
    'Content-Type': 'application/json',
    'User-Agent': USER_AGENT,
    Origin: 'https://game.skport.com',
    Referer: 'https://game.skport.com/',
    'sk-language': 'en',
    cred,
    platform: '3',
    timestamp,
    vName: '1.0.0',
    sign,
    ...extraHeaders,
  };
}

async function authenticateSkport(
  accountToken: string,
  fetchImpl: typeof fetch = fetch
): Promise<{ cred: string; salt: string }> {
  // 1. OAuth grant -> code
  const grantRes = await fetchImpl('https://as.gryphline.com/user/oauth2/v2/grant', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'User-Agent': USER_AGENT,
      Origin: 'https://game.skport.com',
      Referer: 'https://game.skport.com/',
      'x-language': 'en-us',
    },
    body: JSON.stringify({
      token: accountToken,
      appCode: SKPORT_APP_CODE,
      type: 0,
    }),
    signal: AbortSignal.timeout(10000),
  });

  if (!grantRes.ok) {
    throw new Error(`Gryphline OAuth HTTP ${grantRes.status}`);
  }
  const grantJson = (await grantRes.json()) as {
    status?: number;
    msg?: string;
    data?: { code?: string };
  };
  const code = grantJson.data?.code;
  if (!code) {
    throw new Error(
      `SKPORT ACCOUNT_TOKEN tidak valid atau kedaluwarsa (${grantJson.msg || 'grant gagal'}).`
    );
  }

  // 2. Generate cred
  const credRes = await fetchImpl(
    'https://zonai.skport.com/web/v1/user/auth/generate_cred_by_code',
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'User-Agent': USER_AGENT,
        Origin: 'https://game.skport.com',
        Referer: 'https://game.skport.com/',
        'sk-language': 'en',
      },
      body: JSON.stringify({ kind: 1, code }),
      signal: AbortSignal.timeout(10000),
    }
  );

  if (!credRes.ok) {
    throw new Error(`SKPORT generate_cred HTTP ${credRes.status}`);
  }
  const credJson = (await credRes.json()) as {
    code?: number;
    message?: string;
    data?: { cred?: string; token?: string };
  };
  const cred = credJson.data?.cred;
  if (!cred) {
    throw new Error(
      `Gagal membuat sesi SKPORT (${credJson.message || 'cred kosong'}).`
    );
  }

  // 3. Refresh -> salt
  const refreshRes = await fetchImpl('https://zonai.skport.com/web/v1/auth/refresh', {
    headers: {
      'User-Agent': USER_AGENT,
      Origin: 'https://game.skport.com',
      Referer: 'https://game.skport.com/',
      'sk-language': 'en',
      cred,
    },
    signal: AbortSignal.timeout(10000),
  });

  let salt = credJson.data?.token || '';
  if (refreshRes.ok) {
    const refreshJson = (await refreshRes.json()) as {
      data?: { token?: string };
    };
    if (refreshJson.data?.token) {
      salt = refreshJson.data.token;
    }
  }

  if (!salt) {
    throw new Error('Gagal mendapatkan signing salt dari SKPORT.');
  }

  return { cred, salt };
}

async function resolveEndfieldRole(
  cred: string,
  salt: string,
  overrideGameRole?: string,
  fetchImpl: typeof fetch = fetch
): Promise<{
  roleId: string;
  serverId: string;
  nickname?: string;
  serverName?: string;
}> {
  const overrideRole = overrideGameRole?.trim();
  if (overrideRole) {
    const parts = overrideRole.split('_');
    if (parts.length === 3 && parts[1] && parts[2]) {
      return { roleId: parts[1], serverId: parts[2] };
    }
  }

  const path = '/api/v1/game/player/binding';
  const res = await fetchImpl(`https://zonai.skport.com${path}`, {
    headers: createV2SignedHeaders(path, '', cred, salt),
    signal: AbortSignal.timeout(10000),
  });

  if (!res.ok) {
    throw new Error(`SKPORT binding HTTP ${res.status}`);
  }

  const json = (await res.json()) as SkportBindingResponse;
  if (json.code !== 0 || !Array.isArray(json.data?.list)) {
    throw new Error(
      `Gagal membaca karakter Endfield dari SKPORT (${json.message || json.code}).`
    );
  }

  const endfieldApp = json.data.list.find((item) => item.appCode === 'endfield');
  const firstBinding = endfieldApp?.bindingList?.[0];
  const role = firstBinding?.defaultRole || firstBinding?.roles?.[0];

  if (!role?.roleId || !role?.serverId) {
    throw new Error(
      'Karakter Arknights: Endfield tidak ditemukan pada akun SKPORT ini.'
    );
  }

  return {
    roleId: String(role.roleId),
    serverId: String(role.serverId),
    nickname: role.nickname,
    serverName: role.serverName,
  };
}

/**
 * Mengambil status Sanity & Daily Missions Arknights: Endfield dari SKPORT API.
 * Jika `credentials` diberikan (mode BYOK non-owner), hanya kredensial tersebut yang dipakai
 * dan TIDAK pernah fallback ke env server.
 */
export async function fetchEndfieldStatus(
  nowMs: number,
  credentials?: SkportCredentials
): Promise<GameDailyAccountStatus> {
  const rawToken =
    credentials !== undefined
      ? credentials.accountToken?.trim()
      : process.env.SKPORT_ACCOUNT_TOKEN?.trim();
  const overrideGameRole =
    credentials !== undefined
      ? credentials.gameRole?.trim()
      : process.env.SKPORT_GAME_ROLE?.trim();

  if (!rawToken) {
    return {
      gameId: 'endfield',
      status: 'unconfigured',
      fetchedAt: nowMs,
    };
  }

  try {
    const accountToken = normalizeAccountToken(rawToken);
    const { cred, salt } = await authenticateSkport(accountToken);
    const role = await resolveEndfieldRole(cred, salt, overrideGameRole);

    const path = '/api/v1/game/endfield/card/detail';
    const query = `roleId=${encodeURIComponent(role.roleId)}&serverId=${encodeURIComponent(role.serverId)}`;
    const res = await fetch(`https://zonai.skport.com${path}?${query}`, {
      headers: createV2SignedHeaders(path, query, cred, salt, {
        'sk-game-role': `3_${role.roleId}_${role.serverId}`,
      }),
      signal: AbortSignal.timeout(10000),
    });

    if (!res.ok) {
      throw new Error(`SKPORT card/detail HTTP ${res.status}`);
    }

    const json = (await res.json()) as SkportCardDetailResponse;
    const detail = json.data?.detail;
    if (json.code !== 0 || !detail) {
      throw new Error(
        `SKPORT error (${json.code ?? 'unknown'}): ${json.message || 'Gagal membaca data Endfield.'}`
      );
    }

    const curStamina = Number(detail.dungeon?.curStamina ?? 0);
    const maxStamina = Number(detail.dungeon?.maxStamina ?? 240);
    const maxTsSec = Number(detail.dungeon?.maxTs ?? 0);
    const fullAtMs =
      curStamina >= maxStamina || !Number.isFinite(maxTsSec) || maxTsSec <= 0
        ? null
        : maxTsSec * 1000;

    const dailyCur = Number(detail.dailyMission?.dailyActivation ?? 0);
    const dailyMax = Number(detail.dailyMission?.maxDailyActivation ?? 100);

    return {
      gameId: 'endfield',
      status: 'ok',
      uid: detail.base?.roleId || role.roleId,
      playerName: detail.base?.name || role.nickname,
      serverName: detail.base?.serverName || role.serverName,
      stamina: {
        label: 'Sanity',
        current: curStamina,
        max: maxStamina,
        fullAtMs,
        regenIntervalSec: 360,
      },
      dailyProgress: {
        label: 'Daily Missions',
        current: dailyCur,
        max: dailyMax,
        completed: dailyMax > 0 && dailyCur >= dailyMax,
      },
      fetchedAt: nowMs,
    };
  } catch (err) {
    return {
      gameId: 'endfield',
      status: 'error',
      errorMessage:
        err instanceof Error
          ? err.message
          : 'Gagal mengambil data Endfield dari SKPORT.',
      fetchedAt: nowMs,
    };
  }
}

function parseSkportRarity(raw: SkportEnumValue | number | string | undefined): number {
  if (typeof raw === 'number' && Number.isFinite(raw)) return raw;
  const text =
    typeof raw === 'string'
      ? raw
      : typeof raw === 'object' && raw
        ? raw.value || raw.key || ''
        : '';
  const match = text.match(/(\d+)/);
  if (match) {
    const parsed = Number(match[1]);
    if (Number.isFinite(parsed) && parsed > 0) return parsed;
  }
  return 4;
}

function parseSkportEnumText(raw: SkportEnumValue | string | undefined): string | undefined {
  if (typeof raw === 'string') return raw.trim() || undefined;
  if (typeof raw === 'object' && raw) {
    return (raw.value || raw.key || '').trim() || undefined;
  }
  return undefined;
}

export function normalizeEndfieldProfile(params: {
  detail: SkportCardDetail;
  role?: {
    roleId: string;
    serverId: string;
    nickname?: string;
    serverName?: string;
  };
  nowMs: number;
}): GameProfileData {
  const { detail, role, nowMs } = params;
  const base = detail.base;

  const parsedLevel = Number(base?.level);
  const parsedWorldLevel = Number(base?.worldLevel);
  const charsRaw = Array.isArray(detail.chars) ? detail.chars : [];

  const charCount = Number(base?.charNum ?? charsRaw.length);
  const weaponCount = Number(base?.weaponNum);
  const achieveCount = Number(detail.achieve?.count);
  const docCount = Number(base?.docNum);
  const bpCur = Number(detail.bpSystem?.curLevel);
  const bpMax = Number(detail.bpSystem?.maxLevel);

  const stats: GameProfileStat[] = [];
  if (Number.isFinite(charCount) && charCount >= 0) {
    stats.push({ label: 'Operator', value: String(charCount) });
  }
  if (Number.isFinite(weaponCount) && weaponCount >= 0) {
    stats.push({ label: 'Weapon', value: String(weaponCount) });
  }
  if (Number.isFinite(achieveCount) && achieveCount >= 0) {
    stats.push({ label: 'Glory Road', value: achieveCount.toLocaleString('id-ID') });
  }
  if (Number.isFinite(bpCur) && bpCur > 0) {
    stats.push({
      label: 'Battle Pass',
      value: Number.isFinite(bpMax) && bpMax > 0 ? `Lv.${bpCur}/${bpMax}` : `Lv.${bpCur}`,
    });
  } else if (Number.isFinite(docCount) && docCount >= 0) {
    stats.push({ label: 'Dokumen', value: docCount.toLocaleString('id-ID') });
  }

  const characters: GameProfileCharacter[] = charsRaw
    .filter((entry) => Boolean(entry?.charData?.name))
    .map((entry) => {
      const cd = entry.charData!;
      const level = Number(entry.level ?? 1);
      const potential = Number(entry.potentialLevel ?? 0);
      return {
        id: String(cd.id || entry.id || cd.name),
        name: String(cd.name),
        level: Number.isFinite(level) ? level : 1,
        rarity: parseSkportRarity(cd.rarity),
        element: parseSkportEnumText(cd.profession) || parseSkportEnumText(cd.property),
        rank: Number.isFinite(potential) ? potential : 0,
        rankPrefix: 'P' as const,
        iconUrl: cd.avatarSqUrl || cd.avatarRtUrl || undefined,
      };
    })
    .sort((a, b) => {
      if (b.rarity !== a.rarity) return b.rarity - a.rarity;
      if (b.level !== a.level) return b.level - a.level;
      const rankDiff = (b.rank ?? 0) - (a.rank ?? 0);
      if (rankDiff !== 0) return rankDiff;
      return a.name.localeCompare(b.name);
    })
    .slice(0, 24);

  return {
    gameId: 'endfield',
    status: 'ok',
    uid: base?.roleId || role?.roleId,
    nickname: base?.name || role?.nickname,
    serverName: base?.serverName || role?.serverName,
    level: Number.isFinite(parsedLevel) && parsedLevel > 0 ? parsedLevel : undefined,
    levelLabel: 'Auth Lv.',
    worldLevel:
      Number.isFinite(parsedWorldLevel) && parsedWorldLevel > 0
        ? parsedWorldLevel
        : undefined,
    avatarUrl: base?.avatarUrl || undefined,
    stats: stats.slice(0, 4),
    characters,
    totalCharacters:
      Number.isFinite(charCount) && charCount > 0 ? charCount : characters.length || undefined,
    fetchedAt: nowMs,
  };
}

/**
 * Mengambil profil in-game & daftar operator Arknights: Endfield dari SKPORT API.
 * Jika `credentials` diberikan (mode BYOK non-owner), hanya kredensial tersebut yang dipakai
 * dan TIDAK pernah fallback ke env server.
 */
export async function fetchEndfieldProfile(
  nowMs: number,
  credentials?: SkportCredentials
): Promise<GameProfileData> {
  const rawToken =
    credentials !== undefined
      ? credentials.accountToken?.trim()
      : process.env.SKPORT_ACCOUNT_TOKEN?.trim();
  const overrideGameRole =
    credentials !== undefined
      ? credentials.gameRole?.trim()
      : process.env.SKPORT_GAME_ROLE?.trim();

  if (!rawToken) {
    return {
      gameId: 'endfield',
      status: 'unconfigured',
      stats: [],
      characters: [],
      fetchedAt: nowMs,
    };
  }

  try {
    const accountToken = normalizeAccountToken(rawToken);
    const { cred, salt } = await authenticateSkport(accountToken);
    const role = await resolveEndfieldRole(cred, salt, overrideGameRole);

    const path = '/api/v1/game/endfield/card/detail';
    const query = `roleId=${encodeURIComponent(role.roleId)}&serverId=${encodeURIComponent(role.serverId)}`;
    const res = await fetch(`https://zonai.skport.com${path}?${query}`, {
      headers: createV2SignedHeaders(path, query, cred, salt, {
        'sk-game-role': `3_${role.roleId}_${role.serverId}`,
      }),
      signal: AbortSignal.timeout(10000),
    });

    if (!res.ok) {
      throw new Error(`SKPORT card/detail HTTP ${res.status}`);
    }

    const json = (await res.json()) as SkportCardDetailResponse;
    const detail = json.data?.detail;
    if (json.code !== 0 || !detail) {
      throw new Error(
        `SKPORT error (${json.code ?? 'unknown'}): ${json.message || 'Gagal membaca profil Endfield.'}`
      );
    }

    return normalizeEndfieldProfile({ detail, role, nowMs });
  } catch (err) {
    return {
      gameId: 'endfield',
      status: 'error',
      errorMessage:
        err instanceof Error
          ? err.message
          : 'Gagal mengambil profil Endfield dari SKPORT.',
      stats: [],
      characters: [],
      fetchedAt: nowMs,
    };
  }
}

export interface SkportAttendanceEnvelope {
  code?: number;
  message?: string;
  data?: {
    hasToday?: boolean;
    awardIds?: Array<{ id?: string; type?: number }>;
    resourceInfoMap?: Record<string, { name?: string; count?: number }>;
  };
}

export function interpretEndfieldAttendanceResponse(
  envelope: SkportAttendanceEnvelope
): HoYoCheckInResult {
  const label = 'Arknights: Endfield';
  const code = envelope.code;
  const msg = (envelope.message || '').trim();
  const lowerMsg = msg.toLowerCase();

  if (code === 0) {
    const awards = Array.isArray(envelope.data?.awardIds)
      ? envelope.data.awardIds
          .map((entry) => {
            const info = entry.id ? envelope.data?.resourceInfoMap?.[entry.id] : undefined;
            if (!info?.name) return null;
            return info.count ? `${info.name} x${info.count}` : info.name;
          })
          .filter((v): v is string => Boolean(v))
      : [];

    return {
      gameId: 'endfield',
      gameLabel: label,
      status: 'claimed',
      message:
        awards.length > 0
          ? `Berhasil klaim Daily Check-In hari ini! (${awards.join(', ')})`
          : 'Berhasil klaim Daily Check-In hari ini!',
      retcode: code,
    };
  }

  if (
    code === 10001 ||
    lowerMsg.includes('already') ||
    lowerMsg.includes('checked') ||
    lowerMsg.includes('signed') ||
    lowerMsg.includes('repeat') ||
    lowerMsg.includes('duplicate')
  ) {
    return {
      gameId: 'endfield',
      gameLabel: label,
      status: 'already_claimed',
      message: 'Daily Check-In hari ini sudah pernah diklaim.',
      retcode: code,
    };
  }

  if (
    code === 10000 ||
    code === 10002 ||
    lowerMsg.includes('cred') ||
    lowerMsg.includes('token') ||
    lowerMsg.includes('login') ||
    lowerMsg.includes('auth') ||
    lowerMsg.includes('expired')
  ) {
    return {
      gameId: 'endfield',
      gameLabel: label,
      status: 'auth_error',
      message: 'Token SKPORT kedaluwarsa atau tidak valid. Perbarui SKPORT_ACCOUNT_TOKEN.',
      retcode: code,
    };
  }

  return {
    gameId: 'endfield',
    gameLabel: label,
    status: 'error',
    message: `Gagal check-in SKPORT (${code ?? 'unknown'}): ${msg || 'Respons tidak dikenal.'}`,
    retcode: code,
  };
}

/**
 * Menjalankan Daily Check-In (attendance) Arknights: Endfield via SKPORT API.
 * Jika `credentials` diberikan (mode BYOK non-owner), hanya kredensial tersebut yang dipakai
 * dan TIDAK pernah fallback ke env server.
 */
export async function claimEndfieldDailyCheckIn(
  credentials?: SkportCredentials,
  fetchImpl: typeof fetch = fetch
): Promise<HoYoCheckInResult> {
  const label = 'Arknights: Endfield';
  const rawToken =
    credentials !== undefined
      ? credentials.accountToken?.trim()
      : process.env.SKPORT_ACCOUNT_TOKEN?.trim();
  const overrideGameRole =
    credentials !== undefined
      ? credentials.gameRole?.trim()
      : process.env.SKPORT_GAME_ROLE?.trim();

  if (!rawToken) {
    return {
      gameId: 'endfield',
      gameLabel: label,
      status: 'unconfigured',
      message: 'SKPORT_ACCOUNT_TOKEN belum dikonfigurasi.',
    };
  }

  try {
    const accountToken = normalizeAccountToken(rawToken);
    const { cred, salt } = await authenticateSkport(accountToken, fetchImpl);
    const role = await resolveEndfieldRole(cred, salt, overrideGameRole, fetchImpl);
    const gameRoleHeader = `3_${role.roleId}_${role.serverId}`;
    const attendancePath = '/web/v1/game/endfield/attendance';
    const attendanceUrl = `https://zonai.skport.com${attendancePath}`;

    // 1. Cek status hari ini terlebih dahulu agar idempotent
    const statusRes = await fetchImpl(attendanceUrl, {
      method: 'GET',
      headers: createV2SignedHeaders(attendancePath, '', cred, salt, {
        'sk-game-role': gameRoleHeader,
      }),
      signal: AbortSignal.timeout(10000),
    });

    if (statusRes.ok) {
      const statusJson = (await statusRes.json()) as SkportAttendanceEnvelope;
      if (statusJson.code === 0 && statusJson.data?.hasToday === true) {
        return {
          gameId: 'endfield',
          gameLabel: label,
          status: 'already_claimed',
          message: 'Daily Check-In hari ini sudah pernah diklaim.',
          retcode: 0,
        };
      }
    }

    // 2. Klaim attendance hari ini
    const postBody = '{}';
    const claimRes = await fetchImpl(attendanceUrl, {
      method: 'POST',
      headers: createV2SignedHeaders(attendancePath, postBody, cred, salt, {
        'sk-game-role': gameRoleHeader,
      }),
      body: postBody,
      signal: AbortSignal.timeout(10000),
    });

    if (!claimRes.ok) {
      const isAuthHttp = claimRes.status === 401 || claimRes.status === 403;
      return {
        gameId: 'endfield',
        gameLabel: label,
        status: isAuthHttp ? 'auth_error' : 'error',
        message: isAuthHttp
          ? `Token SKPORT tidak valid atau kedaluwarsa (HTTP ${claimRes.status}).`
          : `SKPORT attendance HTTP ${claimRes.status}`,
      };
    }

    const claimJson = (await claimRes.json()) as SkportAttendanceEnvelope;
    return interpretEndfieldAttendanceResponse(claimJson);
  } catch (err) {
    const message =
      err instanceof Error ? err.message : 'Gagal menghubungi server SKPORT.';
    const lower = message.toLowerCase();
    const isAuthErr =
      lower.includes('account_token') ||
      lower.includes('grant gagal') ||
      lower.includes('cred kosong') ||
      lower.includes('http 401') ||
      lower.includes('http 403');
    return {
      gameId: 'endfield',
      gameLabel: label,
      status: isAuthErr ? 'auth_error' : 'error',
      message,
    };
  }
}

