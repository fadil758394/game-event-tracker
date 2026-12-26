import crypto from 'node:crypto';
import {
  EndgameSyncItem,
  GameDailyAccountStatus,
  GameProfileCharacter,
  GameProfileData,
  GameProfileStat,
} from '@/types/event';

const HOYOLAB_OS_SALT = '6s25p5ox5y14umn1p61aqyyvbvvl3lrt';
const USER_AGENT =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

interface HoYoApiEnvelope<T> {
  retcode?: number;
  message?: string;
  data?: T;
}

export interface HoYoLabCredentials {
  cookie?: string;
  genshinUid?: string;
  hsrUid?: string;
}

export interface GameRecordCardItem {
  game_id?: number;
  game_role_id?: string;
  nickname?: string;
  region?: string;
  region_name?: string;
  level?: number;
  background_image?: string;
  logo?: string;
  data?: Array<{
    name?: string;
    value?: string | number;
  }>;
}

export interface GenshinIndexData {
  role?: {
    nickname?: string;
    region?: string;
    level?: number;
    game_head_icon?: string;
  };
  stats?: {
    active_day_number?: number;
    achievement_number?: number;
    avatar_number?: number;
    spiral_abyss?: string;
    theater_act_idx?: number;
    theater_star?: number;
  };
  avatars?: Array<{
    id?: number;
    name?: string;
    element?: string;
    level?: number;
    rarity?: number;
    actived_constellation_num?: number;
    icon?: string;
    image?: string;
  }>;
}

export interface HsrIndexData {
  cur_head_icon_url?: string;
  phone_background_image_url?: string;
  role?: {
    nickname?: string;
    level?: number;
    region?: string;
  };
  stats?: {
    active_days?: number;
    avatar_num?: number;
    achievement_num?: number;
    chest_num?: number;
    abyss_process?: string;
  };
  avatar_list?: Array<{
    id?: number;
    name?: string;
    element?: string;
    level?: number;
    rarity?: number;
    rank?: number;
    icon?: string;
  }>;
}

interface GenshinDailyNoteData {
  current_resin?: number;
  max_resin?: number;
  resin_recovery_time?: string | number;
  finished_task_num?: number;
  total_task_num?: number;
  is_extra_task_reward_received?: boolean;
  remain_resin_discount_num?: number;
  resin_discount_num_limit?: number;
  transformer?: {
    obtained?: boolean;
    recovery_time?: {
      reached?: boolean;
    };
  };
}

interface HsrDailyNoteData {
  current_stamina?: number;
  max_stamina?: number;
  stamina_recover_time?: number;
  current_reserve_stamina?: number;
  current_train_score?: number;
  max_train_score?: number;
  current_rogue_score?: number;
  max_rogue_score?: number;
  weekly_cocoon_cnt?: number;
  weekly_cocoon_limit?: number;
}

function generateDsHeader(): string {
  const t = Math.floor(Date.now() / 1000);
  const chars = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
  let r = '';
  for (let i = 0; i < 6; i++) {
    r += chars[Math.floor(Math.random() * chars.length)];
  }
  const hash = crypto
    .createHash('md5')
    .update(`salt=${HOYOLAB_OS_SALT}&t=${t}&r=${r}`)
    .digest('hex');
  return `${t},${r},${hash}`;
}

function parseCookieValue(cookieStr: string, key: string): string | null {
  const regex = new RegExp(`(?:^|;\\s*)${key}=([^;]+)`);
  const match = cookieStr.match(regex);
  return match?.[1]?.trim() || null;
}

function inferGenshinRegion(uid: string): string {
  const first = uid.trim()[0];
  if (first === '6') return 'os_usa';
  if (first === '7') return 'os_euro';
  if (first === '9') return 'os_cht';
  return 'os_asia';
}

function inferHsrRegion(uid: string): string {
  const first = uid.trim()[0];
  if (first === '6') return 'prod_official_usa';
  if (first === '7') return 'prod_official_eur';
  if (first === '9') return 'prod_official_cht';
  return 'prod_official_asia';
}

function formatHoYoError(retcode: number | undefined, message?: string): string {
  switch (retcode) {
    case 1034:
      return 'HoYoLAB meminta verifikasi CAPTCHA sementara. Coba sync lagi beberapa menit lagi.';
    case 10102:
      return 'Real-Time Notes belum diaktifkan di aplikasi HoYoLAB (Battle Chronicle -> Real-Time Notes).';
    case -100:
    case 10001:
      return 'Cookie HoYoLAB kedaluwarsa atau tidak valid. Perbarui HOYOLAB_COOKIE.';
    default:
      return `HoYoLAB error (${retcode ?? 'unknown'}): ${message || 'Gagal mengambil data akun.'}`;
  }
}

