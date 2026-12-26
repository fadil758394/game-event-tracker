import {
  GameId,
  GameMetaGuide,
  MetaCharacterBuild,
  MetaCharacterEntry,
  MetaTeamEntry,
  MetaTeamMember,
  MetaTier,
} from '@/types/event';

export const META_TIERS: MetaTier[] = [
  'T0',
  'T0.5',
  'T1',
  'T1.5',
  'T2',
  'T3',
  'Unranked',
];

export const META_TIER_STYLES: Record<
  MetaTier,
  { badge: string; rowBorder: string; labelBg: string; labelText: string }
> = {
  T0: {
    badge: 'bg-rose-500/20 text-rose-200 border-rose-400/50',
    rowBorder: 'border-rose-500/35',
    labelBg: 'bg-gradient-to-br from-rose-500/30 to-red-600/20',
    labelText: 'text-rose-200',
  },
  'T0.5': {
    badge: 'bg-orange-500/20 text-orange-200 border-orange-400/50',
    rowBorder: 'border-orange-500/35',
    labelBg: 'bg-gradient-to-br from-orange-500/30 to-amber-600/20',
    labelText: 'text-orange-200',
  },
  T1: {
    badge: 'bg-amber-500/20 text-amber-200 border-amber-400/50',
    rowBorder: 'border-amber-500/30',
    labelBg: 'bg-gradient-to-br from-amber-500/25 to-yellow-600/15',
    labelText: 'text-amber-200',
  },
  'T1.5': {
    badge: 'bg-emerald-500/20 text-emerald-200 border-emerald-400/50',
    rowBorder: 'border-emerald-500/30',
    labelBg: 'bg-gradient-to-br from-emerald-500/25 to-teal-600/15',
    labelText: 'text-emerald-200',
  },
  T2: {
    badge: 'bg-sky-500/20 text-sky-200 border-sky-400/45',
    rowBorder: 'border-sky-500/25',
    labelBg: 'bg-gradient-to-br from-sky-500/20 to-blue-600/15',
    labelText: 'text-sky-200',
  },
  T3: {
    badge: 'bg-slate-500/20 text-slate-300 border-slate-400/40',
    rowBorder: 'border-slate-700/80',
    labelBg: 'bg-slate-800/70',
    labelText: 'text-slate-300',
  },
  Unranked: {
    badge: 'bg-slate-800/80 text-slate-400 border-slate-700',
    rowBorder: 'border-slate-800',
    labelBg: 'bg-slate-900/80',
    labelText: 'text-slate-400',
  },
};

export interface PrydwenGameMeta {
  slug: string;
  tierListPath: string;
  teamListPath: string;
  charactersPath: string;
  weaponLabel: string;
  setLabel: string;
  skillLabel: string;
  defaultRoles: string[];
}

export const PRYDWEN_GAME_META: Record<GameId, PrydwenGameMeta> = {
  genshin: {
    slug: 'genshin-impact',
    tierListPath: '/genshin-impact/tier-list',
    teamListPath: '/genshin-impact/tier-list',
    charactersPath: '/genshin-impact/characters',
    weaponLabel: 'Weapon Terbaik',
    setLabel: 'Artifact Set',
    skillLabel: 'Prioritas Talent',
    defaultRoles: ['DPS', 'Sub-DPS', 'Support', 'Sustain'],
  },
  hsr: {
    slug: 'star-rail',
    tierListPath: '/star-rail/tier-list',
    teamListPath: '/star-rail/memory-of-chaos',
    charactersPath: '/star-rail/characters',
    weaponLabel: 'Light Cone Terbaik',
    setLabel: 'Relic & Planar Set',
    skillLabel: 'Prioritas Trace',
    defaultRoles: ['DPS', 'Sub-DPS', 'Amplifier', 'Sustain'],
  },
  endfield: {
    slug: 'arknights-endfield',
    tierListPath: '/arknights-endfield/tier-list',
    teamListPath: '/arknights-endfield/team-tier-list',
    charactersPath: '/arknights-endfield/characters',
    weaponLabel: 'Weapon Terbaik',
    setLabel: 'Gear Set',
    skillLabel: 'Prioritas Skill',
    defaultRoles: ['DPS', 'Sub-DPS', 'Support', 'Sustain'],
  },
  silver_palace: {
    slug: 'silver-palace',
    tierListPath: '/silver-palace/tier-list',
    teamListPath: '/silver-palace/team-tier-list',
    charactersPath: '/silver-palace/characters',
    weaponLabel: 'Motive Terbaik',
    setLabel: 'Implements & Epiphany',
    skillLabel: 'Prioritas Skill',
    defaultRoles: ['Main DPS', 'Sub-DPS', 'Stun', 'Support', 'Sustain'],
  },
};

export function slugifyMetaId(value: string): string {
  return value
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 64);
}

export function getPrydwenGameUrl(gameId: GameId): string {
  return `https://www.prydwen.gg/${PRYDWEN_GAME_META[gameId].slug}`;
}

export function getPrydwenTierListUrl(gameId: GameId): string {
  return `https://www.prydwen.gg${PRYDWEN_GAME_META[gameId].tierListPath}`;
}

export function getPrydwenTeamUrl(gameId: GameId): string {
  return `https://www.prydwen.gg${PRYDWEN_GAME_META[gameId].teamListPath}`;
}

export function getPrydwenCharactersUrl(gameId: GameId): string {
  return `https://www.prydwen.gg${PRYDWEN_GAME_META[gameId].charactersPath}`;
}

export function getPrydwenCharacterUrl(gameId: GameId, slugOrName: string): string {
  const slug = slugifyMetaId(slugOrName);
  if (!slug) return getPrydwenCharactersUrl(gameId);
  return `https://www.prydwen.gg/${PRYDWEN_GAME_META[gameId].slug}/characters/${slug}`;
}

const VALID_TIER_SET = new Set<string>(META_TIERS);

export function normalizeMetaTier(raw: unknown): MetaTier {
  if (typeof raw !== 'string') return 'Unranked';
  const cleaned = raw.trim().toUpperCase().replace(/\s+/g, '');
  if (VALID_TIER_SET.has(cleaned)) return cleaned as MetaTier;
  if (cleaned === 'S+' || cleaned === 'SS' || cleaned === 'APEX' || cleaned === '0') {
    return 'T0';
  }
  if (cleaned === 'S' || cleaned === '0.5') return 'T0.5';
  if (cleaned === 'A+' || cleaned === 'A' || cleaned === '1') return 'T1';
  if (cleaned === 'A-' || cleaned === '1.5') return 'T1.5';
  if (cleaned === 'B' || cleaned === '2') return 'T2';
  if (cleaned === 'C' || cleaned === 'D' || cleaned === '3') return 'T3';
  return 'Unranked';
}

function sanitizeStringList(raw: unknown, maxItems = 8, maxLen = 120): string[] {
  if (!Array.isArray(raw)) return [];
  const out: string[] = [];
  for (const item of raw) {
    if (typeof item !== 'string') continue;
    const trimmed = item.trim().slice(0, maxLen);
    if (trimmed && !out.includes(trimmed)) {
      out.push(trimmed);
    }
    if (out.length >= maxItems) break;
  }
  return out;
}

function sanitizeOptionalUrl(raw: unknown, maxLen = 500): string {
  if (typeof raw !== 'string') return '';
  const trimmed = raw.trim().slice(0, maxLen);
  if (!trimmed) return '';
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  return '';
}

export function sanitizeMetaBuild(raw: unknown): MetaCharacterBuild {
  const src =
    raw && typeof raw === 'object' ? (raw as Partial<MetaCharacterBuild>) : {};
  return {
    weapons: sanitizeStringList(src.weapons, 8, 120),
    sets: sanitizeStringList(src.sets, 8, 120),
    mainStats: sanitizeStringList(src.mainStats, 8, 120),
    substats: sanitizeStringList(src.substats, 8, 80),
    skillPriority:
      typeof src.skillPriority === 'string'
        ? src.skillPriority.trim().slice(0, 200)
        : '',
    notes: typeof src.notes === 'string' ? src.notes.trim().slice(0, 1000) : '',
  };
}

