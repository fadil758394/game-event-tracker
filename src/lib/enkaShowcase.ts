export type EnkaGameId = 'genshin' | 'hsr';

export interface EnkaStatItem {
  label: string;
  value: string;
  isCrit?: boolean;
}

export interface EnkaWeapon {
  name: string;
  iconUrl: string;
  rarity: number;
  level: number;
  refinement: number;
  refinementPrefix: 'R' | 'S';
  stats: EnkaStatItem[];
}

export interface EnkaEquipmentPiece {
  slot: string;
  setName: string;
  iconUrl: string;
  rarity: number;
  level: number;
  mainStat: EnkaStatItem;
  substats: EnkaStatItem[];
  critValue: number;
}

export interface EnkaSetBonus {
  name: string;
  count: number;
}

export interface EnkaCharacterBuild {
  id: string;
  name: string;
  element: string;
  path?: string;
  rarity: number;
  level: number;
  rank: number;
  rankPrefix: 'C' | 'E';
  iconUrl: string;
  talents: number[];
  stats: EnkaStatItem[];
  weapon: EnkaWeapon | null;
  equipment: EnkaEquipmentPiece[];
  setBonuses: EnkaSetBonus[];
  totalCritValue: number;
}

export interface EnkaPlayerInfo {
  uid: string;
  nickname: string;
  level: number;
  worldLevel: number | null;
  signature: string;
  achievements: number | null;
  abyssLabel?: string;
  region?: string;
}

export interface EnkaShowcaseResponse {
  game: EnkaGameId;
  uid: string;
  profileUrl: string;
  cached: boolean;
  ttl: number;
  fetchedAt: number;
  player: EnkaPlayerInfo;
  characters: EnkaCharacterBuild[];
  warning?: string;
}

export interface GenshinMetadataStore {
  characters: Record<
    string,
    {
      Element?: string;
      SideIconName?: string;
      QualityType?: string;
      NameTextMapHash?: number | string;
      SkillOrder?: number[];
    }
  >;
  locEn: Record<string, string>;
}

export interface HsrMetadataStore {
  characters: Record<
    string,
    {
      AvatarName?: { Hash?: number | string };
      Rarity?: number;
      Element?: string;
      AvatarBaseType?: string;
      AvatarSideIconPath?: string;
      ActionAvatarHeadIconPath?: string;
    }
  >;
  weapons: Record<
    string,
    {
      Rarity?: number;
      ImagePath?: string;
      EquipmentName?: { Hash?: number | string };
    }
  >;
  relics: Record<
    string,
    {
      Rarity?: number;
      Icon?: string;
      SetID?: number;
    }
  >;
  locEn: Record<string, string>;
}

const ENKA_USER_AGENT = 'game-event-tracker/1.0 (EnkaShowcase)';
const ENKA_RAW_BASE =
  'https://raw.githubusercontent.com/EnkaNetwork/API-docs/master/store';

const META_CACHE_TTL_MS = 24 * 60 * 60 * 1000;

let cachedGenshinMeta: { fetchedAt: number; data: GenshinMetadataStore } | null = null;
let cachedHsrMeta: { fetchedAt: number; data: HsrMetadataStore } | null = null;

export function validateEnkaUid(uid: string): string | null {
  const cleaned = uid.trim();
  if (!/^\d{9,10}$/.test(cleaned)) return null;
  return cleaned;
}

export function buildEnkaProfileUrl(game: EnkaGameId, uid: string): string {
  const cleanUid = uid.trim();
  if (game === 'hsr') {
    return `https://enka.network/hsr/${encodeURIComponent(cleanUid)}/`;
  }
  return `https://enka.network/u/${encodeURIComponent(cleanUid)}/`;
}

export function calculateCritValue(critRatePct: number, critDmgPct: number): number {
  const cv = critRatePct * 2 + critDmgPct;
  return Math.round(cv * 10) / 10;
}

const GI_EQUIP_SLOT_LABELS: Record<string, string> = {
  EQUIP_BRACER: 'Flower',
  EQUIP_NECKLACE: 'Plume',
  EQUIP_SHOES: 'Sands',
  EQUIP_RING: 'Goblet',
  EQUIP_DRESS: 'Circlet',
};

const GI_PROP_LABELS: Record<string, { label: string; isPercent: boolean; isCrit?: boolean }> = {
  FIGHT_PROP_HP: { label: 'HP', isPercent: false },
  FIGHT_PROP_HP_PERCENT: { label: 'HP%', isPercent: true },
  FIGHT_PROP_ATTACK: { label: 'ATK', isPercent: false },
  FIGHT_PROP_ATTACK_PERCENT: { label: 'ATK%', isPercent: true },
  FIGHT_PROP_BASE_ATTACK: { label: 'Base ATK', isPercent: false },
  FIGHT_PROP_DEFENSE: { label: 'DEF', isPercent: false },
  FIGHT_PROP_DEFENSE_PERCENT: { label: 'DEF%', isPercent: true },
  FIGHT_PROP_ELEMENT_MASTERY: { label: 'EM', isPercent: false },
  FIGHT_PROP_CHARGE_EFFICIENCY: { label: 'ER', isPercent: true },
  FIGHT_PROP_CRITICAL: { label: 'CRIT Rate', isPercent: true, isCrit: true },
  FIGHT_PROP_CRITICAL_HURT: { label: 'CRIT DMG', isPercent: true, isCrit: true },
  FIGHT_PROP_HEAL_ADD: { label: 'Healing Bonus', isPercent: true },
  FIGHT_PROP_PHYSICAL_ADD_HURT: { label: 'Physical DMG', isPercent: true },
  FIGHT_PROP_FIRE_ADD_HURT: { label: 'Pyro DMG', isPercent: true },
  FIGHT_PROP_ELEC_ADD_HURT: { label: 'Electro DMG', isPercent: true },
  FIGHT_PROP_WATER_ADD_HURT: { label: 'Hydro DMG', isPercent: true },
  FIGHT_PROP_GRASS_ADD_HURT: { label: 'Dendro DMG', isPercent: true },
  FIGHT_PROP_WIND_ADD_HURT: { label: 'Anemo DMG', isPercent: true },
  FIGHT_PROP_ROCK_ADD_HURT: { label: 'Geo DMG', isPercent: true },
  FIGHT_PROP_ICE_ADD_HURT: { label: 'Cryo DMG', isPercent: true },
};

