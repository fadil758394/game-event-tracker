'use client';

import { useEffect, useMemo, useState } from 'react';
import {
  BookOpen,
  CheckCircle2,
  ExternalLink,
  Pencil,
  Plus,
  RotateCcw,
  Search,
  Shield,
  Swords,
  Trophy,
  Upload,
  Users,
} from 'lucide-react';
import { MetaCharacterModal } from '@/components/MetaCharacterModal';
import { MetaImportModal } from '@/components/MetaImportModal';
import { MetaTeamModal } from '@/components/MetaTeamModal';
import { GAMES, GAME_ORDER } from '@/lib/games';
import {
  META_TIERS,
  META_TIER_STYLES,
  PRYDWEN_GAME_META,
  ParsedMetaImport,
  TIER_LIST_COLUMNS,
  getPrydwenCharacterUrl,
  getPrydwenTeamUrl,
  getPrydwenTierListUrl,
  resolveTierColumnKey,
} from '@/lib/metaGuides';
import {
  GameId,
  GameMetaGuide,
  MetaCharacterEntry,
  MetaTeamEntry,
  MetaTier,
} from '@/types/event';

type MetaSubTab = 'tier_list' | 'teams' | 'builds';

export interface MetaFocusRequest {
  gameId: GameId;
  query: string;
  nonce: number;
}

interface MetaGuidesPanelProps {
  guides: Record<GameId, GameMetaGuide>;
  customGames: GameId[];
  selectedGames: GameId[];
  ownedCharacterNamesByGame: Record<GameId, string[]>;
  focusRequest?: MetaFocusRequest | null;
  error: string | null;
  onUpsertCharacter: (
    gameId: GameId,
    character: MetaCharacterEntry
  ) => Promise<void>;
  onDeleteCharacter: (gameId: GameId, characterId: string) => Promise<void>;
  onUpsertTeam: (gameId: GameId, team: MetaTeamEntry) => Promise<void>;
  onDeleteTeam: (gameId: GameId, teamId: string) => Promise<void>;
  onImportGuide: (
    gameId: GameId,
    incoming: ParsedMetaImport,
    mode: 'merge' | 'replace'
  ) => Promise<void>;
  onResetGame: (gameId: GameId) => Promise<void>;
}

function getRarityRing(rarity: number): string {
  if (rarity >= 6) return 'border-orange-400/55 bg-orange-500/15 text-orange-200';
  if (rarity === 5) return 'border-amber-400/50 bg-amber-500/15 text-amber-200';
  return 'border-purple-400/45 bg-purple-500/15 text-purple-200';
}

function MetaAvatar({
  name,
  rarity,
  imageUrl,
  sizeClass = 'h-9 w-9',
}: {
  name: string;
  rarity: number;
  imageUrl?: string;
  sizeClass?: string;
}) {
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  const failed = Boolean(imageUrl && failedUrl === imageUrl);
  return (
    <div
      className={`flex shrink-0 items-center justify-center overflow-hidden rounded-lg border text-[11px] font-bold ${sizeClass} ${getRarityRing(rarity)}`}
    >
      {imageUrl && !failed ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={imageUrl}
          alt={name}
          className="h-full w-full object-cover"
          loading="lazy"
          referrerPolicy="no-referrer"
          onError={() => setFailedUrl(imageUrl ?? null)}
        />
      ) : (
        name.slice(0, 2).toUpperCase()
      )}
    </div>
  );
}