export function sanitizeMetaCharacter(raw: unknown): MetaCharacterEntry | null {
  if (!raw || typeof raw !== 'object') return null;
  const src = raw as Partial<MetaCharacterEntry>;
  const name = typeof src.name === 'string' ? src.name.trim().slice(0, 80) : '';
  if (!name) return null;

  const id =
    typeof src.id === 'string' && src.id.trim()
      ? slugifyMetaId(src.id)
      : slugifyMetaId(name);
  if (!id) return null;

  const rarityNum = Number(src.rarity);
  const rarity =
    Number.isFinite(rarityNum) && rarityNum >= 3 && rarityNum <= 6
      ? Math.round(rarityNum)
      : 5;

  const element =
    typeof src.element === 'string' && src.element.trim()
      ? src.element.trim().slice(0, 40)
      : 'Unknown';
  const role =
    typeof src.role === 'string' && src.role.trim()
      ? src.role.trim().slice(0, 40)
      : 'DPS';
  const weaponType =
    typeof src.weaponType === 'string'
      ? src.weaponType.trim().slice(0, 40)
      : '';
  const tierNote =
    typeof src.tierNote === 'string' ? src.tierNote.trim().slice(0, 60) : '';
  const prydwenSlug =
    typeof src.prydwenSlug === 'string' && src.prydwenSlug.trim()
      ? slugifyMetaId(src.prydwenSlug)
      : id;
  const imageUrl = sanitizeOptionalUrl(src.imageUrl, 500);

  return {
    id,
    name,
    rarity,
    element,
    role,
    ...(weaponType ? { weaponType } : {}),
    tier: normalizeMetaTier(src.tier),
    ...(tierNote ? { tierNote } : {}),
    prydwenSlug,
    ...(imageUrl ? { imageUrl } : {}),
    build: sanitizeMetaBuild(src.build),
  };
}

export function sanitizeMetaTeam(raw: unknown): MetaTeamEntry | null {
  if (!raw || typeof raw !== 'object') return null;
  const src = raw as Partial<MetaTeamEntry>;
  const name = typeof src.name === 'string' ? src.name.trim().slice(0, 100) : '';
  if (!name) return null;

  const id =
    typeof src.id === 'string' && src.id.trim()
      ? slugifyMetaId(src.id)
      : slugifyMetaId(name);
  if (!id) return null;

  const members: MetaTeamMember[] = [];
  if (Array.isArray(src.members)) {
    for (const m of src.members as unknown[]) {
      if (typeof m === 'string') {
        const memberName = m.trim().slice(0, 60);
        if (memberName) members.push({ name: memberName, role: 'Member' });
      } else if (m && typeof m === 'object') {
        const obj = m as Partial<MetaTeamMember>;
        const memberName =
          typeof obj.name === 'string' ? obj.name.trim().slice(0, 60) : '';
        const memberRole =
          typeof obj.role === 'string' && obj.role.trim()
            ? obj.role.trim().slice(0, 40)
            : 'Member';
        if (memberName) members.push({ name: memberName, role: memberRole });
      }
      if (members.length >= 4) break;
    }
  }

  if (members.length === 0) return null;

  const archetype =
    typeof src.archetype === 'string' && src.archetype.trim()
      ? src.archetype.trim().slice(0, 60)
      : 'Meta Comp';
  const substitutes =
    typeof src.substitutes === 'string'
      ? src.substitutes.trim().slice(0, 240)
      : '';
  const notes =
    typeof src.notes === 'string' ? src.notes.trim().slice(0, 600) : '';

  return {
    id,
    name,
    tier: normalizeMetaTier(src.tier),
    archetype,
    members,
    ...(substitutes ? { substitutes } : {}),
    ...(notes ? { notes } : {}),
  };
}

export function sanitizeGameMetaGuide(
  gameId: GameId,
  raw: unknown,
  fallbackUpdatedAt = 0
): GameMetaGuide {
  const src =
    raw && typeof raw === 'object' ? (raw as Partial<GameMetaGuide>) : {};

  const charMap = new Map<string, MetaCharacterEntry>();
  if (Array.isArray(src.characters)) {
    for (const item of src.characters) {
      const clean = sanitizeMetaCharacter(item);
      if (clean) charMap.set(clean.id, clean);
      if (charMap.size >= 250) break;
    }
  }

  const teamMap = new Map<string, MetaTeamEntry>();
  if (Array.isArray(src.teams)) {
    for (const item of src.teams) {
      const clean = sanitizeMetaTeam(item);
      if (clean) teamMap.set(clean.id, clean);
      if (teamMap.size >= 100) break;
    }
  }

  return {
    gameId,
    sourceLabel:
      typeof src.sourceLabel === 'string' && src.sourceLabel.trim()
        ? src.sourceLabel.trim().slice(0, 80)
        : 'Prydwen.gg + Kurasi Pribadi',
    sourceVersion:
      typeof src.sourceVersion === 'string' && src.sourceVersion.trim()
        ? src.sourceVersion.trim().slice(0, 80)
        : 'Des 2026',
    characters: Array.from(charMap.values()),
    teams: Array.from(teamMap.values()),
    updatedAt:
      typeof src.updatedAt === 'number' && Number.isFinite(src.updatedAt)
        ? src.updatedAt
        : fallbackUpdatedAt,
  };
}

export interface ParsedMetaImport {
  sourceLabel?: string;
  sourceVersion?: string;
  characters: MetaCharacterEntry[];
  teams: MetaTeamEntry[];
}

export function parseMetaImportPayload(jsonText: string): {
  ok: true;
  data: ParsedMetaImport;
} | {
  ok: false;
  error: string;
} {
  let parsed: unknown;
  try {
    parsed = JSON.parse(jsonText);
  } catch {
    return {
      ok: false,
      error: 'Format JSON tidak valid. Pastikan seluruh teks JSON tersalin lengkap.',
    };
  }

  if (!parsed || typeof parsed !== 'object') {
    return {
      ok: false,
      error: 'Payload JSON harus berupa objek atau array karakter/tim.',
    };
  }

  // Mendukung array langsung (dianggap daftar karakter)
  if (Array.isArray(parsed)) {
    const characters = parsed
      .map((item) => sanitizeMetaCharacter(item))
      .filter((item): item is MetaCharacterEntry => item !== null)
      .slice(0, 250);
    if (characters.length === 0) {
      return {
        ok: false,
        error: 'Tidak ada data karakter valid yang ditemukan di dalam array JSON.',
      };
    }
    return { ok: true, data: { characters, teams: [] } };
  }

  const obj = parsed as Record<string, unknown>;
  const rawChars = Array.isArray(obj.characters) ? obj.characters : [];
  const rawTeams = Array.isArray(obj.teams) ? obj.teams : [];

  const charMap = new Map<string, MetaCharacterEntry>();
  for (const item of rawChars) {
    const clean = sanitizeMetaCharacter(item);
    if (clean) charMap.set(clean.id, clean);
    if (charMap.size >= 250) break;
  }

  const teamMap = new Map<string, MetaTeamEntry>();
  for (const item of rawTeams) {
    const clean = sanitizeMetaTeam(item);
    if (clean) teamMap.set(clean.id, clean);
    if (teamMap.size >= 100) break;
  }

  if (charMap.size === 0 && teamMap.size === 0) {
    return {
      ok: false,
      error:
        'JSON tidak mengandung field "characters" atau "teams" yang valid.',
    };
  }

  return {
    ok: true,
    data: {
      sourceLabel:
        typeof obj.sourceLabel === 'string' && obj.sourceLabel.trim()
          ? obj.sourceLabel.trim().slice(0, 80)
          : undefined,
      sourceVersion:
        typeof obj.sourceVersion === 'string' && obj.sourceVersion.trim()
          ? obj.sourceVersion.trim().slice(0, 80)
          : undefined,
      characters: Array.from(charMap.values()),
      teams: Array.from(teamMap.values()),
    },
  };
}

export function mergeGameMetaGuide(
  existing: GameMetaGuide,
  incoming: ParsedMetaImport,
  mode: 'merge' | 'replace',
  nowMs: number
): GameMetaGuide {
  if (mode === 'replace') {
    return {
      gameId: existing.gameId,
      sourceLabel: incoming.sourceLabel || existing.sourceLabel,
      sourceVersion: incoming.sourceVersion || existing.sourceVersion,
      characters:
        incoming.characters.length > 0
          ? incoming.characters.slice(0, 250)
          : existing.characters,
      teams:
        incoming.teams.length > 0
          ? incoming.teams.slice(0, 100)
          : existing.teams,
      updatedAt: nowMs,
    };
  }

  const charMap = new Map<string, MetaCharacterEntry>(
    existing.characters.map((c) => [c.id, c])
  );
  for (const inc of incoming.characters) {
    const prev = charMap.get(inc.id);
    if (!prev) {
      charMap.set(inc.id, inc);
    } else {
      // Gabungkan: pertahankan build lama jika payload import tidak menyertakan detail build
      const hasIncomingBuild =
        inc.build.weapons.length > 0 ||
        inc.build.sets.length > 0 ||
        inc.build.mainStats.length > 0 ||
        inc.build.substats.length > 0 ||
        Boolean(inc.build.skillPriority) ||
        Boolean(inc.build.notes);

      charMap.set(inc.id, {
        ...prev,
        ...inc,
        element: inc.element !== 'Unknown' ? inc.element : prev.element,
        role: inc.role || prev.role,
        tier: inc.tier !== 'Unranked' ? inc.tier : prev.tier,
        imageUrl: inc.imageUrl || prev.imageUrl,
        build: hasIncomingBuild
          ? {
              weapons:
                inc.build.weapons.length > 0
                  ? inc.build.weapons
                  : prev.build.weapons,
              sets:
                inc.build.sets.length > 0 ? inc.build.sets : prev.build.sets,
              mainStats:
                inc.build.mainStats.length > 0
                  ? inc.build.mainStats
                  : prev.build.mainStats,
              substats:
                inc.build.substats.length > 0
                  ? inc.build.substats
                  : prev.build.substats,
              skillPriority:
                inc.build.skillPriority || prev.build.skillPriority,
              notes: inc.build.notes || prev.build.notes,
            }
          : prev.build,
      });
    }
    if (charMap.size >= 250) break;
  }

  const teamMap = new Map<string, MetaTeamEntry>(
    existing.teams.map((t) => [t.id, t])
  );
  for (const inc of incoming.teams) {
    teamMap.set(inc.id, inc);
    if (teamMap.size >= 100) break;
  }

  return {
    gameId: existing.gameId,
    sourceLabel: incoming.sourceLabel || existing.sourceLabel,
    sourceVersion: incoming.sourceVersion || existing.sourceVersion,
    characters: Array.from(charMap.values()).slice(0, 250),
    teams: Array.from(teamMap.values()).slice(0, 100),
    updatedAt: nowMs,
  };
}