const GI_ELEMENT_MAP: Record<string, string> = {
  Fire: 'Pyro',
  Water: 'Hydro',
  Wind: 'Anemo',
  Electric: 'Electro',
  Grass: 'Dendro',
  Ice: 'Cryo',
  Rock: 'Geo',
};

const GI_DMG_FIGHT_PROPS: Array<{ key: string; label: string }> = [
  { key: '30', label: 'Physical DMG' },
  { key: '40', label: 'Pyro DMG' },
  { key: '41', label: 'Electro DMG' },
  { key: '42', label: 'Hydro DMG' },
  { key: '43', label: 'Dendro DMG' },
  { key: '44', label: 'Anemo DMG' },
  { key: '45', label: 'Geo DMG' },
  { key: '46', label: 'Cryo DMG' },
];

const HSR_SLOT_LABELS: Record<number, string> = {
  1: 'Head',
  2: 'Hands',
  3: 'Body',
  4: 'Feet',
  5: 'Planar Sphere',
  6: 'Link Rope',
};

const HSR_PATH_LABELS: Record<string, string> = {
  Warrior: 'Destruction',
  Rogue: 'The Hunt',
  Mage: 'Erudition',
  Shaman: 'Harmony',
  Warlock: 'Nihility',
  Knight: 'Preservation',
  Priest: 'Abundance',
  Memory: 'Remembrance',
};

const HSR_PROP_META: Record<string, { label: string; isPercent: boolean; isCrit?: boolean }> = {
  BaseHP: { label: 'Base HP', isPercent: false },
  BaseAttack: { label: 'Base ATK', isPercent: false },
  BaseDefence: { label: 'Base DEF', isPercent: false },
  HPDelta: { label: 'HP', isPercent: false },
  HPAddedRatio: { label: 'HP%', isPercent: true },
  AttackDelta: { label: 'ATK', isPercent: false },
  AttackAddedRatio: { label: 'ATK%', isPercent: true },
  DefenceDelta: { label: 'DEF', isPercent: false },
  DefenceAddedRatio: { label: 'DEF%', isPercent: true },
  SpeedDelta: { label: 'SPD', isPercent: false },
  CriticalChance: { label: 'CRIT Rate', isPercent: true, isCrit: true },
  CriticalChanceBase: { label: 'CRIT Rate', isPercent: true, isCrit: true },
  CriticalDamage: { label: 'CRIT DMG', isPercent: true, isCrit: true },
  CriticalDamageBase: { label: 'CRIT DMG', isPercent: true, isCrit: true },
  BreakDamageAddedRatio: { label: 'Break Effect', isPercent: true },
  BreakDamageAddedRatioBase: { label: 'Break Effect', isPercent: true },
  HealRatioBase: { label: 'Outgoing Healing', isPercent: true },
  SPRatioBase: { label: 'Energy Regen', isPercent: true },
  StatusProbability: { label: 'Effect Hit Rate', isPercent: true },
  StatusProbabilityBase: { label: 'Effect Hit Rate', isPercent: true },
  StatusResistance: { label: 'Effect RES', isPercent: true },
  StatusResistanceBase: { label: 'Effect RES', isPercent: true },
  PhysicalAddedRatio: { label: 'Physical DMG', isPercent: true },
  FireAddedRatio: { label: 'Fire DMG', isPercent: true },
  IceAddedRatio: { label: 'Ice DMG', isPercent: true },
  ThunderAddedRatio: { label: 'Lightning DMG', isPercent: true },
  WindAddedRatio: { label: 'Wind DMG', isPercent: true },
  QuantumAddedRatio: { label: 'Quantum DMG', isPercent: true },
  ImaginaryAddedRatio: { label: 'Imaginary DMG', isPercent: true },
};

function formatGenshinProp(propId: string, statValue: number): EnkaStatItem {
  const meta = GI_PROP_LABELS[propId];
  const label = meta?.label ?? propId.replace(/^FIGHT_PROP_/, '').replace(/_/g, ' ');
  const isPercent = meta?.isPercent ?? false;
  const value = isPercent
    ? `${Number(statValue.toFixed(1))}%`
    : `${Math.round(statValue).toLocaleString('en-US')}`;
  return { label, value, isCrit: meta?.isCrit };
}

function formatHsrProp(propType: string, rawValue: number): EnkaStatItem {
  const meta = HSR_PROP_META[propType];
  const label = meta?.label ?? propType;
  const isPercent = meta?.isPercent ?? false;
  const value = isPercent
    ? `${(rawValue * 100).toFixed(1)}%`
    : propType === 'SpeedDelta'
      ? `${rawValue.toFixed(1)}`
      : `${Math.round(rawValue).toLocaleString('en-US')}`;
  return { label, value, isCrit: meta?.isCrit };
}

