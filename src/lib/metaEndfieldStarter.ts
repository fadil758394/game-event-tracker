import {
  MetaCharacterBuild,
  MetaCharacterEntry,
  MetaTeamEntry,
  MetaTier,
} from '@/types/event';

type CompactEndfieldRow = [
  id: string,
  name: string,
  rarity: 4 | 5 | 6,
  element: string,
  role: 'Damage' | 'Enabler' | 'Buffer',
  tier: MetaTier,
  tierNote: string,
];

const EMPTY_BUILD: MetaCharacterBuild = {
  weapons: [],
  sets: [],
  mainStats: [],
  substats: [],
  skillPriority: '',
  notes: '',
};

const ENDFIELD_CURATED_BUILDS: Record<string, MetaCharacterBuild> = {
  arcane: {
    weapons: ['Signature Electric Weapon', 'CRIT / Intellect Weapon'],
    sets: ['Electric / Arts DMG Gear Set'],
    mainStats: ['Primary: Intellect (Damage) / Will (Enabler)'],
    substats: ['CRIT Rate / DMG', 'ATK%', 'Ultimate Gain Efficiency'],
    skillPriority: 'Ultimate >= Battle Skill > Combo Skill',
    notes: 'T0 Damage (INT Form) sekaligus T0 Enabler (WILL Form). Unit paling fleksibel di endgame Endfield.',
  },
  rossi: {
    weapons: ['Signature Physical Sword', 'CRIT / ATK% Sword'],
    sets: ['Physical / Combo Gear Set'],
    mainStats: ['Primary: Strength / Agility', 'Focus: Physical DMG'],
    substats: ['CRIT Rate / DMG', 'ATK%', 'Combo Skill DMG'],
    skillPriority: 'Battle Skill = Combo Skill > Ultimate',
    notes: 'T0 Physical Damage Carry, inti dari tim Rossi Core.',
  },
  gilberta: {
    weapons: ['Ultimate Gain / Support Arts Unit'],
    sets: ['Frontiers Set (Team Buff / SP Recovery)'],
    mainStats: ['Primary: Will / Intellect', 'Focus: Ultimate Gain & Buff Uptime'],
    substats: ['Ultimate Gain Efficiency', 'Skill Haste', 'ATK%'],
    skillPriority: 'Ultimate > Combo Skill > Battle Skill',
    notes: 'T0 Buffer & CC serbaguna untuk hampir semua tim top-tier.',
  },
  kay: {
    weapons: ['Sweet Deal (P0/P5)', 'SP Recovery / Ultimate Gain Weapon'],
    sets: ['Frontiers Set (Armor + Gloves + Kits)'],
    mainStats: ['Primary: Intellect / Will', 'Focus: Combo CD & SP Recovery'],
    substats: ['Ultimate Gain Efficiency', 'Combo Skill Cooldown', 'ATK%'],
    skillPriority: 'Combo Skill > Ultimate > Battle Skill',
    notes: 'T0 Buffer: cooldown Combo Skill rendah membuat uptime buff Frontiers hampir 100%.',
  },
  laevatain: {
    weapons: ['Signature Heat Sword', 'High ATK / CRIT Sword'],
    sets: ['Heat / Skill DMG Gear Set'],
    mainStats: ['Primary: Intellect / Strength', 'Focus: Heat DMG & Skill DMG'],
    substats: ['ATK%', 'CRIT Rate / DMG', 'Ultimate Gain Efficiency'],
    skillPriority: 'Ultimate >= Battle Skill > Combo Skill > Basic',
    notes: 'T0.5 Heat Hypercarry dengan burst AoE tinggi.',
  },
  yvonne: {
    weapons: ['Signature Cryo Handcannon', 'CRIT / Skill DMG Handcannon'],
    sets: ['Cryo / CRIT Gear Set'],
    mainStats: ['Primary: Intellect / Agility', 'Focus: Cryo DMG & CRIT'],
    substats: ['CRIT Rate / DMG', 'ATK%', 'Ultimate Gain Efficiency'],
    skillPriority: 'Ultimate > Battle Skill > Combo Skill',
    notes: 'T0.5 Cryo Ranged Hypercarry unggulan di Umbral Monument.',
  },
};

const ENDFIELD_SECONDARY_ROLES: Record<
  string,
  { role: 'Damage' | 'Enabler' | 'Buffer'; tier: MetaTier; tierNote?: string }[]
> = {
  arcane: [{ role: 'Enabler', tier: 'T0', tierNote: 'WILL Form' }],
  'argent-flow': [{ role: 'Enabler', tier: 'T0', tierNote: 'P0' }],
  si: [{ role: 'Buffer', tier: 'T0', tierNote: 'P0' }],
};