export type PrydwenExtractorMode =
  | 'tier_and_builds'
  | 'single_character'
  | 'tier_only';

/**
 * Snippet JavaScript siap-salin yang dijalankan pengguna sendiri di DevTools Console
 * browser pribadi saat membuka halaman prydwen.gg.
 * - Mode 'tier_and_builds': Ekstrak Tier List (Tier, Role, Element, Rarity, Note) +
 *   otomatis fetch halaman detail build & tim untuk top 25 karakter teratas (same-origin).
 * - Mode 'single_character': Ekstrak build lengkap & tim dari halaman karakter yang sedang dibuka.
 * - Mode 'tier_only': Ekstrak cepat Tier List / Team List dari halaman saat ini tanpa fetch tambahan.
 */
export function buildPrydwenExtractorSnippet(
  gameId: GameId,
  mode: PrydwenExtractorMode = 'tier_and_builds'
): string {
  const slug = PRYDWEN_GAME_META[gameId].slug;
  const fetchLimit = mode === 'tier_and_builds' ? 25 : 0;

  return `(async () => {
  const slug = '${slug}';
  const MODE = '${mode}';
  const FETCH_BUILDS_LIMIT = ${fetchLimit};

  const ELEMENTS = [
    'Pyro','Hydro','Cryo','Electro','Anemo','Geo','Dendro',
    'Quantum','Imaginary','Physical','Fire','Ice','Lightning','Wind',
    'Heat','Nature','Electric','Gravitas','Glacies','Ferrugo','Resonance'
  ];
  const ROLES = [
    'Main DPS','Sub-DPS','Sub DPS','Crit DPS','Anomaly DPS','DPS',
    'Amplifier','Support','Sustain','Healer','Stun','Tank','Debuffer','Specialist'
  ];
  const SKIP_IDS = new Set([
    'rarity','element','weapon','path','role','class','attribute','faction','type','all'
  ]);

  const clean = (s) => (s || '').replace(/\\s+/g, ' ').trim();
  const slugify = (s) => clean(s).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
  const titleFromSlug = (s) => s.split('-').filter(Boolean).map((w) => w.charAt(0).toUpperCase() + w.slice(1)).join(' ');

  // Gabungkan semua text node dengan spasi agar "Danica" + "Electro" tidak menempel jadi "DanicaElectro"
  const spacedText = (el) => {
    if (!el) return '';
    const parts = [];
    const walk = (node) => {
      if (node.nodeType === 3) {
        const t = clean(node.nodeValue);
        if (t) parts.push(t);
      } else if (node.nodeType === 1 && node.tagName !== 'SCRIPT' && node.tagName !== 'STYLE') {
        for (const ch of node.childNodes) walk(ch);
      }
    };
    walk(el);
    return parts.join(' ');
  };

  const normTier = (raw) => {
    const t = clean(raw).toUpperCase().replace(/\\s+/g, '');
    const m = t.match(/(?:TIER)?(T?0\\.5|T?1\\.5|T?0|T?1|T?2|T?3)/);
    if (!m) return 'Unranked';
    const v = m[1].startsWith('T') ? m[1] : 'T' + m[1];
    return ['T0','T0.5','T1','T1.5','T2','T3'].includes(v) ? v : 'Unranked';
  };

  const detectElement = (text) => {
    const low = (text || '').toLowerCase();
    for (const el of ELEMENTS) {
      if (low.includes(el.toLowerCase())) return el;
    }
    return 'Unknown';
  };

  const detectRole = (text) => {
    const low = (text || '').toLowerCase();
    for (const r of ROLES) {
      if (low.includes(r.toLowerCase())) {
        if (r === 'Sub DPS') return 'Sub-DPS';
        return r;
      }
    }
    return '';
  };

  const detectRarity = (text) => {
    const low = (text || '').toLowerCase();
    if (/rarity[-_\\s]?6|6[-_\\s]?star|orange/.test(low)) return 6;
    if (/rarity[-_\\s]?4|4[-_\\s]?star|purple|violet/.test(low)) return 4;
    if (/rarity[-_\\s]?5|5[-_\\s]?star|gold|amber/.test(low)) return 5;
    return slug === 'arknights-endfield' ? 6 : 5;
  };

  // Scan JSON tertanam di Next.js RSC (self.__next_f) dari HTML mentah
  const extractNextFText = (html) => {
    const chunks = [];
    const re = /__next_f\\.push\\(\\[\\d+,"((?:\\\\.|[^"\\\\])*)"\\]\\)/g;
    let m;
    while ((m = re.exec(html)) !== null) {
      try {
        chunks.push(JSON.parse('"' + m[1] + '"'));
      } catch {}
    }
    return chunks.join('\\n');
  };

  const pickStringsFromRsc = (rsc, keyNames, maxItems = 6) => {
    const out = [];
    for (const key of keyNames) {
      const re = new RegExp('"' + key + '"\\\\s*:\\\\s*(\\\\[[\\\\s\\\\S]{2,2000}?\\\\]|"[^"]{2,120}")', 'gi');
      let m;
      while ((m = re.exec(rsc)) !== null) {
        const raw = m[1];
        if (raw.startsWith('"')) {
          try {
            const val = clean(JSON.parse(raw));
            if (val && val.length <= 100 && !out.includes(val)) out.push(val);
          } catch {}
        } else {
          const nameRe = /"(?:name|title|label|set|weapon|stat)"\\s*:\\s*"([^"]{2,90})"/gi;
          let nm;
          let foundObj = false;
          while ((nm = nameRe.exec(raw)) !== null) {
            foundObj = true;
            const val = clean(nm[1]);
            if (val && !out.includes(val)) out.push(val);
            if (out.length >= maxItems) return out;
          }
          if (!foundObj) {
            try {
              const arr = JSON.parse(raw);
              if (Array.isArray(arr)) {
                for (const item of arr) {
                  if (typeof item === 'string') {
                    const val = clean(item);
                    if (val && val.length <= 90 && !out.includes(val)) out.push(val);
                  }
                  if (out.length >= maxItems) return out;
                }
              }
            } catch {}
          }
        }
        if (out.length >= maxItems) return out;
      }
    }
    return out;
  };

  const findTierAndRole = (card) => {
    let tier = 'Unranked';
    let role = '';
    let cur = card;
    for (let depth = 0; depth < 14 && cur && cur !== document.body; depth++) {
      const attrs = [
        cur.getAttribute?.('data-tier'),
        cur.getAttribute?.('data-role'),
        cur.getAttribute?.('aria-label'),
        typeof cur.className === 'string' ? cur.className : ''
      ].filter(Boolean).join(' ');

      if (!role) role = detectRole(attrs);

      if (tier === 'Unranked') {
        const attrTier = normTier(cur.getAttribute?.('data-tier') || '');
        if (attrTier !== 'Unranked') tier = attrTier;
      }

      if (tier === 'Unranked') {
        const labelEl = cur.querySelector?.(':scope > div:first-child, :scope > h2, :scope > h3, :scope > [class*="tier"], :scope > [class*="rating"]');
        if (labelEl && !labelEl.contains(card)) {
          const lt = spacedText(labelEl);
          if (lt.length <= 40) {
            const t = normTier(lt);
            if (t !== 'Unranked') tier = t;
          }
        }
      }

      if (tier === 'Unranked' && cur.previousElementSibling) {
        const prevTxt = spacedText(cur.previousElementSibling);
        if (prevTxt.length <= 50) {
          const t = normTier(prevTxt);
          if (t !== 'Unranked') tier = t;
        }
      }

      if (!role && cur.previousElementSibling) {
        const prevTxt = spacedText(cur.previousElementSibling);
        if (prevTxt.length <= 40) {
          const r = detectRole(prevTxt);
          if (r) role = r;
        }
      }

      if (tier !== 'Unranked' && role) break;
      cur = cur.parentElement;
    }
    return { tier, role };
  };

  const extractBuildFromHtml = (html, doc, fallbackName, fallbackSlug) => {
    const rsc = extractNextFText(html);
    const h1 = clean(doc.querySelector('h1')?.textContent || fallbackName);
    const name = h1.replace(/\\s*(Build|and Guide|Best Build|Guide|\\|.*).*$/i, '').trim() || fallbackName || titleFromSlug(fallbackSlug);
    const metaDesc = doc.querySelector('meta[name="description"]')?.getAttribute('content') || '';
    const topText = spacedText(doc.querySelector('main') || doc.body).slice(0, 1200);

    const element = detectElement(metaDesc + ' ' + topText);
    const role = detectRole(metaDesc + ' ' + topText) || 'DPS';
    const rarity = detectRarity(metaDesc + ' ' + topText);

    const pickListNearHeading = (pattern, maxItems = 5) => {
      const headings = Array.from(doc.querySelectorAll('h1,h2,h3,h4,h5,strong,button,[class*="title"],[class*="header"]'));
      const out = [];
      for (const h of headings) {
        const ht = spacedText(h);
        if (!ht || ht.length > 60 || !pattern.test(ht)) continue;
        const box = h.closest('section,article,div[class*="card"],div[class*="box"],div[class*="build"],div[class*="grid"]') || h.parentElement?.parentElement;
        if (!box) continue;
        const candidates = Array.from(box.querySelectorAll('li, [class*="name"], [class*="title"], strong, b, td:first-child'));
        for (const el of candidates) {
          const t = spacedText(el);
          if (!t || t.length < 2 || t.length > 90 || pattern.test(t)) continue;
          if (/^(best|recommended|notes|description|solo|team|\\d+%)$/i.test(t)) continue;
          if (!out.includes(t)) out.push(t);
          if (out.length >= maxItems) return out;
        }
      }
      return out;
    };

    let weapons = pickStringsFromRsc(rsc, ['weapons', 'lightCones', 'cones', 'motives', 'bestWeapons'], 5);
    if (weapons.length === 0) weapons = pickListNearHeading(/weapon|light cone|motive|best.*cone/i, 5);

    let sets = pickStringsFromRsc(rsc, ['artifacts', 'relics', 'planars', 'sets', 'gearSets', 'implements', 'epiphanies'], 5);
    if (sets.length === 0) sets = pickListNearHeading(/artifact|relic|planar|gear set|implement|epiphany/i, 5);

    let mainStats = pickStringsFromRsc(rsc, ['mainStats', 'main_stats'], 5);
    if (mainStats.length === 0) mainStats = pickListNearHeading(/main stat/i, 5);

    let substats = pickStringsFromRsc(rsc, ['substats', 'subStats', 'sub_stats'], 6);
    if (substats.length === 0) substats = pickListNearHeading(/substat/i, 6);

    const fullText = spacedText(doc.querySelector('main') || doc.body);
    let skillPriority = '';
    const skillMatch = fullText.match(/(?:Skill|Talent|Trace)\\s*Priority[:\\s]+([^\\n.]{4,140})/i);
    if (skillMatch) skillPriority = clean(skillMatch[1]);

    const img = doc.querySelector('img[src*="/characters/"], img[alt*="' + name + '"]');
    const imageUrl = img?.src?.startsWith('http') ? img.src : '';

    const teams = [];
    const teamBoxes = Array.from(doc.querySelectorAll('[class*="team"]')).slice(0, 12);
    const seenTeams = new Set();
    for (const box of teamBoxes) {
      const memberLinks = Array.from(box.querySelectorAll('a[href*="/' + slug + '/characters/"]'));
      if (memberLinks.length < 2 || memberLinks.length > 4) continue;
      const members = [];
      for (const ml of memberLinks) {
        const href = ml.getAttribute('href') || '';
        const mm = href.match(new RegExp('/' + slug + '/characters/([^/?#]+)'));
        if (!mm || SKIP_IDS.has(mm[1].toLowerCase())) continue;
        const mName = titleFromSlug(mm[1]);
        if (mName && !members.some((x) => x.name === mName)) {
          members.push({ name: mName, role: 'Member' });
        }
      }
      if (members.length < 2) continue;
      const tTitle = clean(box.querySelector('h3,h4,h5,strong')?.textContent || (members[0].name + ' Team'));
      const tid = slugify(tTitle);
      if (!tid || seenTeams.has(tid)) continue;
      seenTeams.add(tid);
      teams.push({
        id: tid,
        name: tTitle.slice(0, 80),
        tier: 'T1',
        archetype: 'Prydwen Team',
        members
      });
    }

    return {
      character: {
        id: fallbackSlug || slugify(name),
        name,
        rarity,
        element,
        role,
        tier: 'Unranked',
        prydwenSlug: fallbackSlug || slugify(name),
        imageUrl,
        build: { weapons, sets, mainStats, substats, skillPriority, notes: '' }
      },
      teams
    };
  };

  const finish = (payload) => {
    const json = JSON.stringify(payload, null, 2);
    let copied = false;
    if (typeof copy === 'function') {
      try {
        copy(json);
        copied = true;
        console.log('Berhasil salin ' + payload.characters.length + ' karakter & ' + payload.teams.length + ' tim ke clipboard! Tinggal Paste di web Anda.');
      } catch {}
    }
    if (!copied) {
      const downloadFallback = () => {
        const blob = new Blob([json], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = 'prydwen-' + slug + '.json';
        a.click();
        URL.revokeObjectURL(url);
        console.log('File prydwen-' + slug + '.json terunduh (' + payload.characters.length + ' karakter, ' + payload.teams.length + ' tim). Klik Upload .json di modal Import.');
      };
      if (navigator.clipboard?.writeText && document.hasFocus()) {
        navigator.clipboard.writeText(json)
          .then(() => console.log('Berhasil salin ' + payload.characters.length + ' karakter ke clipboard!'))
          .catch(downloadFallback);
      } else {
        downloadFallback();
      }
    }
    return payload;
  };

  // Mode 1: Halaman 1 Karakter (/characters/<slug>)
  const charPageMatch = location.pathname.match(new RegExp('/' + slug + '/characters/([^/?#]+)/?$'));
  if (MODE === 'single_character' || (charPageMatch && !SKIP_IDS.has(charPageMatch[1].toLowerCase()))) {
    const cSlug = charPageMatch ? charPageMatch[1].toLowerCase() : '';
    const extracted = extractBuildFromHtml(document.documentElement.outerHTML, document, titleFromSlug(cSlug), cSlug);
    return finish({
      sourceLabel: 'Prydwen.gg (Character Build)',
      sourceVersion: new Date().toISOString().slice(0, 10),
      characters: [extracted.character],
      teams: extracted.teams
    });
  }

  // Mode 2 & 3: Halaman Tier List / Characters
  const links = Array.from(document.querySelectorAll('a[href*="/' + slug + '/characters/"]'));
  const seen = new Map();

  for (const a of links) {
    const href = a.getAttribute('href') || '';
    const m = href.match(new RegExp('/' + slug + '/characters/([^/?#]+)/?$'));
    if (!m) continue;
    const id = m[1].toLowerCase();
    if (SKIP_IDS.has(id)) continue;

    const cardText = spacedText(a);
    const imgs = Array.from(a.querySelectorAll('img'));
    const portrait = imgs.find((i) => /character|icon|card|avatar/i.test(i.src)) || imgs[0];

    // Ambil nama bersih: pakai img alt bila pendek & bukan campuran elemen/role, kalau tidak pakai titleFromSlug(id)
    const altCandidate = clean(portrait?.alt || '');
    const altDirty = !altCandidate || altCandidate.length > 40 || detectElement(altCandidate) !== 'Unknown' || Boolean(detectRole(altCandidate));
    const name = altDirty ? titleFromSlug(id) : altCandidate;

    const noteMatch = cardText.match(/\\b(C[0-6]|E[0-6](?:S[0-5])?|P[0-5]|M[0-6](?:P[0-6])?|Partner|Expert)\\b/i);
    const tierNote = noteMatch ? noteMatch[1] : '';

    const elSource = cardText + ' ' + imgs.map((i) => (i.alt || '') + ' ' + (i.src || '')).join(' ') + ' ' + (a.className || '');
    const element = detectElement(elSource);
    const cardRole = detectRole(cardText);
    const { tier, role: containerRole } = findTierAndRole(a);
    const role = cardRole || containerRole || 'DPS';
    const rarity = detectRarity(a.outerHTML + ' ' + cardText);

    const prev = seen.get(id);
    if (!prev || (prev.tier === 'Unranked' && tier !== 'Unranked')) {
      seen.set(id, {
        id,
        name,
        rarity,
        element: element !== 'Unknown' ? element : (prev?.element || 'Unknown'),
        role: role || prev?.role || 'DPS',
        tier: tier !== 'Unranked' ? tier : (prev?.tier || 'Unranked'),
        ...(tierNote ? { tierNote } : {}),
        prydwenSlug: id,
        imageUrl: portrait?.src?.startsWith('http') ? portrait.src : (prev?.imageUrl || ''),
        build: { weapons: [], sets: [], mainStats: [], substats: [], skillPriority: '', notes: '' }
      });
    }
  }

  const characters = Array.from(seen.values());
  const teamMap = new Map();

  if (FETCH_BUILDS_LIMIT > 0 && characters.length > 0) {
    const tierOrder = { T0: 0, 'T0.5': 1, T1: 2, 'T1.5': 3, T2: 4, T3: 5, Unranked: 6 };
    const targets = [...characters]
      .sort((a, b) => (tierOrder[a.tier] ?? 9) - (tierOrder[b.tier] ?? 9))
      .slice(0, FETCH_BUILDS_LIMIT);

    console.log('Mengambil detail build & tim untuk ' + targets.length + ' karakter teratas dari Prydwen...');
    const parser = new DOMParser();

    for (let i = 0; i < targets.length; i++) {
      const target = targets[i];
      try {
        const res = await fetch('/' + slug + '/characters/' + target.prydwenSlug, { credentials: 'same-origin' });
        if (!res.ok) continue;
        const html = await res.text();
        const doc = parser.parseFromString(html, 'text/html');
        const detail = extractBuildFromHtml(html, doc, target.name, target.prydwenSlug);
        if (detail.character.element !== 'Unknown') target.element = detail.character.element;
        if (detail.character.role && target.role === 'DPS') target.role = detail.character.role;
        if (detail.character.rarity) target.rarity = detail.character.rarity;
        target.build = detail.character.build;
        for (const t of detail.teams) {
          if (!teamMap.has(t.id)) teamMap.set(t.id, t);
        }
        if ((i + 1) % 5 === 0 || i === targets.length - 1) {
          console.log('Progress build: ' + (i + 1) + '/' + targets.length + ' (' + target.name + ')');
        }
      } catch {}
      await new Promise((r) => setTimeout(r, 250));
    }
  }

  return finish({
    sourceLabel: 'Prydwen.gg (Browser Export)',
    sourceVersion: new Date().toISOString().slice(0, 10),
    characters,
    teams: Array.from(teamMap.values()).slice(0, 60)
  });
})();`;
}