async function hoyoGet<T>(url: string, cookie: string): Promise<HoYoApiEnvelope<T>> {
  const res = await fetch(url, {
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
    signal: AbortSignal.timeout(10000),
  });

  if (!res.ok) {
    throw new Error(`HoYoLAB HTTP ${res.status}`);
  }

  return (await res.json()) as HoYoApiEnvelope<T>;
}

async function discoverGameRoles(
  cookie: string
): Promise<{ genshin?: GameRecordCardItem; hsr?: GameRecordCardItem }> {
  const ltuid =
    parseCookieValue(cookie, 'ltuid_v2') ||
    parseCookieValue(cookie, 'account_id_v2') ||
    parseCookieValue(cookie, 'ltuid') ||
    parseCookieValue(cookie, 'account_id');

  if (!ltuid) return {};

  try {
    const res = await hoyoGet<{ list?: GameRecordCardItem[] }>(
      `https://bbs-api-os.hoyolab.com/game_record/card/wapi/getGameRecordCard?uid=${encodeURIComponent(ltuid)}`,
      cookie
    );
    if (res.retcode !== 0 || !Array.isArray(res.data?.list)) {
      return {};
    }
    const genshin = res.data.list.find((item) => item.game_id === 2);
    const hsr = res.data.list.find((item) => item.game_id === 6);
    return { genshin, hsr };
  } catch {
    return {};
  }
}

async function fetchGenshinStatus(
  cookie: string,
  role: GameRecordCardItem | undefined,
  nowMs: number,
  overrideUidInput?: string
): Promise<GameDailyAccountStatus> {
  const overrideUid = overrideUidInput?.trim();
  const uid = overrideUid || role?.game_role_id?.trim();
  const region =
    (overrideUid ? inferGenshinRegion(overrideUid) : role?.region?.trim()) ||
    (uid ? inferGenshinRegion(uid) : 'os_asia');

  if (!uid) {
    return {
      gameId: 'genshin',
      status: 'error',
      errorMessage:
        'UID Genshin tidak terdeteksi dari cookie. Isi HOYOLAB_GENSHIN_UID secara manual atau cek cookie HoYoLAB.',
      fetchedAt: nowMs,
    };
  }

  const url = `https://bbs-api-os.hoyolab.com/game_record/genshin/api/dailyNote?server=${encodeURIComponent(region)}&role_id=${encodeURIComponent(uid)}`;
  const envelope = await hoyoGet<GenshinDailyNoteData>(url, cookie);

  if (envelope.retcode !== 0 || !envelope.data) {
    return {
      gameId: 'genshin',
      status: 'error',
      uid,
      playerName: role?.nickname,
      serverName: role?.region_name,
      errorMessage: formatHoYoError(envelope.retcode, envelope.message),
      fetchedAt: nowMs,
    };
  }

  const d = envelope.data;
  const currentResin = Number(d.current_resin ?? 0);
  const maxResin = Number(d.max_resin ?? 200);
  const recoverSec = Number(d.resin_recovery_time ?? 0);
  const fullAtMs =
    currentResin >= maxResin || recoverSec <= 0
      ? null
      : nowMs + recoverSec * 1000;

  const finishedTasks = Number(d.finished_task_num ?? 0);
  const totalTasks = Number(d.total_task_num ?? 4);
  const extraClaimed = Boolean(d.is_extra_task_reward_received);

  const bossLimit = Number(d.resin_discount_num_limit ?? 3);
  const bossRemain = Number(d.remain_resin_discount_num ?? bossLimit);
  const bossDone = Math.max(0, bossLimit - bossRemain);

  const weeklyDetails = [
    { label: 'Weekly Boss', current: bossDone, max: bossLimit },
  ];
  if (d.transformer?.obtained) {
    weeklyDetails.push({
      label: 'Parametric Transformer',
      current: d.transformer.recovery_time?.reached ? 0 : 1,
      max: 1,
    });
  }

  return {
    gameId: 'genshin',
    status: 'ok',
    uid,
    playerName: role?.nickname,
    serverName: role?.region_name,
    stamina: {
      label: 'Original Resin',
      current: currentResin,
      max: maxResin,
      fullAtMs,
      regenIntervalSec: 480,
    },
    dailyProgress: {
      label: extraClaimed ? 'Komisi & Bonus' : 'Komisi Harian',
      current: finishedTasks,
      max: totalTasks,
      completed: finishedTasks >= totalTasks && extraClaimed,
      extraRewardClaimed: extraClaimed,
    },
    weeklyProgress: {
      completed: bossDone >= bossLimit,
      summary: `Weekly Boss ${bossDone}/${bossLimit}`,
      details: weeklyDetails,
    },
    fetchedAt: nowMs,
  };
}

