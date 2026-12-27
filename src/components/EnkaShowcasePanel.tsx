'use client';

import { FormEvent, useCallback, useState } from 'react';
import {
  AlertTriangle,
  Award,
  Check,
  Copy,
  ExternalLink,
  Layers,
  Loader2,
  RefreshCw,
  Search,
  Shield,
  Sparkles,
  Swords,
  UserCheck,
} from 'lucide-react';
import {
  EnkaCharacterBuild,
  EnkaGameId,
  EnkaShowcaseResponse,
  evaluateEnkaBuild,
  validateEnkaUid,
} from '@/lib/enkaShowcase';
import { GameId, GameMetaGuide } from '@/types/event';
import { GAMES } from '@/lib/games';
import { formatWibTime } from '@/lib/time';

interface EnkaShowcasePanelProps {
  defaultUids?: Partial<Record<EnkaGameId, string>>;
  metaGuides?: Partial<Record<GameId, GameMetaGuide>>;
}

const STORAGE_KEY = 'enka_showcase_last_uids_v1';

function readStoredUids(): Partial<Record<EnkaGameId, string>> {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    return {
      genshin: typeof parsed.genshin === 'string' ? parsed.genshin : undefined,
      hsr: typeof parsed.hsr === 'string' ? parsed.hsr : undefined,
    };
  } catch {
    return {};
  }
}

function saveStoredUid(game: EnkaGameId, uid: string) {
  if (typeof window === 'undefined') return;
  try {
    const prev = readStoredUids();
    window.localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({ ...prev, [game]: uid })
    );
  } catch {
    // Ignore localStorage quota/privacy errors
  }
}

function getCritValueTier(cv: number): { label: string; badgeClass: string } {
  if (cv >= 220) {
    return {
      label: 'Godlike',
      badgeClass: 'border-amber-400/40 bg-amber-500/20 text-amber-200',
    };
  }
  if (cv >= 180) {
    return {
      label: 'Great',
      badgeClass: 'border-emerald-400/40 bg-emerald-500/15 text-emerald-200',
    };
  }
  if (cv >= 140) {
    return {
      label: 'Solid',
      badgeClass: 'border-sky-400/40 bg-sky-500/15 text-sky-200',
    };
  }
  return {
    label: 'Starter',
    badgeClass: 'border-white/15 bg-slate-800/80 text-slate-300',
  };
}

function CharacterPortrait({
  character,
  sizeClass = 'h-12 w-12',
}: {
  character: EnkaCharacterBuild;
  sizeClass?: string;
}) {
  const [failed, setFailed] = useState(false);
  const initials = character.name.trim().slice(0, 2).toUpperCase();

  return (
    <div
      className={`relative shrink-0 overflow-hidden rounded-xl border ${
        character.rarity >= 5
          ? 'border-amber-400/50 bg-gradient-to-br from-amber-500/20 to-slate-900'
          : 'border-purple-400/45 bg-gradient-to-br from-purple-500/20 to-slate-900'
      } ${sizeClass}`}
    >
      {character.iconUrl && !failed ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={character.iconUrl}
          alt={character.name}
          loading="lazy"
          referrerPolicy="no-referrer"
          onError={() => setFailed(true)}
          className="h-full w-full object-cover"
        />
      ) : (
        <div className="flex h-full w-full items-center justify-center text-xs font-bold text-slate-200">
          {initials}
        </div>
      )}
    </div>
  );
}

