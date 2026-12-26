import { GameId, PullBannerType } from '@/types/event';

export type PullItemIconMap = Partial<Record<GameId, Record<string, string>>>;

export function normalizePullItemKey(name: string): string {
  return name
    .trim()
    .toLowerCase()
    .replace(/['’`"“”]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

function toPaimonSlugUnderscore(name: string): string {
  return name
    .trim()
    .toLowerCase()
    .replace(/['’`"“”]/g, '')
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
}

function toPaimonSlugKeepHyphen(name: string): string {
  return name
    .trim()
    .toLowerCase()
    .replace(/['’`"“”]/g, '')
    .replace(/[^a-z0-9-]+/g, '_')
    .replace(/^_+|_+$/g, '');
}

function toKebabSlugStripApos(name: string): string {
  return name
    .trim()
    .toLowerCase()
    .replace(/['’`"“”]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

function toKebabSlugSplitApos(name: string): string {
  return name
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

/** Override slug Prydwen untuk karakter HSR yang nama filenya tidak identik dengan slug standar */
const HSR_CHAR_SLUG_OVERRIDES: Record<string, string> = {
  'dan heng imbibitor lunae': 'imbibitor-lunae',
  'imbibitor lunae': 'imbibitor-lunae',
  'march 7th the hunt': 'march-7th-swordmaster',
  'march 7th hunt': 'march-7th-swordmaster',
  'mortenax blade': 'blade-mortenax',
  'topaz numby': 'topaz',
  'topaz and numby': 'topaz',
  'silver wolf lv 999': 'silver-wolf-lv-999',
  'dr ratio': 'dr-ratio',
};

/** Override slug Prydwen untuk Light Cone HSR yang tidak mengikuti kebab strip-apostrophe standar */
const HSR_LC_SLUG_OVERRIDES: Record<string, string> = {
  'see you at the worlds end': 'see-you-at-the-world-s-end',
};

/** Override slug Prydwen untuk karakter Silver Palace */
const SILVER_PALACE_CHAR_SLUG_OVERRIDES: Record<string, string> = {
  cinderella: 'ashley',
  'cinderella ashley': 'ashley',
};

/** Mapping lengkap 87 weapon Arknights: Endfield ke ID CDN Prydwen */
const ENDFIELD_WEAPON_IDS: Record<string, number> = {
  aggeloslayer: 32,
  'amaranthine tassel': 69,
  'ancient canal': 22,
  'artzy tyrannical': 45,
  aspirant: 9,
  'beacon of duty': 72,
  'bedazzling night debut': 76,
  'blessing of lustrous carmine': 70,
  'brigands calling': 64,
  'chimeric justice': 33,
  'chivalric virtues': 62,
  clannibal: 48,
  'cohesive traction': 35,
  'complexed industry': 83,
  'contingent measure': 2,
  'darhoff 7': 18,
  'delivery guaranteed': 57,
  'dessert moment': 79,
  'detonation unit': 60,
  'dreams of the starry beach': 58,
  'eminent repute': 16,
  exemplar: 27,
  farsight: 87,
  'finchaser 3 0': 6,
  'finishing call': 23,
  'flickers in the mist': 67,
  'fluorescent roc': 51,
  'forgeborn scathe': 12,
  'former finery': 28,
  fortmaker: 5,
  'freedom to proselytize': 55,
  'glorious memory': 66,
  'golden age': 74,
  'grand vision': 10,
  'home longing': 65,
  'howling guard': 40,
  'hypernova auto': 50,
  'industry 0 1': 19,
  jet: 38,
  'jade vessel': 80,
  'jiminy 12': 49,
  'junction point': 73,
  khravengger: 26,
  'lone barge': 68,
  'long heritage': 82,
  'long road': 41,
  'lunar calling': 81,
  'lupine scarlet': 63,
  monaihe: 53,
  'mountain bearer': 36,
  navigator: 46,
  'never rest': 11,
  'obj arts identifier': 56,
  'obj edge of lightness': 8,
  'obj heavy burden': 24,
  'obj razohorn': 34,
  'obj velocitous': 43,
  oblivion: 61,
  'opero 77': 30,
  'opus etch figure': 59,
  'opus the living': 42,
  'pathfinders beacon': 31,
  'peco 5': 39,
  'phantom pain': 71,
  quencher: 20,
  'raid comet': 86,
  'rapid ascent': 14,
  'rational farewell': 44,
  'seeker of dark lung': 21,
  'stanza of memorials': 52,
  'star of tomorrow': 85,
  'sufferings end': 78,
  'sundered prince': 29,
  'sundering steel': 4,
  'sweet deal': 84,
  'tarr 11': 1,
  'thermite cutter': 15,
  thunderberge: 25,
  'twelve questions': 7,
  'type 42 solemn phalanx': 75,
  'umbra of frigid eventide': 77,
  'umbral torch': 13,
  valiant: 37,
  'wave tide': 3,
  wedge: 47,
  'white night nova': 17,
  'wild wanderer': 54,
};

/** Mapping lengkap 54 Motive Silver Palace (5★ & 4★) ke ID CDN Prydwen */
const SILVER_PALACE_MOTIVE_IDS: Record<string, string> = {
  // 5-Star Motives
  'the bloodbath mystery': '12055001',
  'the burning stone mystery': '12053001',
  'the chivalry mystery': '12052001',
  'the cinderella mystery': '12052002',
  'the daydream mystery': '12056001',
  'the doppelganger mystery': '12051001',
  'the little mermaid mystery': '12054001',
  'the little red riding hood mystery': '12053002',
  'the love and death mystery': '12055002',
  'the ordinance mystery': '12051002',
  'the peter pan mystery': '12051003',
  'the sleeping beauty mystery': '12056002',
  'the snow white mystery': '12055003',
  'the unrecognised gear mystery': '12053003',
  'the unrecognized gear mystery': '12053003',

  // 4-Star Motives
  'the adolescence mystery': '12044002',
  'the buried coffin mystery': '12043007',
  'the burned to cinders mystery': '12044008',
  'the bygone saint mystery': '12044003',
  'the clever tricks mystery': '12046004',
  'the conjuring mystery': '12042009',
  'the curiosity mystery': '12041001',
  'the duplicity mystery': '12046001',
  'the empty armour mystery': '12045004',
  'the empty armor mystery': '12045004',
  'the entwined fates mystery': '12042006',
  'the evermore mystery': '12045007',
  'the festival drinks mystery': '12046003',
  'the fine stitches mystery': '12045003',
  'the flashbulb mystery': '12046002',
  'the formalism mystery': '12042002',
  'the hatching fledgling mystery': '12041009',
  'the heart rate mystery': '12042001',
  'the hunted hunter mystery': '12041007',
  'the hunting eye mystery': '12046008',
  'the ivory tower mystery': '12045001',
  'the lucidity mystery': '12041002',
  'the mechanical creations mystery': '12043002',
  'the mind palace mystery': '12045005',
  'the office mystery': '12043001',
  'the primordial mother mystery': '12045006',
  'the prosperity mystery': '12044001',
  'the remembered figure mystery': '12042008',
  'the resurrection mystery': '12042004',
  'the rite of awakening mystery': '12044006',
  'the scaled sojourner mystery': '12043005',
  'the silent rain mystery': '12042005',
  'the soulless mystery': '12046005',
  'the stolen silver mystery': '12041005',
  'the toiling bees mystery': '12043004',
  'the undying flesh mystery': '12043003',
  'the wild ones mystery': '12042003',
  'the wingbeats among towers mystery': '12044005',
  'the withering violets mystery': '12041008',
  'the would be adult mystery': '12045002',
  'the would be adults mystery': '12045002',
};

/**
 * Mengembalikan daftar kandidat URL gambar ikon untuk item pull B5/B6.
 * Komponen UI akan mencoba secara berurutan jika ada gambar yang gagal dimuat.
 */
export function resolvePullItemIconUrls(
  gameId: GameId,
  bannerType: PullBannerType,
  itemName: string,
  iconMap?: PullItemIconMap
): string[] {
  const candidates: string[] = [];
  const normKey = normalizePullItemKey(itemName);
  const kebabStrip = toKebabSlugStripApos(itemName);
  const kebabSplit = toKebabSlugSplitApos(itemName);
  const kebabSlugs = Array.from(new Set([kebabStrip, kebabSplit].filter(Boolean)));

  // 1. Prioritas utama: ikon dari profil HoYoLAB/SKPORT atau Meta Guides
  const mapped = iconMap?.[gameId]?.[normKey];
  if (mapped) {
    candidates.push(mapped);
  }

  // 2. Genshin Impact: Paimon.moe CDN + fallback Prydwen CDN
  if (gameId === 'genshin') {
    const slugUnder = toPaimonSlugUnderscore(itemName);
    const slugHyphen = toPaimonSlugKeepHyphen(itemName);
    const slugs = Array.from(new Set([slugUnder, slugHyphen].filter(Boolean)));

    const folders =
      bannerType === 'weapon'
        ? ['weapons', 'characters']
        : ['characters', 'weapons'];

    for (const folder of folders) {
      for (const slug of slugs) {
        candidates.push(`https://paimon.moe/images/${folder}/${slug}.png`);
      }
    }

    if (bannerType !== 'weapon') {
      for (const slug of kebabSlugs) {
        candidates.push(
          `https://cdn.prydwen.gg/images/genshin-impact/characters/${slug}_icon.webp`
        );
      }
    }
  }

  // 3. Honkai: Star Rail: Prydwen CDN (Characters & Light Cones)
  if (gameId === 'hsr') {
    const charSlug = HSR_CHAR_SLUG_OVERRIDES[normKey] ?? kebabStrip;
    const lcOverride = HSR_LC_SLUG_OVERRIDES[normKey];
    const lcSlugs = Array.from(
      new Set([lcOverride, ...kebabSlugs].filter(Boolean) as string[])
    );

    const pushChars = () => {
      if (charSlug) {
        candidates.push(
          `https://cdn.prydwen.gg/images/honkai-star-rail/characters/${charSlug}_card.webp`
        );
      }
      for (const slug of kebabSlugs) {
        candidates.push(
          `https://cdn.prydwen.gg/images/honkai-star-rail/characters/${slug}_card.webp`
        );
      }
    };

    const pushLightCones = () => {
      for (const slug of lcSlugs) {
        candidates.push(
          `https://cdn.prydwen.gg/images/honkai-star-rail/light-cones/${slug}.webp`
        );
      }
    };

    if (bannerType === 'weapon') {
      pushLightCones();
      pushChars();
    } else {
      // Standard banner HSR bisa berisi Character maupun Light Cone
      pushChars();
      pushLightCones();
    }
  }

  // 4. Arknights: Endfield: Prydwen CDN (Characters & Weapons)
  if (gameId === 'endfield') {
    const weaponId = ENDFIELD_WEAPON_IDS[normKey];
    const pushWeapon = () => {
      if (weaponId) {
        candidates.push(
          `https://cdn.prydwen.gg/images/arknights-endfield/weapons/weapon_${weaponId}.webp`
        );
      }
    };
    const pushChar = () => {
      for (const slug of kebabSlugs) {
        candidates.push(
          `https://cdn.prydwen.gg/images/arknights-endfield/characters/${slug}_card.webp`
        );
      }
    };

    if (bannerType === 'weapon') {
      pushWeapon();
      pushChar();
    } else {
      pushChar();
      pushWeapon();
    }
  }

  // 5. Silver Palace: Prydwen CDN (Characters & Motives)
  if (gameId === 'silver_palace') {
    const motiveId = SILVER_PALACE_MOTIVE_IDS[normKey];
    const charSlug = SILVER_PALACE_CHAR_SLUG_OVERRIDES[normKey] ?? kebabStrip;

    const pushMotive = () => {
      if (motiveId) {
        candidates.push(
          `https://cdn.prydwen.gg/images/silver-palace/motives/${motiveId}_icon.webp`
        );
      }
    };
    const pushChar = () => {
      if (charSlug) {
        candidates.push(
          `https://cdn.prydwen.gg/images/silver-palace/characters/${charSlug}_card.webp`
        );
      }
      for (const slug of kebabSlugs) {
        candidates.push(
          `https://cdn.prydwen.gg/images/silver-palace/characters/${slug}_card.webp`
        );
      }
    };

    if (bannerType === 'weapon') {
      pushMotive();
      pushChar();
    } else {
      pushChar();
      pushMotive();
    }
  }

  return Array.from(new Set(candidates));
}
