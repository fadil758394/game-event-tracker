import {
  MetaCharacterBuild,
  MetaCharacterEntry,
  MetaTeamEntry,
  MetaTier,
} from '@/types/event';

type CompactHsrRow = [
  id: string,
  name: string,
  rarity: 4 | 5,
  element: string,
  role: 'DPS' | 'Sub-DPS' | 'Amplifier' | 'Sustain',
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

const HSR_CURATED_BUILDS: Record<string, MetaCharacterBuild> = {
  acheron: {
    weapons: ['Along the Passing Shore', 'Boundless Choreo', 'Good Night and Sleep Well'],
    sets: ['4pc Pioneer Diver of Dead Waters', '2pc Izumo Gensei and Takama Divine Realm'],
    mainStats: ['Body: CRIT Rate / DMG', 'Boots: ATK% / SPD', 'Sphere: Lightning DMG% / ATK%', 'Rope: ATK%'],
    substats: ['CRIT Rate / DMG', 'ATK%', 'SPD'],
    skillPriority: 'Ultimate > Talent > Skill > Basic',
    notes: 'T0 Lightning DPS (E0, Debuff). Kumpulkan Slashed Dream dengan cepat lewat rekan debuffer.',
  },
  castorice: {
    weapons: ['Make Farewells More Beautiful', 'Sweat Now, Cry Less', 'Victory In a Blink'],
    sets: ['4pc Poet of Mourning Collapse', '2pc Bone Collection\'s Serene Demesne'],
    mainStats: ['Body: CRIT DMG', 'Boots: HP%', 'Sphere: Quantum DMG% / HP%', 'Rope: HP%'],
    substats: ['CRIT DMG', 'CRIT Rate', 'HP%'],
    skillPriority: 'Memosprite Skill = Skill = Ultimate > Talent',
    notes: 'T0.5 Quantum Remembrance DPS (E0). Jaga SPD rendah (< 95) untuk efek penuh 4pc Poet.',
  },
  hyacine: {
    weapons: ['Long May Rainbows Adorn the Sky', 'Memory\'s Curtain Never Falls'],
    sets: ['4pc Warrior Goddess of Sun and Thunder', '2pc Giant Tree of Rapt Brooding'],
    mainStats: ['Body: Outgoing Healing', 'Boots: SPD', 'Sphere: HP%', 'Rope: Energy Regen Rate'],
    substats: ['SPD (200+)', 'HP%', 'Effect RES'],
    skillPriority: 'Ultimate = Skill = Memosprite Skill',
    notes: 'T0 Sustain Wind Remembrance dengan Max HP buff & heal reaktif tercepat.',
  },
  pearl: {
    weapons: ['Signature 5★ Light Cone', 'Quid Pro Quo / Multiplication'],
    sets: ['4pc Sustain / SPD Set', '2pc Broken Keel / Lushaka'],
    mainStats: ['Body: Outgoing Healing / HP%', 'Boots: SPD', 'Sphere: HP% / DEF%', 'Rope: ERR'],
    substats: ['SPD', 'HP% / DEF%', 'Effect RES'],
    skillPriority: 'Ultimate = Skill > Talent',
    notes: 'T0 Sustain dengan Action Advance, Buff, dan SP-Friendly.',
  },
  'the-herta': {
    weapons: ['Into the Unreachable Veil', 'Today Is Another Peaceful Day', 'The Seriousness of Breakfast'],
    sets: ['4pc Scholar Lost in Erudition', '2pc Izumo Gensei and Takama Divine Realm'],
    mainStats: ['Body: CRIT Rate / DMG', 'Boots: SPD / ATK%', 'Sphere: Ice DMG%', 'Rope: ATK%'],
    substats: ['CRIT Rate (80%+)', 'CRIT DMG', 'ATK%', 'SPD'],
    skillPriority: 'Skill > Ultimate > Talent > Basic',
    notes: 'Wajib dipasangkan dengan 1 Erudition lain untuk +80% CRIT DMG dan stack Interpretation cepat.',
  },
  tribbie: {
    weapons: ['If Time Were a Flower', 'Dance! Dance! Dance! (S5)', 'Meshing Cogs'],
    sets: ['4pc Poet of Mourning Collapse', '2pc Bone Collection\'s Serene Demesne'],
    mainStats: ['Body: CRIT Rate / DMG', 'Boots: HP%', 'Sphere: HP% / Quantum DMG%', 'Rope: ERR / HP%'],
    substats: ['CRIT Rate / DMG', 'HP%'],
    skillPriority: 'Ultimate = Skill > Talent',
    notes: 'T0.5 Quantum Harmony Amplifier dengan All-Type RES PEN + Vulnerability AoE.',
  },
  sunday: {
    weapons: ['A Grounded Ascent', 'But the Battle Isn\'t Over', 'Past and Future'],
    sets: ['4pc Sacerdos\' Relived Ordeal', '2pc Lushaka, the Sunken Seas'],
    mainStats: ['Body: CRIT DMG', 'Boots: SPD', 'Sphere: HP% / DEF%', 'Rope: Energy Regen Rate'],
    substats: ['SPD (-1 di bawah DPS atau 160+)', 'CRIT DMG', 'Effect RES'],
    skillPriority: 'Ultimate = Skill > Talent',
    notes: 'T1 Harmony Amplifier: Action Advance 100% + Summon advance + Energy + 20% CRIT Rate.',
  },
  anaxa: {
    weapons: ['Life Should Be Cast to Flames', 'The Great Cosmic Enterprise'],
    sets: ['4pc Eagle of Twilight Line / Scholar', '2pc Izumo / Rutilant Arena'],
    mainStats: ['Body: CRIT Rate / DMG', 'Boots: SPD', 'Sphere: Wind DMG% / ATK%', 'Rope: ATK% / ERR'],
    substats: ['CRIT Rate / DMG', 'SPD', 'ATK%'],
    skillPriority: 'Skill > Talent > Ultimate',
    notes: 'T1 Wind Erudition DPS & T1.5 Sub-DPS dengan implant Weakness.',
  },
  firefly: {
    weapons: ['Whereabouts Should Dreams Rest', 'On the Fall of an Aeon (S5)'],
    sets: ['4pc Iron Cavalry Against the Scourge', '2pc Forge of the Kalpagni Lantern'],
    mainStats: ['Body: ATK%', 'Boots: SPD', 'Sphere: ATK%', 'Rope: Break Effect'],
    substats: ['Break Effect (360%+ in combat)', 'SPD (154+)', 'ATK%'],
    skillPriority: 'Ultimate > Skill > Talent',
    notes: 'T0.5 Fire Super Break DPS dengan implant Fire Weakness.',
  },
  robin: {
    weapons: ['Flowing Nightglow', 'For Tomorrow\'s Journey', 'Poised to Bloom'],
    sets: ['2pc ATK% + 2pc ATK%', '2pc Lushaka / Vonwacq'],
    mainStats: ['Body: ATK%', 'Boots: ATK%', 'Sphere: ATK% / Physical DMG%', 'Rope: Energy Regen Rate'],
    substats: ['ATK% (4000+)', 'SPD (120+)', 'HP% / DEF%'],
    skillPriority: 'Ultimate > Skill > Talent',
    notes: 'Team-wide 100% Action Advance + massive ATK buff.',
  },
  aventurine: {
    weapons: ['Inherently Unjust Destiny', 'Trend of the Universal Market', 'Concert for Two'],
    sets: ['4pc Knight of Purity Palace', '2pc Broken Keel'],
    mainStats: ['Body: DEF% / CRIT DMG', 'Boots: SPD / DEF%', 'Sphere: DEF%', 'Rope: DEF%'],
    substats: ['DEF% (4000+)', 'SPD (134+)', 'CRIT DMG', 'Effect RES'],
    skillPriority: 'Skill > Talent > Ultimate',
    notes: 'Shielder SP-Friendly & sangat konsisten untuk tim Follow-Up Attack.',
  },
};

const HSR_SECONDARY_ROLES: Record<
  string,
  { role: 'DPS' | 'Sub-DPS' | 'Amplifier' | 'Sustain'; tier: MetaTier; tierNote?: string }[]
> = {
  ashveil: [{ role: 'Sub-DPS', tier: 'T0', tierNote: 'E0 • Buff, SP-Friendly' }],
  sparxie: [{ role: 'Sub-DPS', tier: 'T0', tierNote: 'E0 • SP-Unfriendly' }],
  'trailblazer-elation': [{ role: 'DPS', tier: 'T0.5', tierNote: 'E6' }],
  'march-7th-evernight': [
    { role: 'Sub-DPS', tier: 'T0.5', tierNote: 'E0 • Buff, SP-Friendly' },
  ],
  gilgamesh: [{ role: 'DPS', tier: 'T1', tierNote: 'E0 • Energy, Buff' }],
  anaxa: [{ role: 'Sub-DPS', tier: 'T1.5', tierNote: 'E0 • Debuff' }],
  blade: [{ role: 'Sub-DPS', tier: 'T4', tierNote: 'E0 • SP-Friendly' }],
  argenti: [{ role: 'DPS', tier: 'T5', tierNote: 'E0' }],
};

const HSR_IMAGE_SLUG_OVERRIDES: Record<string, string> = {
  'dan-heng-imbibitor-lunae': 'imbibitor-lunae',
  'march-7th-hunt': 'march-7th-swordmaster',
  'mortenax-blade': 'blade-mortenax',
  'topaz-and-numby': 'topaz',
};

const HSR_TIER_ROWS: CompactHsrRow[] = [
  // T0 — APEX CHARACTERS
  ['acheron', 'Acheron', 5, 'Lightning', 'DPS', 'T0', 'E0 • Debuff'],
  ['ashveil', 'Ashveil', 5, 'Lightning', 'DPS', 'T0', 'E0 • Buff, SP-Friendly'],
  ['aventurine-waveflair', 'Aventurine Waveflair', 5, 'Quantum', 'DPS', 'T0', 'E0'],
  ['evanescia', 'Evanescia', 5, 'Physical', 'DPS', 'T0', 'E0'],
  ['himeko-nova', 'Himeko Nova', 5, 'Fire', 'DPS', 'T0', 'E0 • Energy, Buff'],
  ['silver-wolf-lv-999', 'Silver Wolf • Lv. 999', 5, 'Imaginary', 'DPS', 'T0', 'E0 • Advance, SP-Friendly'],
  ['sparxie', 'Sparxie', 5, 'Fire', 'DPS', 'T0', 'E0 • SP-Unfriendly'],
  ['aha', 'Aha', 5, 'Quantum', 'Amplifier', 'T0', 'E0 • Buff'],
  ['mortenax-blade', 'Mortenax Blade', 5, 'Fire', 'Amplifier', 'T0', 'E0 • Buff, Debuff, SP-Friendly'],
  ['robin-summeretto', 'Robin Summeretto', 5, 'Wind', 'Amplifier', 'T0', 'E0 • Advance, Buff, Energy'],
  ['trailblazer-elation', 'Trailblazer • Elation', 5, 'Lightning', 'Amplifier', 'T0', 'E6 • Buff, SP-Friendly'],
  ['yao-guang', 'Yao Guang', 5, 'Physical', 'Amplifier', 'T0', 'E0 • SP-Friendly'],
  ['hyacine', 'Hyacine', 5, 'Wind', 'Sustain', 'T0', 'E0 • Buff, SP-Unfriendly'],
  ['pearl', 'Pearl', 5, 'Ice', 'Sustain', 'T0', 'E0 • Advance, Buff, SP-Friendly'],

  // T0.5 — APEX CHARACTERS
  ['archer', 'Archer', 5, 'Quantum', 'DPS', 'T0.5', 'E0 • SP-Unfriendly'],
  ['castorice', 'Castorice', 5, 'Quantum', 'DPS', 'T0.5', 'E0 • Advance, SP-Friendly'],
  ['ellen', 'Ellen', 5, 'Ice', 'DPS', 'T0.5', 'E0 • NEW, Advance'],
  ['firefly', 'Firefly', 5, 'Fire', 'DPS', 'T0.5', 'E0 • Advance, Break'],
  ['march-7th-evernight', 'March 7th • Evernight', 5, 'Ice', 'DPS', 'T0.5', 'E0 • Buff, SP-Friendly'],
  ['saber', 'Saber', 5, 'Wind', 'DPS', 'T0.5', 'E0 • Advance'],
  ['gilgamesh', 'Gilgamesh', 5, 'Lightning', 'Sub-DPS', 'T0.5', 'E0 • Energy, Buff'],
  ['rin-tohsaka', 'Rin Tohsaka', 5, 'Quantum', 'Sub-DPS', 'T0.5', 'E0 • Buff, SP-Friendly'],
  ['astra-yao', 'Astra Yao', 5, 'Quantum', 'Amplifier', 'T0.5', 'E0 • NEW, Buff, SP-Friendly'],
  ['cyrene', 'Cyrene', 5, 'Ice', 'Amplifier', 'T0.5', 'E0 • Energy, Buff'],
  ['sparkle', 'Sparkle', 5, 'Quantum', 'Amplifier', 'T0.5', 'E0 • Advance, Buff, SP-Friendly'],
  ['the-dahlia', 'The Dahlia', 5, 'Fire', 'Amplifier', 'T0.5', 'E0 • Break, Buff, SP-Friendly'],
  ['trailblazer-remembrance', 'Trailblazer • Remembrance', 5, 'Ice', 'Amplifier', 'T0.5', 'E6 • Advance, Buff'],
  ['tribbie', 'Tribbie', 5, 'Quantum', 'Amplifier', 'T0.5', 'E0 • Buff'],
  ['welt', 'Welt', 5, 'Imaginary', 'Amplifier', 'T0.5', 'E0 • Debuff, Delay'],
  ['dan-heng-permansor-terrae', 'Dan Heng • Permansor Terrae', 5, 'Physical', 'Sustain', 'T0.5', 'E0 • Buff, SP-Friendly'],
  ['huohuo', 'Huohuo', 5, 'Wind', 'Sustain', 'T0.5', 'E0 • Buff, Energy'],

  // T1 — META CHARACTERS
  ['anaxa', 'Anaxa', 5, 'Wind', 'DPS', 'T1', 'E0 • Debuff'],
  ['hysilens', 'Hysilens', 5, 'Physical', 'DPS', 'T1', 'E0 • DoT, Debuff'],
  ['dan-heng-imbibitor-lunae', 'Dan Heng • Imbibitor Lunae', 5, 'Imaginary', 'DPS', 'T1', 'E0 • SP-Unfriendly'],
  ['phainon', 'Phainon', 5, 'Physical', 'DPS', 'T1', 'E0'],
  ['black-swan', 'Black Swan', 5, 'Wind', 'Sub-DPS', 'T1', 'E0 • Debuff, DoT'],
  ['kafka', 'Kafka', 5, 'Lightning', 'Sub-DPS', 'T1', 'E0 • DoT'],
  ['cerydra', 'Cerydra', 5, 'Wind', 'Amplifier', 'T1', 'E0 • Buff'],
  ['ruan-mei', 'Ruan Mei', 5, 'Ice', 'Amplifier', 'T1', 'E0 • Break, Buff, Delay'],
  ['sunday', 'Sunday', 5, 'Imaginary', 'Amplifier', 'T1', 'E0 • Advance, Buff, Energy'],
  ['tingyun-fugue', 'Tingyun • Fugue', 5, 'Fire', 'Amplifier', 'T1', 'E0 • Break, Buff, Debuff'],
  ['trailblazer-harmony', 'Trailblazer • Harmony', 5, 'Imaginary', 'Amplifier', 'T1', 'E6 • Break, Buff'],
  ['lingsha', 'Lingsha', 5, 'Fire', 'Sustain', 'T1', 'E0 • Break, Debuff'],

  // T1.5 — META CHARACTERS
  ['aglaea', 'Aglaea', 5, 'Lightning', 'DPS', 'T1.5', 'E0 • Advance, SP-Friendly'],
  ['feixiao', 'Feixiao', 5, 'Wind', 'DPS', 'T1.5', 'E0'],
  ['jing-yuan', 'Jing Yuan', 5, 'Lightning', 'DPS', 'T1.5', 'E0'],
  ['mydei', 'Mydei', 5, 'Imaginary', 'DPS', 'T1.5', 'E0 • SP-Friendly'],
  ['seele', 'Seele', 5, 'Quantum', 'DPS', 'T1.5', 'E0 • Advance'],
  ['the-herta', 'The Herta', 5, 'Ice', 'DPS', 'T1.5', 'E0 • Advance, Buff'],
  ['march-7th-hunt', 'March 7th • The Hunt', 4, 'Imaginary', 'Sub-DPS', 'T1.5', 'E6 • Advance, Break, Buff'],
  ['cipher', 'Cipher', 5, 'Quantum', 'Amplifier', 'T1.5', 'E0 • Debuff, SP-Friendly'],
  ['robin', 'Robin', 5, 'Physical', 'Amplifier', 'T1.5', 'E0 • Advance, Buff'],
  ['silver-wolf', 'Silver Wolf', 5, 'Quantum', 'Amplifier', 'T1.5', 'E0 • Debuff'],
  ['aventurine', 'Aventurine', 5, 'Imaginary', 'Sustain', 'T1.5', 'E0 • Debuff, SP-Friendly'],
  ['fu-xuan', 'Fu Xuan', 5, 'Quantum', 'Sustain', 'T1.5', 'E0 • Buff'],
  ['gallagher', 'Gallagher', 4, 'Fire', 'Sustain', 'T1.5', 'E6 • Advance, Break, Debuff'],

  // T2 — META CHARACTERS
  ['boothill', 'Boothill', 5, 'Physical', 'DPS', 'T2', 'E0 • Break'],
  ['rappa', 'Rappa', 5, 'Imaginary', 'DPS', 'T2', 'E0 • Break, SP-Friendly'],
  ['jade', 'Jade', 5, 'Quantum', 'Sub-DPS', 'T2', 'E0 • SP-Friendly'],
  ['asta', 'Asta', 4, 'Fire', 'Amplifier', 'T2', 'E6 • Buff'],
  ['luocha', 'Luocha', 5, 'Imaginary', 'Sustain', 'T2', 'E0 • SP-Friendly'],

  // T3 — OFF-META CHARACTERS
  ['blade', 'Blade', 5, 'Wind', 'DPS', 'T3', 'E0 • SP-Friendly'],
  ['jingliu', 'Jingliu', 5, 'Ice', 'DPS', 'T3', 'E0 • SP-Friendly'],
  ['yunli', 'Yunli', 5, 'Physical', 'DPS', 'T3', 'E0'],
  ['herta', 'Herta', 4, 'Ice', 'Sub-DPS', 'T3', 'E6'],
  ['topaz-and-numby', 'Topaz & Numby', 5, 'Fire', 'Sub-DPS', 'T3', 'E0 • Debuff'],
  ['bronya', 'Bronya', 5, 'Wind', 'Amplifier', 'T3', 'E0 • Advance, Buff'],
  ['bailu', 'Bailu', 5, 'Lightning', 'Sustain', 'T3', 'E0'],
  ['lynx', 'Lynx', 4, 'Quantum', 'Sustain', 'T3', 'E6'],

  // T4 — OFF-META CHARACTERS
  ['clara', 'Clara', 5, 'Physical', 'DPS', 'T4', 'E0'],
  ['himeko', 'Himeko', 5, 'Fire', 'DPS', 'T4', 'E0'],
  ['argenti', 'Argenti', 5, 'Physical', 'Sub-DPS', 'T4', 'E0'],
  ['moze', 'Moze', 4, 'Lightning', 'Sub-DPS', 'T4', 'E6 • Debuff'],
  ['serval', 'Serval', 4, 'Lightning', 'Sub-DPS', 'T4', 'E6 • DoT'],
  ['jiaoqiu', 'Jiaoqiu', 5, 'Fire', 'Amplifier', 'T4', 'E0 • Debuff, DoT'],
  ['tingyun', 'Tingyun', 4, 'Lightning', 'Amplifier', 'T4', 'E6 • Buff, Energy'],
  ['gepard', 'Gepard', 5, 'Ice', 'Sustain', 'T4', 'E0'],

  // T5 — THE FORGOTTEN ONES
  ['arlan', 'Arlan', 4, 'Lightning', 'DPS', 'T5', 'E6'],
  ['dan-heng', 'Dan Heng', 4, 'Wind', 'DPS', 'T5', 'E6 • Advance, Debuff'],
  ['dr-ratio', 'Dr. Ratio', 5, 'Imaginary', 'DPS', 'T5', 'E0 • Debuff'],
  ['hook', 'Hook', 4, 'Fire', 'DPS', 'T5', 'E6'],
  ['luka', 'Luka', 4, 'Physical', 'DPS', 'T5', 'E6 • Break, Debuff'],
  ['misha', 'Misha', 4, 'Ice', 'DPS', 'T5', 'E6 • Debuff'],
  ['qingque', 'Qingque', 4, 'Quantum', 'DPS', 'T5', 'E6 • SP-Unfriendly'],
  ['sushang', 'Sushang', 4, 'Physical', 'DPS', 'T5', 'E6 • Advance, Break'],
  ['trailblazer-destruction', 'Trailblazer • Destruction', 5, 'Physical', 'DPS', 'T5', 'E6'],
  ['xueyi', 'Xueyi', 4, 'Quantum', 'DPS', 'T5', 'E6 • Break'],
  ['yanqing', 'Yanqing', 5, 'Ice', 'DPS', 'T5', 'E0'],
  ['sampo', 'Sampo', 4, 'Wind', 'Sub-DPS', 'T5', 'E6 • Break, Debuff, DoT'],
  ['guinaifen', 'Guinaifen', 4, 'Fire', 'Amplifier', 'T5', 'E6 • Debuff, DoT'],
  ['hanya', 'Hanya', 4, 'Physical', 'Amplifier', 'T5', 'E6 • Buff'],
  ['pela', 'Pela', 4, 'Ice', 'Amplifier', 'T5', 'E6 • Debuff'],
  ['yukong', 'Yukong', 4, 'Imaginary', 'Amplifier', 'T5', 'E6 • Buff'],
  ['march-7th', 'March 7th', 4, 'Ice', 'Sustain', 'T5', 'E6'],
  ['natasha', 'Natasha', 4, 'Physical', 'Sustain', 'T5', 'E6'],
  ['trailblazer-preservation', 'Trailblazer • Preservation', 5, 'Fire', 'Sustain', 'T5', 'E6 • Break, Debuff'],
];

export const HSR_STARTER_CHARACTERS: MetaCharacterEntry[] = HSR_TIER_ROWS.map(
  ([id, name, rarity, element, role, tier, tierNote]) => {
    const imgSlug = HSR_IMAGE_SLUG_OVERRIDES[id] ?? id;
    return {
      id,
      name,
      rarity,
      element,
      role,
      tier,
      tierNote,
      ...(HSR_SECONDARY_ROLES[id]
        ? { secondaryRoles: HSR_SECONDARY_ROLES[id] }
        : {}),
      prydwenSlug: imgSlug,
      imageUrl: `https://cdn.prydwen.gg/images/honkai-star-rail/characters/${imgSlug}_card.webp`,
      build: HSR_CURATED_BUILDS[id] ?? EMPTY_BUILD,
    };
  }
);

export const HSR_STARTER_TEAMS: MetaTeamEntry[] = [
  {
    id: 'castorice-hp-hyper',
    name: 'Castorice HP Hypercarry',
    tier: 'T0',
    archetype: 'Remembrance HP-Drain',
    members: [
      { name: 'Castorice', role: 'DPS' },
      { name: 'Tribbie', role: 'Amplifier' },
      { name: 'Trailblazer • Remembrance', role: 'Support / True DMG' },
      { name: 'Hyacine', role: 'Sustain' },
    ],
    substitutes: 'Hyacine -> Gallagher/Luocha; RMC -> Sunday',
    notes: 'Heal cepat dari Hyacine mengisi charge Newbud Castorice dengan sangat konsisten.',
  },
  {
    id: 'elation-apex-team',
    name: 'Elation Apex Team',
    tier: 'T0',
    archetype: 'Elation Meta',
    members: [
      { name: 'Silver Wolf • Lv. 999', role: 'DPS' },
      { name: 'Aha', role: 'Amplifier' },
      { name: 'Trailblazer • Elation', role: 'Amplifier' },
      { name: 'Pearl', role: 'Sustain' },
    ],
    substitutes: 'Silver Wolf Lv. 999 -> Aventurine Waveflair / Sparxie',
    notes: 'Sinergi penuh karakter Elation dengan Action Advance & SP-Friendly dari Pearl.',
  },
  {
    id: 'the-herta-erudition',
    name: 'The Herta Dual Erudition',
    tier: 'T1',
    archetype: 'AoE / Erudition',
    members: [
      { name: 'The Herta', role: 'DPS' },
      { name: 'Anaxa', role: 'Sub-DPS' },
      { name: 'Tribbie', role: 'Amplifier' },
      { name: 'Hyacine', role: 'Sustain' },
    ],
    substitutes: 'Anaxa -> Jade/Herta; Tribbie -> Robin/Sunday',
    notes: 'Dominan di Pure Fiction, MoC AoE, dan Apocalyptic Shadow.',
  },
];