async function fetchHsrStatus(
  cookie: string,
  role: GameRecordCardItem | undefined,
  nowMs: number,
  overrideUidInput?: string
): Promise<GameDailyAccountStatus> {
  const overrideUid = overrideUidInput?.trim();
  const uid = overrideUid || role?.game_role_id?.trim();
  const region =
    (overrideUid ? inferHsrRegion(overrideUid) : role?.region?.trim()) ||
    (uid ? inferHsrRegion(uid) : 'prod_official_asia');

  if (!uid) {
    return {
      gameId: 'hsr',
      status: 'error',
      errorMessage:
        'UID Honkai: Star Rail tidak terdeteksi dari cookie. Isi HOYOLAB_HSR_UID secara manual atau cek cookie HoYoLAB.',
      fetchedAt: nowMs,
    };
  }

  const url = `https://bbs-api-os.hoyolab.com/game_record/hkrpg/api/note?server=${encodeURIComponent(region)}&role_id=${encodeURIComponent(uid)}`;
  const envelope = await hoyoGet<HsrDailyNoteData>(url, cookie);

  if (envelope.retcode !== 0 || !envelope.data) {
    return {
      gameId: 'hsr',
      status: 'error',
      uid,
      playerName: role?.nickname,
      serverName: role?.region_name,
      errorMessage: formatHoYoError(envelope.retcode, envelope.message),
      fetchedAt: nowMs,
    };
  }

  const d = envelope.data;
  const currentPower = Number(d.current_stamina ?? 0);
  const maxPower = Number(d.max_stamina ?? 300);
  const recoverSec = Number(d.stamina_recover_time ?? 0);
  const fullAtMs =
    currentPower >= maxPower || recoverSec <= 0
      ? null
      : nowMs + recoverSec * 1000;

  const reservePower = Number(d.current_reserve_stamina ?? 0);
  const trainScore = Number(d.current_train_score ?? 0);
  const maxTrainScore = Number(d.max_train_score ?? 500);

  const rogueScore = Number(d.current_rogue_score ?? 0);
  const maxRogueScore = Number(d.max_rogue_score ?? 14000);
  const echoDone = Number(d.weekly_cocoon_cnt ?? 0);
  const echoLimit = Number(d.weekly_cocoon_limit ?? 3);

  const weeklyCompleted =
    (maxRogueScore > 0 ? rogueScore >= maxRogueScore : true) &&
    (echoLimit > 0 ? echoDone >= echoLimit : true);

  return {
    gameId: 'hsr',
    status: 'ok',
    uid,
    playerName: role?.nickname,
    serverName: role?.region_name,
    stamina: {
      label: 'Trailblaze Power',
      current: currentPower,
      max: maxPower,
      fullAtMs,
      regenIntervalSec: 360,
      reserve: {
        label: 'Reserved',
        current: reservePower,
        max: 2400,
      },
    },
    dailyProgress: {
      label: 'Daily Training',
      current: trainScore,
      max: maxTrainScore,
      completed: maxTrainScore > 0 && trainScore >= maxTrainScore,
    },
    weeklyProgress: {
      completed: weeklyCompleted,
      summary: `DU/SU ${rogueScore.toLocaleString('id-ID')}/${maxRogueScore.toLocaleString('id-ID')} • Echo ${echoDone}/${echoLimit}`,
      details: [
        { label: 'Divergent / Simulated Universe', current: rogueScore, max: maxRogueScore },
        { label: 'Echo of War', current: echoDone, max: echoLimit },
      ],
    },
    fetchedAt: nowMs,
  };
}

/**
 * Mengambil status Real-Time Notes untuk Genshin Impact dan Honkai: Star Rail dari HoYoLAB.
 * Jika `credentials` diberikan (mode BYOK non-owner), hanya kredensial tersebut yang dipakai
 * dan TIDAK pernah fallback ke env server.
 */
