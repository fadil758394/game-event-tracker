'use client';

import { useEffect, useId, useState } from 'react';
import {
  CheckCircle2,
  ExternalLink,
  Pencil,
  Save,
  Shield,
  Sparkles,
  Swords,
  Trash2,
  Loader2,
  Play,
  Users,
  X,
  Tv,
} from 'lucide-react';
import { GAMES } from '@/lib/games';
import {
  YoutubeGuideResponse,
  buildGuideSearchQuery,
  buildYoutubeFallbackSearchUrl,
  formatCompactViews,
  formatVideoDuration,
} from '@/lib/monidYoutube';
import {
  META_TIERS,
  META_TIER_STYLES,
  PRYDWEN_GAME_META,
  getPrydwenCharacterUrl,
  slugifyMetaId,
} from '@/lib/metaGuides';
import {
  GameId,
  MetaCharacterEntry,
  MetaTeamEntry,
  MetaTier,
} from '@/types/event';

interface MetaCharacterModalProps {
  gameId: GameId;
  character: MetaCharacterEntry | null;
  initialMode: 'view' | 'edit';
  relatedTeams: MetaTeamEntry[];
  isOwned: boolean;
  onSave: (character: MetaCharacterEntry) => Promise<void>;
  onDelete?: (characterId: string) => Promise<void>;
  onClose: () => void;
}

const CLIENT_GUIDE_CACHE = new Map<string, YoutubeGuideResponse>();

function splitLines(value: string): string[] {
  return value
    .split(/\r?\n|,/)
    .map((s) => s.trim())
    .filter(Boolean);
}