function computeSetBonuses(pieces: EnkaEquipmentPiece[]): EnkaSetBonus[] {
  const counts = new Map<string, number>();
  for (const p of pieces) {
    if (!p.setName || p.setName === 'Unknown Set') continue;
    counts.set(p.setName, (counts.get(p.setName) ?? 0) + 1);
  }
  const bonuses: EnkaSetBonus[] = [];
  for (const [name, count] of counts.entries()) {
    if (count >= 4) bonuses.push({ name, count: 4 });
    else if (count >= 2) bonuses.push({ name, count: 2 });
  }
  bonuses.sort((a, b) => b.count - a.count);
  return bonuses;
}

export function normalizeGenshinEnkaPayload(
  raw: Record<string, unknown>,
  uid: string,
  meta: GenshinMetadataStore | null
): EnkaShowcaseResponse {
  const playerInfo = (raw.playerInfo ?? {}) as Record<string, unknown>;
  const towerFloor =
    typeof playerInfo.towerFloorIndex === 'number' ? playerInfo.towerFloorIndex : null;
  const towerLevel =
    typeof playerInfo.towerLevelIndex === 'number' ? playerInfo.towerLevelIndex : null;

  const player: EnkaPlayerInfo = {
    uid,
    nickname: typeof playerInfo.nickname === 'string' && playerInfo.nickname ? playerInfo.nickname : `UID ${uid}`,
    level: typeof playerInfo.level === 'number' ? playerInfo.level : 0,
    worldLevel: typeof playerInfo.worldLevel === 'number' ? playerInfo.worldLevel : null,
    signature: typeof playerInfo.signature === 'string' ? playerInfo.signature : '',
    achievements:
      typeof playerInfo.finishAchievementNum === 'number'
        ? playerInfo.finishAchievementNum
        : null,
    abyssLabel:
      towerFloor !== null && towerLevel !== null
        ? `Abyss ${towerFloor}-${towerLevel}`
        : undefined,
    region: typeof raw.region === 'string' ? raw.region : undefined,
  };

  const avatarList = Array.isArray(raw.avatarInfoList)
    ? (raw.avatarInfoList as Array<Record<string, unknown>>)
    : [];

  const characters: EnkaCharacterBuild[] = avatarList.map((av) => {
    const avatarId = String(av.avatarId ?? '');
    const skillDepotId = av.skillDepotId ? String(av.skillDepotId) : '';
    const charMeta =
      meta?.characters[`${avatarId}-${skillDepotId}`] ?? meta?.characters[avatarId];

    const nameHash = charMeta?.NameTextMapHash ? String(charMeta.NameTextMapHash) : '';
    const name =
      (nameHash && meta?.locEn[nameHash]) ||
      `Character #${avatarId}`;

    const rawElement = charMeta?.Element ?? '';
    const element = GI_ELEMENT_MAP[rawElement] ?? (rawElement || 'Unknown');
    const rarity = charMeta?.QualityType === 'QUALITY_ORANGE' || charMeta?.QualityType === 'QUALITY_ORANGE_SP' ? 5 : 4;

    const sideIcon = charMeta?.SideIconName ?? '';
    const avatarIcon = sideIcon
      ? `https://enka.network/ui/${sideIcon.replace('UI_AvatarIcon_Side_', 'UI_AvatarIcon_')}.png`
      : '';

    const propMap = (av.propMap ?? {}) as Record<string, { val?: string; ival?: string }>;
    const level = Number(propMap['4001']?.val ?? propMap['4001']?.ival ?? 1) || 1;
    const rank = Array.isArray(av.talentIdList) ? av.talentIdList.length : 0;

    const skillLevelMap = (av.skillLevelMap ?? {}) as Record<string, number>;
    const skillOrder = charMeta?.SkillOrder ?? Object.keys(skillLevelMap).map(Number);
    const talents = skillOrder
      .slice(0, 3)
      .map((sid) => Number(skillLevelMap[String(sid)] ?? 1) || 1);

    const fightPropMap = (av.fightPropMap ?? {}) as Record<string, number>;
    const stats: EnkaStatItem[] = [];
    if (typeof fightPropMap['2000'] === 'number') {
      stats.push({ label: 'Max HP', value: Math.round(fightPropMap['2000']).toLocaleString('en-US') });
    }
    if (typeof fightPropMap['2001'] === 'number') {
      stats.push({ label: 'ATK', value: Math.round(fightPropMap['2001']).toLocaleString('en-US') });
    }
    if (typeof fightPropMap['2002'] === 'number') {
      stats.push({ label: 'DEF', value: Math.round(fightPropMap['2002']).toLocaleString('en-US') });
    }
    if (typeof fightPropMap['28'] === 'number') {
      stats.push({ label: 'Elemental Mastery', value: String(Math.round(fightPropMap['28'])) });
    }
    if (typeof fightPropMap['20'] === 'number') {
      stats.push({ label: 'CRIT Rate', value: `${(fightPropMap['20'] * 100).toFixed(1)}%`, isCrit: true });
    }
    if (typeof fightPropMap['22'] === 'number') {
      stats.push({ label: 'CRIT DMG', value: `${(fightPropMap['22'] * 100).toFixed(1)}%`, isCrit: true });
    }
    if (typeof fightPropMap['23'] === 'number') {
      stats.push({ label: 'Energy Recharge', value: `${(fightPropMap['23'] * 100).toFixed(1)}%` });
    }

    let bestDmg: { label: string; val: number } | null = null;
    for (const d of GI_DMG_FIGHT_PROPS) {
      const v = fightPropMap[d.key];
      if (typeof v === 'number' && v > 0.001 && (!bestDmg || v > bestDmg.val)) {
        bestDmg = { label: d.label, val: v };
      }
    }
    if (bestDmg) {
      stats.push({ label: bestDmg.label, value: `${(bestDmg.val * 100).toFixed(1)}%` });
    }

    const equipList = Array.isArray(av.equipList)
      ? (av.equipList as Array<Record<string, unknown>>)
      : [];

    let weapon: EnkaWeapon | null = null;
    const equipment: EnkaEquipmentPiece[] = [];
    let totalCritValue = 0;

    for (const eq of equipList) {
      const flat = (eq.flat ?? {}) as Record<string, unknown>;
      const itemType = String(flat.itemType ?? '');

      if (itemType === 'ITEM_WEAPON') {
        const w = (eq.weapon ?? {}) as Record<string, unknown>;
        const affixMap = (w.affixMap ?? {}) as Record<string, number>;
        const affixVal = Object.values(affixMap)[0];
        const refinement = typeof affixVal === 'number' ? affixVal + 1 : 1;
        const wHash = flat.nameTextMapHash ? String(flat.nameTextMapHash) : '';
        const wName = (wHash && meta?.locEn[wHash]) || `Weapon #${String(eq.itemId ?? '')}`;
        const wIcon = typeof flat.icon === 'string' ? `https://enka.network/ui/${flat.icon}.png` : '';
        const rawStats = Array.isArray(flat.weaponStats)
          ? (flat.weaponStats as Array<{ appendPropId?: string; statValue?: number }>)
          : [];
        weapon = {
          name: wName,
          iconUrl: wIcon,
          rarity: typeof flat.rankLevel === 'number' ? flat.rankLevel : 4,
          level: typeof w.level === 'number' ? w.level : 1,
          refinement,
          refinementPrefix: 'R',
          stats: rawStats
            .filter((s) => s.appendPropId && typeof s.statValue === 'number')
            .map((s) => formatGenshinProp(s.appendPropId!, s.statValue!)),
        };
      } else if (itemType === 'ITEM_RELIQUARY') {
        const rel = (eq.reliquary ?? {}) as Record<string, unknown>;
        const rawLevel = typeof rel.level === 'number' ? Math.max(0, rel.level - 1) : 0;
        const equipType = String(flat.equipType ?? '');
        const slot = GI_EQUIP_SLOT_LABELS[equipType] ?? 'Artifact';
        const setHash = flat.setNameTextMapHash ? String(flat.setNameTextMapHash) : '';
        const setName = (setHash && meta?.locEn[setHash]) || 'Unknown Set';
        const iconUrl = typeof flat.icon === 'string' ? `https://enka.network/ui/${flat.icon}.png` : '';

        const rawMain = (flat.reliquaryMainstat ?? {}) as { mainPropId?: string; statValue?: number };
        const mainStat =
          rawMain.mainPropId && typeof rawMain.statValue === 'number'
            ? formatGenshinProp(rawMain.mainPropId, rawMain.statValue)
            : { label: 'Main', value: '-' };

        const rawSubs = Array.isArray(flat.reliquarySubstats)
          ? (flat.reliquarySubstats as Array<{ appendPropId?: string; statValue?: number }>)
          : [];

        let cr = 0;
        let cd = 0;
        const substats: EnkaStatItem[] = [];
        for (const sub of rawSubs) {
          if (!sub.appendPropId || typeof sub.statValue !== 'number') continue;
          if (sub.appendPropId === 'FIGHT_PROP_CRITICAL') cr += sub.statValue;
          if (sub.appendPropId === 'FIGHT_PROP_CRITICAL_HURT') cd += sub.statValue;
          substats.push(formatGenshinProp(sub.appendPropId, sub.statValue));
        }

        const cv = calculateCritValue(cr, cd);
        totalCritValue += cv;

        equipment.push({
          slot,
          setName,
          iconUrl,
          rarity: typeof flat.rankLevel === 'number' ? flat.rankLevel : 5,
          level: rawLevel,
          mainStat,
          substats,
          critValue: cv,
        });
      }
    }

    return {
      id: avatarId,
      name,
      element,
      rarity,
      level,
      rank,
      rankPrefix: 'C',
      iconUrl: avatarIcon,
      talents,
      stats,
      weapon,
      equipment,
      setBonuses: computeSetBonuses(equipment),
      totalCritValue: Math.round(totalCritValue * 10) / 10,
    };
  });

  const warning =
    characters.length === 0
      ? 'Showcase karakter kosong atau tersembunyi. Aktifkan "Show Character Details" di profil in-game Genshin Impact lalu tunggu ~5 menit.'
      : undefined;

  return {
    game: 'genshin',
    uid,
    profileUrl: buildEnkaProfileUrl('genshin', uid),
    cached: false,
    ttl: typeof raw.ttl === 'number' && raw.ttl > 0 ? raw.ttl : 120,
    fetchedAt: Date.now(),
    player,
    characters,
    warning,
  };
}