export async function fetchHoYoLabStatuses(
  nowMs: number,
  credentials?: HoYoLabCredentials
): Promise<{
  genshin: GameDailyAccountStatus;
  hsr: GameDailyAccountStatus;
}> {
  const cookie =
    credentials !== undefined
      ? credentials.cookie?.trim()
      : process.env.HOYOLAB_COOKIE?.trim();
  const genshinOverrideUid =
    credentials !== undefined
      ? credentials.genshinUid?.trim()
      : process.env.HOYOLAB_GENSHIN_UID?.trim();
  const hsrOverrideUid =
    credentials !== undefined
      ? credentials.hsrUid?.trim()
      : process.env.HOYOLAB_HSR_UID?.trim();

  if (!cookie) {
    return {
      genshin: {
        gameId: 'genshin',
        status: 'unconfigured',
        fetchedAt: nowMs,
      },
      hsr: {
        gameId: 'hsr',
        status: 'unconfigured',
        fetchedAt: nowMs,
      },
    };
  }

  const roles = await discoverGameRoles(cookie);

  const [genshinRes, hsrRes] = await Promise.allSettled([
    fetchGenshinStatus(cookie, roles.genshin, nowMs, genshinOverrideUid),
    fetchHsrStatus(cookie, roles.hsr, nowMs, hsrOverrideUid),
  ]);

  return {
    genshin:
      genshinRes.status === 'fulfilled'
        ? genshinRes.value
        : {
            gameId: 'genshin',
            status: 'error',
            errorMessage:
              genshinRes.reason instanceof Error
                ? genshinRes.reason.message
                : 'Gagal menghubungi HoYoLAB (Genshin).',
            fetchedAt: nowMs,
          },
    hsr:
      hsrRes.status === 'fulfilled'
        ? hsrRes.value
        : {
            gameId: 'hsr',
            status: 'error',
            errorMessage:
              hsrRes.reason instanceof Error
                ? hsrRes.reason.message
                : 'Gagal menghubungi HoYoLAB (HSR).',
            fetchedAt: nowMs,
          },
  };
}

export function sortFeaturedCharacters(
  characters: GameProfileCharacter[],
  limit = 24
): GameProfileCharacter[] {
  return [...characters]
    .sort((a, b) => {
      if (b.rarity !== a.rarity) return b.rarity - a.rarity;
      if (b.level !== a.level) return b.level - a.level;
      const rankDiff = (b.rank ?? 0) - (a.rank ?? 0);
      if (rankDiff !== 0) return rankDiff;
      return a.name.localeCompare(b.name);
    })
    .slice(0, limit);
}

function mapCardSummaryStats(role: GameRecordCardItem | undefined): GameProfileStat[] {
  if (!Array.isArray(role?.data)) return [];
  return role.data
    .filter((item) => item?.name && item.value !== undefined && item.value !== '')
    .slice(0, 4)
    .map((item) => ({
      label: String(item.name),
      value: String(item.value),
    }));
}

export function normalizeGenshinProfile(params: {
  uid: string;
  role?: GameRecordCardItem;
  indexData?: GenshinIndexData;
  detailWarning?: string;
  nowMs: number;
}): GameProfileData {
  const { uid, role, indexData, detailWarning, nowMs } = params;
  const stats: GameProfileStat[] = [];

  if (indexData?.stats) {
    const s = indexData.stats;
    if (typeof s.active_day_number === 'number') {
      stats.push({ label: 'Hari Aktif', value: s.active_day_number.toLocaleString('id-ID') });
    }
    if (typeof s.avatar_number === 'number') {
      stats.push({ label: 'Karakter', value: String(s.avatar_number) });
    }
    if (typeof s.achievement_number === 'number') {
      stats.push({ label: 'Achievement', value: s.achievement_number.toLocaleString('id-ID') });
    }
    if (s.spiral_abyss) {
      stats.push({ label: 'Spiral Abyss', value: s.spiral_abyss });
    } else if (typeof s.theater_act_idx === 'number' && s.theater_act_idx > 0) {
      stats.push({ label: 'Theater', value: `Act ${s.theater_act_idx}` });
    }
  }

  const finalStats = stats.length > 0 ? stats : mapCardSummaryStats(role);

  const rawAvatars = Array.isArray(indexData?.avatars) ? indexData.avatars : [];
  const mappedChars: GameProfileCharacter[] = rawAvatars
    .filter((a) => Boolean(a?.name))
    .map((a) => {
      const rawRarity = Number(a.rarity ?? 4);
      // Aloy di API HoYoLAB memiliki rarity 105
      const normalizedRarity = rawRarity >= 100 ? 5 : rawRarity;
      return {
        id: String(a.id ?? a.name),
        name: String(a.name),
        level: Number(a.level ?? 1),
        rarity: normalizedRarity,
        element: a.element ? String(a.element) : undefined,
        rank: typeof a.actived_constellation_num === 'number' ? a.actived_constellation_num : 0,
        rankPrefix: 'C' as const,
        iconUrl: a.icon || a.image || undefined,
      };
    });

  const level = indexData?.role?.level ?? role?.level;

  return {
    gameId: 'genshin',
    status: 'ok',
    detailWarning,
    nickname: indexData?.role?.nickname || role?.nickname,
    uid,
    serverName: role?.region_name || indexData?.role?.region,
    level: typeof level === 'number' ? level : undefined,
    levelLabel: 'AR',
    avatarUrl: indexData?.role?.game_head_icon || role?.logo || undefined,
    bannerUrl: role?.background_image || undefined,
    stats: finalStats,
    characters: sortFeaturedCharacters(mappedChars, 24),
    totalCharacters:
      typeof indexData?.stats?.avatar_number === 'number'
        ? indexData.stats.avatar_number
        : mappedChars.length || undefined,
    fetchedAt: nowMs,
  };
}