export function MetaCharacterModal({
  gameId,
  character,
  initialMode,
  relatedTeams,
  isOwned,
  onSave,
  onDelete,
  onClose,
}: MetaCharacterModalProps) {
  const game = GAMES[gameId];
  const meta = PRYDWEN_GAME_META[gameId];

  const [mode, setMode] = useState<'view' | 'edit'>(
    character ? initialMode : 'edit'
  );
  const [name, setName] = useState(character?.name ?? '');
  const [rarity, setRarity] = useState<number>(
    character?.rarity ?? (gameId === 'endfield' ? 6 : 5)
  );
  const [element, setElement] = useState(character?.element ?? '');
  const [role, setRole] = useState(
    character?.role ?? meta.defaultRoles[0] ?? 'DPS'
  );
  const [weaponType, setWeaponType] = useState(character?.weaponType ?? '');
  const [tier, setTier] = useState<MetaTier>(character?.tier ?? 'T1');
  const [tierNote, setTierNote] = useState(character?.tierNote ?? '');
  const [secondaryRoles, setSecondaryRoles] = useState<
    { role: string; tier: MetaTier; tierNote?: string }[]
  >(character?.secondaryRoles ?? []);
  const [prydwenSlug, setPrydwenSlug] = useState(character?.prydwenSlug ?? '');
  const [imageUrl, setImageUrl] = useState(character?.imageUrl ?? '');

  const [weaponsText, setWeaponsText] = useState(
    character?.build.weapons.join('\n') ?? ''
  );
  const [setsText, setSetsText] = useState(
    character?.build.sets.join('\n') ?? ''
  );
  const [mainStatsText, setMainStatsText] = useState(
    character?.build.mainStats.join('\n') ?? ''
  );
  const [substatsText, setSubstatsText] = useState(
    character?.build.substats.join(', ') ?? ''
  );
  const [skillPriority, setSkillPriority] = useState(
    character?.build.skillPriority ?? ''
  );
  const [notes, setNotes] = useState(character?.build.notes ?? '');

  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const guideCacheKey = character ? `${gameId}:${character.name.toLowerCase()}` : '';
  const [guideData, setGuideData] = useState<YoutubeGuideResponse | null>(() =>
    guideCacheKey ? CLIENT_GUIDE_CACHE.get(guideCacheKey) ?? null : null
  );
  const [loadingGuides, setLoadingGuides] = useState(false);
  const [guideFetchError, setGuideFetchError] = useState<string | null>(null);

  const handleLoadYoutubeGuides = async () => {
    if (!character || loadingGuides) return;
    setLoadingGuides(true);
    setGuideFetchError(null);
    try {
      const res = await fetch(
        `/api/youtube-guides?game=${encodeURIComponent(gameId)}&character=${encodeURIComponent(character.name)}`
      );
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const json = (await res.json()) as YoutubeGuideResponse;
      if (json.configured && !json.error) {
        CLIENT_GUIDE_CACHE.set(guideCacheKey, json);
      }
      setGuideData(json);
    } catch {
      setGuideFetchError('Gagal memuat video guide. Coba lagi nanti.');
    } finally {
      setLoadingGuides(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = name.trim();
    if (!cleanName) {
      setFormError('Nama karakter wajib diisi.');
      return;
    }

    const id = character?.id || slugifyMetaId(cleanName);
    if (!id) {
      setFormError('Nama karakter tidak valid.');
      return;
    }

    const cleanRole = role.trim() || 'DPS';
    const cleanedSecondary = secondaryRoles
      .map((sr) => ({
        role: sr.role.trim(),
        tier: sr.tier,
        ...(sr.tierNote?.trim() ? { tierNote: sr.tierNote.trim() } : {}),
      }))
      .filter(
        (sr) => sr.role && sr.role.toLowerCase() !== cleanRole.toLowerCase()
      );

    setSaving(true);
    setFormError(null);
    try {
      await onSave({
        id,
        name: cleanName,
        rarity,
        element: element.trim() || 'Unknown',
        role: cleanRole,
        weaponType: weaponType.trim() || undefined,
        tier,
        tierNote: tierNote.trim() || undefined,
        secondaryRoles: cleanedSecondary.length > 0 ? cleanedSecondary : undefined,
        prydwenSlug: slugifyMetaId(prydwenSlug.trim() || cleanName),
        imageUrl: imageUrl.trim() || undefined,
        build: {
          weapons: splitLines(weaponsText),
          sets: splitLines(setsText),
          mainStats: splitLines(mainStatsText),
          substats: splitLines(substatsText),
          skillPriority: skillPriority.trim(),
          notes: notes.trim(),
        },
      });
      onClose();
    } catch {
      setFormError('Gagal menyimpan data karakter. Coba lagi.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!character || !onDelete) return;
    if (!window.confirm(`Hapus build "${character.name}" dari daftar?`)) return;
    setSaving(true);
    try {
      await onDelete(character.id);
      onClose();
    } finally {
      setSaving(false);
    }
  };

  const titleId = useId();

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  const prydwenUrl = getPrydwenCharacterUrl(
    gameId,
    character?.prydwenSlug || character?.name || ''
  );

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-3 backdrop-blur-sm sm:p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-slate-800 bg-[#0f141e] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="sticky top-0 z-10 flex items-start justify-between gap-3 border-b border-slate-800/90 bg-[#0f141e]/95 px-5 py-4 backdrop-blur-md">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span
                className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${game.badgeClass}`}
              >
                <span className={`h-1.5 w-1.5 rounded-full ${game.dotClass}`} />
                {game.shortName}
              </span>
              {character && mode === 'view' && (
                <>
                  <span
                    className={`rounded-md border px-2 py-0.5 text-[11px] font-bold ${META_TIER_STYLES[character.tier].badge}`}
                  >
                    {character.role}: {character.tier}
                  </span>
                  {character.secondaryRoles?.map((sr) => (
                    <span
                      key={sr.role}
                      className={`rounded-md border px-2 py-0.5 text-[11px] font-bold ${META_TIER_STYLES[sr.tier].badge}`}
                    >
                      {sr.role}: {sr.tier}
                    </span>
                  ))}
                  {character.tierNote && (
                    <span className="rounded-md border border-slate-700 bg-slate-800/80 px-2 py-0.5 text-[11px] text-slate-300">
                      {character.tierNote}
                    </span>
                  )}
                  {isOwned && (
                    <span className="inline-flex items-center gap-1 rounded-md border border-emerald-500/40 bg-emerald-500/15 px-2 py-0.5 text-[11px] font-semibold text-emerald-300">
                      <CheckCircle2 className="h-3 w-3" />
                      Dimiliki
                    </span>
                  )}
                </>
              )}
            </div>
            <h3
              id={titleId}
              className="mt-1.5 truncate text-lg font-bold text-slate-100"
            >
              {mode === 'view' && character
                ? character.name
                : character
                  ? `Edit Build: ${character.name}`
                  : `Tambah Karakter & Build (${game.shortName})`}
            </h3>
            {mode === 'view' && character && (
              <p className="mt-0.5 text-xs text-slate-400">
                {character.rarity}★ • {character.element} •{' '}
                {[
                  character.role,
                  ...(character.secondaryRoles?.map((sr) => sr.role) ?? []),
                ].join(' / ')}
                {character.weaponType ? ` • ${character.weaponType}` : ''}
              </p>
            )}
          </div>

          <div className="flex items-center gap-1.5">
            {mode === 'view' && character && (
              <>
                <a
                  href={prydwenUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 rounded-lg border border-sky-500/35 bg-sky-500/10 px-2.5 py-1.5 text-xs font-semibold text-sky-200 transition hover:bg-sky-500/20"
                >
                  Prydwen
                  <ExternalLink className="h-3.5 w-3.5" />
                </a>
                <button
                  type="button"
                  onClick={() => setMode('edit')}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-800/80 px-2.5 py-1.5 text-xs font-semibold text-slate-200 transition hover:bg-slate-700"
                >
                  <Pencil className="h-3.5 w-3.5" />
                  Edit
                </button>
              </>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Tutup modal"
              className="rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-800 hover:text-slate-100"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Body */}
        {mode === 'view' && character ? (
          <div className="space-y-4 p-5 text-sm">
            {/* Weapons & Sets */}
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="rounded-xl border border-slate-800/90 bg-slate-900/60 p-3.5">
                <div className="mb-2 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-slate-400">
                  <Swords className="h-3.5 w-3.5 text-sky-400" />
                  {meta.weaponLabel}
                </div>
                {character.build.weapons.length > 0 ? (
                  <ol className="space-y-1.5 text-xs text-slate-200">
                    {character.build.weapons.map((w, idx) => (
                      <li key={w} className="flex items-start gap-2">
                        <span className="mt-0.5 inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-slate-800 text-[10px] font-bold text-sky-300">
                          {idx + 1}
                        </span>
                        <span>{w}</span>
                      </li>
                    ))}
                  </ol>
                ) : (
                  <p className="text-xs italic text-slate-500">
                    Belum diisi — klik Edit untuk menambahkan.
                  </p>
                )}
              </div>

              <div className="rounded-xl border border-slate-800/90 bg-slate-900/60 p-3.5">
                <div className="mb-2 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-slate-400">
                  <Shield className="h-3.5 w-3.5 text-purple-400" />
                  {meta.setLabel}
                </div>
                {character.build.sets.length > 0 ? (
                  <ul className="space-y-1.5 text-xs text-slate-200">
                    {character.build.sets.map((s) => (
                      <li key={s} className="flex items-start gap-2">
                        <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-purple-400" />
                        <span>{s}</span>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-xs italic text-slate-500">
                    Belum diisi — klik Edit untuk menambahkan.
                  </p>
                )}
              </div>
            </div>

            {/* Main Stats & Substats */}
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="rounded-xl border border-slate-800/90 bg-slate-900/60 p-3.5">
                <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-400">
                  Main Stats
                </p>
                {character.build.mainStats.length > 0 ? (
                  <div className="flex flex-wrap gap-1.5">
                    {character.build.mainStats.map((stat) => (
                      <span
                        key={stat}
                        className="rounded-lg border border-slate-700/80 bg-slate-800/80 px-2.5 py-1 text-xs text-slate-200"
                      >
                        {stat}
                      </span>
                    ))}
                  </div>
                ) : (
                  <p className="text-xs italic text-slate-500">Belum diisi.</p>
                )}
              </div>

              <div className="rounded-xl border border-slate-800/90 bg-slate-900/60 p-3.5">
                <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-400">
                  Prioritas Substat
                </p>
                {character.build.substats.length > 0 ? (
                  <div className="flex flex-wrap items-center gap-1.5">
                    {character.build.substats.map((sub, i) => (
                      <span
                        key={sub}
                        className="inline-flex items-center gap-1 rounded-lg border border-amber-500/30 bg-amber-500/10 px-2.5 py-1 text-xs font-medium text-amber-200"
                      >
                        <span className="text-[10px] text-amber-400/80">
                          {i + 1}.
                        </span>
                        {sub}
                      </span>
                    ))}
                  </div>
                ) : (
                  <p className="text-xs italic text-slate-500">Belum diisi.</p>
                )}
              </div>
            </div>

            {/* Skill Priority & Notes */}
            {(character.build.skillPriority || character.build.notes) && (
              <div className="rounded-xl border border-slate-800/90 bg-slate-900/60 p-3.5 space-y-2.5">
                {character.build.skillPriority && (
                  <div>
                    <p className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-slate-400">
                      <Sparkles className="h-3.5 w-3.5 text-amber-400" />
                      {meta.skillLabel}
                    </p>
                    <p className="mt-1 font-mono text-xs text-slate-100">
                      {character.build.skillPriority}
                    </p>
                  </div>
                )}
                {character.build.notes && (
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">
                      Catatan Gameplay & Build
                    </p>
                    <p className="mt-1 whitespace-pre-line text-xs leading-relaxed text-slate-300">
                      {character.build.notes}
                    </p>
                  </div>
                )}
              </div>
            )}

            {/* Related Teams */}
            {relatedTeams.length > 0 && (
              <div className="rounded-xl border border-slate-800/90 bg-slate-900/60 p-3.5">
                <p className="mb-2 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-slate-400">
                  <Users className="h-3.5 w-3.5 text-emerald-400" />
                  Rekomendasi Tim ({relatedTeams.length})
                </p>
                <div className="space-y-2">
                  {relatedTeams.map((team) => (
                    <div
                      key={team.id}
                      className="rounded-lg border border-slate-800 bg-slate-950/60 p-2.5"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-slate-100">
                          {team.name}
                        </span>
                        <span
                          className={`rounded border px-1.5 py-0.5 text-[10px] font-bold ${META_TIER_STYLES[team.tier].badge}`}
                        >
                          {team.tier}
                        </span>
                      </div>
                      <div className="mt-1.5 flex flex-wrap gap-1.5">
                        {team.members.map((m, idx) => (
                          <span
                            key={`${team.id}-${idx}`}
                            className={`rounded-md border px-2 py-0.5 text-[11px] ${
                              m.name.toLowerCase() ===
                              character.name.toLowerCase()
                                ? 'border-sky-400/50 bg-sky-500/15 font-semibold text-sky-200'
                                : 'border-slate-700/80 bg-slate-900 text-slate-300'
                            }`}
                          >
                            {m.name}
                            <span className="ml-1 text-[10px] text-slate-500">
                              ({m.role})
                            </span>
                          </span>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Video Build Guides YouTube (Monid $0 Free) */}
            <div className="rounded-xl border border-slate-800/90 bg-slate-900/60 p-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-slate-400">
                  <Tv className="h-3.5 w-3.5 text-rose-400" />
                  Video Build Guide YouTube
                </p>
                <div className="flex items-center gap-2">
                  <a
                    href={buildYoutubeFallbackSearchUrl(
                      buildGuideSearchQuery(gameId, character.name)
                    )}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-[11px] text-slate-400 hover:text-slate-200"
                  >
                    Buka di YouTube
                    <ExternalLink className="h-3 w-3" />
                  </a>
                  <button
                    type="button"
                    disabled={loadingGuides}
                    onClick={handleLoadYoutubeGuides}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-rose-500/35 bg-rose-500/15 px-2.5 py-1 text-[11px] font-semibold text-rose-200 transition hover:bg-rose-500/25 disabled:opacity-50"
                  >
                    {loadingGuides ? (
                      <Loader2 className="h-3 w-3 animate-spin" />
                    ) : (
                      <Play className="h-3 w-3 fill-rose-300 text-rose-300" />
                    )}
                    <span>{guideData ? 'Muat Ulang' : 'Cari Video Guide'}</span>
                  </button>
                </div>
              </div>

              {guideFetchError && (
                <p className="mt-2 text-xs text-rose-300">{guideFetchError}</p>
              )}

              {guideData && !guideData.configured && (
                <p className="mt-2 rounded-lg border border-amber-500/30 bg-amber-500/10 px-2.5 py-2 text-[11px] text-amber-200">
                  Pasang <code className="font-mono">MONID_API_KEY</code> gratis dari app.monid.ai di env untuk memuat video langsung di sini, atau klik <strong>Buka di YouTube</strong> di atas.
                </p>
              )}

              {guideData?.error && (
                <p className="mt-2 text-xs text-amber-300">{guideData.error}</p>
              )}

              {guideData && guideData.configured && guideData.items.length > 0 && (
                <div className="mt-3 grid gap-2.5 sm:grid-cols-2">
                  {guideData.items.map((vid) => {
                    const dur = formatVideoDuration(vid.durationSeconds);
                    const views = formatCompactViews(vid.views);
                    return (
                      <a
                        key={vid.id}
                        href={vid.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="group flex gap-2.5 rounded-lg border border-slate-800 bg-slate-950/70 p-2 transition hover:border-rose-500/45 hover:bg-slate-900"
                      >
                        <div className="relative h-16 w-28 shrink-0 overflow-hidden rounded-md bg-slate-900">
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            src={vid.thumbnailUrl}
                            alt={vid.title}
                            loading="lazy"
                            referrerPolicy="no-referrer"
                            className="h-full w-full object-cover"
                          />
                          {dur && (
                            <span className="absolute bottom-1 right-1 rounded bg-black/80 px-1 py-0.5 font-mono text-[9px] font-semibold text-white">
                              {dur}
                            </span>
                          )}
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="line-clamp-2 text-[11px] font-semibold leading-snug text-slate-100 group-hover:text-white">
                            {vid.title}
                          </p>
                          <p className="mt-1 truncate text-[10px] text-slate-400">
                            {vid.channelName}
                            {views ? ` • ${views}` : ''}
                          </p>
                        </div>
                      </a>
                    );
                  })}
                </div>
              )}

              {guideData &&
                guideData.configured &&
                !guideData.error &&
                guideData.items.length === 0 && (
                  <p className="mt-2 text-xs text-slate-400">
                    Tidak ada video guide ditemukan untuk {character.name}.
                  </p>
                )}
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4 p-5 text-xs">
            {formError && (
              <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-rose-200">
                {formError}
              </div>
            )}

            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block font-semibold text-slate-300">
                  Nama Karakter *
                </label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Contoh: Arlecchino / Castorice"
                  className="w-full rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-slate-100 focus:border-sky-500 focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="mb-1 block font-semibold text-slate-300">
                    Tier
                  </label>
                  <select
                    value={tier}
                    onChange={(e) => setTier(e.target.value as MetaTier)}
                    className="w-full rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-slate-100 focus:border-sky-500 focus:outline-none"
                  >
                    {META_TIERS.map((t) => (
                      <option key={t} value={t}>
                        {t}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="mb-1 block font-semibold text-slate-300">
                    Rarity (★)
                  </label>
                  <select
                    value={rarity}
                    onChange={(e) => setRarity(Number(e.target.value))}
                    className="w-full rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-slate-100 focus:border-sky-500 focus:outline-none"
                  >
                    <option value={6}>6★</option>
                    <option value={5}>5★</option>
                    <option value={4}>4★</option>
                  </select>
                </div>
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-3">
              <div>
                <label className="mb-1 block font-semibold text-slate-300">
                  Element / Attribute
                </label>
                <input
                  type="text"
                  value={element}
                  onChange={(e) => setElement(e.target.value)}
                  placeholder="Pyro / Quantum / Cryo"
                  className="w-full rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-slate-100 focus:border-sky-500 focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block font-semibold text-slate-300">
                  Role
                </label>
                <input
                  type="text"
                  value={role}
                  onChange={(e) => setRole(e.target.value)}
                  placeholder="DPS / Sub-DPS / Support"
                  className="w-full rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-slate-100 focus:border-sky-500 focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block font-semibold text-slate-300">
                  Path / Weapon Type
                </label>
                <input
                  type="text"
                  value={weaponType}
                  onChange={(e) => setWeaponType(e.target.value)}
                  placeholder="Opsional (Sword / Harmony)"
                  className="w-full rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-slate-100 focus:border-sky-500 focus:outline-none"
                />
              </div>
            </div>

            {/* Role Tambahan (Double Role) */}
            <div className="rounded-xl border border-slate-800/90 bg-slate-900/45 p-3">
              <div className="flex items-center justify-between gap-2">
                <span className="font-semibold text-slate-300">
                  Role Tambahan / Double Role (opsional)
                </span>
                {secondaryRoles.length < 3 && (
                  <button
                    type="button"
                    onClick={() => {
                      const fallbackRole =
                        meta.defaultRoles.find(
                          (r) =>
                            r.toLowerCase() !== role.trim().toLowerCase() &&
                            !secondaryRoles.some(
                              (sr) => sr.role.toLowerCase() === r.toLowerCase()
                            )
                        ) ?? 'Sub-DPS';
                      setSecondaryRoles((prev) => [
                        ...prev,
                        { role: fallbackRole, tier },
                      ]);
                    }}
                    className="rounded-lg border border-sky-500/40 bg-sky-500/15 px-2 py-0.5 text-[11px] font-semibold text-sky-200 transition hover:bg-sky-500/25"
                  >
                    + Tambah Role
                  </button>
                )}
              </div>
              {secondaryRoles.length > 0 ? (
                <div className="mt-2 space-y-2">
                  {secondaryRoles.map((sr, idx) => (
                    <div
                      key={idx}
                      className="grid grid-cols-[1fr_92px_1fr_auto] items-center gap-2"
                    >
                      <input
                        type="text"
                        value={sr.role}
                        onChange={(e) =>
                          setSecondaryRoles((prev) =>
                            prev.map((item, i) =>
                              i === idx ? { ...item, role: e.target.value } : item
                            )
                          )
                        }
                        placeholder="Sub-DPS / Buffer"
                        className="rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-slate-100 focus:border-sky-500 focus:outline-none"
                      />
                      <select
                        value={sr.tier}
                        onChange={(e) =>
                          setSecondaryRoles((prev) =>
                            prev.map((item, i) =>
                              i === idx
                                ? { ...item, tier: e.target.value as MetaTier }
                                : item
                            )
                          )
                        }
                        className="rounded-lg border border-slate-700 bg-slate-950 px-2 py-1.5 text-slate-100 focus:border-sky-500 focus:outline-none"
                      >
                        {META_TIERS.map((t) => (
                          <option key={t} value={t}>
                            {t}
                          </option>
                        ))}
                      </select>
                      <input
                        type="text"
                        value={sr.tierNote ?? ''}
                        onChange={(e) =>
                          setSecondaryRoles((prev) =>
                            prev.map((item, i) =>
                              i === idx
                                ? { ...item, tierNote: e.target.value }
                                : item
                            )
                          )
                        }
                        placeholder="Catatan (opsional)"
                        className="rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-slate-100 focus:border-sky-500 focus:outline-none"
                      />
                      <button
                        type="button"
                        onClick={() =>
                          setSecondaryRoles((prev) =>
                            prev.filter((_, i) => i !== idx)
                          )
                        }
                        aria-label="Hapus role tambahan"
                        className="rounded-lg p-1.5 text-slate-400 transition hover:bg-rose-500/15 hover:text-rose-300"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="mt-1 text-[11px] text-slate-500">
                  Klik &quot;+ Tambah Role&quot; jika karakter ini muncul di lebih dari 1 kolom Tier List (misal DPS &amp; Sub-DPS).
                </p>
              )}
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block font-semibold text-slate-300">
                  Catatan Tier (opsional)
                </label>
                <input
                  type="text"
                  value={tierNote}
                  onChange={(e) => setTierNote(e.target.value)}
                  placeholder="Contoh: C0, E0S0, Partner"
                  className="w-full rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-slate-100 focus:border-sky-500 focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block font-semibold text-slate-300">
                  Slug Prydwen (opsional)
                </label>
                <input
                  type="text"
                  value={prydwenSlug}
                  onChange={(e) => setPrydwenSlug(e.target.value)}
                  placeholder="Otomatis dari nama (mis: the-herta)"
                  className="w-full rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 font-mono text-slate-100 focus:border-sky-500 focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label className="mb-1 block font-semibold text-slate-300">
                URL Avatar / Portrait (opsional)
              </label>
              <input
                type="url"
                value={imageUrl}
                onChange={(e) => setImageUrl(e.target.value)}
                placeholder="https://..."
                className="w-full rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-slate-100 focus:border-sky-500 focus:outline-none"
              />
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block font-semibold text-slate-300">
                  {meta.weaponLabel} (1 per baris)
                </label>
                <textarea
                  rows={3}
                  value={weaponsText}
                  onChange={(e) => setWeaponsText(e.target.value)}
                  placeholder="Senjata 1&#10;Senjata 2&#10;Senjata F2P"
                  className="w-full rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-slate-100 focus:border-sky-500 focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block font-semibold text-slate-300">
                  {meta.setLabel} (1 per baris)
                </label>
                <textarea
                  rows={3}
                  value={setsText}
                  onChange={(e) => setSetsText(e.target.value)}
                  placeholder="4pc Set Utama&#10;2pc Planar / Alternatif"
                  className="w-full rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-slate-100 focus:border-sky-500 focus:outline-none"
                />
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block font-semibold text-slate-300">
                  Main Stats (1 per baris)
                </label>
                <textarea
                  rows={3}
                  value={mainStatsText}
                  onChange={(e) => setMainStatsText(e.target.value)}
                  placeholder="Body: CRIT DMG&#10;Boots: SPD&#10;Rope: ERR"
                  className="w-full rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-slate-100 focus:border-sky-500 focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block font-semibold text-slate-300">
                  Substats Priority (pisahkan koma/baris)
                </label>
                <textarea
                  rows={3}
                  value={substatsText}
                  onChange={(e) => setSubstatsText(e.target.value)}
                  placeholder="CRIT Rate, CRIT DMG, ATK%, SPD"
                  className="w-full rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-slate-100 focus:border-sky-500 focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label className="mb-1 block font-semibold text-slate-300">
                {meta.skillLabel}
              </label>
              <input
                type="text"
                value={skillPriority}
                onChange={(e) => setSkillPriority(e.target.value)}
                placeholder="Ultimate > Skill > Talent > Basic"
                className="w-full rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 font-mono text-slate-100 focus:border-sky-500 focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1 block font-semibold text-slate-300">
                Catatan Build & Gameplay
              </label>
              <textarea
                rows={3}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Tips rotasi, target stat minimum, sinergi tim..."
                className="w-full rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-slate-100 focus:border-sky-500 focus:outline-none"
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-800 pt-3">
              <div>
                {character && onDelete && (
                  <button
                    type="button"
                    disabled={saving}
                    onClick={handleDelete}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-rose-500/35 bg-rose-500/10 px-3 py-2 font-semibold text-rose-200 transition hover:bg-rose-500/20 disabled:opacity-50"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    Hapus
                  </button>
                )}
              </div>
              <div className="flex items-center gap-2">
                {character && (
                  <button
                    type="button"
                    onClick={() => setMode('view')}
                    className="rounded-xl border border-slate-700 px-3.5 py-2 font-semibold text-slate-300 hover:bg-slate-800"
                  >
                    Batal Edit
                  </button>
                )}
                <button
                  type="submit"
                  disabled={saving}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-sky-500 px-4 py-2 font-semibold text-slate-950 transition hover:bg-sky-400 disabled:opacity-60"
                >
                  <Save className="h-3.5 w-3.5" />
                  {saving ? 'Menyimpan...' : 'Simpan Karakter'}
                </button>
              </div>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
