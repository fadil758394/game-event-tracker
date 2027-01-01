'use client';

import { FormEvent, useMemo, useState } from 'react';
import {
  Check,
  ChevronDown,
  ChevronUp,
  Database,
  Flame,
  Hammer,
  Loader2,
  Minus,
  Plus,
  RefreshCw,
  Search,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { GAME_ORDER, GAMES } from '@/lib/games';
import {
  DOMAIN_SCHEDULE_PRESETS,
  PrefarmBuildPresetId,
  buildPrefarmItemsFromCharacter,
  createPresetPrefarmItems,
  formatDomainDaysLabel,
  getPresetDefaultsForCharacter,
  groupPrefarmItemsByCategory,
  isDomainOpenToday,
} from '@/lib/prefarm';
import {
  GameId,
  PrefarmCharacterDetail,
  PrefarmCharacterSummary,
  PrefarmGameCatalog,
  PrefarmItem,
  PrefarmPlan,
  PrefarmPlanFormValues,
} from '@/types/event';

interface PrefarmTrackerPanelProps {
  plans: PrefarmPlan[];
  selectedGames: GameId[];
  now: number;
  error: string | null;
  catalogs: Partial<Record<GameId, PrefarmGameCatalog>>;
  catalogLoading?: boolean;
  onGetCharacterDetail: (
    gameId: GameId,
    charId: string
  ) => Promise<PrefarmCharacterDetail | null>;
  onAddPlan: (values: PrefarmPlanFormValues) => Promise<void>;
  onUpdateItems: (plan: PrefarmPlan, items: PrefarmItem[]) => Promise<void>;
  onRefreshPlanMaterials: (
    plan: PrefarmPlan,
    nextItems: PrefarmItem[],
    nextDomainDays: number[],
    targetSummary?: string,
    characterIconUrl?: string
  ) => Promise<void>;
  onDeletePlan: (id: string) => Promise<void>;
}

const RARITY_BORDER: Record<number, string> = {
  6: 'border-amber-400/60 bg-amber-500/10',
  5: 'border-amber-400/50 bg-amber-500/10',
  4: 'border-purple-400/50 bg-purple-500/10',
  3: 'border-sky-400/50 bg-sky-500/10',
  2: 'border-emerald-400/50 bg-emerald-500/10',
  1: 'border-slate-600/60 bg-slate-800/40',
};

function formatCount(n: number): string {
  if (n >= 1_000_000) {
    return `${(n / 1_000_000).toFixed(2).replace(/\.00$/, '')}M`;
  }
  if (n >= 10_000) {
    return `${(n / 1_000).toFixed(1).replace(/\.0$/, '')}k`;
  }
  return n.toLocaleString('id-ID');
}

function getStepForTarget(target: number): number {
  if (target >= 1_000_000) return 100_000;
  if (target >= 100_000) return 10_000;
  if (target >= 10_000) return 1_000;
  if (target >= 100) return 10;
  if (target >= 30) return 5;
  return 1;
}

export function PrefarmTrackerPanel({
  plans,
  selectedGames,
  now,
  error,
  catalogs,
  catalogLoading,
  onGetCharacterDetail,
  onAddPlan,
  onUpdateItems,
  onRefreshPlanMaterials,
  onDeletePlan,
}: PrefarmTrackerPanelProps) {
  const [expanded, setExpanded] = useState(false);
  const [formOpen, setFormOpen] = useState(false);
  const [inputMode, setInputMode] = useState<'catalog' | 'manual'>('catalog');
  const [gameId, setGameId] = useState<GameId>(selectedGames[0] ?? 'genshin');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedChar, setSelectedChar] =
    useState<PrefarmCharacterSummary | null>(null);
  const [charDetail, setCharDetail] = useState<PrefarmCharacterDetail | null>(
    null
  );
  const [loadingDetail, setLoadingDetail] = useState(false);

  const [preset, setPreset] = useState<PrefarmBuildPresetId>('full');
  const [customAscension, setCustomAscension] = useState(6);
  const [customSkillLevels, setCustomSkillLevels] = useState<
    Record<string, number>
  >({});

  // Manual mode fields
  const [characterName, setCharacterName] = useState('');
  const [schedulePreset, setSchedulePreset] = useState('every_day');
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  // Per-card UI state
  const [hideDoneByPlan, setHideDoneByPlan] = useState<Record<string, boolean>>(
    {}
  );
  const [collapsedPlans, setCollapsedPlans] = useState<Record<string, boolean>>(
    {}
  );
  const [refreshingPlanId, setRefreshingPlanId] = useState<string | null>(null);
  const [editingCell, setEditingCell] = useState<{
    planId: string;
    itemId: string;
    value: string;
  } | null>(null);

  const visiblePlans = plans.filter((p) => selectedGames.includes(p.gameId));
  const openTodayCount = visiblePlans.filter((p) =>
    isDomainOpenToday(p.domainDays, now)
  ).length;

  const activeCatalog = catalogs[gameId];
  const catalogChars = useMemo(
    () => activeCatalog?.characters ?? [],
    [activeCatalog]
  );

  const filteredCatalogChars = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return catalogChars.slice(0, 60);
    return catalogChars
      .filter(
        (c) =>
          c.name.toLowerCase().includes(q) ||
          (c.element ?? '').toLowerCase().includes(q) ||
          (c.role ?? '').toLowerCase().includes(q)
      )
      .slice(0, 60);
  }, [catalogChars, searchQuery]);

  const previewBuild = useMemo(() => {
    if (!charDetail) return null;
    if (
      Object.keys(charDetail.ascensionCosts).length === 0 &&
      charDetail.defaultMaxTotals.length === 0
    ) {
      return {
        items: createPresetPrefarmItems(charDetail.gameId),
        targetSummary: 'Template Standar (Data wiki belum lengkap)',
        isFallback: true,
      };
    }
    const built = buildPrefarmItemsFromCharacter(charDetail, {
      preset,
      maxAscension: customAscension,
      skillLevels: customSkillLevels,
      includeExtra: preset !== 'ascension',
      includeExp: true,
    });
    return { ...built, isFallback: false };
  }, [charDetail, preset, customAscension, customSkillLevels]);

  const handleSelectGame = (nextGame: GameId) => {
    setGameId(nextGame);
    setSelectedChar(null);
    setCharDetail(null);
    setSearchQuery('');
    setFormError(null);
  };

  const handleSelectCharacter = async (char: PrefarmCharacterSummary) => {
    setSelectedChar(char);
    setFormError(null);
    setLoadingDetail(true);
    try {
      const detail = await onGetCharacterDetail(char.gameId, char.id);
      setCharDetail(detail);
      if (detail) {
        const defaults = getPresetDefaultsForCharacter(detail, 'full');
        setPreset('full');
        setCustomAscension(defaults.maxAscension);
        setCustomSkillLevels(defaults.skillLevels);
      }
    } finally {
      setLoadingDetail(false);
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setFormError(null);

    if (inputMode === 'catalog') {
      if (!selectedChar || !previewBuild) {
        setFormError('Pilih karakter terlebih dahulu dari katalog.');
        return;
      }
      try {
        setSubmitting(true);
        await onAddPlan({
          gameId: selectedChar.gameId,
          characterName: selectedChar.name,
          characterId: selectedChar.id,
          characterIconUrl: selectedChar.iconUrl,
          targetSummary: previewBuild.targetSummary,
          domainDays: charDetail?.domainDays ?? selectedChar.domainDays ?? [],
          items: previewBuild.items,
          notes:
            notes.trim() ||
            (charDetail?.domainLabel ? `Domain: ${charDetail.domainLabel}` : ''),
        });
        setSelectedChar(null);
        setCharDetail(null);
        setNotes('');
        setSearchQuery('');
        setFormOpen(false);
      } catch (err) {
        setFormError(
          err instanceof Error
            ? err.message
            : 'Gagal menyimpan rencana pre-farm.'
        );
      } finally {
        setSubmitting(false);
      }
      return;
    }

    // Manual mode
    if (!characterName.trim()) {
      setFormError('Nama karakter wajib diisi.');
      return;
    }
    const domPreset =
      DOMAIN_SCHEDULE_PRESETS.find((p) => p.id === schedulePreset) ??
      DOMAIN_SCHEDULE_PRESETS[0];

    try {
      setSubmitting(true);
      await onAddPlan({
        gameId,
        characterName: characterName.trim(),
        domainDays: domPreset.days,
        items: createPresetPrefarmItems(gameId),
        notes: notes.trim(),
      });
      setCharacterName('');
      setNotes('');
      setSchedulePreset('every_day');
      setFormOpen(false);
    } catch (err) {
      setFormError(
        err instanceof Error ? err.message : 'Gagal menyimpan rencana pre-farm.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const adjustItem = (
    plan: PrefarmPlan,
    itemId: string,
    delta: number | 'full'
  ) => {
    const next = plan.items.map((item) => {
      if (item.id !== itemId) return item;
      const nextCurrent =
        delta === 'full'
          ? item.current >= item.target
            ? 0
            : item.target
          : Math.max(0, Math.min(item.target, item.current + delta));
      return { ...item, current: nextCurrent };
    });
    void onUpdateItems(plan, next);
  };

  const commitDirectEdit = (plan: PrefarmPlan, itemId: string, raw: string) => {
    const parsed = Math.floor(Number(raw.replace(/[^0-9]/g, '')) || 0);
    const next = plan.items.map((item) =>
      item.id === itemId
        ? { ...item, current: Math.max(0, Math.min(item.target, parsed)) }
        : item
    );
    setEditingCell(null);
    void onUpdateItems(plan, next);
  };

  const handleRefreshFromCatalog = async (plan: PrefarmPlan) => {
    if (!plan.characterId) return;
    setRefreshingPlanId(plan.id);
    try {
      const detail = await onGetCharacterDetail(plan.gameId, plan.characterId);
      if (!detail) return;
      const built = buildPrefarmItemsFromCharacter(detail, { preset: 'full' });
      if (built.items.length === 0) return;
      await onRefreshPlanMaterials(
        plan,
        built.items,
        detail.domainDays,
        built.targetSummary,
        detail.iconUrl
      );
    } finally {
      setRefreshingPlanId(null);
    }
  };

  return (
    <section
      aria-labelledby="prefarm-heading"
      className="rounded-2xl border border-slate-800/80 bg-[#11151f] p-4 sm:p-5"
    >
      <div
        className={`${expanded ? 'mb-4 ' : ''}flex flex-wrap items-center justify-between gap-3`}
      >
        <button
          type="button"
          onClick={() => setExpanded((v) => !v)}
          aria-expanded={expanded}
          className="flex flex-1 items-center gap-2.5 text-left"
        >
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-emerald-500/15 text-emerald-300">
            <Hammer className="h-4 w-4" />
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h2
                id="prefarm-heading"
                className="text-sm font-bold tracking-tight text-slate-100 sm:text-base"
              >
                Pre-Farm &amp; Domain Schedule
              </h2>
              {openTodayCount > 0 && (
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-2 py-0.5 font-mono text-[10px] font-semibold text-emerald-300">
                  <Flame className="h-3 w-3" />
                  {openTodayCount} buka hari ini
                </span>
              )}
            </div>
            <p className="text-xs text-slate-400">
              Database material lengkap (Project Amber, Project Yatta, EndfieldTools &amp; Wiki) + auto-update harian
            </p>
          </div>
          <span className="ml-auto rounded-lg p-1 text-slate-400 hover:bg-slate-800 hover:text-white">
            {expanded ? (
              <ChevronUp className="h-4 w-4" />
            ) : (
              <ChevronDown className="h-4 w-4" />
            )}
          </span>
        </button>

        {expanded && (
          <button
            id="btn-add-prefarm"
            type="button"
            onClick={() => setFormOpen((v) => !v)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-500/20 px-3 py-1.5 text-xs font-semibold text-emerald-200 ring-1 ring-emerald-400/35 transition hover:bg-emerald-500/30"
          >
            {formOpen ? (
              <X className="h-3.5 w-3.5" />
            ) : (
              <Plus className="h-3.5 w-3.5" />
            )}
            <span>{formOpen ? 'Tutup Form' : 'Tambah Pre-Farm'}</span>
          </button>
        )}
      </div>

      {expanded && (
        <>

      {error && (
        <div
          role="alert"
          className="mb-3 rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-200"
        >
          {error}
        </div>
      )}

      {formOpen && (
        <form
          onSubmit={handleSubmit}
          className="mb-4 space-y-4 rounded-xl border border-slate-800 bg-[#0c1018] p-3.5 sm:p-4"
        >
          {formError && (
            <p className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-2.5 py-1.5 text-xs text-rose-200">
              {formError}
            </p>
          )}

          {/* Game tabs + Mode Switch */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap gap-1.5">
              {GAME_ORDER.map((id) => {
                const g = GAMES[id];
                const count = catalogs[id]?.totalCharacters ?? 0;
                const active = gameId === id;
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => handleSelectGame(id)}
                    className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition ${
                      active
                        ? 'border-emerald-400/60 bg-emerald-500/15 text-emerald-200'
                        : 'border-slate-800 bg-slate-900/60 text-slate-400 hover:border-slate-700 hover:text-slate-200'
                    }`}
                  >
                    <span className={`h-1.5 w-1.5 rounded-full ${g.dotClass}`} />
                    <span>{g.shortName}</span>
                    {count > 0 && (
                      <span className="rounded bg-slate-950/80 px-1 py-0.2 font-mono text-[10px] text-slate-400">
                        {count}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>

            <div className="inline-flex rounded-lg border border-slate-800 bg-slate-950 p-0.5 text-[11px]">
              <button
                type="button"
                onClick={() => setInputMode('catalog')}
                className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 font-semibold transition ${
                  inputMode === 'catalog'
                    ? 'bg-emerald-500/20 text-emerald-200'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                <Database className="h-3 w-3" />
                Katalog Otomatis
              </button>
              <button
                type="button"
                onClick={() => setInputMode('manual')}
                className={`rounded-md px-2.5 py-1 font-semibold transition ${
                  inputMode === 'manual'
                    ? 'bg-slate-800 text-slate-100'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                Input Manual
              </button>
            </div>
          </div>

          {inputMode === 'catalog' ? (
            <div className="space-y-3">
              {/* Search & Source Info */}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="relative flex-1 min-w-[200px]">
                  <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-500" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder={`Cari karakter ${GAMES[gameId].name} (nama, elemen, role)...`}
                    className="w-full rounded-lg border border-slate-800 bg-slate-950 py-2 pl-8 pr-3 text-xs text-slate-100 placeholder:text-slate-600 outline-none focus:border-emerald-400/60"
                  />
                </div>
                {activeCatalog && (
                  <span className="text-[11px] text-slate-500">
                    Sumber:{' '}
                    <span className="text-slate-300">
                      {activeCatalog.sourceLabel}
                    </span>
                  </span>
                )}
              </div>

              {/* Character Picker Grid */}
              {catalogLoading ? (
                <div className="flex items-center justify-center gap-2 rounded-lg border border-slate-800 bg-slate-950/60 py-6 text-xs text-slate-400">
                  <Loader2 className="h-4 w-4 animate-spin text-emerald-400" />
                  Memuat katalog karakter...
                </div>
              ) : filteredCatalogChars.length === 0 ? (
                <div className="rounded-lg border border-dashed border-slate-800 bg-slate-950/50 px-3 py-5 text-center text-xs text-slate-400">
                  {catalogChars.length === 0 ? (
                    <>
                      Katalog <strong className="text-slate-200">{GAMES[gameId].name}</strong> belum tersinkronisasi di Firestore. Jalankan workflow <code className="text-emerald-300">sync-prefarm</code> atau gunakan tab <strong className="text-slate-200">Input Manual</strong>.
                    </>
                  ) : (
                    <>Tidak ada karakter yang cocok dengan &ldquo;{searchQuery}&rdquo;.</>
                  )}
                </div>
              ) : (
                <div className="grid max-h-56 grid-cols-2 gap-1.5 overflow-y-auto rounded-lg border border-slate-800/80 bg-slate-950/50 p-2 sm:grid-cols-3 md:grid-cols-4">
                  {filteredCatalogChars.map((c) => {
                    const isSelected = selectedChar?.id === c.id;
                    return (
                      <button
                        key={c.id}
                        type="button"
                        onClick={() => void handleSelectCharacter(c)}
                        className={`flex items-center gap-2 rounded-lg border p-1.5 text-left transition ${
                          isSelected
                            ? 'border-emerald-400 bg-emerald-500/15'
                            : 'border-slate-800/80 bg-[#11151f] hover:border-slate-700'
                        }`}
                      >
                        {c.iconUrl ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={c.iconUrl}
                            alt={c.name}
                            loading="lazy"
                            className={`h-9 w-9 shrink-0 rounded-md border object-cover ${
                              RARITY_BORDER[c.rarity] ?? 'border-slate-700'
                            }`}
                          />
                        ) : (
                          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md border border-slate-700 bg-slate-900 text-xs font-bold text-slate-400">
                            {c.name.slice(0, 2).toUpperCase()}
                          </div>
                        )}
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1">
                            <span className="truncate text-[11px] font-semibold text-slate-100">
                              {c.name}
                            </span>
                            {c.isBeta && (
                              <span className="rounded bg-amber-500/20 px-1 text-[9px] font-bold text-amber-300">
                                BETA
                              </span>
                            )}
                          </div>
                          <div className="truncate text-[10px] text-slate-400">
                            {c.rarity}★{c.element ? ` · ${c.element}` : ''}
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}

              {/* Selected Character Build Configurator & Material Preview */}
              {selectedChar && (
                <div className="space-y-3 rounded-xl border border-emerald-500/30 bg-[#11151f] p-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2.5">
                      {selectedChar.iconUrl && (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={selectedChar.iconUrl}
                          alt={selectedChar.name}
                          className="h-10 w-10 rounded-lg border border-amber-400/50 object-cover"
                        />
                      )}
                      <div>
                        <h4 className="text-xs font-bold text-slate-100 sm:text-sm">
                          {selectedChar.name}
                        </h4>
                        <p className="text-[11px] text-slate-400">
                          {selectedChar.rarity}★
                          {selectedChar.element ? ` · ${selectedChar.element}` : ''}
                          {selectedChar.role ? ` · ${selectedChar.role}` : ''}
                          {charDetail?.domainDays && charDetail.domainDays.length > 0
                            ? ` · Domain: ${formatDomainDaysLabel(charDetail.domainDays)}`
                            : ''}
                        </p>
                      </div>
                    </div>

                    {/* Preset Target Buttons */}
                    {charDetail &&
                      (Object.keys(charDetail.ascensionCosts).length > 0 ||
                        charDetail.skillTracks.length > 0) && (
                        <div className="flex flex-wrap gap-1">
                          {(
                            [
                              { id: 'full', label: 'Full Max' },
                              { id: 'recommended', label: 'Recommended' },
                              { id: 'ascension', label: 'Ascension Only' },
                              { id: 'custom', label: 'Custom' },
                            ] as const
                          ).map((p) => (
                            <button
                              key={p.id}
                              type="button"
                              onClick={() => setPreset(p.id)}
                              className={`rounded-md px-2 py-1 text-[11px] font-semibold transition ${
                                preset === p.id
                                  ? 'bg-emerald-500 text-slate-950'
                                  : 'bg-slate-900 text-slate-300 hover:bg-slate-800'
                              }`}
                            >
                              {p.label}
                            </button>
                          ))}
                        </div>
                      )}
                  </div>

                  {/* Custom sliders */}
                  {preset === 'custom' && charDetail && (
                    <div className="grid grid-cols-1 gap-2 rounded-lg border border-slate-800 bg-slate-950/70 p-2.5 sm:grid-cols-2 lg:grid-cols-4">
                      <div>
                        <label className="mb-1 flex justify-between text-[11px] text-slate-400">
                          <span>Ascension Stage</span>
                          <span className="font-mono text-emerald-300">
                            {customAscension}
                          </span>
                        </label>
                        <input
                          type="range"
                          min={0}
                          max={Math.max(
                            4,
                            Object.keys(charDetail.ascensionCosts).length
                          )}
                          value={customAscension}
                          onChange={(e) =>
                            setCustomAscension(Number(e.target.value))
                          }
                          className="w-full accent-emerald-400"
                        />
                      </div>
                      {charDetail.skillTracks.map((track) => (
                        <div key={track.id}>
                          <label className="mb-1 flex justify-between text-[11px] text-slate-400">
                            <span className="truncate">{track.label}</span>
                            <span className="font-mono text-emerald-300">
                              Lv {customSkillLevels[track.id] ?? track.maxLevel}
                            </span>
                          </label>
                          <input
                            type="range"
                            min={1}
                            max={track.maxLevel}
                            value={customSkillLevels[track.id] ?? track.maxLevel}
                            onChange={(e) =>
                              setCustomSkillLevels((prev) => ({
                                ...prev,
                                [track.id]: Number(e.target.value),
                              }))
                            }
                            className="w-full accent-emerald-400"
                          />
                        </div>
                      ))}
                    </div>
                  )}

                  {/* Material Preview */}
                  {loadingDetail ? (
                    <div className="flex items-center gap-2 py-3 text-xs text-slate-400">
                      <Loader2 className="h-3.5 w-3.5 animate-spin text-emerald-400" />
                      Mengambil detail material {selectedChar.name}...
                    </div>
                  ) : previewBuild ? (
                    <div className="space-y-2">
                      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                        <span className="inline-flex items-center gap-1 font-semibold text-emerald-300">
                          <Sparkles className="h-3 w-3" />
                          {previewBuild.targetSummary} ({previewBuild.items.length}{' '}
                          material)
                        </span>
                        {previewBuild.isFallback && (
                          <span className="text-amber-300">
                            Wiki belum mengisi tabel lengkap — akan otomatis bisa di-sync ulang nanti
                          </span>
                        )}
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {previewBuild.items.map((mat) => (
                          <div
                            key={mat.id}
                            className={`inline-flex items-center gap-1.5 rounded-md border px-2 py-1 text-[11px] ${
                              RARITY_BORDER[mat.rarity ?? 0] ??
                              'border-slate-800 bg-slate-950/70'
                            }`}
                          >
                            {mat.iconUrl && (
                              // eslint-disable-next-line @next/next/no-img-element
                              <img
                                src={mat.iconUrl}
                                alt={mat.label}
                                loading="lazy"
                                className="h-4 w-4 rounded object-contain"
                              />
                            )}
                            <span className="text-slate-200">{mat.label}</span>
                            <span className="font-mono font-bold text-emerald-300">
                              ×{formatCount(mat.target)}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  ) : null}

                  <div>
                    <label className="mb-1 block text-[11px] font-medium text-slate-400">
                      Catatan Build / Artifact / Relic (opsional)
                    </label>
                    <input
                      type="text"
                      maxLength={500}
                      value={notes}
                      onChange={(e) => setNotes(e.target.value)}
                      placeholder="Mis. Set Blizzard Strayer · CRIT DMG / ATK%"
                      className="w-full rounded-lg border border-slate-800 bg-slate-950 px-2.5 py-2 text-xs text-slate-100 placeholder:text-slate-600 outline-none focus:border-emerald-400/60"
                    />
                  </div>
                </div>
              )}
            </div>
          ) : (
            /* Manual Mode Form */
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div>
                <label className="mb-1 block text-[11px] font-medium text-slate-400">
                  Nama Karakter
                </label>
                <input
                  type="text"
                  required
                  maxLength={100}
                  value={characterName}
                  onChange={(e) => setCharacterName(e.target.value)}
                  placeholder="Mis. Skirk / Castorice"
                  className="w-full rounded-lg border border-slate-800 bg-slate-950 px-2.5 py-2 text-xs text-slate-100 placeholder:text-slate-600 outline-none focus:border-emerald-400/60"
                />
              </div>

              <div>
                <label className="mb-1 block text-[11px] font-medium text-slate-400">
                  Jadwal Domain Talent/Buku
                </label>
                <select
                  value={schedulePreset}
                  onChange={(e) => setSchedulePreset(e.target.value)}
                  className="w-full rounded-lg border border-slate-800 bg-slate-950 px-2.5 py-2 text-xs text-slate-100 outline-none focus:border-emerald-400/60"
                >
                  {DOMAIN_SCHEDULE_PRESETS.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-1 block text-[11px] font-medium text-slate-400">
                  Catatan Artifact/Relic (opsional)
                </label>
                <input
                  type="text"
                  maxLength={500}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Mis. Set Cryo + CRIT DMG"
                  className="w-full rounded-lg border border-slate-800 bg-slate-950 px-2.5 py-2 text-xs text-slate-100 placeholder:text-slate-600 outline-none focus:border-emerald-400/60"
                />
              </div>
            </div>
          )}

          <div className="flex items-center justify-between gap-2 pt-1">
            <p className="text-[11px] text-slate-500">
              {inputMode === 'catalog'
                ? 'Material, icon, dan jadwal domain WIB otomatis terisi dari database.'
                : 'Template material standar dibuat sesuai game yang dipilih.'}
            </p>
            <button
              type="submit"
              disabled={
                submitting ||
                (inputMode === 'catalog' && (!selectedChar || loadingDetail))
              }
              className="rounded-lg bg-emerald-500 px-4 py-1.5 text-xs font-semibold text-slate-950 transition hover:bg-emerald-400 disabled:opacity-50"
            >
              {submitting ? 'Menyimpan...' : 'Buat Checklist'}
            </button>
          </div>
        </form>
      )}

      {visiblePlans.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-800 bg-[#0c1018]/60 px-4 py-6 text-center text-xs text-slate-500">
          Belum ada target pre-farm material. Klik{' '}
          <strong className="text-slate-300">Tambah Pre-Farm</strong> untuk memilih karakter dari katalog lengkap (Genshin, HSR, Endfield, Silver Palace).
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
          {visiblePlans.map((plan) => {
            const game = GAMES[plan.gameId];
            const openToday = isDomainOpenToday(plan.domainDays, now);
            const totalItems = plan.items.length;
            const doneItems = plan.items.filter(
              (i) => i.current >= i.target
            ).length;
            const avgPercent =
              totalItems === 0
                ? 0
                : Math.round(
                    (plan.items.reduce(
                      (acc, i) =>
                        acc + Math.min(1, i.current / Math.max(1, i.target)),
                      0
                    ) /
                      totalItems) *
                      100
                  );

            const hideDone = Boolean(hideDoneByPlan[plan.id]);
            const isCollapsed = Boolean(collapsedPlans[plan.id]);
            const displayItems = hideDone
              ? plan.items.filter((i) => i.current < i.target)
              : plan.items;
            const grouped = groupPrefarmItemsByCategory(displayItems);

            return (
              <div
                key={plan.id}
                className={`flex flex-col gap-3 rounded-xl border p-4 ${
                  openToday && plan.domainDays.length > 0
                    ? 'border-emerald-500/40 bg-emerald-500/[0.04]'
                    : 'border-slate-800 bg-[#151a26]'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex min-w-0 items-start gap-2.5">
                    {plan.characterIconUrl && (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={plan.characterIconUrl}
                        alt={plan.characterName}
                        loading="lazy"
                        className="h-11 w-11 shrink-0 rounded-lg border border-slate-700 bg-slate-900 object-cover"
                      />
                    )}
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span
                          className={`inline-flex items-center gap-1 rounded border px-1.5 py-0.5 text-[10px] font-semibold ${game.badgeClass}`}
                        >
                          <span
                            className={`h-1.5 w-1.5 rounded-full ${game.dotClass}`}
                          />
                          {game.shortName}
                        </span>
                        <span
                          className={`rounded px-1.5 py-0.5 text-[10px] font-semibold ${
                            openToday
                              ? 'bg-emerald-500/20 text-emerald-300'
                              : 'bg-slate-800 text-slate-400'
                          }`}
                        >
                          {openToday
                            ? plan.domainDays.length > 0
                              ? '🔥 Domain Buka Hari Ini'
                              : 'Buka Setiap Hari'
                            : `Jadwal: ${formatDomainDaysLabel(plan.domainDays)}`}
                        </span>
                      </div>
                      <h3 className="mt-1.5 text-sm font-bold text-slate-100">
                        {plan.characterName}
                      </h3>
                      {plan.targetSummary && (
                        <p className="text-[11px] font-medium text-emerald-300/90">
                          {plan.targetSummary}
                        </p>
                      )}
                      {plan.notes && (
                        <p className="mt-0.5 text-[11px] text-slate-400">
                          {plan.notes}
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="flex shrink-0 items-center gap-1">
                    <span className="rounded bg-slate-800 px-2 py-0.5 font-mono text-[11px] font-bold text-emerald-300">
                      {avgPercent}% ({doneItems}/{totalItems})
                    </span>
                    {plan.characterId && (
                      <button
                        type="button"
                        disabled={refreshingPlanId === plan.id}
                        onClick={() => void handleRefreshFromCatalog(plan)}
                        title="Sync ulang material terbaru dari katalog (progres tetap aman)"
                        aria-label={`Sync ulang material ${plan.characterName}`}
                        className="rounded-lg p-1.5 text-slate-400 transition hover:bg-emerald-500/15 hover:text-emerald-300 disabled:opacity-50"
                      >
                        <RefreshCw
                          className={`h-3.5 w-3.5 ${
                            refreshingPlanId === plan.id ? 'animate-spin' : ''
                          }`}
                        />
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() =>
                        setCollapsedPlans((prev) => ({
                          ...prev,
                          [plan.id]: !prev[plan.id],
                        }))
                      }
                      aria-label={
                        isCollapsed ? 'Buka daftar material' : 'Ringkas daftar material'
                      }
                      className="rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-800 hover:text-slate-200"
                    >
                      {isCollapsed ? (
                        <ChevronDown className="h-3.5 w-3.5" />
                      ) : (
                        <ChevronUp className="h-3.5 w-3.5" />
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => void onDeletePlan(plan.id)}
                      aria-label={`Hapus pre-farm ${plan.characterName}`}
                      className="rounded-lg p-1.5 text-slate-500 transition hover:bg-rose-500/15 hover:text-rose-300"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>

                {/* Toolbar filter selesai */}
                {!isCollapsed && doneItems > 0 && (
                  <div className="flex items-center justify-between text-[11px] text-slate-400">
                    <span>
                      {totalItems - doneItems === 0
                        ? '🎉 Semua material siap!'
                        : `Sisa ${totalItems - doneItems} material belum penuh`}
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        setHideDoneByPlan((prev) => ({
                          ...prev,
                          [plan.id]: !prev[plan.id],
                        }))
                      }
                      className="text-emerald-300/90 hover:underline"
                    >
                      {hideDone ? 'Tampilkan semua' : 'Sembunyikan yang selesai'}
                    </button>
                  </div>
                )}

                {!isCollapsed && (
                  <div className="space-y-3">
                    {grouped.map((group) => (
                      <div key={group.category} className="space-y-1.5">
                        {grouped.length > 1 && (
                          <div className="text-[10px] font-bold tracking-wider text-slate-500 uppercase">
                            {group.label}
                          </div>
                        )}
                        {group.items.map((item) => {
                          const isDone = item.current >= item.target;
                          const pct = Math.min(
                            100,
                            Math.round(
                              (item.current / Math.max(1, item.target)) * 100
                            )
                          );
                          const step = getStepForTarget(item.target);
                          const isEditing =
                            editingCell?.planId === plan.id &&
                            editingCell?.itemId === item.id;

                          return (
                            <div
                              key={item.id}
                              className="rounded-lg border border-slate-800/80 bg-[#0c1018] px-2.5 py-2"
                            >
                              <div className="flex items-center justify-between gap-2 text-xs">
                                <div className="flex min-w-0 items-center gap-2">
                                  {item.iconUrl && (
                                    // eslint-disable-next-line @next/next/no-img-element
                                    <img
                                      src={item.iconUrl}
                                      alt={item.label}
                                      loading="lazy"
                                      className={`h-6 w-6 shrink-0 rounded border object-contain p-0.5 ${
                                        RARITY_BORDER[item.rarity ?? 0] ??
                                        'border-slate-800 bg-slate-900'
                                      }`}
                                    />
                                  )}
                                  <div className="min-w-0">
                                    <span
                                      className={`block truncate ${
                                        isDone
                                          ? 'text-slate-500 line-through'
                                          : 'font-medium text-slate-200'
                                      }`}
                                    >
                                      {item.label}
                                    </span>
                                    {item.sourceLabel && (
                                      <span className="block truncate text-[10px] text-slate-500">
                                        {item.sourceLabel}
                                      </span>
                                    )}
                                  </div>
                                </div>

                                <div className="flex shrink-0 items-center gap-1">
                                  {isEditing ? (
                                    <input
                                      type="number"
                                      min={0}
                                      max={item.target}
                                      autoFocus
                                      value={editingCell.value}
                                      onChange={(e) =>
                                        setEditingCell({
                                          planId: plan.id,
                                          itemId: item.id,
                                          value: e.target.value,
                                        })
                                      }
                                      onBlur={() =>
                                        commitDirectEdit(
                                          plan,
                                          item.id,
                                          editingCell.value
                                        )
                                      }
                                      onKeyDown={(e) => {
                                        if (e.key === 'Enter') {
                                          if (
                                            e.nativeEvent.isComposing ||
                                            e.nativeEvent.keyCode === 229
                                          ) {
                                            return;
                                          }
                                          commitDirectEdit(
                                            plan,
                                            item.id,
                                            editingCell.value
                                          );
                                        } else if (e.key === 'Escape') {
                                          setEditingCell(null);
                                        }
                                      }}
                                      className="w-16 rounded border border-emerald-400/60 bg-slate-950 px-1.5 py-0.5 text-right font-mono text-[11px] text-slate-100 outline-none"
                                    />
                                  ) : (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        setEditingCell({
                                          planId: plan.id,
                                          itemId: item.id,
                                          value: String(item.current),
                                        })
                                      }
                                      title="Klik untuk ketik jumlah langsung"
                                      className="rounded px-1 py-0.5 font-mono text-[11px] text-slate-300 hover:bg-slate-800"
                                    >
                                      {formatCount(item.current)}/
                                      {formatCount(item.target)}
                                    </button>
                                  )}

                                  <button
                                    type="button"
                                    disabled={item.current <= 0}
                                    onClick={() =>
                                      adjustItem(plan, item.id, -step)
                                    }
                                    aria-label={`Kurangi ${item.label}`}
                                    className="rounded border border-slate-700 bg-slate-900 p-0.5 text-slate-300 hover:bg-slate-800 disabled:opacity-35"
                                  >
                                    <Minus className="h-3 w-3" />
                                  </button>
                                  <button
                                    type="button"
                                    disabled={isDone}
                                    onClick={() =>
                                      adjustItem(plan, item.id, step)
                                    }
                                    aria-label={`Tambah ${item.label}`}
                                    className="rounded border border-slate-700 bg-slate-900 p-0.5 text-slate-300 hover:bg-slate-800 disabled:opacity-35"
                                  >
                                    <Plus className="h-3 w-3" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      adjustItem(plan, item.id, 'full')
                                    }
                                    aria-label={`Tandai penuh ${item.label}`}
                                    className={`rounded border p-0.5 transition ${
                                      isDone
                                        ? 'border-emerald-500/40 bg-emerald-500/20 text-emerald-300'
                                        : 'border-slate-700 bg-slate-900 text-slate-400 hover:text-emerald-300'
                                    }`}
                                  >
                                    <Check className="h-3 w-3" />
                                  </button>
                                </div>
                              </div>
                              <div className="mt-1.5 h-1 w-full overflow-hidden rounded-full bg-slate-800">
                                <div
                                  className={`h-full rounded-full transition-all duration-300 ${
                                    isDone ? 'bg-emerald-400' : 'bg-sky-400'
                                  }`}
                                  style={{ width: `${pct}%` }}
                                />
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
        </>
      )}
    </section>
  );
}