export function normalizeHsrProfile(params: {
  uid: string;
  role?: GameRecordCardItem;
  indexData?: HsrIndexData;
  detailWarning?: string;
  nowMs: number;
}): GameProfileData {
  const { uid, role, indexData, detailWarning, nowMs } = params;
  const stats: GameProfileStat[] = [];

  if (indexData?.stats) {
    const s = indexData.stats;
    if (typeof s.active_days === 'number') {
      stats.push({ label: 'Hari Aktif', value: s.active_days.toLocaleString('id-ID') });
    }
    if (typeof s.avatar_num === 'number') {
      stats.push({ label: 'Karakter', value: String(s.avatar_num) });
    }
    if (typeof s.achievement_num === 'number') {
      stats.push({ label: 'Achievement', value: s.achievement_num.toLocaleString('id-ID') });
    }
    if (s.abyss_process && s.abyss_process.trim()) {
      stats.push({ label: 'Endgame', value: s.abyss_process.trim() });
    } else if (typeof s.chest_num === 'number') {
      stats.push({ label: 'Treasures', value: s.chest_num.toLocaleString('id-ID') });
    }
  }

  const finalStats = stats.length > 0 ? stats : mapCardSummaryStats(role);

  const rawAvatars = Array.isArray(indexData?.avatar_list) ? indexData.avatar_list : [];
  const mappedChars: GameProfileCharacter[] = rawAvatars
    .filter((a) => Boolean(a?.name))
    .map((a) => ({
      id: String(a.id ?? a.name),
      name: String(a.name),
      level: Number(a.level ?? 1),
      rarity: Number(a.rarity ?? 4),
      element: a.element ? String(a.element) : undefined,
      rank: typeof a.rank === 'number' ? a.rank : 0,
      rankPrefix: 'E' as const,
      iconUrl: a.icon || undefined,
    }));

  const level = role?.level ?? indexData?.role?.level;

  return {
    gameId: 'hsr',
    status: 'ok',
    detailWarning,
    nickname: role?.nickname || indexData?.role?.nickname,
    uid,
    serverName: role?.region_name || indexData?.role?.region,
    level: typeof level === 'number' ? level : undefined,
    levelLabel: 'TB Lv.',
    avatarUrl: indexData?.cur_head_icon_url || role?.logo || undefined,
    bannerUrl: indexData?.phone_background_image_url || role?.background_image || undefined,
    stats: finalStats,
    characters: sortFeaturedCharacters(mappedChars, 24),
    totalCharacters:
      typeof indexData?.stats?.avatar_num === 'number'
        ? indexData.stats.avatar_num
        : mappedChars.length || undefined,
    fetchedAt: nowMs,
  };
}

async function fetchGenshinProfile(
  cookie: string,
  role: GameRecordCardItem | undefined,
  nowMs: number,
  overrideUidInput?: string
): Promise<GameProfileData> {
  const overrideUid = overrideUidInput?.trim();
  const uid = overrideUid || role?.game_role_id?.trim();
  const region =
    (overrideUid ? inferGenshinRegion(overrideUid) : role?.region?.trim()) ||
    (uid ? inferGenshinRegion(uid) : 'os_asia');

  if (!uid) {
    return {
      gameId: 'genshin',
      status: 'error',
      errorMessage:
        'UID Genshin tidak terdeteksi dari cookie. Isi UID Genshin secara manual atau cek cookie HoYoLAB.',
      stats: [],
      characters: [],
      fetchedAt: nowMs,
    };
  }

  let indexData: GenshinIndexData | undefined;
  let detailWarning: string | undefined;

  try {
    const url = `https://bbs-api-os.hoyolab.com/game_record/genshin/api/index?server=${encodeURIComponent(region)}&role_id=${encodeURIComponent(uid)}`;
    const envelope = await hoyoGet<GenshinIndexData>(url, cookie);
    if (envelope.retcode === 0 && envelope.data) {
      indexData = envelope.data;
    } else {
      detailWarning = formatHoYoError(envelope.retcode, envelope.message);
    }
  } catch (err) {
    detailWarning =
      err instanceof Error ? err.message : 'Gagal memuat daftar karakter Genshin.';
  }

  if (!indexData && !role) {
    return {
      gameId: 'genshin',
      status: 'error',
      uid,
      errorMessage: detailWarning || 'Gagal memuat profil Genshin dari HoYoLAB.',
      stats: [],
      characters: [],
      fetchedAt: nowMs,
    };
  }

  return normalizeGenshinProfile({
    uid,
    role,
    indexData,
    detailWarning,
    nowMs,
  });
}

