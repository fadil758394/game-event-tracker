import {
  MetaCharacterBuild,
  MetaCharacterEntry,
  MetaTeamEntry,
  MetaTier,
} from '@/types/event';

type CompactSilverRow = [
  id: string,
  name: string,
  rarity: 4 | 5,
  element: string,
  role: 'DPS' | 'Stunner' | 'Amplifier' | 'Sustain',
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

const SILVER_CURATED_BUILDS: Record<string, MetaCharacterBuild> = {
  cinderella: {
    weapons: ['The Burning Stone Mystery', 'CRIT / Skill DMG Motive'],
    sets: ['4pc DPS Implement Set + Matching 5★ Epiphany'],
    mainStats: ['CRIT Rate / CRIT DMG', 'ATK%', 'Elemental DMG%'],
    substats: ['CRIT Rate', 'CRIT DMG', 'ATK%'],
    skillPriority: 'Skill = Ultimate > Basic',
    notes: 'T0 Limited Main DPS terbaik di rilis awal Silver Palace. Sinergi puncak dengan Tinsley, Cynthia II, dan Gratia.',
  },
  tinsley: {
    weapons: ['Stun / Impact 5★ Motive'],
    sets: ['Stun Build-up Implement Set + Utility Epiphany'],
    mainStats: ['Impact / Stun', 'CRIT Rate', 'ATK%'],
    substats: ['Impact', 'CRIT Rate / DMG', 'ATK%'],
    skillPriority: 'Skill > Tactical Assault > Ultimate',
    notes: 'T0 Stunner terbaik dengan Stun build-up cepat dan personal damage tinggi.',
  },
  gratia: {
    weapons: ['Sustain / Battery 5★ Motive'],
    sets: ['Healing / Battery Implement Set + Support Epiphany'],
    mainStats: ['HP% / Healing', 'Energy Regen'],
    substats: ['Energy Regen', 'HP%', 'DEF%'],
    skillPriority: 'Ultimate > Skill',
    notes: 'T0 Sustain + Energy Battery + Buffer universal terbaik.',
  },
  detective: {
    weapons: ['Skill DMG / ATK% Motive'],
    sets: ['Gravitas / Skill DMG Implement Set + 5★ Epiphany'],
    mainStats: ['CRIT Rate / DMG', 'Gravitas DMG%', 'ATK%'],
    substats: ['CRIT Rate / DMG', 'ATK%', 'Energy'],
    skillPriority: 'Skill > Ultimate > Basic',
    notes: 'T0.5 DPS gratis (Hero Gravitas Skill DPS), sangat kuat untuk tim Thought Experiment.',
  },
  'cynthia-ii': {
    weapons: ['Team Buff / Energy Motive'],
    sets: ['Support Buff Implement Set + Team Epiphany'],
    mainStats: ['Energy Regen', 'ATK% / Support Stat'],
    substats: ['Energy Regen', 'ATK%', 'HP%'],
    skillPriority: 'Ultimate = Skill',
    notes: 'T0.5 Amplifier universal terbaik untuk menaikkan damage seluruh tim.',
  },
};

const SILVER_TIER_ROWS: CompactSilverRow[] = [
  // T0 — APEX CHARACTERS
  ['cinderella', 'Cinderella', 5, 'Gravitas', 'DPS', 'T0', 'P0'],
  ['tinsley', 'Tinsley', 5, 'Gravitas', 'Stunner', 'T0', 'P0'],
  ['gratia', 'Gratia', 5, 'Glacies', 'Sustain', 'T0', 'P0'],

  // T0.5 — APEX CHARACTERS
  ['detective', 'Detective', 5, 'Gravitas', 'DPS', 'T0.5', 'P0'],
  ['rex', 'Rex', 5, 'Fulmen', 'DPS', 'T0.5', 'P0'],
  ['cordelia', 'Cordelia', 4, 'Radiatio', 'Stunner', 'T0.5', 'P0 • Expert -1'],
  ['cynthia-ii', 'Cynthia II', 5, 'Resonance', 'Amplifier', 'T0.5', 'P0'],
  ['firtho', 'Firtho', 4, 'Glacies', 'Sustain', 'T0.5', 'P0'],

  // T1 — STRONG CHARACTERS
  ['alf', 'Alf', 4, 'Glacies', 'DPS', 'T1', 'P0 • Expert -1'],
  ['susan', 'Susan', 4, 'Gravitas', 'Amplifier', 'T1', 'P0'],
  ['morgane', 'Morgane', 5, 'Ferrugo', 'Amplifier', 'T1', 'P0'],
  ['lorin', 'Lorin', 4, 'Glacies', 'Sustain', 'T1', 'P0'],

  // T1.5 — STRONG CHARACTERS
  ['captain-kaboom', 'Captain Kaboom', 4, 'Ignis', 'DPS', 'T1.5', 'P0 • Watchlist Up'],
  ['grimm', 'Grimm', 4, 'Ferrugo', 'Stunner', 'T1.5', 'P0'],
  ['bentham', 'Bentham', 4, 'Glacies', 'Stunner', 'T1.5', 'P0'],
  ['gucia', 'Gucia', 4, 'Nature', 'Amplifier', 'T1.5', 'P0'],
  ['feys', 'Feys', 4, 'Resonance', 'Amplifier', 'T1.5', 'P0'],

  // T2 — NICHE CHARACTERS
  ['argos', 'Argos', 4, 'Glacies', 'DPS', 'T2', 'P0'],
  ['skink', 'Skink', 4, 'Ferrugo', 'Amplifier', 'T2', 'P0'],

  // T3 — NICHE CHARACTERS
  ['bunsen', 'Bunsen', 4, 'Fulmen', 'Amplifier', 'T3', 'P0'],

  // Upcoming / Phase 2
  ['red-rose', 'Red Rose', 5, 'Ignis', 'Amplifier', 'Unranked', 'Phase 2 (4 Jan)'],
];

const SILVER_PRYDWEN_SLUG_OVERRIDES: Record<string, string> = {
  cinderella: 'ashley',
};

export const SILVER_PALACE_STARTER_CHARACTERS: MetaCharacterEntry[] =
  SILVER_TIER_ROWS.map(([id, name, rarity, element, role, tier, tierNote]) => {
    const slug = SILVER_PRYDWEN_SLUG_OVERRIDES[id] ?? id;
    return {
      id,
      name,
      rarity,
      element,
      role,
      tier,
      tierNote,
      prydwenSlug: slug,
      imageUrl: `https://cdn.prydwen.gg/images/silver-palace/characters/${slug}_card.webp`,
      build: SILVER_CURATED_BUILDS[id] ?? EMPTY_BUILD,
    };
  });

export const SILVER_PALACE_STARTER_TEAMS: MetaTeamEntry[] = [
  {
    id: 'cinderella-best-team',
    name: 'Cinderella Best Team',
    tier: 'T0',
    archetype: 'Premium Carry',
    members: [
      { name: 'Cinderella', role: 'DPS' },
      { name: 'Tinsley', role: 'Stunner' },
      { name: 'Cynthia II', role: 'Amplifier' },
      { name: 'Gratia', role: 'Sustain' },
    ],
    substitutes: 'Gratia -> Firtho (F2P)',
    notes: 'Komposisi rilis terbaik Cinderella: Tinsley cepat memecah Stun, Cynthia II memberi buff, Gratia menjaga Energy & HP.',
  },
  {
    id: 'detective-best-team',
    name: 'Detective Gravitas Team',
    tier: 'T0.5',
    archetype: 'Gravitas Skill DPS',
    members: [
      { name: 'Detective', role: 'DPS' },
      { name: 'Tinsley', role: 'Stunner' },
      { name: 'Susan', role: 'Amplifier' },
      { name: 'Gratia', role: 'Sustain' },
    ],
    substitutes: 'Susan -> Cynthia II; Gratia -> Firtho',
    notes: 'Tim Gravitas standar yang ramah F2P dan kuat untuk membersihkan Thought Experiment.',
  },
];
