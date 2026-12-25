import crypto from 'node:crypto';
import { GameDailyAccountStatus } from '@/types/event';

const SKPORT_APP_CODE = '6eb76d4e13aa36e6';
const USER_AGENT =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

interface SkportBindingRole {
  roleId?: string;
  serverId?: string;
  nickname?: string;
  serverName?: string;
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

interface SkportCardDetailResponse {
  code?: number;
  message?: string;
  data?: {
    detail?: {
      base?: {
        roleId?: string;
        name?: string;
        serverName?: string;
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
    };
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
  accountToken: string
): Promise<{ cred: string; salt: string }> {
  // 1. OAuth grant -> code
  const grantRes = await fetch('https://as.gryphline.com/user/oauth2/v2/grant', {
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
  const credRes = await fetch(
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
  const refreshRes = await fetch('https://zonai.skport.com/web/v1/auth/refresh', {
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
  salt: string
): Promise<{
  roleId: string;
  serverId: string;
  nickname?: string;
  serverName?: string;
}> {
  const overrideRole = process.env.SKPORT_GAME_ROLE?.trim();
  if (overrideRole) {
    const parts = overrideRole.split('_');
    if (parts.length === 3 && parts[1] && parts[2]) {
      return { roleId: parts[1], serverId: parts[2] };
    }
  }

  const path = '/api/v1/game/player/binding';
  const res = await fetch(`https://zonai.skport.com${path}`, {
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
 */
export async function fetchEndfieldStatus(
  nowMs: number
): Promise<GameDailyAccountStatus> {
  const rawToken = process.env.SKPORT_ACCOUNT_TOKEN?.trim();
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
    const role = await resolveEndfieldRole(cred, salt);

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