async function fetchHsrProfile(
  cookie: string,
  role: GameRecordCardItem | undefined,
  nowMs: number,
  overrideUidInput?: string
): Promise<GameProfileData> {
  const overrideUid = overrideUidInput?.trim();
  const uid = overrideUid || role?.game_role_id?.trim();
  const region =
    (overrideUid ? inferHsrRegion(overrideUid) : role?.region?.trim()) ||
    (uid ? inferHsrRegion(uid) : 'prod_official_asia');

  if (!uid) {
    return {
      gameId: 'hsr',
      status: 'error',
      errorMessage:
        'UID Honkai: Star Rail tidak terdeteksi dari cookie. Isi UID HSR secara manual atau cek cookie HoYoLAB.',
      stats: [],
      characters: [],
      fetchedAt: nowMs,
    };
  }

  let indexData: HsrIndexData | undefined;
  let detailWarning: string | undefined;

  try {
    const url = `https://bbs-api-os.hoyolab.com/game_record/hkrpg/api/index?server=${encodeURIComponent(region)}&role_id=${encodeURIComponent(uid)}`;
    const envelope = await hoyoGet<HsrIndexData>(url, cookie);
    if (envelope.retcode === 0 && envelope.data) {
      indexData = envelope.data;
    } else {
      detailWarning = formatHoYoError(envelope.retcode, envelope.message);
    }
  } catch (err) {
    detailWarning =
      err instanceof Error ? err.message : 'Gagal memuat daftar karakter HSR.';
  }

  if (!indexData && !role) {
    return {
      gameId: 'hsr',
      status: 'error',
      uid,
      errorMessage: detailWarning || 'Gagal memuat profil HSR dari HoYoLAB.',
      stats: [],
      characters: [],
      fetchedAt: nowMs,
    };
  }

  return normalizeHsrProfile({
    uid,
    role,
    indexData,
    detailWarning,
    nowMs,
  });
}

/**
 * Mengambil profil in-game (kartu akun + karakter unggulan) Genshin Impact & Honkai: Star Rail dari HoYoLAB.
 * Jika `credentials` diberikan (mode BYOK non-owner), hanya kredensial tersebut yang dipakai
 * dan TIDAK pernah fallback ke env server.
 */
export async function fetchHoYoLabProfiles(
  nowMs: number,
  credentials?: HoYoLabCredentials
): Promise<{
  genshin: GameProfileData;
  hsr: GameProfileData;
}> {
  const cookie =
    credentials !== undefined
      ? credentials.cookie?.trim()
      : process.env.HOYOLAB_COOKIE?.trim();
  const genshinOverrideUid =
    credentials !== undefined
      ? credentials.genshinUid?.trim()
      : process.env.HOYOLAB_GENSHIN_UID?.trim();
  const hsrOverrideUid =
    credentials !== undefined
      ? credentials.hsrUid?.trim()
      : process.env.HOYOLAB_HSR_UID?.trim();

  if (!cookie) {
    return {
      genshin: {
        gameId: 'genshin',
        status: 'unconfigured',
        stats: [],
        characters: [],
        fetchedAt: nowMs,
      },
      hsr: {
        gameId: 'hsr',
        status: 'unconfigured',
        stats: [],
        characters: [],
        fetchedAt: nowMs,
      },
    };
  }

  const roles = await discoverGameRoles(cookie);

  const [genshinRes, hsrRes] = await Promise.allSettled([
    fetchGenshinProfile(cookie, roles.genshin, nowMs, genshinOverrideUid),
    fetchHsrProfile(cookie, roles.hsr, nowMs, hsrOverrideUid),
  ]);

  return {
    genshin:
      genshinRes.status === 'fulfilled'
        ? genshinRes.value
        : {
            gameId: 'genshin',
            status: 'error',
            errorMessage:
              genshinRes.reason instanceof Error
                ? genshinRes.reason.message
                : 'Gagal menghubungi HoYoLAB (Genshin).',
            stats: [],
            characters: [],
            fetchedAt: nowMs,
          },
    hsr:
      hsrRes.status === 'fulfilled'
        ? hsrRes.value
        : {
            gameId: 'hsr',
            status: 'error',
            errorMessage:
              hsrRes.reason instanceof Error
                ? hsrRes.reason.message
                : 'Gagal menghubungi HoYoLAB (HSR).',
            stats: [],
            characters: [],
            fetchedAt: nowMs,
          },
  };
}