export function normalizeHsrEnkaPayload(
  raw: Record<string, unknown>,
  uid: string,
  meta: HsrMetadataStore | null
): EnkaShowcaseResponse {
  const detailInfo = (raw.detailInfo ?? {}) as Record<string, unknown>;
  const recordInfo = (detailInfo.recordInfo ?? {}) as Record<string, unknown>;

  const player: EnkaPlayerInfo = {
    uid,
    nickname:
      typeof detailInfo.nickname === 'string' && detailInfo.nickname
        ? detailInfo.nickname
        : `UID ${uid}`,
    level: typeof detailInfo.level === 'number' ? detailInfo.level : 0,
    worldLevel:
      typeof detailInfo.worldLevel === 'number' ? detailInfo.worldLevel : null,
    signature: typeof detailInfo.signature === 'string' ? detailInfo.signature : '',
    achievements:
      typeof recordInfo.achievementCount === 'number'
        ? recordInfo.achievementCount
        : null,
    region: typeof raw.region === 'string' ? raw.region : undefined,
  };

  const avatarList = Array.isArray(detailInfo.avatarDetailList)
    ? (detailInfo.avatarDetailList as Array<Record<string, unknown>>)
    : [];

  const seenIds = new Set<string>();
  const characters: EnkaCharacterBuild[] = [];

  for (const av of avatarList) {
    const avatarId = String(av.avatarId ?? '');
    if (!avatarId || seenIds.has(avatarId)) continue;
    seenIds.add(avatarId);

    const charMeta = meta?.characters[avatarId];
    const nameHash = charMeta?.AvatarName?.Hash ? String(charMeta.AvatarName.Hash) : '';
    const name = (nameHash && meta?.locEn[nameHash]) || `Character #${avatarId}`;
    const element = charMeta?.Element ?? 'Unknown';
    const path = charMeta?.AvatarBaseType
      ? HSR_PATH_LABELS[charMeta.AvatarBaseType] ?? charMeta.AvatarBaseType
      : undefined;
    const rarity = typeof charMeta?.Rarity === 'number' ? charMeta.Rarity : 5;
    const rawIconPath = charMeta?.AvatarSideIconPath ?? charMeta?.ActionAvatarHeadIconPath ?? '';
    const iconUrl = rawIconPath ? `https://enka.network/ui/hsr/${rawIconPath}` : '';

    const level = typeof av.level === 'number' ? av.level : 1;
    const rank = typeof av.rank === 'number' ? av.rank : 0;

    // Light Cone
    let weapon: EnkaWeapon | null = null;
    const eq = av.equipment as Record<string, unknown> | undefined;
    if (eq && eq.tid) {
      const tid = String(eq.tid);
      const wepMeta = meta?.weapons[tid];
      const flat = (eq._flat ?? {}) as Record<string, unknown>;
      const wHash =
        (typeof flat.name === 'string' || typeof flat.name === 'number'
          ? String(flat.name)
          : '') ||
        (wepMeta?.EquipmentName?.Hash ? String(wepMeta.EquipmentName.Hash) : '');
      const wName = (wHash && meta?.locEn[wHash]) || `Light Cone #${tid}`;
      const wIcon = wepMeta?.ImagePath ? `https://enka.network/ui/hsr/${wepMeta.ImagePath}` : '';
      const rawProps = Array.isArray(flat.props)
        ? (flat.props as Array<{ type?: string; value?: number }>)
        : [];
      weapon = {
        name: wName,
        iconUrl: wIcon,
        rarity: typeof wepMeta?.Rarity === 'number' ? wepMeta.Rarity : 5,
        level: typeof eq.level === 'number' ? eq.level : 1,
        refinement: typeof eq.rank === 'number' ? eq.rank : 1,
        refinementPrefix: 'S',
        stats: rawProps
          .filter((p) => p.type && typeof p.value === 'number')
          .map((p) => formatHsrProp(p.type!, p.value!)),
      };
    }

    // Relics
    const relicList = Array.isArray(av.relicList)
      ? (av.relicList as Array<Record<string, unknown>>)
      : [];

    const equipment: EnkaEquipmentPiece[] = [];
    let totalCritValue = 0;
    const relicBonusTotals = {
      cr: 0,
      cd: 0,
      spd: 0,
      atkPct: 0,
      hpPct: 0,
      be: 0,
      ehr: 0,
      err: 0,
    };

    for (const rel of relicList) {
      const tid = String(rel.tid ?? '');
      const relMeta = meta?.relics[tid];
      const flat = (rel._flat ?? {}) as Record<string, unknown>;
      const slotNum = typeof rel.type === 'number' ? rel.type : 0;
      const slot = HSR_SLOT_LABELS[slotNum] ?? 'Relic';
      const setHash =
        typeof flat.setName === 'string' || typeof flat.setName === 'number'
          ? String(flat.setName)
          : '';
      const setName = (setHash && meta?.locEn[setHash]) || 'Unknown Set';
      const relIcon = relMeta?.Icon ? `https://enka.network/ui/hsr/${relMeta.Icon}` : '';

      const props = Array.isArray(flat.props)
        ? (flat.props as Array<{ type?: string; value?: number }>)
        : [];

      const mainRaw = props[0];
      const mainStat =
        mainRaw?.type && typeof mainRaw.value === 'number'
          ? formatHsrProp(mainRaw.type, mainRaw.value)
          : { label: 'Main', value: '-' };

      let pieceCr = 0;
      let pieceCd = 0;
      const substats: EnkaStatItem[] = [];

      for (let i = 0; i < props.length; i++) {
        const p = props[i];
        if (!p?.type || typeof p.value !== 'number') continue;

        // Accumulate total relic bonuses (main + sub)
        if (p.type === 'CriticalChance' || p.type === 'CriticalChanceBase') {
          relicBonusTotals.cr += p.value * 100;
          if (i > 0) pieceCr += p.value * 100;
        } else if (p.type === 'CriticalDamage' || p.type === 'CriticalDamageBase') {
          relicBonusTotals.cd += p.value * 100;
          if (i > 0) pieceCd += p.value * 100;
        } else if (p.type === 'SpeedDelta') {
          relicBonusTotals.spd += p.value;
        } else if (p.type === 'AttackAddedRatio') {
          relicBonusTotals.atkPct += p.value * 100;
        } else if (p.type === 'HPAddedRatio') {
          relicBonusTotals.hpPct += p.value * 100;
        } else if (p.type === 'BreakDamageAddedRatio' || p.type === 'BreakDamageAddedRatioBase') {
          relicBonusTotals.be += p.value * 100;
        } else if (p.type === 'StatusProbability' || p.type === 'StatusProbabilityBase') {
          relicBonusTotals.ehr += p.value * 100;
        } else if (p.type === 'SPRatioBase') {
          relicBonusTotals.err += p.value * 100;
        }

        if (i > 0) {
          substats.push(formatHsrProp(p.type, p.value));
        }
      }

      const cv = calculateCritValue(pieceCr, pieceCd);
      totalCritValue += cv;

      equipment.push({
        slot,
        setName,
        iconUrl: relIcon,
        rarity: typeof relMeta?.Rarity === 'number' ? relMeta.Rarity : 5,
        level: typeof rel.level === 'number' ? rel.level : 0,
        mainStat,
        substats,
        critValue: cv,
      });
    }

    // Sort HSR relics by slot order
    const slotOrder = ['Head', 'Hands', 'Body', 'Feet', 'Planar Sphere', 'Link Rope'];
    equipment.sort((a, b) => slotOrder.indexOf(a.slot) - slotOrder.indexOf(b.slot));

    const stats: EnkaStatItem[] = [];
    if (relicBonusTotals.cr > 0) {
      stats.push({ label: 'Relic CRIT Rate', value: `+${relicBonusTotals.cr.toFixed(1)}%`, isCrit: true });
    }
    if (relicBonusTotals.cd > 0) {
      stats.push({ label: 'Relic CRIT DMG', value: `+${relicBonusTotals.cd.toFixed(1)}%`, isCrit: true });
    }
    if (relicBonusTotals.spd > 0) {
      stats.push({ label: 'Relic SPD', value: `+${relicBonusTotals.spd.toFixed(1)}` });
    }
    if (relicBonusTotals.atkPct > 0) {
      stats.push({ label: 'Relic ATK%', value: `+${relicBonusTotals.atkPct.toFixed(1)}%` });
    }
    if (relicBonusTotals.hpPct > 0) {
      stats.push({ label: 'Relic HP%', value: `+${relicBonusTotals.hpPct.toFixed(1)}%` });
    }
    if (relicBonusTotals.be > 0) {
      stats.push({ label: 'Relic Break Effect', value: `+${relicBonusTotals.be.toFixed(1)}%` });
    }
    if (relicBonusTotals.ehr > 0) {
      stats.push({ label: 'Relic Effect Hit', value: `+${relicBonusTotals.ehr.toFixed(1)}%` });
    }
    if (relicBonusTotals.err > 0) {
      stats.push({ label: 'Relic Energy Regen', value: `+${relicBonusTotals.err.toFixed(1)}%` });
    }

    characters.push({
      id: avatarId,
      name,
      element,
      path,
      rarity,
      level,
      rank,
      rankPrefix: 'E',
      iconUrl,
      talents: [],
      stats,
      weapon,
      equipment,
      setBonuses: computeSetBonuses(equipment),
      totalCritValue: Math.round(totalCritValue * 10) / 10,
    });
  }

  const warning =
    characters.length === 0
      ? 'Showcase HSR kosong. Pasang karakter di Support / Starfaring Companions di profil in-game lalu coba lagi dalam beberapa menit.'
      : undefined;

  return {
    game: 'hsr',
    uid,
    profileUrl: buildEnkaProfileUrl('hsr', uid),
    cached: false,
    ttl: typeof raw.ttl === 'number' && raw.ttl > 0 ? raw.ttl : 120,
    fetchedAt: Date.now(),
    player,
    characters,
    warning,
  };
}