const ENDFIELD_TIER_ROWS: CompactEndfieldRow[] = [
  // T0
  ['arcane', 'Arcane', 6, 'Electric', 'Damage', 'T0', 'INT Form'],
  ['argent-flow', 'Argent Flow', 6, 'Physical', 'Damage', 'T0', 'P0'],
  ['last-rite', 'Last Rite', 6, 'Cryo', 'Damage', 'T0', 'Expert'],
  ['mi-fu', 'Mi Fu', 6, 'Cryo', 'Damage', 'T0', 'P0'],
  ['rossi', 'Rossi', 6, 'Physical', 'Damage', 'T0', 'Watchlist Down'],
  ['si', 'Si', 6, 'Nature', 'Damage', 'T0', 'P0'],
  ['typhoeus', 'Typhoeus', 6, 'Heat', 'Damage', 'T0', 'P0'],
  ['zhuang-fangyi', 'Zhuang Fangyi', 6, 'Electric', 'Damage', 'T0', 'P0'],
  ['camille', 'Camille', 6, 'Electric', 'Enabler', 'T0', 'P0'],
  ['tangtang', 'Tangtang', 6, 'Cryo', 'Enabler', 'T0', 'P0'],
  ['gilberta', 'Gilberta', 6, 'Nature', 'Buffer', 'T0', 'P0'],
  ['liino', 'Liino', 6, 'Nature', 'Buffer', 'T0', 'P0'],
  ['perlica', 'Perlica', 5, 'Electric', 'Buffer', 'T0', 'Watchlist Down'],
  ['pogranichnik', 'Pogranichnik', 6, 'Physical', 'Buffer', 'T0', 'P0'],
  ['xaihi', 'Xaihi', 5, 'Cryo', 'Buffer', 'T0', 'P0'],

  // T0.5
  ['avywenna', 'Avywenna', 5, 'Electric', 'Damage', 'T0.5', 'P0'],
  ['laevatain', 'Laevatain', 6, 'Heat', 'Damage', 'T0.5', 'P0'],
  ['yvonne', 'Yvonne', 6, 'Cryo', 'Damage', 'T0.5', 'P0'],
  ['chen-qianyu', 'Chen Qianyu', 5, 'Physical', 'Enabler', 'T0.5', 'P0'],
  ['kay', 'Kay', 6, 'Heat', 'Enabler', 'T0.5', 'P0'],
  ['ardelia', 'Ardelia', 6, 'Nature', 'Buffer', 'T0.5', 'Watchlist Down'],

  // T1
  ['da-pan', 'Da Pan', 5, 'Physical', 'Damage', 'T1', 'P0'],
  ['endministrator', 'Endministrator', 6, 'Physical', 'Damage', 'T1', 'Free'],
  ['alesh', 'Alesh', 5, 'Cryo', 'Enabler', 'T1', 'P0'],
  ['arclight', 'Arclight', 5, 'Electric', 'Enabler', 'T1', 'P0'],
  ['lifeng', 'Lifeng', 6, 'Physical', 'Enabler', 'T1', 'P0'],
  ['wulfgard', 'Wulfgard', 5, 'Heat', 'Enabler', 'T1', 'P0'],
  ['akekuri', 'Akekuri', 4, 'Heat', 'Buffer', 'T1', 'P0'],
  ['antal', 'Antal', 4, 'Electric', 'Buffer', 'T1', 'P0'],
  ['mimino', 'Mimino', 5, 'Heat', 'Buffer', 'T1', 'NEW'],

  // T1.5
  ['ember', 'Ember', 6, 'Heat', 'Enabler', 'T1.5', 'P0'],
  ['estella', 'Estella', 4, 'Cryo', 'Enabler', 'T1.5', 'P0'],
  ['fluorite', 'Fluorite', 4, 'Nature', 'Enabler', 'T1.5', 'P0'],
  ['purrchena', 'Purrchena', 5, 'Electric', 'Enabler', 'T1.5', 'P0'],
  ['snowshine', 'Snowshine', 5, 'Cryo', 'Enabler', 'T1.5', 'P0'],

  // T2
  ['catcher', 'Catcher', 4, 'Physical', 'Enabler', 'T2', 'P0'],
];

export const ENDFIELD_STARTER_CHARACTERS: MetaCharacterEntry[] =
  ENDFIELD_TIER_ROWS.map(([id, name, rarity, element, role, tier, tierNote]) => ({
    id,
    name,
    rarity,
    element,
    role,
    tier,
    tierNote,
    ...(ENDFIELD_SECONDARY_ROLES[id]
      ? { secondaryRoles: ENDFIELD_SECONDARY_ROLES[id] }
      : {}),
    prydwenSlug: id,
    imageUrl: `https://cdn.prydwen.gg/images/arknights-endfield/characters/${id}_card.webp`,
    build: ENDFIELD_CURATED_BUILDS[id] ?? EMPTY_BUILD,
  }));

export const ENDFIELD_STARTER_TEAMS: MetaTeamEntry[] = [
  {
    id: 'arcane-hyper',
    name: 'Arcane Hyper',
    tier: 'T0',
    archetype: 'Electric Hypercarry',
    members: [
      { name: 'Arcane', role: 'Damage' },
      { name: 'Perlica', role: 'Enabler' },
      { name: 'Camille', role: 'Buffer' },
      { name: 'Gilberta', role: 'Buffer' },
    ],
    substitutes: 'Perlica -> Arclight; Camille -> Kay',
    notes: 'Tim Electric top-tier dengan scaling Ultimate cepat di Umbral Monument.',
  },
  {
    id: 'rossi-core',
    name: 'Rossi Core',
    tier: 'T0',
    archetype: 'Physical / Hybrid Core',
    members: [
      { name: 'Rossi', role: 'Damage' },
      { name: 'Wulfgard', role: 'Enabler' },
      { name: 'Endministrator', role: 'Damage / Stagger' },
      { name: 'Gilberta', role: 'Buffer' },
    ],
    substitutes: 'Gilberta -> Ardelia/Kay',
    notes: 'Sinergi Combo Skill berantai cepat dengan Stagger tinggi.',
  },
  {
    id: 'laevatain-hyper',
    name: 'Laevatain Hyper',
    tier: 'T0.5',
    archetype: 'Heat Hypercarry',
    members: [
      { name: 'Laevatain', role: 'Damage' },
      { name: 'Wulfgard', role: 'Enabler' },
      { name: 'Kay', role: 'Buffer' },
      { name: 'Gilberta', role: 'Buffer' },
    ],
    substitutes: 'Wulfgard -> Akekuri/Mimino',
    notes: 'Memaksimalkan jendela burst Ultimate Laevatain dengan uptime buff Frontiers dari Kay.',
  },
];