export interface GenshinSpiralAbyssData {
  total_star?: number;
  max_floor?: string;
  total_battle_times?: number;
  is_unlock?: boolean;
}

export interface GenshinRoleCombatData {
  is_unlock?: boolean;
  data?: Array<{
    has_data?: boolean;
    stat?: {
      max_round_id?: number;
      medal_num?: number;
      difficulty_id?: number;
    };
  }>;
}

export interface HsrChallengeData {
  star_num?: number;
  max_floor?: string;
  has_data?: boolean;
}

function clampStars(value: unknown, maxStars: number): number {
  const num = Number(value ?? 0);
  if (!Number.isFinite(num)) return 0;
  return Math.max(0, Math.min(maxStars, Math.floor(num)));
}

export function normalizeGenshinAbyssEndgame(
  data: GenshinSpiralAbyssData | undefined
): EndgameSyncItem {
  const stars = clampStars(data?.total_star, 36);
  return {
    modeKey: 'genshin_abyss',
    gameId: 'genshin',
    stars,
    maxStars: 36,
    detail: data?.max_floor ? `Floor ${data.max_floor}` : undefined,
    status: 'ok',
  };
}

export function normalizeGenshinTheaterEndgame(
  data: GenshinRoleCombatData | undefined
): EndgameSyncItem {
  const currentSeason = Array.isArray(data?.data) ? data?.data[0] : undefined;
  const stat = currentSeason?.stat;
  const rawActs =
    typeof stat?.max_round_id === 'number' && stat.max_round_id > 0
      ? stat.max_round_id
      : stat?.medal_num ?? 0;
  const stars = clampStars(rawActs, 10);
  return {
    modeKey: 'genshin_theater',
    gameId: 'genshin',
    stars,
    maxStars: 10,
    detail:
      typeof stat?.medal_num === 'number' && stat.medal_num > 0
        ? `${stat.medal_num} Stella`
        : undefined,
    status: 'ok',
  };
}

export function normalizeHsrChallengeEndgame(
  modeKey: 'hsr_moc' | 'hsr_pf' | 'hsr_as',
  maxStars: number,
  data: HsrChallengeData | undefined
): EndgameSyncItem {
  const stars = clampStars(data?.star_num, maxStars);
  return {
    modeKey,
    gameId: 'hsr',
    stars,
    maxStars,
    detail: data?.max_floor ? String(data.max_floor) : undefined,
    status: 'ok',
  };
}

/**
 * Mengambil progres Endgame aktif dari HoYoLAB Battle Chronicle:
 * - Genshin Impact: Spiral Abyss (36★) & Imaginarium Theater (10 Act)
 * - Honkai: Star Rail: Memory of Chaos (36★), Pure Fiction (12★), Apocalyptic Shadow (12★)
 */