async function fetchJsonWithTimeout<T>(
  url: string,
  fetchImpl: typeof fetch,
  timeoutMs = 12_000
): Promise<T> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetchImpl(url, {
      headers: { 'User-Agent': ENKA_USER_AGENT, Accept: 'application/json' },
      cache: 'no-store',
      signal: controller.signal,
    });
    if (!res.ok) {
      throw new Error(`HTTP ${res.status}`);
    }
    return (await res.json()) as T;
  } finally {
    clearTimeout(timer);
  }
}

async function loadGenshinMetadata(
  fetchImpl: typeof fetch
): Promise<GenshinMetadataStore | null> {
  if (cachedGenshinMeta && Date.now() - cachedGenshinMeta.fetchedAt < META_CACHE_TTL_MS) {
    return cachedGenshinMeta.data;
  }
  try {
    const [characters, loc] = await Promise.all([
      fetchJsonWithTimeout<GenshinMetadataStore['characters']>(
        `${ENKA_RAW_BASE}/characters.json`,
        fetchImpl
      ),
      fetchJsonWithTimeout<Record<string, Record<string, string>>>(
        `${ENKA_RAW_BASE}/loc.json`,
        fetchImpl
      ),
    ]);
    const data: GenshinMetadataStore = {
      characters,
      locEn: loc.en ?? {},
    };
    cachedGenshinMeta = { fetchedAt: Date.now(), data };
    return data;
  } catch {
    return cachedGenshinMeta?.data ?? null;
  }
}

