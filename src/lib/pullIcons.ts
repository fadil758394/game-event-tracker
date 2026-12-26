import { GameId, PullBannerType } from '@/types/event';

export type PullItemIconMap = Partial<Record<GameId, Record<string, string>>>;

export function normalizePullItemKey(name: string): string {
  return name
    .trim()
    .toLowerCase()
    .replace(/['’`]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

function toPaimonSlugUnderscore(name: string): string {
  return name
    .trim()
    .toLowerCase()
    .replace(/['’`]/g, '')
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
}

function toPaimonSlugKeepHyphen(name: string): string {
  return name
    .trim()
    .toLowerCase()
    .replace(/['’`]/g, '')
    .replace(/[^a-z0-9-]+/g, '_')
    .replace(/^_+|_+$/g, '');
}

/**
 * Mengembalikan daftar kandidat URL gambar ikon untuk item pull B5.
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

  // 1. Prioritas utama: ikon dari profil HoYoLAB/SKPORT atau Meta Guides
  const mapped = iconMap?.[gameId]?.[normKey];
  if (mapped) {
    candidates.push(mapped);
  }

  // 2. CDN ikon Paimon.moe untuk Genshin Impact (karakter & weapon)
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
  }

  return Array.from(new Set(candidates));
}