export async function fetchHoYoLabEndgame(
  credentials?: HoYoLabCredentials
): Promise<Record<string, EndgameSyncItem>> {
  const cookie =
    credentials !== undefined
      ? credentials.cookie?.trim()
      : process.env.HOYOLAB_COOKIE?.trim();
  const genshinOverrideUid =
    credentials !== undefined
      ? credentials.genshinUid?.trim()
      : process.env.HOYOLAB_GENSHIN_UID?.trim();
  const hsrOverrideUid =
    credentials !== undefined
      ? credentials.hsrUid?.trim()
      : process.env.HOYOLAB_HSR_UID?.trim();

  if (!cookie) {
    return {
      genshin_abyss: { modeKey: 'genshin_abyss', gameId: 'genshin', stars: 0, maxStars: 36, status: 'unconfigured' },
      genshin_theater: { modeKey: 'genshin_theater', gameId: 'genshin', stars: 0, maxStars: 10, status: 'unconfigured' },
      hsr_moc: { modeKey: 'hsr_moc', gameId: 'hsr', stars: 0, maxStars: 36, status: 'unconfigured' },
      hsr_pf: { modeKey: 'hsr_pf', gameId: 'hsr', stars: 0, maxStars: 12, status: 'unconfigured' },
      hsr_as: { modeKey: 'hsr_as', gameId: 'hsr', stars: 0, maxStars: 12, status: 'unconfigured' },
    };
  }

  const roles = await discoverGameRoles(cookie);

  const giUid = genshinOverrideUid || roles.genshin?.game_role_id?.trim();
  const giRegion =
    (genshinOverrideUid ? inferGenshinRegion(genshinOverrideUid) : roles.genshin?.region?.trim()) ||
    (giUid ? inferGenshinRegion(giUid) : 'os_asia');

  const hsrUid = hsrOverrideUid || roles.hsr?.game_role_id?.trim();
  const hsrRegion =
    (hsrOverrideUid ? inferHsrRegion(hsrOverrideUid) : roles.hsr?.region?.trim()) ||
    (hsrUid ? inferHsrRegion(hsrUid) : 'prod_official_asia');

  const fetchAbyss = async (): Promise<EndgameSyncItem> => {
    if (!giUid) {
      return {
        modeKey: 'genshin_abyss',
        gameId: 'genshin',
        stars: 0,
        maxStars: 36,
        status: 'error',
        errorMessage: 'UID Genshin tidak terdeteksi.',
      };
    }
    const url = `https://bbs-api-os.hoyolab.com/game_record/genshin/api/spiralAbyss?server=${encodeURIComponent(giRegion)}&role_id=${encodeURIComponent(giUid)}&schedule_type=1`;
    const env = await hoyoGet<GenshinSpiralAbyssData>(url, cookie);
    if (env.retcode !== 0 || !env.data) {
      return {
        modeKey: 'genshin_abyss',
        gameId: 'genshin',
        stars: 0,
        maxStars: 36,
        status: 'error',
        errorMessage: formatHoYoError(env.retcode, env.message),
      };
    }
    return normalizeGenshinAbyssEndgame(env.data);
  };

  const fetchTheater = async (): Promise<EndgameSyncItem> => {
    if (!giUid) {
      return {
        modeKey: 'genshin_theater',
        gameId: 'genshin',
        stars: 0,
        maxStars: 10,
        status: 'error',
        errorMessage: 'UID Genshin tidak terdeteksi.',
      };
    }
    const url = `https://bbs-api-os.hoyolab.com/game_record/genshin/api/role_combat?server=${encodeURIComponent(giRegion)}&role_id=${encodeURIComponent(giUid)}&active=1&need_detail=false`;
    const env = await hoyoGet<GenshinRoleCombatData>(url, cookie);
    if (env.retcode !== 0 || !env.data) {
      return {
        modeKey: 'genshin_theater',
        gameId: 'genshin',
        stars: 0,
        maxStars: 10,
        status: 'error',
        errorMessage: formatHoYoError(env.retcode, env.message),
      };
    }
    return normalizeGenshinTheaterEndgame(env.data);
  };

  const fetchHsrMode = async (
    modeKey: 'hsr_moc' | 'hsr_pf' | 'hsr_as',
    endpoint: 'challenge' | 'challenge_story' | 'challenge_boss',
    maxStars: number
  ): Promise<EndgameSyncItem> => {
    if (!hsrUid) {
      return {
        modeKey,
        gameId: 'hsr',
        stars: 0,
        maxStars,
        status: 'error',
        errorMessage: 'UID HSR tidak terdeteksi.',
      };
    }
    const url = `https://bbs-api-os.hoyolab.com/game_record/hkrpg/api/${endpoint}?server=${encodeURIComponent(hsrRegion)}&role_id=${encodeURIComponent(hsrUid)}&schedule_type=1&need_all=true`;
    const env = await hoyoGet<HsrChallengeData>(url, cookie);
    if (env.retcode !== 0 || !env.data) {
      return {
        modeKey,
        gameId: 'hsr',
        stars: 0,
        maxStars,
        status: 'error',
        errorMessage: formatHoYoError(env.retcode, env.message),
      };
    }
    return normalizeHsrChallengeEndgame(modeKey, maxStars, env.data);
  };

  const [abyssRes, theaterRes, mocRes, pfRes, asRes] = await Promise.allSettled([
    fetchAbyss(),
    fetchTheater(),
    fetchHsrMode('hsr_moc', 'challenge', 36),
    fetchHsrMode('hsr_pf', 'challenge_story', 12),
    fetchHsrMode('hsr_as', 'challenge_boss', 12),
  ]);

  const unwrap = (
    res: PromiseSettledResult<EndgameSyncItem>,
    modeKey: string,
    gameId: 'genshin' | 'hsr',
    maxStars: number
  ): EndgameSyncItem =>
    res.status === 'fulfilled'
      ? res.value
      : {
          modeKey,
          gameId,
          stars: 0,
          maxStars,
          status: 'error',
          errorMessage:
            res.reason instanceof Error
              ? res.reason.message
              : 'Gagal memuat progres endgame.',
        };

  return {
    genshin_abyss: unwrap(abyssRes, 'genshin_abyss', 'genshin', 36),
    genshin_theater: unwrap(theaterRes, 'genshin_theater', 'genshin', 10),
    hsr_moc: unwrap(mocRes, 'hsr_moc', 'hsr', 36),
    hsr_pf: unwrap(pfRes, 'hsr_pf', 'hsr', 12),
    hsr_as: unwrap(asRes, 'hsr_as', 'hsr', 12),
  };
}