export function MetaGuidesPanel({
  guides,
  customGames,
  selectedGames,
  ownedCharacterNamesByGame,
  focusRequest,
  error,
  onUpsertCharacter,
  onDeleteCharacter,
  onUpsertTeam,
  onDeleteTeam,
  onImportGuide,
  onResetGame,
}: MetaGuidesPanelProps) {
  const [activeGame, setActiveGame] = useState<GameId>(
    selectedGames[0] ?? 'genshin'
  );
  const [subTab, setSubTab] = useState<MetaSubTab>('tier_list');
  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState<string>('all');

  useEffect(() => {
    if (!focusRequest) return;
    const timer = setTimeout(() => {
      setActiveGame(focusRequest.gameId);
      setSubTab('tier_list');
      setSearch(focusRequest.query);
      setRoleFilter('all');
    }, 0);
    return () => clearTimeout(timer);
  }, [focusRequest]);
  const [onlyOwned, setOnlyOwned] = useState(false);

  const [charModal, setCharModal] = useState<{
    open: boolean;
    character: MetaCharacterEntry | null;
    mode: 'view' | 'edit';
  }>({ open: false, character: null, mode: 'view' });

  const [teamModal, setTeamModal] = useState<{
    open: boolean;
    team: MetaTeamEntry | null;
  }>({ open: false, team: null });

  const [importModalOpen, setImportModalOpen] = useState(false);

  const guide = guides[activeGame];
  const gameConfig = GAMES[activeGame];
  const prydwenMeta = PRYDWEN_GAME_META[activeGame];
  const isCustom = customGames.includes(activeGame);

  const ownedSet = useMemo(() => {
    const names = ownedCharacterNamesByGame[activeGame] ?? [];
    return new Set(names.map((n) => n.trim().toLowerCase()));
  }, [ownedCharacterNamesByGame, activeGame]);

  const availableRoles = useMemo(() => {
    const roles = new Set<string>();
    for (const c of guide.characters) {
      if (c.role) roles.add(c.role);
      if (c.secondaryRoles) {
        for (const sr of c.secondaryRoles) {
          if (sr.role) roles.add(sr.role);
        }
      }
    }
    return Array.from(roles);
  }, [guide.characters]);

  const filteredCharacters = useMemo(() => {
    const q = search.trim().toLowerCase();
    return guide.characters.filter((c) => {
      const matchesRole =
        roleFilter === 'all' ||
        c.role === roleFilter ||
        Boolean(c.secondaryRoles?.some((sr) => sr.role === roleFilter));
      if (!matchesRole) return false;
      if (onlyOwned && !ownedSet.has(c.name.toLowerCase())) return false;
      if (!q) return true;
      const haystack = [
        c.name,
        c.element,
        c.role,
        ...(c.secondaryRoles?.map((sr) => `${sr.role} ${sr.tier}`) ?? []),
        c.weaponType ?? '',
        c.tier,
        ...c.build.weapons,
        ...c.build.sets,
      ]
        .join(' ')
        .toLowerCase();
      return haystack.includes(q);
    });
  }, [guide.characters, roleFilter, onlyOwned, ownedSet, search]);

  const filteredTeams = useMemo(() => {
    const q = search.trim().toLowerCase();
    return guide.teams.filter((t) => {
      if (onlyOwned) {
        const hasAnyOwned = t.members.some((m) =>
          ownedSet.has(m.name.toLowerCase())
        );
        if (!hasAnyOwned) return false;
      }
      if (!q) return true;
      const haystack = [
        t.name,
        t.archetype,
        t.tier,
        t.substitutes ?? '',
        t.notes ?? '',
        ...t.members.map((m) => `${m.name} ${m.role}`),
      ]
        .join(' ')
        .toLowerCase();
      return haystack.includes(q);
    });
  }, [guide.teams, onlyOwned, ownedSet, search]);

  const tierPlacementsByTier = useMemo(() => {
    interface TierPlacement {
      key: string;
      char: MetaCharacterEntry;
      role: string;
      tier: MetaTier;
      tierNote?: string;
    }
    const grouped = new Map<MetaTier, TierPlacement[]>();
    for (const tier of META_TIERS) {
      grouped.set(tier, []);
    }
    for (const c of filteredCharacters) {
      if (roleFilter === 'all' || c.role === roleFilter) {
        grouped.get(c.tier)?.push({
          key: `${c.id}::primary`,
          char: c,
          role: c.role,
          tier: c.tier,
          tierNote: c.tierNote,
        });
      }
      if (c.secondaryRoles && c.secondaryRoles.length > 0) {
        for (const sr of c.secondaryRoles) {
          if (roleFilter === 'all' || sr.role === roleFilter) {
            grouped.get(sr.tier)?.push({
              key: `${c.id}::${sr.role}`,
              char: c,
              role: sr.role,
              tier: sr.tier,
              tierNote: sr.tierNote ?? c.tierNote,
            });
          }
        }
      }
    }
    return META_TIERS.map((tier) => ({
      tier,
      items: (grouped.get(tier) ?? []).sort((a, b) =>
        a.char.name.localeCompare(b.char.name)
      ),
    })).filter((row) => row.items.length > 0);
  }, [filteredCharacters, roleFilter]);

  const characterByNameMap = useMemo(() => {
    const map = new Map<string, MetaCharacterEntry>();
    for (const c of guide.characters) {
      map.set(c.name.toLowerCase(), c);
    }
    return map;
  }, [guide.characters]);

  const openCharacterByName = (name: string) => {
    const found = characterByNameMap.get(name.trim().toLowerCase());
    if (found) {
      setCharModal({ open: true, character: found, mode: 'view' });
    }
  };

  const handleResetGame = async () => {
    if (
      !window.confirm(
        `Kembalikan data Meta & Build ${gameConfig.name} ke dataset starter bawaan?`
      )
    ) {
      return;
    }
    await onResetGame(activeGame);
  };

  return (
    <section
      aria-label="Meta & Build Hub"
      className="rounded-2xl border border-slate-800/90 bg-[#11151f] p-4 shadow-lg sm:p-5"
    >
      {/* Top Header */}
      <div className="flex flex-col gap-3 border-b border-slate-800/80 pb-4 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <Trophy className="h-4 w-4 text-amber-400" />
            <h2 className="text-base font-bold text-slate-100">
              Meta &amp; Build Hub
            </h2>
            <span className="rounded-full border border-slate-700 bg-slate-800/80 px-2.5 py-0.5 text-[11px] font-medium text-slate-300">
              {guide.sourceLabel} • {guide.sourceVersion}
            </span>
          </div>
          <p className="mt-1 text-xs text-slate-400">
            Tier List, Team List, dan Build Karakter untuk 4 game — dapat diedit
            langsung atau di-import dari Prydwen.gg lewat browser Anda.
          </p>
        </div>

        {/* Action Toolbar */}
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() =>
              setCharModal({ open: true, character: null, mode: 'edit' })
            }
            className="inline-flex items-center gap-1.5 rounded-xl border border-sky-500/40 bg-sky-500/15 px-3 py-1.5 text-xs font-semibold text-sky-200 transition hover:bg-sky-500/25"
          >
            <Plus className="h-3.5 w-3.5" />
            Karakter
          </button>
          <button
            type="button"
            onClick={() => setTeamModal({ open: true, team: null })}
            className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-500/40 bg-emerald-500/15 px-3 py-1.5 text-xs font-semibold text-emerald-200 transition hover:bg-emerald-500/25"
          >
            <Plus className="h-3.5 w-3.5" />
            Tim
          </button>
          <button
            type="button"
            onClick={() => setImportModalOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-purple-500/40 bg-purple-500/15 px-3 py-1.5 text-xs font-semibold text-purple-200 transition hover:bg-purple-500/25"
          >
            <Upload className="h-3.5 w-3.5" />
            Import Prydwen / JSON
          </button>
          {isCustom && (
            <button
              type="button"
              onClick={handleResetGame}
              title="Reset ke Starter Data"
              className="inline-flex items-center gap-1 rounded-xl border border-slate-700 bg-slate-800/80 px-2.5 py-1.5 text-xs font-semibold text-slate-300 transition hover:bg-slate-700"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Reset
            </button>
          )}
        </div>
      </div>

      {error && (
        <div
          role="alert"
          className="mt-3 rounded-xl border border-rose-500/35 bg-rose-500/10 px-3.5 py-2 text-xs text-rose-200"
        >
          {error}
        </div>
      )}

      {/* 4-Game Switcher */}
      <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          {GAME_ORDER.map((gid) => {
            const g = GAMES[gid];
            const active = activeGame === gid;
            const gGuide = guides[gid];
            return (
              <button
                key={gid}
                type="button"
                onClick={() => {
                  setActiveGame(gid);
                  setRoleFilter('all');
                }}
                className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold transition ${
                  active
                    ? g.pillActiveClass
                    : 'border-slate-800 bg-slate-900/70 text-slate-400 hover:border-slate-700 hover:text-slate-200'
                }`}
              >
                <span className={`h-2 w-2 rounded-full ${g.dotClass}`} />
                <span>{g.shortName}</span>
                <span className="rounded bg-black/25 px-1.5 py-0.5 text-[10px] font-mono opacity-80">
                  {gGuide.characters.length}
                </span>
              </button>
            );
          })}
        </div>

        {/* Direct Prydwen Links for Active Game */}
        <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
          <a
            href={getPrydwenTierListUrl(activeGame)}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 rounded-lg border border-slate-700/80 bg-slate-900/80 px-2.5 py-1 font-semibold text-slate-300 transition hover:border-sky-500/40 hover:text-sky-200"
          >
            Prydwen Tier List
            <ExternalLink className="h-3 w-3" />
          </a>
          <a
            href={getPrydwenTeamUrl(activeGame)}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 rounded-lg border border-slate-700/80 bg-slate-900/80 px-2.5 py-1 font-semibold text-slate-300 transition hover:border-sky-500/40 hover:text-sky-200"
          >
            Prydwen Teams
            <ExternalLink className="h-3 w-3" />
          </a>
        </div>
      </div>

      {/* Sub-Tabs + Filters */}
      <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="inline-flex rounded-xl border border-slate-800 bg-slate-950/70 p-1">
          {(
            [
              {
                id: 'tier_list',
                label: `Tier List (${guide.characters.length})`,
                icon: Trophy,
              },
              {
                id: 'teams',
                label: `Team List (${guide.teams.length})`,
                icon: Users,
              },
              {
                id: 'builds',
                label: `Build Karakter`,
                icon: BookOpen,
              },
            ] as const
          ).map((tab) => {
            const Icon = tab.icon;
            const active = subTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setSubTab(tab.id)}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                  active
                    ? 'bg-sky-500/20 text-sky-200 ring-1 ring-sky-400/40'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                {tab.label}
              </button>
            );
          })}
        </div>

        {/* Search & Owned Filter */}
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative flex-1 sm:w-56 sm:flex-initial">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-500" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari karakter, tim, set..."
              className="w-full rounded-xl border border-slate-800 bg-slate-950/80 py-1.5 pl-8 pr-3 text-xs text-slate-100 placeholder:text-slate-500 focus:border-sky-500/60 focus:outline-none"
            />
          </div>

          {ownedSet.size > 0 && (
            <button
              type="button"
              onClick={() => setOnlyOwned((v) => !v)}
              className={`inline-flex items-center gap-1 rounded-xl border px-2.5 py-1.5 text-xs font-semibold transition ${
                onlyOwned
                  ? 'border-emerald-400/50 bg-emerald-500/15 text-emerald-200'
                  : 'border-slate-800 bg-slate-900/70 text-slate-400 hover:text-slate-200'
              }`}
            >
              <CheckCircle2 className="h-3.5 w-3.5" />
              Dimiliki ({ownedSet.size})
            </button>
          )}
        </div>
      </div>

      {/* Role Filter Pills (for Tier List & Builds) */}
      {subTab !== 'teams' && availableRoles.length > 0 && (
        <div className="mt-3 flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setRoleFilter('all')}
            className={`rounded-lg border px-2.5 py-1 text-[11px] font-semibold transition ${
              roleFilter === 'all'
                ? 'border-sky-400/50 bg-sky-500/15 text-sky-200'
                : 'border-slate-800 bg-slate-900/60 text-slate-400 hover:text-slate-200'
            }`}
          >
            Semua Role
          </button>
          {availableRoles.map((role) => (
            <button
              key={role}
              type="button"
              onClick={() => setRoleFilter(role)}
              className={`rounded-lg border px-2.5 py-1 text-[11px] font-semibold transition ${
                roleFilter === role
                  ? 'border-sky-400/50 bg-sky-500/15 text-sky-200'
                  : 'border-slate-800 bg-slate-900/60 text-slate-400 hover:text-slate-200'
              }`}
            >
              {role}
            </button>
          ))}
        </div>
      )}

      {/* SUB-TAB 1: TIER LIST (Multi-Column per Role ala Prydwen) */}
      {subTab === 'tier_list' && (
        <div className="mt-4 space-y-2.5">
          {tierPlacementsByTier.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-800 p-8 text-center text-xs text-slate-400">
              Tidak ada karakter yang cocok dengan filter saat ini.
            </div>
          ) : (
            (() => {
              const columns = TIER_LIST_COLUMNS[activeGame];
              const gridColsClass =
                columns.length === 4 ? 'lg:grid-cols-4' : 'lg:grid-cols-3';

              return (
                <>
                  {/* Column Header Bar (Desktop) */}
                  <div className="hidden overflow-hidden rounded-xl border border-slate-800/90 bg-slate-950/90 lg:flex">
                    <div className="flex w-20 shrink-0 items-center justify-center border-r border-slate-800/90 px-2 py-2.5 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                      Tier
                    </div>
                    <div
                      className={`grid flex-1 divide-x divide-slate-800/90 ${gridColsClass}`}
                    >
                      {columns.map((col) => (
                        <div
                          key={col.key}
                          className={`px-3 py-2.5 text-center text-[11px] font-extrabold uppercase tracking-wider ${col.headerClass}`}
                        >
                          {col.label}
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Tier Rows */}
                  {tierPlacementsByTier.map(({ tier, items }) => {
                    const style = META_TIER_STYLES[tier];
                    const byColumn = new Map<string, typeof items>(
                      columns.map((c) => [c.key, []])
                    );
                    for (const placement of items) {
                      const colKey = resolveTierColumnKey(activeGame, placement.role);
                      byColumn.get(colKey)?.push(placement);
                    }
                    const uniqueUnitCount = new Set(items.map((p) => p.char.id)).size;

                    return (
                      <div
                        key={tier}
                        className={`flex flex-col overflow-hidden rounded-xl border bg-slate-950/60 lg:flex-row ${style.rowBorder}`}
                      >
                        <div
                          className={`flex shrink-0 items-center justify-between px-3.5 py-2 lg:w-20 lg:flex-col lg:justify-center lg:border-r lg:border-slate-800/80 lg:py-3 ${style.labelBg}`}
                        >
                          <span
                            className={`text-base font-extrabold ${style.labelText}`}
                          >
                            {tier}
                          </span>
                          <span className="text-[10px] font-medium text-slate-300/80">
                            {uniqueUnitCount} unit
                          </span>
                        </div>

                        <div
                          className={`grid flex-1 grid-cols-1 divide-y divide-slate-800/70 lg:divide-x lg:divide-y-0 ${gridColsClass}`}
                        >
                          {columns.map((col) => {
                            const colItems = byColumn.get(col.key) ?? [];
                            return (
                              <div
                                key={`${tier}-${col.key}`}
                                className="min-h-[56px] p-2"
                              >
                                {/* Mobile Column Label */}
                                {colItems.length > 0 && (
                                  <p
                                    className={`mb-1.5 text-[10px] font-bold uppercase tracking-wider lg:hidden ${col.headerClass}`}
                                  >
                                    {col.label} ({colItems.length})
                                  </p>
                                )}

                                {colItems.length === 0 ? (
                                  <div className="hidden h-full items-center justify-center text-[10px] text-slate-700 lg:flex">
                                    —
                                  </div>
                                ) : (
                                  <div className="flex flex-wrap gap-1.5">
                                    {colItems.map((placement) => {
                                      const { char, role, tierNote } = placement;
                                      const owned = ownedSet.has(
                                        char.name.toLowerCase()
                                      );
                                      return (
                                        <button
                                          key={placement.key}
                                          type="button"
                                          onClick={() =>
                                            setCharModal({
                                              open: true,
                                              character: char,
                                              mode: 'view',
                                            })
                                          }
                                          title={`${char.name} (${char.rarity}★ ${char.element} • ${role}${tierNote ? ` • ${tierNote}` : ''})`}
                                          className="group flex min-w-[130px] max-w-full flex-1 items-center gap-2 rounded-lg border border-slate-800/90 bg-slate-900/80 px-2 py-1.5 text-left transition hover:border-sky-500/45 hover:bg-slate-900 sm:flex-initial"
                                        >
                                          <MetaAvatar
                                            name={char.name}
                                            rarity={char.rarity}
                                            imageUrl={char.imageUrl}
                                            sizeClass="h-8 w-8"
                                          />
                                          <div className="min-w-0 flex-1">
                                            <div className="flex items-center gap-1">
                                              <p className="truncate text-[11px] font-bold text-slate-100 group-hover:text-sky-200">
                                                {char.name}
                                              </p>
                                              {owned && (
                                                <CheckCircle2
                                                  className="h-3 w-3 shrink-0 text-emerald-400"
                                                  aria-label="Dimiliki"
                                                />
                                              )}
                                            </div>
                                            <p className="truncate text-[10px] text-slate-400">
                                              {char.element}
                                              {tierNote
                                                ? ` • ${tierNote.split('•')[0].trim()}`
                                                : ''}
                                            </p>
                                          </div>
                                        </button>
                                      );
                                    })}
                                  </div>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    );
                  })}
                </>
              );
            })()
          )}
        </div>
      )}

      {/* SUB-TAB 2: TEAM LIST */}
      {subTab === 'teams' && (
        <div className="mt-4 grid gap-3 md:grid-cols-2">
          {filteredTeams.length === 0 ? (
            <div className="col-span-full rounded-xl border border-dashed border-slate-800 p-8 text-center text-xs text-slate-400">
              Belum ada komposisi tim yang cocok. Klik <strong>+ Tim</strong>{' '}
              untuk menambah komposisi tim baru.
            </div>
          ) : (
            filteredTeams.map((team) => {
              const tierStyle = META_TIER_STYLES[team.tier];
              return (
                <div
                  key={team.id}
                  className="flex flex-col justify-between rounded-xl border border-slate-800/90 bg-slate-950/60 p-4"
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <span
                            className={`rounded-md border px-2 py-0.5 text-[11px] font-bold ${tierStyle.badge}`}
                          >
                            {team.tier}
                          </span>
                          <span className="rounded-md border border-slate-700/80 bg-slate-800/80 px-2 py-0.5 text-[11px] text-slate-300">
                            {team.archetype}
                          </span>
                        </div>
                        <h3 className="mt-1.5 text-sm font-bold text-slate-100">
                          {team.name}
                        </h3>
                      </div>

                      <button
                        type="button"
                        onClick={() => setTeamModal({ open: true, team })}
                        aria-label={`Edit tim ${team.name}`}
                        className="rounded-lg border border-slate-800 bg-slate-900 p-1.5 text-slate-400 transition hover:border-slate-700 hover:text-slate-100"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </button>
                    </div>

                    {/* Team Members */}
                    <div className="mt-3 grid grid-cols-2 gap-2">
                      {team.members.map((member, idx) => {
                        const hasBuild = characterByNameMap.has(
                          member.name.toLowerCase()
                        );
                        const owned = ownedSet.has(member.name.toLowerCase());
                        return (
                          <button
                            key={`${team.id}-m-${idx}`}
                            type="button"
                            disabled={!hasBuild}
                            onClick={() => openCharacterByName(member.name)}
                            className={`rounded-lg border px-2.5 py-2 text-left transition ${
                              hasBuild
                                ? 'border-slate-700/90 bg-slate-900/90 hover:border-sky-500/45 hover:bg-slate-800/90'
                                : 'cursor-default border-slate-800/80 bg-slate-900/50'
                            }`}
                          >
                            <div className="flex items-center justify-between gap-1">
                              <span className="truncate text-xs font-semibold text-slate-100">
                                {member.name}
                              </span>
                              {owned && (
                                <CheckCircle2 className="h-3 w-3 shrink-0 text-emerald-400" />
                              )}
                            </div>
                            <span className="block truncate text-[10px] text-slate-400">
                              {member.role}
                            </span>
                          </button>
                        );
                      })}
                    </div>

                    {team.substitutes && (
                      <p className="mt-2.5 text-[11px] text-slate-400">
                        <strong className="text-slate-300">Substitusi:</strong>{' '}
                        {team.substitutes}
                      </p>
                    )}

                    {team.notes && (
                      <p className="mt-1.5 text-xs leading-relaxed text-slate-300">
                        {team.notes}
                      </p>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}

      {/* SUB-TAB 3: BUILD KARAKTER */}
      {subTab === 'builds' && (
        <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {filteredCharacters.length === 0 ? (
            <div className="col-span-full rounded-xl border border-dashed border-slate-800 p-8 text-center text-xs text-slate-400">
              Tidak ada build karakter yang cocok dengan filter saat ini.
            </div>
          ) : (
            filteredCharacters.map((char) => {
              const owned = ownedSet.has(char.name.toLowerCase());
              const prydwenUrl = getPrydwenCharacterUrl(
                activeGame,
                char.prydwenSlug || char.name
              );
              return (
                <div
                  key={char.id}
                  className="flex flex-col justify-between rounded-xl border border-slate-800/90 bg-slate-950/60 p-3.5 transition hover:border-sky-500/40"
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          setCharModal({
                            open: true,
                            character: char,
                            mode: 'view',
                          })
                        }
                        className="flex min-w-0 items-center gap-2.5 text-left"
                      >
                        <div
                          className={`flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-lg border text-xs font-bold ${getRarityRing(char.rarity)}`}
                        >
                          {char.imageUrl ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img
                              src={char.imageUrl}
                              alt={char.name}
                              className="h-full w-full object-cover"
                              loading="lazy"
                            />
                          ) : (
                            char.name.slice(0, 2).toUpperCase()
                          )}
                        </div>
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <h3 className="truncate text-sm font-bold text-slate-100 hover:text-sky-200">
                              {char.name}
                            </h3>
                            {owned && (
                              <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-400" />
                            )}
                          </div>
                          <p className="truncate text-[11px] text-slate-400">
                            {char.rarity}★ • {char.element} • {char.role}
                          </p>
                        </div>
                      </button>

                      <span
                        className={`shrink-0 rounded-md border px-2 py-0.5 text-[11px] font-bold ${META_TIER_STYLES[char.tier].badge}`}
                      >
                        {char.tier}
                      </span>
                    </div>

                    {/* Quick Build Summary */}
                    <div className="mt-3 space-y-1.5 text-[11px]">
                      <div className="flex items-start gap-1.5 text-slate-300">
                        <Swords className="mt-0.5 h-3.5 w-3.5 shrink-0 text-sky-400" />
                        <span className="line-clamp-1">
                          <strong className="text-slate-400">
                            {prydwenMeta.weaponLabel.split(' ')[0]}:
                          </strong>{' '}
                          {char.build.weapons[0] || 'Belum diisi'}
                        </span>
                      </div>
                      <div className="flex items-start gap-1.5 text-slate-300">
                        <Shield className="mt-0.5 h-3.5 w-3.5 shrink-0 text-purple-400" />
                        <span className="line-clamp-1">
                          <strong className="text-slate-400">Set:</strong>{' '}
                          {char.build.sets[0] || 'Belum diisi'}
                        </span>
                      </div>
                      {char.build.substats.length > 0 && (
                        <p className="line-clamp-1 text-slate-400">
                          <strong className="text-slate-300">Substats:</strong>{' '}
                          {char.build.substats.slice(0, 3).join(' > ')}
                        </p>
                      )}
                    </div>
                  </div>

                  {/* Card Footer */}
                  <div className="mt-3 flex items-center justify-between gap-2 border-t border-slate-800/80 pt-2.5 text-[11px]">
                    <button
                      type="button"
                      onClick={() =>
                        setCharModal({
                          open: true,
                          character: char,
                          mode: 'view',
                        })
                      }
                      className="font-semibold text-sky-300 hover:text-sky-200"
                    >
                      Lihat Build Lengkap →
                    </button>
                    <a
                      href={prydwenUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-slate-400 hover:text-slate-200"
                    >
                      Prydwen
                      <ExternalLink className="h-3 w-3" />
                    </a>
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}

      {/* Modals */}
      {charModal.open && (
        <MetaCharacterModal
          gameId={activeGame}
          character={charModal.character}
          initialMode={charModal.mode}
          relatedTeams={
            charModal.character
              ? guide.teams.filter((t) =>
                  t.members.some(
                    (m) =>
                      m.name.toLowerCase() ===
                      charModal.character!.name.toLowerCase()
                  )
                )
              : []
          }
          isOwned={
            charModal.character
              ? ownedSet.has(charModal.character.name.toLowerCase())
              : false
          }
          onSave={(c) => onUpsertCharacter(activeGame, c)}
          onDelete={(id) => onDeleteCharacter(activeGame, id)}
          onClose={() =>
            setCharModal({ open: false, character: null, mode: 'view' })
          }
        />
      )}

      {teamModal.open && (
        <MetaTeamModal
          gameId={activeGame}
          team={teamModal.team}
          onSave={(t) => onUpsertTeam(activeGame, t)}
          onDelete={(id) => onDeleteTeam(activeGame, id)}
          onClose={() => setTeamModal({ open: false, team: null })}
        />
      )}

      {importModalOpen && (
        <MetaImportModal
          gameId={activeGame}
          currentGuide={guide}
          onImport={(incoming, mode) =>
            onImportGuide(activeGame, incoming, mode)
          }
          onClose={() => setImportModalOpen(false)}
        />
      )}
    </section>
  );
}