async function loadHsrMetadata(
  fetchImpl: typeof fetch
): Promise<HsrMetadataStore | null> {
  if (cachedHsrMeta && Date.now() - cachedHsrMeta.fetchedAt < META_CACHE_TTL_MS) {
    return cachedHsrMeta.data;
  }
  try {
    const [characters, weapons, relics, loc] = await Promise.all([
      fetchJsonWithTimeout<HsrMetadataStore['characters']>(
        `${ENKA_RAW_BASE}/hsr/honker_characters.json`,
        fetchImpl
      ),
      fetchJsonWithTimeout<HsrMetadataStore['weapons']>(
        `${ENKA_RAW_BASE}/hsr/honker_weps.json`,
        fetchImpl
      ),
      fetchJsonWithTimeout<HsrMetadataStore['relics']>(
        `${ENKA_RAW_BASE}/hsr/honker_relics.json`,
        fetchImpl
      ),
      fetchJsonWithTimeout<Record<string, Record<string, string>>>(
        `${ENKA_RAW_BASE}/hsr/hsr.json`,
        fetchImpl
      ),
    ]);
    const data: HsrMetadataStore = {
      characters,
      weapons,
      relics,
      locEn: loc.en ?? {},
    };
    cachedHsrMeta = { fetchedAt: Date.now(), data };
    return data;
  } catch {
    return cachedHsrMeta?.data ?? null;
  }
}