export function EnkaShowcasePanel({ defaultUids, metaGuides }: EnkaShowcasePanelProps) {
  const [activeGame, setActiveGame] = useState<EnkaGameId>('genshin');
  const [uidByGame, setUidByGame] = useState<Record<EnkaGameId, string>>(() => {
    const stored = readStoredUids();
    return {
      genshin: stored.genshin || defaultUids?.genshin || '',
      hsr: stored.hsr || defaultUids?.hsr || '',
    };
  });

  const [showcaseByGame, setShowcaseByGame] = useState<
    Partial<Record<EnkaGameId, EnkaShowcaseResponse>>
  >({});
  const [selectedCharIdByGame, setSelectedCharIdByGame] = useState<
    Partial<Record<EnkaGameId, string>>
  >({});
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copiedUid, setCopiedUid] = useState(false);

  const currentUid = uidByGame[activeGame] || defaultUids?.[activeGame] || '';
  const currentShowcase = showcaseByGame[activeGame] ?? null;

  const selectedCharacter: EnkaCharacterBuild | null = (() => {
    if (!currentShowcase || currentShowcase.characters.length === 0) return null;
    const pickedId = selectedCharIdByGame[activeGame];
    return (
      currentShowcase.characters.find((c) => c.id === pickedId) ??
      currentShowcase.characters[0]
    );
  })();

  const loadShowcase = useCallback(
    async (game: EnkaGameId, uidInput: string, force = false) => {
      const cleanUid = validateEnkaUid(uidInput);
      if (!cleanUid) {
        setError('Masukkan UID yang valid (9–10 digit angka).');
        return;
      }

      setLoading(true);
      setError(null);
      try {
        const res = await fetch(
          `/api/enka-showcase?game=${game}&uid=${encodeURIComponent(cleanUid)}${
            force ? '&force=1' : ''
          }`,
          { cache: 'no-store' }
        );
        const payload = (await res.json()) as EnkaShowcaseResponse & {
          error?: string;
        };
        if (!res.ok || payload.error) {
          throw new Error(payload.error || `HTTP ${res.status}`);
        }
        saveStoredUid(game, cleanUid);
        setUidByGame((prev) => ({ ...prev, [game]: cleanUid }));
        setShowcaseByGame((prev) => ({ ...prev, [game]: payload }));
        if (payload.characters.length > 0) {
          setSelectedCharIdByGame((prev) => ({
            ...prev,
            [game]: payload.characters[0].id,
          }));
        }
      } catch (err) {
        setError(
          err instanceof Error
            ? err.message
            : 'Gagal memuat Enka.Network showcase.'
        );
      } finally {
        setLoading(false);
      }
    },
    []
  );

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    void loadShowcase(activeGame, currentUid, false);
  };

  const handleCopyUid = async (uid: string) => {
    try {
      await navigator.clipboard.writeText(uid);
      setCopiedUid(true);
      setTimeout(() => setCopiedUid(false), 1800);
    } catch {
      // Ignore clipboard failure
    }
  };

  return (
    <section
      aria-label="Enka.Network Character Showcase"
      className="rounded-2xl border border-white/10 bg-slate-900/60 p-4 shadow-lg backdrop-blur sm:p-5"
    >
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <Sparkles className="h-5 w-5 text-amber-300" />
            <h2 className="text-base font-bold text-white sm:text-lg">
              Enka.Network Build Showcase
            </h2>
            <span className="rounded-full border border-emerald-400/30 bg-emerald-500/10 px-2 py-0.5 text-[10px] font-semibold text-emerald-300">
              Gratis • Tanpa API Key
            </span>
          </div>
          <p className="mt-1 text-xs text-slate-400">
            Masukkan UID Genshin Impact atau Honkai: Star Rail untuk melihat
            Build Card karakter showcase akunmu lengkap dengan senjata,
            artefak/relic, substat, dan Crit Value (CV).
          </p>
        </div>

        {/* Game Switcher */}
        <div className="flex items-center gap-1 rounded-xl border border-white/10 bg-slate-950/70 p-1">
          {(['genshin', 'hsr'] as EnkaGameId[]).map((gid) => {
            const active = activeGame === gid;
            return (
              <button
                key={gid}
                type="button"
                onClick={() => {
                  setActiveGame(gid);
                  setError(null);
                }}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                  active
                    ? 'bg-indigo-500/25 text-indigo-100 ring-1 ring-indigo-400/40'
                    : 'text-slate-400 hover:bg-white/5 hover:text-slate-200'
                }`}
              >
                {GAMES[gid].shortName}
              </button>
            );
          })}
        </div>
      </div>

      {/* UID Search Form */}
      <form
        onSubmit={handleSubmit}
        className="mt-4 flex flex-wrap items-center gap-2"
      >
        <div className="relative min-w-[220px] flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
          <input
            type="text"
            inputMode="numeric"
            value={currentUid}
            onChange={(e) =>
              setUidByGame((prev) => ({
                ...prev,
                [activeGame]: e.target.value.replace(/[^\d]/g, ''),
              }))
            }
            placeholder={
              activeGame === 'genshin'
                ? 'Masukkan UID Genshin (contoh: 800123456)'
                : 'Masukkan UID HSR (contoh: 800123456)'
            }
            className="w-full rounded-xl border border-white/10 bg-slate-950/80 py-2 pl-9 pr-3 text-sm text-white placeholder:text-slate-500 focus:border-indigo-400/60 focus:outline-none"
          />
        </div>

        <button
          type="submit"
          disabled={loading}
          className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-500 px-4 py-2 text-xs font-semibold text-white transition hover:bg-indigo-400 disabled:cursor-not-allowed disabled:opacity-60"
        >
          {loading ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
          ) : (
            <UserCheck className="h-3.5 w-3.5" />
          )}
          <span>{loading ? 'Memuat...' : 'Ambil Showcase'}</span>
        </button>

        {currentShowcase && (
          <button
            type="button"
            disabled={loading}
            onClick={() => void loadShowcase(activeGame, currentShowcase.uid, true)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-white/10 bg-slate-800/80 px-3 py-2 text-xs font-medium text-slate-200 transition hover:bg-slate-700/80 disabled:opacity-60"
            title="Muat ulang dari Enka.Network (cooldown 60 detik)"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>
        )}
      </form>

      {/* Error */}
      {error && (
        <div className="mt-3 flex items-start gap-2 rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 text-xs text-rose-200">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-rose-300" />
          <span>{error}</span>
        </div>
      )}

      {/* Empty State */}
      {!currentShowcase && !loading && !error && (
        <div className="mt-4 rounded-xl border border-dashed border-white/10 bg-slate-950/40 p-5 text-center text-xs text-slate-400">
          <p className="font-medium text-slate-300">
            Belum ada showcase {GAMES[activeGame].name} yang dimuat.
          </p>
          <p className="mt-1 text-slate-500">
            Pastikan opsi <span className="text-slate-300">Show Character Details</span>{' '}
            (Genshin) atau <span className="text-slate-300">Support / Starfaring Companions</span>{' '}
            (HSR) aktif di profil in-game kamu.
          </p>
        </div>
      )}

      {/* Loaded Showcase */}
      {currentShowcase && (
        <div className="mt-4 space-y-4">
          {/* Player Summary Bar */}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-white/10 bg-slate-950/60 px-4 py-3">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-sm font-bold text-white">
                  {currentShowcase.player.nickname}
                </span>
                <button
                  type="button"
                  onClick={() => void handleCopyUid(currentShowcase.player.uid)}
                  className="inline-flex items-center gap-1 rounded-md border border-white/10 bg-slate-800/80 px-2 py-0.5 font-mono text-[11px] text-slate-300 transition hover:bg-slate-700"
                >
                  <span>UID {currentShowcase.player.uid}</span>
                  {copiedUid ? (
                    <Check className="h-3 w-3 text-emerald-400" />
                  ) : (
                    <Copy className="h-3 w-3 text-slate-400" />
                  )}
                </button>
                {currentShowcase.player.level > 0 && (
                  <span className="rounded-md bg-indigo-500/15 px-2 py-0.5 text-[11px] font-semibold text-indigo-200">
                    {activeGame === 'genshin' ? 'AR' : 'TL'}{' '}
                    {currentShowcase.player.level}
                  </span>
                )}
                {currentShowcase.player.worldLevel !== null && (
                  <span className="rounded-md bg-slate-800 px-2 py-0.5 text-[11px] text-slate-300">
                    {activeGame === 'genshin' ? 'WL' : 'EQ'}{' '}
                    {currentShowcase.player.worldLevel}
                  </span>
                )}
                {currentShowcase.player.achievements !== null && (
                  <span className="inline-flex items-center gap-1 rounded-md bg-amber-500/10 px-2 py-0.5 text-[11px] text-amber-200">
                    <Award className="h-3 w-3" />
                    {currentShowcase.player.achievements}
                  </span>
                )}
                {currentShowcase.player.abyssLabel && (
                  <span className="rounded-md bg-purple-500/15 px-2 py-0.5 text-[11px] text-purple-200">
                    {currentShowcase.player.abyssLabel}
                  </span>
                )}
              </div>
              {currentShowcase.player.signature && (
                <p className="mt-1 truncate text-xs text-slate-400">
                  &ldquo;{currentShowcase.player.signature}&rdquo;
                </p>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-400">
              <span>
                Update: {formatWibTime(currentShowcase.fetchedAt)} WIB
                {currentShowcase.cached ? ' (cache)' : ''}
              </span>
              <a
                href={currentShowcase.profileUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 rounded-lg border border-white/10 bg-slate-800/80 px-2.5 py-1 font-medium text-indigo-200 transition hover:bg-slate-700"
              >
                <span>Enka.Network</span>
                <ExternalLink className="h-3 w-3" />
              </a>
            </div>
          </div>

          {currentShowcase.warning && (
            <div className="flex items-start gap-2 rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-amber-200">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-300" />
              <span>{currentShowcase.warning}</span>
            </div>
          )}

          {/* Character Selector Strip */}
          {currentShowcase.characters.length > 0 && (
            <div className="flex gap-2 overflow-x-auto pb-1">
              {currentShowcase.characters.map((ch) => {
                const isSelected = selectedCharacter?.id === ch.id;
                return (
                  <button
                    key={ch.id}
                    type="button"
                    onClick={() =>
                      setSelectedCharIdByGame((prev) => ({
                        ...prev,
                        [activeGame]: ch.id,
                      }))
                    }
                    className={`flex shrink-0 items-center gap-2.5 rounded-xl border px-2.5 py-2 text-left transition ${
                      isSelected
                        ? 'border-indigo-400/60 bg-indigo-500/15 ring-1 ring-indigo-400/30'
                        : 'border-white/10 bg-slate-950/50 hover:border-white/20 hover:bg-slate-800/60'
                    }`}
                  >
                    <CharacterPortrait character={ch} sizeClass="h-10 w-10" />
                    <div className="min-w-0">
                      <p className="max-w-[110px] truncate text-xs font-semibold text-white">
                        {ch.name}
                      </p>
                      <div className="mt-0.5 flex items-center gap-1 text-[10px] text-slate-400">
                        <span>Lv.{ch.level}</span>
                        <span>•</span>
                        <span className="font-semibold text-amber-300">
                          {ch.rankPrefix}
                          {ch.rank}
                        </span>
                        {ch.totalCritValue > 0 && (
                          <>
                            <span>•</span>
                            <span className="text-emerald-300">
                              {ch.totalCritValue} CV
                            </span>
                          </>
                        )}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          )}

          {/* Active Character Build Card */}
          {selectedCharacter && (
            <div className="grid gap-4 lg:grid-cols-12">
              {/* Left Column: Character Overview + Stats + Weapon */}
              <div className="space-y-3 lg:col-span-5">
                <div className="rounded-xl border border-white/10 bg-slate-950/65 p-4">
                  <div className="flex items-center gap-3">
                    <CharacterPortrait
                      character={selectedCharacter}
                      sizeClass="h-16 w-16"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <h3 className="truncate text-base font-bold text-white">
                          {selectedCharacter.name}
                        </h3>
                        <span className="rounded-md bg-amber-500/20 px-1.5 py-0.5 text-[11px] font-bold text-amber-200">
                          {selectedCharacter.rankPrefix}
                          {selectedCharacter.rank}
                        </span>
                      </div>
                      <p className="mt-0.5 text-xs text-slate-400">
                        Lv.{selectedCharacter.level} • {selectedCharacter.element}
                        {selectedCharacter.path ? ` • ${selectedCharacter.path}` : ''}
                      </p>
                      <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                        {selectedCharacter.talents.length > 0 && (
                          <span className="rounded-md border border-white/10 bg-slate-800/80 px-2 py-0.5 text-[10px] font-semibold text-slate-200">
                            Talents: {selectedCharacter.talents.join(' / ')}
                          </span>
                        )}
                        {selectedCharacter.totalCritValue > 0 && (
                          <span
                            className={`rounded-md border px-2 py-0.5 text-[10px] font-semibold ${
                              getCritValueTier(selectedCharacter.totalCritValue)
                                .badgeClass
                            }`}
                          >
                            Total CV {selectedCharacter.totalCritValue} (
                            {
                              getCritValueTier(selectedCharacter.totalCritValue)
                                .label
                            }
                            )
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Stats Grid */}
                  {selectedCharacter.stats.length > 0 && (
                    <div className="mt-3.5 grid grid-cols-2 gap-1.5 border-t border-white/10 pt-3">
                      {selectedCharacter.stats.map((st) => (
                        <div
                          key={st.label}
                          className="flex items-center justify-between rounded-lg bg-slate-900/90 px-2.5 py-1.5 text-xs"
                        >
                          <span className="truncate text-slate-400">{st.label}</span>
                          <span
                            className={`font-semibold ${
                              st.isCrit ? 'text-amber-300' : 'text-slate-100'
                            }`}
                          >
                            {st.value}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}

                  {/* Active Set Bonuses */}
                  {selectedCharacter.setBonuses.length > 0 && (
                    <div className="mt-3 flex flex-wrap gap-1.5 border-t border-white/10 pt-3">
                      {selectedCharacter.setBonuses.map((sb) => (
                        <span
                          key={`${sb.name}-${sb.count}`}
                          className="inline-flex items-center gap-1 rounded-lg border border-emerald-400/30 bg-emerald-500/10 px-2 py-1 text-[11px] font-medium text-emerald-200"
                        >
                          <Layers className="h-3 w-3" />
                          <span>
                            {sb.count}pc {sb.name}
                          </span>
                        </span>
                      ))}
                    </div>
                  )}
                </div>

                {/* Build Grader & Breakpoint Checker */}
                {(() => {
                  const evaluation = evaluateEnkaBuild(activeGame, selectedCharacter);
                  const matchedMeta = metaGuides?.[activeGame]?.characters.find(
                    (c) =>
                      c.name.trim().toLowerCase() ===
                      selectedCharacter.name.trim().toLowerCase()
                  );
                  return (
                    <div className="rounded-xl border border-white/10 bg-slate-950/65 p-3.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-slate-300">
                          <Award className="h-3.5 w-3.5 text-amber-300" />
                          <span>Build Grader &amp; Breakpoint</span>
                        </div>
                        <span
                          className={`rounded-md border px-2 py-0.5 font-mono text-xs font-bold ${evaluation.badgeClass}`}
                        >
                          Grade {evaluation.grade} ({evaluation.score}/100)
                        </span>
                      </div>

                      <div className="mt-2.5 space-y-1.5">
                        {evaluation.checks.map((chk) => {
                          const dotCls =
                            chk.status === 'optimal'
                              ? 'bg-emerald-400'
                              : chk.status === 'good'
                                ? 'bg-sky-400'
                                : 'bg-amber-400';
                          return (
                            <div
                              key={chk.label}
                              className="rounded-lg bg-slate-900/80 px-2.5 py-2 text-[11px]"
                            >
                              <div className="flex items-center justify-between gap-2">
                                <span className="inline-flex items-center gap-1.5 font-semibold text-slate-200">
                                  <span className={`h-1.5 w-1.5 rounded-full ${dotCls}`} />
                                  {chk.label}
                                </span>
                                <span className="font-mono font-semibold text-slate-100">
                                  {chk.valueLabel}
                                </span>
                              </div>
                              <p className="mt-0.5 text-[10px] text-slate-400">
                                {chk.note}
                              </p>
                            </div>
                          );
                        })}
                      </div>

                      {matchedMeta && (
                        <div className="mt-2.5 rounded-lg border border-indigo-500/25 bg-indigo-500/10 px-2.5 py-2 text-[11px]">
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-semibold text-indigo-200">
                              Referensi Meta Guide
                            </span>
                            <span className="rounded bg-indigo-500/25 px-1.5 py-0.5 font-mono text-[10px] font-bold text-indigo-100">
                              Tier {matchedMeta.tier} • {matchedMeta.role}
                            </span>
                          </div>
                          {matchedMeta.build?.substats && (
                            <p className="mt-1 text-[10px] text-slate-300">
                              Substat target: {matchedMeta.build.substats}
                            </p>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })()}

                {/* Weapon / Light Cone */}
                {selectedCharacter.weapon && (
                  <div className="rounded-xl border border-white/10 bg-slate-950/65 p-3.5">
                    <div className="mb-2 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-slate-400">
                      <Swords className="h-3.5 w-3.5 text-indigo-300" />
                      <span>
                        {activeGame === 'genshin' ? 'Weapon' : 'Light Cone'}
                      </span>
                    </div>
                    <div className="flex items-center gap-3">
                      {selectedCharacter.weapon.iconUrl && (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={selectedCharacter.weapon.iconUrl}
                          alt={selectedCharacter.weapon.name}
                          loading="lazy"
                          referrerPolicy="no-referrer"
                          className="h-12 w-12 shrink-0 rounded-lg border border-amber-400/30 bg-slate-900 object-contain p-0.5"
                        />
                      )}
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-xs font-bold text-white">
                          {selectedCharacter.weapon.name}
                        </p>
                        <p className="mt-0.5 text-[11px] text-slate-400">
                          Lv.{selectedCharacter.weapon.level} •{' '}
                          <span className="font-semibold text-amber-300">
                            {selectedCharacter.weapon.refinementPrefix}
                            {selectedCharacter.weapon.refinement}
                          </span>{' '}
                          • {'★'.repeat(Math.min(5, selectedCharacter.weapon.rarity))}
                        </p>
                        {selectedCharacter.weapon.stats.length > 0 && (
                          <div className="mt-1.5 flex flex-wrap gap-1.5">
                            {selectedCharacter.weapon.stats.map((ws) => (
                              <span
                                key={ws.label}
                                className="rounded bg-slate-800 px-1.5 py-0.5 text-[10px] text-slate-200"
                              >
                                {ws.label} {ws.value}
                              </span>
                            ))}
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                )}
              </div>

              {/* Right Column: Artifacts / Relics */}
              <div className="lg:col-span-7">
                <div className="rounded-xl border border-white/10 bg-slate-950/65 p-4">
                  <div className="mb-3 flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-200">
                      <Shield className="h-4 w-4 text-emerald-300" />
                      <span>
                        {activeGame === 'genshin'
                          ? `Artifacts (${selectedCharacter.equipment.length}/5)`
                          : `Relics & Planars (${selectedCharacter.equipment.length}/6)`}
                      </span>
                    </div>
                    <span className="text-[11px] text-slate-400">
                      CV = CRIT Rate × 2 + CRIT DMG
                    </span>
                  </div>

                  {selectedCharacter.equipment.length === 0 ? (
                    <p className="py-6 text-center text-xs text-slate-500">
                      Belum ada {activeGame === 'genshin' ? 'artefak' : 'relic'}{' '}
                      yang terpasang pada karakter ini.
                    </p>
                  ) : (
                    <div className="grid gap-2.5 sm:grid-cols-2">
                      {selectedCharacter.equipment.map((eq, idx) => (
                        <div
                          key={`${eq.slot}-${idx}`}
                          className="rounded-xl border border-white/10 bg-slate-900/80 p-3"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div className="flex min-w-0 items-center gap-2">
                              {eq.iconUrl && (
                                // eslint-disable-next-line @next/next/no-img-element
                                <img
                                  src={eq.iconUrl}
                                  alt={eq.slot}
                                  loading="lazy"
                                  referrerPolicy="no-referrer"
                                  className="h-9 w-9 shrink-0 rounded-lg bg-slate-950 object-contain p-0.5 ring-1 ring-white/10"
                                />
                              )}
                              <div className="min-w-0">
                                <div className="flex items-center gap-1.5">
                                  <span className="text-[11px] font-bold text-slate-200">
                                    {eq.slot}
                                  </span>
                                  <span className="rounded bg-slate-800 px-1.5 py-0.5 text-[10px] font-semibold text-slate-300">
                                    +{eq.level}
                                  </span>
                                </div>
                                <p className="truncate text-[10px] text-slate-500">
                                  {eq.setName}
                                </p>
                              </div>
                            </div>

                            {eq.critValue > 0 && (
                              <span className="shrink-0 rounded-md border border-amber-400/30 bg-amber-500/10 px-1.5 py-0.5 text-[10px] font-bold text-amber-200">
                                {eq.critValue} CV
                              </span>
                            )}
                          </div>

                          {/* Main Stat */}
                          <div className="mt-2 flex items-center justify-between rounded-lg bg-indigo-500/10 px-2.5 py-1 text-xs">
                            <span className="text-indigo-200">
                              {eq.mainStat.label}
                            </span>
                            <span className="font-bold text-white">
                              {eq.mainStat.value}
                            </span>
                          </div>

                          {/* Substats */}
                          {eq.substats.length > 0 && (
                            <div className="mt-2 grid grid-cols-2 gap-x-2 gap-y-1 text-[11px]">
                              {eq.substats.map((sub, sIdx) => (
                                <div
                                  key={`${sub.label}-${sIdx}`}
                                  className="flex items-center justify-between gap-1"
                                >
                                  <span
                                    className={`truncate ${
                                      sub.isCrit
                                        ? 'font-medium text-amber-200'
                                        : 'text-slate-400'
                                    }`}
                                  >
                                    {sub.label}
                                  </span>
                                  <span
                                    className={`font-semibold ${
                                      sub.isCrit
                                        ? 'text-amber-300'
                                        : 'text-slate-200'
                                    }`}
                                  >
                                    {sub.value}
                                  </span>
                                </div>
                              ))}
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