// ============================================================================
// Starter Dataset (4 Game) — Referensi awal Meta, Tim, & Build (dapat diedit /
// ditimpa lewat Editor CRUD atau Import JSON dari Prydwen.gg)
// ============================================================================

const STARTER_UPDATED_AT = Date.UTC(2026, 11, 25, 0, 0, 0);

export const STARTER_META_GUIDES: Record<GameId, GameMetaGuide> = {
  genshin: {
    gameId: 'genshin',
    sourceLabel: 'Prydwen.gg (Starter)',
    sourceVersion: 'Des 2026',
    updatedAt: STARTER_UPDATED_AT,
    characters: [
      {
        id: 'mavuika',
        name: 'Mavuika',
        rarity: 5,
        element: 'Pyro',
        role: 'DPS',
        weaponType: 'Claymore',
        tier: 'T0',
        tierNote: 'C0',
        prydwenSlug: 'mavuika',
        build: {
          weapons: [
            'A Thousand Blazing Suns',
            'Beacon of the Reed Sea',
            'Serpent Spine',
            'Tidal Shadow',
          ],
          sets: ['4pc Obsidian Codex', '4pc Scroll of the Hero of Cinder City (Sub-DPS)'],
          mainStats: ['Sands: ATK% / EM', 'Goblet: Pyro DMG%', 'Circlet: CRIT DMG / CRIT Rate'],
          substats: ['CRIT Rate / DMG', 'ATK%', 'Elemental Mastery'],
          skillPriority: 'Elemental Burst >= Elemental Skill > Normal Attack',
          notes:
            'Kuat sebagai Main DPS Melt/Vaporize maupun Off-field Pyro Sub-DPS. Pasangkan dengan minimal 1 karakter Natlan untuk mengisi Fighting Spirit.',
        },
      },
      {
        id: 'neuvillette',
        name: 'Neuvillette',
        rarity: 5,
        element: 'Hydro',
        role: 'DPS',
        weaponType: 'Catalyst',
        tier: 'T0',
        tierNote: 'C0',
        prydwenSlug: 'neuvillette',
        build: {
          weapons: [
            'Tome of the Eternal Flow',
            'Sacrificial Jade',
            'Prototype Amber',
          ],
          sets: ['4pc Marechaussee Hunter'],
          mainStats: ['Sands: HP%', 'Goblet: Hydro DMG% / HP%', 'Circlet: CRIT DMG / HP%'],
          substats: ['CRIT DMG / Rate (maks 64% CR)', 'HP%', 'Energy Recharge (110-130%)'],
          skillPriority: 'Normal Attack (Charged) > Elemental Burst = Elemental Skill',
          notes:
            'Hypercarry Hydro paling konsisten dengan self-sustain tinggi. Marechaussee Hunter memberikan +36% CRIT Rate gratis.',
        },
      },
      {
        id: 'arlecchino',
        name: 'Arlecchino',
        rarity: 5,
        element: 'Pyro',
        role: 'DPS',
        weaponType: 'Polearm',
        tier: 'T0.5',
        tierNote: 'C0',
        prydwenSlug: 'arlecchino',
        build: {
          weapons: [
            'Crimson Moon\'s Semblance',
            'Staff of Homa',
            'Deathmatch',
            'White Tassel (R5)',
          ],
          sets: ['4pc Fragment of Harmonic Whimsy', '4pc Gladiator\'s Finale'],
          mainStats: ['Sands: ATK% / EM (Melt/Vape)', 'Goblet: Pyro DMG%', 'Circlet: CRIT Rate / DMG'],
          substats: ['CRIT Rate / DMG', 'ATK%', 'Elemental Mastery'],
          skillPriority: 'Normal Attack > Elemental Skill > Elemental Burst',
          notes:
            'Mengandalkan Bond of Life untuk infusion Pyro yang tidak hilang saat swap. Gunakan Burst hanya saat darurat untuk heal.',
        },
      },
      {
        id: 'furina',
        name: 'Furina',
        rarity: 5,
        element: 'Hydro',
        role: 'Support',
        weaponType: 'Sword',
        tier: 'T0',
        tierNote: 'C0',
        prydwenSlug: 'furina',
        build: {
          weapons: [
            'Splendor of Tranquil Waters',
            'Festering Desire',
            'Fleuve Cendre Ferryman',
            'Favonius Sword',
          ],
          sets: ['4pc Golden Troupe', '4pc Tenacity of the Millelith'],
          mainStats: ['Sands: HP% / ER%', 'Goblet: HP% / Hydro DMG%', 'Circlet: CRIT Rate / DMG'],
          substats: ['Energy Recharge (160-200%)', 'CRIT Rate / DMG', 'HP%'],
          skillPriority: 'Elemental Burst = Elemental Skill > Normal Attack',
          notes:
            'Buffer DMG% universal terbaik sekaligus Sub-DPS Hydro. Wajib dipasangkan dengan healer tim untuk memaksimalkan Fanfare.',
        },
      },
      {
        id: 'xilonen',
        name: 'Xilonen',
        rarity: 5,
        element: 'Geo',
        role: 'Support',
        weaponType: 'Sword',
        tier: 'T0',
        tierNote: 'C0',
        prydwenSlug: 'xilonen',
        build: {
          weapons: ['Peak Patrol Song', 'Favonius Sword', 'Flute of Ezpitzal'],
          sets: ['4pc Scroll of the Hero of Cinder City'],
          mainStats: ['Sands: DEF% / ER%', 'Goblet: DEF%', 'Circlet: Healing Bonus / DEF%'],
          substats: ['Energy Recharge (160%+)', 'DEF%', 'CRIT Rate (untuk Favonius)'],
          skillPriority: 'Elemental Skill > Elemental Burst',
          notes:
            'Memberikan RES Shred 36% untuk Pyro/Hydro/Cryo/Electro + buff 40% Elemental DMG dari Cinder City serta heal Burst.',
        },
      },
      {
        id: 'citlali',
        name: 'Citlali',
        rarity: 5,
        element: 'Cryo',
        role: 'Sustain',
        weaponType: 'Catalyst',
        tier: 'T0.5',
        tierNote: 'C0',
        prydwenSlug: 'citlali',
        build: {
          weapons: [
            'Starcaller\'s Watch',
            'Thrilling Tales of Dragon Slayers (R5)',
            'Sacrificial Fragments',
          ],
          sets: ['4pc Scroll of the Hero of Cinder City', '4pc Tenacity of the Millelith'],
          mainStats: ['Sands: EM / ER%', 'Goblet: EM', 'Circlet: EM'],
          substats: ['Energy Recharge (160-180%)', 'Elemental Mastery'],
          skillPriority: 'Elemental Skill > Elemental Burst',
          notes:
            'Shielder & Cryo enabler terbaik untuk tim Melt (Mavuika / Arlecchino) dengan Pyro & Hydro RES Shred.',
        },
      },
      {
        id: 'kazuha',
        name: 'Kaedehara Kazuha',
        rarity: 5,
        element: 'Anemo',
        role: 'Support',
        weaponType: 'Sword',
        tier: 'T1',
        tierNote: 'C0',
        prydwenSlug: 'kaedehara-kazuha',
        build: {
          weapons: ['Freedom-Sworn', 'Xiphos\' Moonlight', 'Favonius Sword', 'Iron Sting'],
          sets: ['4pc Viridescent Venerer'],
          mainStats: ['Sands: EM / ER%', 'Goblet: EM', 'Circlet: EM'],
          substats: ['Energy Recharge (160-180%)', 'Elemental Mastery'],
          skillPriority: 'Elemental Burst = Elemental Skill',
          notes:
            'Grouping + 40% RES Shred VV + Elemental DMG% buff berbasis EM. Sangat fleksibel untuk hampir semua tim PECH.',
        },
      },
      {
        id: 'bennett',
        name: 'Bennett',
        rarity: 4,
        element: 'Pyro',
        role: 'Sustain',
        weaponType: 'Sword',
        tier: 'T0.5',
        tierNote: 'C6',
        prydwenSlug: 'bennett',
        build: {
          weapons: ['Aquila Favonia', 'Mistsplitter Reforged', 'Sapwood Blade', 'Skyward Blade'],
          sets: ['4pc Noblesse Oblige'],
          mainStats: ['Sands: ER%', 'Goblet: HP%', 'Circlet: Healing Bonus / HP%'],
          substats: ['Energy Recharge (220%+)', 'HP%'],
          skillPriority: 'Elemental Burst > Elemental Skill',
          notes:
            'Buffer ATK flat + healer utama untuk tim berbasis ATK scaling. Prioritaskan senjata Base ATK tertinggi dan ER cukup.',
        },
      },
    ],
    teams: [
      {
        id: 'mavuika-melt',
        name: 'Mavuika Premium Melt',
        tier: 'T0',
        archetype: 'Melt Hypercarry',
        members: [
          { name: 'Mavuika', role: 'Main DPS' },
          { name: 'Citlali', role: 'Cryo Enabler / Shield' },
          { name: 'Xilonen', role: 'RES Shred / Healer' },
          { name: 'Bennett', role: 'ATK Buffer / Pyro Res' },
        ],
        substitutes: 'Citlali -> Rosaria/Kaeya; Xilonen -> Kazuha/Sucrose',
        notes: 'Rotasi cepat dengan Fighting Spirit penuh tiap siklus. Burst Mavuika memicu Melt besar.',
      },
      {
        id: 'neuvillette-hyper',
        name: 'Neuvillette Furina Hypercarry',
        tier: 'T0',
        archetype: 'Hydro Hypercarry',
        members: [
          { name: 'Neuvillette', role: 'Main DPS' },
          { name: 'Furina', role: 'Sub-DPS / Buffer' },
          { name: 'Xilonen', role: 'RES Shred / Healer' },
          { name: 'Kaedehara Kazuha', role: 'VV Shred / Grouping' },
        ],
        substitutes: 'Xilonen -> Baizhu/Jean; Kazuha -> Sucrose/Zhongli',
        notes: 'Double RES shred (VV + Xilonen) + Fanfare penuh menghasilkan AoE DPS paling nyaman di Abyss.',
      },
      {
        id: 'arlecchino-melt',
        name: 'Arlecchino Citlali Melt',
        tier: 'T0.5',
        archetype: 'Pyro Melt',
        members: [
          { name: 'Arlecchino', role: 'Main DPS' },
          { name: 'Citlali', role: 'Cryo Enabler / Shield' },
          { name: 'Xilonen', role: 'RES Shred / Cinder City' },
          { name: 'Bennett', role: 'ATK Buffer' },
        ],
        substitutes: 'Citlali -> Yelan (Vape); Xilonen -> Kazuha',
        notes: 'Shield Citlali menjaga Arlecchino tetap aman karena tidak bisa menerima heal dari karakter lain saat combat.',
      },
    ],
  },

  hsr: {
    gameId: 'hsr',
    sourceLabel: 'Prydwen.gg (Starter)',
    sourceVersion: 'Patch 4.7 / Des 2026',
    updatedAt: STARTER_UPDATED_AT,
    characters: [
      {
        id: 'castorice',
        name: 'Castorice',
        rarity: 5,
        element: 'Quantum',
        role: 'DPS',
        weaponType: 'Remembrance',
        tier: 'T0',
        tierNote: 'E0S0 • MoC/PF/AS',
        prydwenSlug: 'castorice',
        build: {
          weapons: [
            'Make Farewells More Beautiful',
            'Sweat Now, Cry Less',
            'Victory In a Blink',
          ],
          sets: ['4pc Poet of Mourning Collapse', '2pc Bone Collection\'s Serene Demesne'],
          mainStats: ['Body: CRIT DMG', 'Boots: HP%', 'Sphere: Quantum DMG% / HP%', 'Rope: HP%'],
          substats: ['CRIT DMG', 'CRIT Rate', 'HP%'],
          skillPriority: 'Memosprite Skill = Skill = Ultimate > Talent',
          notes:
            'Scaling HP% dengan Memosprite dragon. Jaga SPD tetap rendah (< 95) untuk mengaktifkan bonus penuh 4pc Poet.',
        },
      },
      {
        id: 'the-herta',
        name: 'The Herta',
        rarity: 5,
        element: 'Ice',
        role: 'DPS',
        weaponType: 'Erudition',
        tier: 'T0',
        tierNote: 'E0S0 • All Modes',
        prydwenSlug: 'the-herta',
        build: {
          weapons: [
            'Into the Unreachable Veil',
            'Today Is Another Peaceful Day',
            'The Seriousness of Breakfast',
          ],
          sets: ['4pc Scholar Lost in Erudition', '2pc Izumo Gensei and Takama Divine Realm'],
          mainStats: ['Body: CRIT Rate / DMG', 'Boots: SPD / ATK%', 'Sphere: Ice DMG%', 'Rope: ATK%'],
          substats: ['CRIT Rate (80%+)', 'CRIT DMG', 'ATK%', 'SPD'],
          skillPriority: 'Skill > Ultimate > Talent > Basic',
          notes:
            'Wajib berpasangan dengan 1 karakter Erudition lain untuk bonus +80% CRIT DMG dan pengisian stack Interpretation cepat.',
        },
      },
      {
        id: 'tribbie',
        name: 'Tribbie',
        rarity: 5,
        element: 'Quantum',
        role: 'Amplifier',
        weaponType: 'Harmony',
        tier: 'T0',
        tierNote: 'E0S0',
        prydwenSlug: 'tribbie',
        build: {
          weapons: ['If Time Were a Flower', 'Dance! Dance! Dance! (S5)', 'Meshing Cogs'],
          sets: ['4pc Poet of Mourning Collapse', '2pc Bone Collection\'s Serene Demesne'],
          mainStats: ['Body: CRIT Rate / DMG', 'Boots: HP%', 'Sphere: HP% / Quantum DMG%', 'Rope: ERR / HP%'],
          substats: ['CRIT Rate / DMG', 'HP%'],
          skillPriority: 'Ultimate = Skill > Talent',
          notes:
            'Buffer All-Type RES PEN + Vulnerability + Follow-Up AoE konsisten. Cocok untuk tim AoE, HP-scaling, dan The Herta.',
        },
      },
      {
        id: 'sunday',
        name: 'Sunday',
        rarity: 5,
        element: 'Imaginary',
        role: 'Amplifier',
        weaponType: 'Harmony',
        tier: 'T0',
        tierNote: 'E0S0',
        prydwenSlug: 'sunday',
        build: {
          weapons: ['A Grounded Ascent', 'But the Battle Isn\'t Over', 'Past and Future'],
          sets: ['4pc Sacerdos\' Relived Ordeal', '2pc Lushaka, the Sunken Seas'],
          mainStats: ['Body: CRIT DMG', 'Boots: SPD', 'Sphere: HP% / DEF%', 'Rope: Energy Regen Rate'],
          substats: ['SPD (-1 di bawah DPS atau 160+)', 'CRIT DMG', 'Effect RES'],
          skillPriority: 'Ultimate = Skill > Talent',
          notes:
            'Action advance 100% untuk karakter sekaligus Summon/Memosprite, plus regenerasi Energy dan +20% CRIT Rate.',
        },
      },
      {
        id: 'robin',
        name: 'Robin',
        rarity: 5,
        element: 'Physical',
        role: 'Amplifier',
        weaponType: 'Harmony',
        tier: 'T0.5',
        tierNote: 'E0S0',
        prydwenSlug: 'robin',
        build: {
          weapons: ['Flowing Nightglow', 'For Tomorrow\'s Journey', 'Poised to Bloom'],
          sets: ['2pc ATK% + 2pc ATK%', '2pc Lushaka / Vonwacq'],
          mainStats: ['Body: ATK%', 'Boots: ATK%', 'Sphere: ATK% / Physical DMG%', 'Rope: Energy Regen Rate'],
          substats: ['ATK% (target 4000+)', 'SPD (120+)', 'HP% / DEF%'],
          skillPriority: 'Ultimate > Skill > Talent',
          notes:
            'Team-wide 100% Action Advance + massive ATK buff. Inti dari tim Follow-Up Attack dan Dual DPS.',
        },
      },
      {
        id: 'hyacine',
        name: 'Hyacine',
        rarity: 5,
        element: 'Wind',
        role: 'Sustain',
        weaponType: 'Remembrance',
        tier: 'T0',
        tierNote: 'E0S0',
        prydwenSlug: 'hyacine',
        build: {
          weapons: ['Long May Rainbows Adorn the Sky', 'Memory\'s Curtain Never Falls'],
          sets: ['4pc Warrior Goddess of Sun and Thunder', '2pc Giant Tree of Rapt Brooding'],
          mainStats: ['Body: Outgoing Healing', 'Boots: SPD', 'Sphere: HP%', 'Rope: Energy Regen Rate'],
          substats: ['SPD (200+ target)', 'HP%', 'Effect RES'],
          skillPriority: 'Ultimate = Skill = Memosprite Skill',
          notes:
            'Sustain HP-scaling tercepat dengan Max HP buff dan heal reaktif yang sangat sinergis dengan Castorice & tim HP-drain.',
        },
      },
      {
        id: 'anaxa',
        name: 'Anaxa',
        rarity: 5,
        element: 'Wind',
        role: 'Sub-DPS',
        weaponType: 'Erudition',
        tier: 'T0.5',
        tierNote: 'E0S0',
        prydwenSlug: 'anaxa',
        build: {
          weapons: ['Life Should Be Cast to Flames', 'The Great Cosmic Enterprise'],
          sets: ['4pc Eagle of Twilight Line / Scholar', '2pc Izumo / Rutilant Arena'],
          mainStats: ['Body: CRIT Rate / DMG', 'Boots: SPD', 'Sphere: Wind DMG% / ATK%', 'Rope: ATK% / ERR'],
          substats: ['CRIT Rate / DMG', 'SPD', 'ATK%'],
          skillPriority: 'Skill > Talent > Ultimate',
          notes:
            'Partner Erudition terbaik untuk The Herta sekaligus fleksibel dimainkan sebagai Hypercarry dengan implant Weakness.',
        },
      },
      {
        id: 'aventurine',
        name: 'Aventurine',
        rarity: 5,
        element: 'Imaginary',
        role: 'Sustain',
        weaponType: 'Preservation',
        tier: 'T1',
        tierNote: 'E0S0',
        prydwenSlug: 'aventurine',
        build: {
          weapons: ['Inherently Unjust Destiny', 'Trend of the Universal Market', 'Concert for Two'],
          sets: ['4pc Knight of Purity Palace', '2pc Broken Keel'],
          mainStats: ['Body: DEF% / CRIT DMG', 'Boots: SPD / DEF%', 'Sphere: DEF%', 'Rope: DEF%'],
          substats: ['DEF% (target 4000+)', 'SPD (134+)', 'CRIT DMG', 'Effect RES'],
          skillPriority: 'Skill > Talent > Ultimate',
          notes:
            'Shielder paling nyaman & SP-positif, sangat cocok untuk tim Follow-Up Attack.',
        },
      },
    ],
    teams: [
      {
        id: 'castorice-hp-hyper',
        name: 'Castorice HP Hypercarry',
        tier: 'T0',
        archetype: 'Remembrance HP-Drain',
        members: [
          { name: 'Castorice', role: 'Main DPS' },
          { name: 'Tribbie', role: 'Amplifier' },
          { name: 'Trailblazer • Remembrance', role: 'Support / True DMG' },
          { name: 'Hyacine', role: 'Sustain / HP Buffer' },
        ],
        substitutes: 'Hyacine -> Gallagher/Luocha; RMC -> Sunday',
        notes: 'Heal cepat dari Hyacine mengisi charge Newbud Castorice dengan sangat konsisten.',
      },
      {
        id: 'the-herta-erudition',
        name: 'The Herta Dual Erudition',
        tier: 'T0',
        archetype: 'AoE / Erudition',
        members: [
          { name: 'The Herta', role: 'Main DPS' },
          { name: 'Anaxa', role: 'Sub-DPS Erudition' },
          { name: 'Tribbie', role: 'Amplifier' },
          { name: 'Hyacine', role: 'Sustain' },
        ],
        substitutes: 'Anaxa -> Jade/Mini Herta/Serval; Tribbie -> Robin/Sunday',
        notes: 'Dominan di Pure Fiction, MoC AoE, dan Apocalyptic Shadow.',
      },
    ],
  },

  endfield: {
    gameId: 'endfield',
    sourceLabel: 'Prydwen.gg (Starter)',
    sourceVersion: 'Des 2026',
    updatedAt: STARTER_UPDATED_AT,
    characters: [
      {
        id: 'laevatain',
        name: 'Laevatain',
        rarity: 6,
        element: 'Heat',
        role: 'DPS',
        weaponType: 'Sword',
        tier: 'T0',
        tierNote: 'P0',
        prydwenSlug: 'laevatain',
        build: {
          weapons: ['Signature Heat Sword', 'High ATK / Crit Sword'],
          sets: ['Heat / Skill DMG Gear Set'],
          mainStats: ['Primary: Intellect / Strength', 'Focus: Heat DMG & Skill DMG'],
          substats: ['ATK%', 'CRIT Rate / DMG', 'Ultimate Gain Efficiency'],
          skillPriority: 'Ultimate >= Battle Skill > Combo Skill > Basic',
          notes:
            'Carry Heat utama dengan burst AoE tinggi. Sangat diuntungkan oleh enabler Combustion / Heat Infliction.',
        },
      },
      {
        id: 'yvonne',
        name: 'Yvonne',
        rarity: 6,
        element: 'Cryo',
        role: 'DPS',
        weaponType: 'Handcannon',
        tier: 'T0',
        tierNote: 'P0',
        prydwenSlug: 'yvonne',
        build: {
          weapons: ['Signature Cryo Handcannon', 'Crit / Skill DMG Handcannon'],
          sets: ['Cryo / Crit Gear Set'],
          mainStats: ['Primary: Intellect / Agility', 'Focus: Cryo DMG & CRIT'],
          substats: ['CRIT Rate / DMG', 'ATK%', 'Ultimate Gain Efficiency'],
          skillPriority: 'Ultimate > Battle Skill > Combo Skill',
          notes:
            'Ranged Cryo Hypercarry unggulan di Umbral Monument dan Echoes of War.',
        },
      },
      {
        id: 'rossi',
        name: 'Rossi',
        rarity: 6,
        element: 'Physical',
        role: 'DPS',
        weaponType: 'Sword',
        tier: 'T0.5',
        tierNote: 'P0',
        prydwenSlug: 'rossi',
        build: {
          weapons: ['Physical / Crit Sword'],
          sets: ['Physical / Combo Gear Set'],
          mainStats: ['Primary: Strength / Agility', 'Focus: Physical DMG'],
          substats: ['CRIT Rate / DMG', 'ATK%', 'Combo Skill DMG'],
          skillPriority: 'Battle Skill = Combo Skill > Ultimate',
          notes:
            'Core DPS fleksibel untuk tim Rossi Core bersama Wulfgard, Endministrator, dan Gilberta.',
        },
      },
      {
        id: 'gilberta',
        name: 'Gilberta',
        rarity: 6,
        element: 'Nature',
        role: 'Support',
        weaponType: 'Arts Unit',
        tier: 'T0',
        tierNote: 'P0',
        prydwenSlug: 'gilberta',
        build: {
          weapons: ['Ultimate Gain / Support Arts Unit'],
          sets: ['Frontiers Set (Team Buff / SP Recovery)'],
          mainStats: ['Primary: Will / Intellect', 'Focus: Ultimate Gain & Buff Uptime'],
          substats: ['Ultimate Gain Efficiency', 'Skill Haste', 'ATK%'],
          skillPriority: 'Ultimate > Combo Skill > Battle Skill',
          notes:
            'Support crowd-control & amplifier serbaguna yang masuk di banyak komposisi tim top-tier.',
        },
      },
      {
        id: 'endministrator',
        name: 'Endministrator',
        rarity: 6,
        element: 'Physical',
        role: 'Sub-DPS',
        weaponType: 'Sword',
        tier: 'T1',
        tierNote: 'Free',
        prydwenSlug: 'endministrator',
        build: {
          weapons: ['Physical / Originium Sword'],
          sets: ['Physical / Stagger Gear Set'],
          mainStats: ['Primary: Agility / Strength', 'Focus: Physical DMG & Stagger'],
          substats: ['ATK%', 'CRIT Rate / DMG', 'Stagger Efficiency'],
          skillPriority: 'Combo Skill > Battle Skill > Ultimate',
          notes:
            'Karakter gratis yang sangat solid untuk memicu Originium Crystal dan Stagger cepat di tim Physical.',
        },
      },
      {
        id: 'kay',
        name: 'Kay',
        rarity: 6,
        element: 'Heat',
        role: 'Support',
        weaponType: 'Arts Unit',
        tier: 'T0.5',
        tierNote: 'P0',
        prydwenSlug: 'kay',
        build: {
          weapons: ['Sweet Deal (P0/P5)', 'SP Recovery / Ultimate Gain Weapon'],
          sets: ['Frontiers Set (Armor + Gloves + Kits)'],
          mainStats: ['Primary: Intellect / Will', 'Focus: Combo CD & SP Recovery'],
          substats: ['Ultimate Gain Efficiency', 'Combo Skill Cooldown', 'ATK%'],
          skillPriority: 'Combo Skill > Ultimate > Battle Skill',
          notes:
            'Cooldown Combo Skill rendah membuat uptime buff Frontiers hampir 100% sekaligus mempercepat SP recovery tim.',
        },
      },
    ],
    teams: [
      {
        id: 'rossi-core',
        name: 'Rossi Core',
        tier: 'T0',
        archetype: 'Physical / Hybrid Core',
        members: [
          { name: 'Rossi', role: 'Main DPS' },
          { name: 'Wulfgard', role: 'Sub-DPS / Enabler' },
          { name: 'Endministrator', role: 'Sub-DPS / Stagger' },
          { name: 'Gilberta', role: 'Support / CC' },
        ],
        substitutes: 'Gilberta -> Ardelia/Kay',
        notes: 'Sinergi Combo Skill berantai cepat dengan Stagger tinggi untuk konten Umbral Monument.',
      },
      {
        id: 'laevatain-hyper',
        name: 'Laevatain Hyper',
        tier: 'T0.5',
        archetype: 'Heat Hypercarry',
        members: [
          { name: 'Laevatain', role: 'Main DPS' },
          { name: 'Kay', role: 'SP / Buff Support' },
          { name: 'Wulfgard', role: 'Heat Enabler' },
          { name: 'Gilberta', role: 'Amplifier / Grouping' },
        ],
        substitutes: 'Wulfgard -> Antal/Akekuri',
        notes: 'Fokus memaksimalkan jendela burst Ultimate Laevatain dengan uptime buff Frontiers dari Kay.',
      },
      {
        id: 'yvonne-hyper',
        name: 'Yvonne Hyper',
        tier: 'T0.5',
        archetype: 'Cryo Hypercarry',
        members: [
          { name: 'Yvonne', role: 'Main DPS' },
          { name: 'Xaihi', role: 'Cryo Support' },
          { name: 'Kay', role: 'SP / Buff Support' },
          { name: 'Gilberta', role: 'Amplifier' },
        ],
        substitutes: 'Xaihi -> Estella/Snowshine',
        notes: 'Rotasi Cryo konsisten untuk single-target boss maupun wave Umbral Monument.',
      },
    ],
  },

  silver_palace: {
    gameId: 'silver_palace',
    sourceLabel: 'Prydwen.gg (Starter)',
    sourceVersion: 'Launch / Des 2026',
    updatedAt: STARTER_UPDATED_AT,
    characters: [
      {
        id: 'cinderella',
        name: 'Cinderella',
        rarity: 5,
        element: 'Gravitas',
        role: 'Main DPS',
        tier: 'T0',
        tierNote: 'Launch Meta',
        prydwenSlug: 'cinderella',
        build: {
          weapons: ['Signature 5★ Motive', 'CRIT / Skill DMG Motive'],
          sets: ['4pc DPS Implement Set + Matching 5★ Epiphany'],
          mainStats: ['CRIT Rate / CRIT DMG', 'ATK%', 'Elemental DMG%'],
          substats: ['CRIT Rate', 'CRIT DMG', 'ATK%'],
          skillPriority: 'Skill = Ultimate > Basic',
          notes:
            'Salah satu Main DPS terkuat di rilis awal Silver Palace. Sangat sinergis dengan Tinsley (Stun) dan Cynthia II (Buff).',
        },
      },
      {
        id: 'detective',
        name: 'Detective',
        rarity: 5,
        element: 'Gravitas',
        role: 'Main DPS',
        tier: 'T1',
        tierNote: 'Free MC',
        prydwenSlug: 'detective',
        build: {
          weapons: ['Skill DMG / ATK% Motive'],
          sets: ['Gravitas / Skill DMG Implement Set + 5★ Epiphany'],
          mainStats: ['CRIT Rate / DMG', 'Gravitas DMG%', 'ATK%'],
          substats: ['CRIT Rate / DMG', 'ATK%', 'Energy'],
          skillPriority: 'Skill > Ultimate > Basic',
          notes:
            'Karakter utama gratis (Hero Gravitas Skill DPS) yang sangat layak di-build untuk tim pertama Thought Experiment.',
        },
      },
      {
        id: 'tinsley',
        name: 'Tinsley',
        rarity: 5,
        element: 'Gravitas',
        role: 'Stun',
        tier: 'T0',
        tierNote: 'Launch Meta',
        prydwenSlug: 'tinsley',
        build: {
          weapons: ['Stun / Impact Motive'],
          sets: ['Stun Build-up Implement Set + Utility Epiphany'],
          mainStats: ['Impact / Stun', 'CRIT Rate', 'ATK%'],
          substats: ['Impact', 'CRIT Rate / DMG', 'ATK%'],
          skillPriority: 'Skill > Tactical Assault > Ultimate',
          notes:
            'Membangun Stun dengan cepat sembari menyumbang personal damage tinggi pada jendela Tactical Assault.',
        },
      },
      {
        id: 'cynthia-ii',
        name: 'Cynthia II',
        rarity: 5,
        element: 'Resonance',
        role: 'Support',
        tier: 'T0',
        tierNote: 'Launch Meta',
        prydwenSlug: 'cynthia-ii',
        build: {
          weapons: ['Team Buff / Energy Motive'],
          sets: ['Support Buff Implement Set + Team Epiphany'],
          mainStats: ['Energy Regen', 'ATK% / Support Stat'],
          substats: ['Energy Regen', 'ATK%', 'HP%'],
          skillPriority: 'Ultimate = Skill',
          notes:
            'Buffer universal terkuat untuk menaikkan damage seluruh tim di berbagai archetype.',
        },
      },
      {
        id: 'gratia',
        name: 'Gratia',
        rarity: 5,
        element: 'Glacies',
        role: 'Sustain',
        tier: 'T0.5',
        tierNote: 'Launch Meta',
        prydwenSlug: 'gratia',
        build: {
          weapons: ['Sustain / Battery Motive'],
          sets: ['Healing / Battery Implement Set + Support Epiphany'],
          mainStats: ['HP% / Healing', 'Energy Regen'],
          substats: ['Energy Regen', 'HP%', 'DEF%'],
          skillPriority: 'Ultimate > Skill',
          notes:
            'Kombinasi Sustain, Battery Energy, dan Buffer tim. Upgrade langsung dari Firtho untuk tim F2P maupun premium.',
        },
      },
      {
        id: 'morgane',
        name: 'Morgane',
        rarity: 5,
        element: 'Ferrugo',
        role: 'Support',
        tier: 'T0.5',
        tierNote: 'Gravekeeper',
        prydwenSlug: 'morgane',
        build: {
          weapons: ['Ferrugo Resonance Motive'],
          sets: ['Resonance Support Implement Set + Ferrugo Epiphany'],
          mainStats: ['Resonance / Energy', 'ATK%'],
          substats: ['Energy Regen', 'Resonance', 'CRIT'],
          skillPriority: 'Skill = Ultimate',
          notes:
            'Support Resonance Ferrugo spesialis yang memperkuat komposisi berbasis reaksi Ferrugo.',
        },
      },
    ],
    teams: [
      {
        id: 'cinderella-best-team',
        name: 'Cinderella Best Team',
        tier: 'T0',
        archetype: 'Premium Carry',
        members: [
          { name: 'Cinderella', role: 'Main DPS' },
          { name: 'Tinsley', role: 'Stun / Sub-DPS' },
          { name: 'Cynthia II', role: 'General Buffer' },
          { name: 'Gratia', role: 'Sustain / Battery' },
        ],
        substitutes: 'Gratia -> Firtho (F2P)',
        notes: 'Komposisi rilis terbaik Cinderella: Tinsley cepat memecah Stun, Cynthia II memberi buff, Gratia menjaga Energy & HP.',
      },
      {
        id: 'detective-best-team',
        name: 'Detective Gravitas Team',
        tier: 'T1',
        archetype: 'Gravitas Skill DPS',
        members: [
          { name: 'Detective', role: 'Main DPS' },
          { name: 'Tinsley', role: 'Stun / Sub-DPS' },
          { name: 'Susan', role: 'Buffer' },
          { name: 'Gratia', role: 'Sustain / Battery' },
        ],
        substitutes: 'Susan -> Cynthia II; Gratia -> Firtho',
        notes: 'Tim Gravitas standar yang ramah pemain baru dan kuat untuk membersihkan Thought Experiment.',
      },
    ],
  },
};