export function mapEnkaHttpError(status: number): string {
  if (status === 400) return 'Format UID tidak valid. Pastikan berisi 9–10 angka.';
  if (status === 404) return 'UID tidak ditemukan di server Enka.Network. Cek kembali angka UID dan pilihan game.';
  if (status === 424) return 'Server game sedang maintenance atau baru update. Coba lagi beberapa saat lagi.';
  if (status === 429) return 'Enka.Network sedang membatasi permintaan sementara (rate limit). Tunggu 1 menit lalu coba lagi.';
  if (status === 500 || status === 503) return 'Server Enka.Network sedang sibuk. Coba muat ulang sebentar lagi.';
  return `Gagal mengambil data dari Enka.Network (HTTP ${status}).`;
}

export async function fetchEnkaShowcase(
  game: EnkaGameId,
  rawUid: string,
  options?: {
    fetchImpl?: typeof fetch;
    skipMetadataFetch?: boolean;
  }
): Promise<EnkaShowcaseResponse> {
  const uid = validateEnkaUid(rawUid);
  if (!uid) {
    throw new Error('Format UID tidak valid. Masukkan 9–10 digit angka UID.');
  }

  const fetchImpl = options?.fetchImpl ?? fetch;
  const apiUrl =
    game === 'hsr'
      ? `https://enka.network/api/hsr/uid/${encodeURIComponent(uid)}/`
      : `https://enka.network/api/uid/${encodeURIComponent(uid)}/`;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 15_000);
  let res: Response;
  try {
    res = await fetchImpl(apiUrl, {
      headers: {
        'User-Agent': ENKA_USER_AGENT,
        Accept: 'application/json',
      },
      cache: 'no-store',
      signal: controller.signal,
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Koneksi terputus';
    throw new Error(`Gagal menghubungi Enka.Network: ${msg}`);
  } finally {
    clearTimeout(timer);
  }

  if (!res.ok) {
    throw new Error(mapEnkaHttpError(res.status));
  }

  const raw = (await res.json()) as Record<string, unknown>;

  if (game === 'hsr') {
    const meta = options?.skipMetadataFetch ? null : await loadHsrMetadata(fetchImpl);
    return normalizeHsrEnkaPayload(raw, uid, meta);
  }

  const meta = options?.skipMetadataFetch ? null : await loadGenshinMetadata(fetchImpl);
  return normalizeGenshinEnkaPayload(raw, uid, meta);
}

export interface EnkaBreakpointCheck {
  label: string;
  valueLabel: string;
  status: 'optimal' | 'good' | 'warn';
  note: string;
}

export interface EnkaBuildEvaluation {
  grade: 'S+' | 'S' | 'A' | 'B' | 'C';
  score: number;
  badgeClass: string;
  checks: EnkaBreakpointCheck[];
}

function parseNumericStat(stats: EnkaStatItem[], pattern: RegExp): number | null {
  const found = stats.find((s) => pattern.test(s.label));
  if (!found) return null;
  const cleaned = found.value.replace(/[^0-9.]/g, '');
  const n = Number(cleaned);
  return Number.isFinite(n) ? n : null;
}

/**
 * Memberi nilai build karakter (S+ / S / A / B / C) dari data Enka Showcase
 * berdasarkan Total Crit Value, rasio Crit, Energy Recharge (Genshin), dan
 * SPD Breakpoint MoC (HSR: 120 / 134 / 143 / 160).
 */
export function evaluateEnkaBuild(
  game: EnkaGameId,
  character: EnkaCharacterBuild
): EnkaBuildEvaluation {
  const checks: EnkaBreakpointCheck[] = [];
  let score = 0;

  // 1. Total Crit Value (bobot maks 45 poin)
  const cv = Math.max(0, character.totalCritValue);
  const cvScore = Math.min(45, Math.round((cv / 220) * 45));
  score += cvScore;
  checks.push({
    label: 'Crit Value',
    valueLabel: `${cv} CV`,
    status: cv >= 180 ? 'optimal' : cv >= 130 ? 'good' : 'warn',
    note:
      cv >= 220
        ? 'Relik/Artefak kelas endgame (Godlike).'
        : cv >= 180
          ? 'Build sudah sangat matang untuk endgame.'
          : cv >= 130
            ? 'Cukup kuat; masih ada ruang upgrade substat.'
            : 'CV masih rendah (abaikan jika karakter Support/Break/DoT).',
  });

  // 2. Rasio CRIT Rate vs CRIT DMG (bobot maks 25 poin)
  const cr = parseNumericStat(character.stats, /crit\s*rate/i);
  const cd = parseNumericStat(character.stats, /crit\s*dmg/i);
  if (cr !== null && cd !== null && (cr > 0 || cd > 0)) {
    const ratio = cr > 0 ? cd / cr : 0;
    const isBalanced = cr >= 60 && cr <= 100 && ratio >= 1.6 && ratio <= 2.4;
    const isOvercap = cr > 100;
    const ratioScore = isBalanced ? 25 : cr >= 50 && cd >= 100 ? 18 : 10;
    score += ratioScore;
    checks.push({
      label: 'Rasio Crit',
      valueLabel: `${cr.toFixed(1)}% / ${cd.toFixed(1)}%`,
      status: isBalanced ? 'optimal' : isOvercap ? 'warn' : 'good',
      note: isOvercap
        ? 'CRIT Rate overcap (>100%), sebagian stat terbuang.'
        : isBalanced
          ? 'Rasio mendekati ideal 1:2.'
          : cr < 55
            ? 'CRIT Rate masih agak rendah; prioritaskan CR untuk konsistensi.'
            : 'Rasio cukup oke, bisa diseimbangkan ke 1:2.',
    });
  } else {
    score += 15;
  }

  // 3. Game-specific Breakpoint Check (bobot maks 20 poin)
  if (game === 'hsr') {
    const spd = parseNumericStat(character.stats, /^spd$|^speed$/i);
    if (spd !== null) {
      let spdStatus: EnkaBreakpointCheck['status'] = 'warn';
      let spdNote = 'Di bawah 120 SPD (Base SPD / cocok untuk carry lambat atau dengan AA support).';
      let spdScore = 10;

      if (spd >= 160) {
        spdStatus = 'optimal';
        spdNote = 'Breakpoint 160+ (Hyper-Speed: 4 aksi di 2 cycle pertama MoC).';
        spdScore = 20;
      } else if (spd >= 143) {
        spdStatus = 'optimal';
        spdNote = 'Breakpoint 143+ (Fast: 5 aksi dalam 3 cycle pertama).';
        spdScore = 18;
      } else if (spd >= 134) {
        spdStatus = 'optimal';
        spdNote = 'Breakpoint 134+ (Standar MoC: 2 aksi di Cycle 0).';
        spdScore = 17;
      } else if (spd >= 120) {
        spdStatus = 'good';
        spdNote = 'Breakpoint 120+ (memenuhi syarat aktif Planar Set).';
        spdScore = 14;
      }
      score += spdScore;
      checks.push({
        label: 'SPD Breakpoint',
        valueLabel: `${Math.round(spd)} SPD`,
        status: spdStatus,
        note: spdNote,
      });
    } else {
      score += 12;
    }
  } else {
    const er = parseNumericStat(character.stats, /energy\s*recharge/i);
    if (er !== null) {
      const erStatus: EnkaBreakpointCheck['status'] =
        er >= 140 ? 'optimal' : er >= 120 ? 'good' : 'warn';
      score += er >= 140 ? 20 : er >= 120 ? 15 : 11;
      checks.push({
        label: 'Energy Recharge',
        valueLabel: `${er.toFixed(1)}%`,
        status: erStatus,
        note:
          er >= 180
            ? 'Sangat nyaman untuk rotasi Burst konsisten.'
            : er >= 130
              ? 'ER seimbang untuk kebanyakan tim.'
              : 'ER rendah — pastikan ada battery atau karakter tidak bergantung Burst.',
      });
    } else {
      score += 12;
    }
  }

  // 4. Kelengkapan Equipment (bobot maks 10 poin)
  const expectedPieces = game === 'hsr' ? 6 : 5;
  const equippedCount = character.equipment.length;
  score += Math.min(10, Math.round((equippedCount / expectedPieces) * 10));

  const finalScore = Math.max(0, Math.min(100, score));

  if (finalScore >= 88) {
    return {
      grade: 'S+',
      score: finalScore,
      badgeClass: 'border-amber-400/50 bg-amber-500/20 text-amber-200',
      checks,
    };
  }
  if (finalScore >= 76) {
    return {
      grade: 'S',
      score: finalScore,
      badgeClass: 'border-emerald-400/50 bg-emerald-500/20 text-emerald-200',
      checks,
    };
  }
  if (finalScore >= 62) {
    return {
      grade: 'A',
      score: finalScore,
      badgeClass: 'border-sky-400/50 bg-sky-500/20 text-sky-200',
      checks,
    };
  }
  if (finalScore >= 46) {
    return {
      grade: 'B',
      score: finalScore,
      badgeClass: 'border-slate-600 bg-slate-800/80 text-slate-200',
      checks,
    };
  }
  return {
    grade: 'C',
    score: finalScore,
    badgeClass: 'border-rose-400/50 bg-rose-500/20 text-rose-200',
    checks,
  };
}
