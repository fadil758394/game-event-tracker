'use client';

import { ChangeEvent, FormEvent, useMemo, useRef, useState } from 'react';
import {
  BarChart3,
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  FileUp,
  Pencil,
  Plus,
  RefreshCw,
  Sparkles,
  Star,
  Swords,
  Trash2,
  Upload,
  User,
  X,
} from 'lucide-react';
import { GAME_ORDER, GAMES } from '@/lib/games';
import { PullItemIconMap, resolvePullItemIconUrls } from '@/lib/pullIcons';
import { deduplicatePullImports, parsePullImport } from '@/lib/pullImport';
import {
  calculateBannerBreakdown,
  calculateLuckRating,
  calculateMonthlyPullTimeline,
  calculatePityDistribution,
  calculatePullStats,
} from '@/lib/pullStats';
import { HSR_POWERSHELL_SCRIPT } from '@/lib/sync/hsrWarp';
import {
  formatWibShortDate,
  fromWibDateTimeInput,
  toWibDateTimeInput,
} from '@/lib/time';
import {
  GameId,
  PullBannerType,
  PullHistoryEntry,
  PullHistoryFormValues,
  PullResultType,
} from '@/types/event';

interface PullHistoryPanelProps {
  entries: PullHistoryEntry[];
  selectedGames: GameId[];
  now: number;
  error: string | null;
  itemIconMap?: PullItemIconMap;
  onAddEntry: (values: PullHistoryFormValues) => Promise<void>;
  onUpdateEntry?: (id: string, values: PullHistoryFormValues) => Promise<void>;
  onImportEntries?: (items: PullHistoryFormValues[]) => Promise<number>;
  onDeleteEntry: (id: string) => Promise<void>;
}

const BANNER_LABELS: Record<PullBannerType, string> = {
  character: 'Karakter',
  weapon: 'Weapon / LC',
  standard: 'Standard',
};

const FORMAT_LABELS: Record<
  | 'paimon_moe'
  | 'paimon_moe_xlsx'
  | 'generic_xlsx'
  | 'srs_json'
  | 'generic_json'
  | 'csv',
  string
> = {
  paimon_moe: 'Paimon.moe JSON',
  paimon_moe_xlsx: 'Paimon.moe Excel (.xlsx)',
  generic_xlsx: 'Excel (.xlsx)',
  srs_json: 'Star Rail Station JSON',
  generic_json: 'JSON Umum',
  csv: 'CSV / TSV',
};

const RESULT_BADGE: Record<PullResultType, { label: string; cls: string }> = {
  won: {
    label: 'Menang 50/50',
    cls: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30',
  },
  lost: {
    label: 'Kalah 50/50',
    cls: 'bg-rose-500/15 text-rose-300 border-rose-500/30',
  },
  guaranteed: {
    label: 'Guaranteed',
    cls: 'bg-sky-500/15 text-sky-300 border-sky-500/30',
  },
  standard: {
    label: 'Standard',
    cls: 'bg-slate-800 text-slate-300 border-slate-700',
  },
};

interface HsrSyncSummary {
  totalPullsScanned: number;
  savedCount: number;
  duplicateCount: number;
  currentPityByBanner: Record<PullBannerType, number>;
  uid: string | null;
}

function PullItemAvatar({
  gameId,
  bannerType,
  itemName,
  iconMap,
}: {
  gameId: GameId;
  bannerType: PullBannerType;
  itemName: string;
  iconMap?: PullItemIconMap;
}) {
  const candidates = useMemo(
    () => resolvePullItemIconUrls(gameId, bannerType, itemName, iconMap),
    [bannerType, gameId, iconMap, itemName]
  );
  const candidateKey = `${gameId}|${bannerType}|${itemName}|${candidates[0] ?? ''}`;
  const [errState, setErrState] = useState<{ key: string; idx: number }>({
    key: candidateKey,
    idx: 0,
  });
  const idx = errState.key === candidateKey ? errState.idx : 0;
  const currentUrl = candidates[idx];
  const isWeapon = bannerType === 'weapon';

  return (
    <div className="relative h-10 w-10 shrink-0 overflow-hidden rounded-xl border border-amber-400/45 bg-gradient-to-br from-amber-500/20 via-yellow-500/10 to-slate-900 shadow-inner">
      {currentUrl ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={currentUrl}
          alt={itemName}
          loading="lazy"
          referrerPolicy="no-referrer"
          onError={() => setErrState({ key: candidateKey, idx: idx + 1 })}
          className="h-full w-full object-cover"
        />
      ) : (
        <div className="flex h-full w-full flex-col items-center justify-center text-amber-200">
          {isWeapon ? (
            <Swords className="h-4 w-4 text-amber-300" />
          ) : (
            <span className="text-[11px] font-bold tracking-tight">
              {itemName.trim().slice(0, 2).toUpperCase()}
            </span>
          )}
        </div>
      )}
      <span
        className="absolute bottom-0 right-0 flex h-4 w-4 items-center justify-center rounded-tl-md bg-slate-950/85 text-amber-300"
        title={BANNER_LABELS[bannerType]}
      >
        {isWeapon ? (
          <Swords className="h-2.5 w-2.5" />
        ) : bannerType === 'standard' ? (
          <Star className="h-2.5 w-2.5" />
        ) : (
          <User className="h-2.5 w-2.5" />
        )}
      </span>
    </div>
  );
}

export function PullHistoryPanel({
  entries,
  selectedGames,
  now,
  error,
  itemIconMap,
  onAddEntry,
  onUpdateEntry,
  onImportEntries,
  onDeleteEntry,
}: PullHistoryPanelProps) {
  const [expanded, setExpanded] = useState(false);
  const [activeGame, setActiveGame] = useState<GameId>(
    selectedGames[0] ?? 'genshin'
  );
  const [activeBannerFilter, setActiveBannerFilter] = useState<
    'all' | PullBannerType
  >('all');
  const [formOpen, setFormOpen] = useState(false);
  const [editingEntryId, setEditingEntryId] = useState<string | null>(null);
  const [importOpen, setImportOpen] = useState(false);
  const [showAllEntries, setShowAllEntries] = useState(false);
  const [hsrSyncOpen, setHsrSyncOpen] = useState(false);
  const [hsrWarpUrl, setHsrWarpUrl] = useState('');
  const [hsrSyncing, setHsrSyncing] = useState(false);
  const [hsrScriptCopied, setHsrScriptCopied] = useState(false);
  const [hsrSyncError, setHsrSyncError] = useState<string | null>(null);
  const [hsrSyncSummary, setHsrSyncSummary] = useState<HsrSyncSummary | null>(
    null
  );

  const [importGameId, setImportGameId] = useState<GameId>(
    selectedGames[0] ?? 'genshin'
  );
  const [importRawText, setImportRawText] = useState('');
  const [excelParsed, setExcelParsed] = useState<{
    fileName: string;
    format: 'paimon_moe_xlsx' | 'generic_xlsx';
    entries: PullHistoryFormValues[];
    skippedCount: number;
    warnings: string[];
  } | null>(null);
  const [importing, setImporting] = useState(false);
  const [importMessage, setImportMessage] = useState<{
    ok: boolean;
    text: string;
  } | null>(null);
  const importFileRef = useRef<HTMLInputElement>(null);

  const [gameId, setGameId] = useState<GameId>(selectedGames[0] ?? 'genshin');
  const [bannerType, setBannerType] = useState<PullBannerType>('character');
  const [itemName, setItemName] = useState('');
  const [pity, setPity] = useState('76');
  const [result, setResult] = useState<PullResultType>('won');
  const [pulledAtInput, setPulledAtInput] = useState('');
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const countsByGame = useMemo(() => {
    const counts: Record<GameId, number> = {
      genshin: 0,
      hsr: 0,
      endfield: 0,
      silver_palace: 0,
    };
    for (const e of entries) {
      counts[e.gameId] = (counts[e.gameId] ?? 0) + 1;
    }
    return counts;
  }, [entries]);

  const effectiveGame: GameId = selectedGames.includes(activeGame)
    ? activeGame
    : (selectedGames[0] ?? 'genshin');

  const gameEntries = useMemo(
    () => entries.filter((e) => e.gameId === effectiveGame),
    [effectiveGame, entries]
  );

  const bannerBreakdown = useMemo(
    () => calculateBannerBreakdown(gameEntries),
    [gameEntries]
  );

  const visibleEntries = useMemo(
    () =>
      activeBannerFilter === 'all'
        ? gameEntries
        : gameEntries.filter((e) => e.bannerType === activeBannerFilter),
    [activeBannerFilter, gameEntries]
  );

  const stats = useMemo(
    () => calculatePullStats(visibleEntries),
    [visibleEntries]
  );

  const distribution = useMemo(
    () => calculatePityDistribution(visibleEntries),
    [visibleEntries]
  );

  const recentTrend = useMemo(
    () => visibleEntries.slice(0, 12).reverse(),
    [visibleEntries]
  );

  const luckRating = useMemo(() => calculateLuckRating(stats), [stats]);

  const monthlyTimeline = useMemo(
    () => calculateMonthlyPullTimeline(visibleEntries, 8),
    [visibleEntries]
  );

  const importPreview = useMemo(() => {
    if (excelParsed) {
      const dedup = deduplicatePullImports(excelParsed.entries, entries);
      return {
        format: excelParsed.format,
        entries: excelParsed.entries,
        skippedCount: excelParsed.skippedCount,
        warnings: excelParsed.warnings,
        unique: dedup.unique,
        duplicateCount: dedup.duplicateCount,
      };
    }
    if (!importRawText.trim()) return null;
    const parsed = parsePullImport(
      importRawText,
      importGameId,
      now > 0 ? now : 1_700_000_000_000
    );
    const dedup = deduplicatePullImports(parsed.entries, entries);
    return {
      ...parsed,
      unique: dedup.unique,
      duplicateCount: dedup.duplicateCount,
    };
  }, [entries, excelParsed, importGameId, importRawText, now]);

  const openForm = () => {
    setImportOpen(false);
    setHsrSyncOpen(false);
    setEditingEntryId(null);
    setGameId(effectiveGame);
    setBannerType(activeBannerFilter === 'all' ? 'character' : activeBannerFilter);
    setItemName('');
    setPity('76');
    setResult(activeBannerFilter === 'standard' ? 'standard' : 'won');
    setPulledAtInput(now > 0 ? toWibDateTimeInput(now) : '');
    setNotes('');
    setFormError(null);
    setFormOpen(true);
  };

  const openEditForm = (entry: PullHistoryEntry) => {
    setImportOpen(false);
    setHsrSyncOpen(false);
    setEditingEntryId(entry.id);
    setGameId(entry.gameId);
    setBannerType(entry.bannerType);
    setItemName(entry.itemName);
    setPity(String(entry.pity));
    setResult(entry.result);
    setPulledAtInput(toWibDateTimeInput(entry.pulledAt));
    setNotes(entry.notes ?? '');
    setFormError(null);
    setFormOpen(true);
    document
      .getElementById('pull-history-form')
      ?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  };

  const openImport = () => {
    setFormOpen(false);
    setEditingEntryId(null);
    setHsrSyncOpen(false);
    setImportGameId(effectiveGame);
    setImportMessage(null);
    setImportOpen((v) => !v);
  };

  const openHsrSync = () => {
    setFormOpen(false);
    setEditingEntryId(null);
    setImportOpen(false);
    setActiveGame('hsr');
    setHsrSyncError(null);
    setHsrSyncOpen((v) => !v);
  };

  const handleCopyHsrScript = async () => {
    try {
      await navigator.clipboard.writeText(HSR_POWERSHELL_SCRIPT);
      setHsrScriptCopied(true);
      setTimeout(() => setHsrScriptCopied(false), 2000);
    } catch {
      // Clipboard API unavailable
    }
  };

  const handleHsrWarpSync = async (e: FormEvent) => {
    e.preventDefault();
    setHsrSyncError(null);
    setHsrSyncSummary(null);

    if (!hsrWarpUrl.trim()) {
      setHsrSyncError('Tempel URL Warp History HSR terlebih dahulu.');
      return;
    }

    setHsrSyncing(true);
    try {
      const res = await fetch('/api/hsr-warp-sync', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ warpUrl: hsrWarpUrl.trim() }),
      });

      const data = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        error?: string;
        entries?: PullHistoryFormValues[];
        totalPullsScanned?: number;
        currentPityByBanner?: Record<PullBannerType, number>;
        uid?: string | null;
      };

      if (!res.ok || !data.ok) {
        throw new Error(
          data.error || `Gagal menarik riwayat HSR (HTTP ${res.status}).`
        );
      }

      const incoming = Array.isArray(data.entries) ? data.entries : [];
      const { unique, duplicateCount } = deduplicatePullImports(
        incoming,
        entries
      );

      let savedCount = 0;
      if (unique.length > 0) {
        if (onImportEntries) {
          savedCount = await onImportEntries(unique);
        } else {
          for (const item of unique) {
            await onAddEntry(item);
            savedCount += 1;
          }
        }
      }

      setHsrSyncSummary({
        totalPullsScanned: data.totalPullsScanned ?? 0,
        savedCount,
        duplicateCount,
        currentPityByBanner: data.currentPityByBanner ?? {
          character: 0,
          weapon: 0,
          standard: 0,
        },
        uid: data.uid ?? null,
      });
      setHsrWarpUrl('');
    } catch (err) {
      setHsrSyncError(
        err instanceof Error ? err.message : 'Gagal menyinkronkan HSR Warp.'
      );
    } finally {
      setHsrSyncing(false);
    }
  };

  const handleImportFile = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setImportMessage(null);
    try {
      const lowerName = file.name.toLowerCase();
      if (lowerName.endsWith('.xlsx') || lowerName.endsWith('.xls')) {
        const buffer = await file.arrayBuffer();
        const { parsePullExcelWorkbook } = await import(
          '@/lib/pullExcelImport'
        );
        const parsed = parsePullExcelWorkbook(
          buffer,
          importGameId,
          now > 0 ? now : Date.now()
        );
        setImportRawText('');
        setExcelParsed({
          fileName: file.name,
          ...parsed,
        });
      } else {
        const text = await file.text();
        setExcelParsed(null);
        setImportRawText(text);
      }
    } catch {
      setImportMessage({ ok: false, text: 'Gagal membaca file import.' });
    }
  };

  const handleConfirmImport = async () => {
    if (!importPreview || importPreview.unique.length === 0) return;
    setImporting(true);
    setImportMessage(null);
    try {
      let savedCount = 0;
      if (onImportEntries) {
        savedCount = await onImportEntries(importPreview.unique);
      } else {
        for (const item of importPreview.unique) {
          await onAddEntry(item);
          savedCount += 1;
        }
      }
      setImportMessage({
        ok: true,
        text: `Berhasil mengimpor ${savedCount} pull B5 (${importPreview.duplicateCount} duplikat dilewati).`,
      });
      setImportRawText('');
      setExcelParsed(null);
    } catch (err) {
      setImportMessage({
        ok: false,
        text:
          err instanceof Error ? err.message : 'Gagal menyimpan hasil import.',
      });
    } finally {
      setImporting(false);
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setFormError(null);
    if (!itemName.trim()) {
      setFormError('Nama karakter / senjata B5 wajib diisi.');
      return;
    }
    const pulledAt = pulledAtInput.trim()
      ? fromWibDateTimeInput(pulledAtInput)
      : now || Date.now();

    try {
      setSubmitting(true);
      const payload: PullHistoryFormValues = {
        gameId,
        bannerType,
        itemName: itemName.trim(),
        pity: Math.max(1, Number(pity) || 1),
        result,
        pulledAt,
        notes: notes.trim(),
      };
      if (editingEntryId && onUpdateEntry) {
        await onUpdateEntry(editingEntryId, payload);
      } else {
        await onAddEntry(payload);
      }
      setActiveGame(gameId);
      setEditingEntryId(null);
      setItemName('');
      setNotes('');
      setFormOpen(false);
    } catch (err) {
      setFormError(
        err instanceof Error ? err.message : 'Gagal menyimpan riwayat pull.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const activeGameMeta = GAMES[effectiveGame];
  const weaponBannerTitle =
    effectiveGame === 'hsr' ? 'Light Cone' : 'Weapon Banner';

  const bannerCards: Array<{
    key: PullBannerType;
    title: string;
    icon: typeof User;
    accentCls: string;
    stats: ReturnType<typeof calculatePullStats>;
    currentPity?: number;
  }> = [
    {
      key: 'character',
      title: 'Karakter',
      icon: User,
      accentCls: 'text-sky-300 border-sky-500/35 bg-sky-500/10',
      stats: bannerBreakdown.character,
      currentPity:
        effectiveGame === 'hsr' && hsrSyncSummary
          ? hsrSyncSummary.currentPityByBanner.character
          : undefined,
    },
    {
      key: 'weapon',
      title: weaponBannerTitle,
      icon: Swords,
      accentCls: 'text-amber-300 border-amber-500/35 bg-amber-500/10',
      stats: bannerBreakdown.weapon,
      currentPity:
        effectiveGame === 'hsr' && hsrSyncSummary
          ? hsrSyncSummary.currentPityByBanner.weapon
          : undefined,
    },
    {
      key: 'standard',
      title: 'Standard',
      icon: Star,
      accentCls: 'text-purple-300 border-purple-500/35 bg-purple-500/10',
      stats: bannerBreakdown.standard,
      currentPity:
        effectiveGame === 'hsr' && hsrSyncSummary
          ? hsrSyncSummary.currentPityByBanner.standard
          : undefined,
    },
  ];

  return (
    <section
      aria-labelledby="pull-history-heading"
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
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-yellow-500/15 text-yellow-300">
            <Star className="h-4 w-4" />
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h2
                id="pull-history-heading"
                className="text-sm font-bold tracking-tight text-slate-100 sm:text-base"
              >
                5-Star Pull History &amp; Pity Tracker
              </h2>
              {entries.length > 0 && (
                <span className="rounded-full bg-slate-800 px-2 py-0.5 font-mono text-[10px] font-semibold text-slate-300">
                  {entries.length} Pull
                </span>
              )}
            </div>
            <p className="text-xs text-slate-400">
              Terpisah per game &amp; banner (Karakter, Weapon/LC, Standard) — sync HSR, import Excel/JSON/CSV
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
          <div className="flex flex-wrap items-center gap-2">
            <button
              id="btn-sync-hsr-warp"
              type="button"
              onClick={openHsrSync}
              className="inline-flex items-center gap-1.5 rounded-lg border border-purple-500/40 bg-purple-500/15 px-3 py-1.5 text-xs font-semibold text-purple-200 transition hover:bg-purple-500/25"
            >
              {hsrSyncOpen ? (
                <X className="h-3.5 w-3.5" />
              ) : (
                <Sparkles className="h-3.5 w-3.5" />
              )}
              <span>{hsrSyncOpen ? 'Tutup Sync HSR' : 'Sync HSR Warp'}</span>
            </button>

            <button
              id="btn-import-pull-history"
              type="button"
              onClick={openImport}
              className="inline-flex items-center gap-1.5 rounded-lg border border-sky-500/35 bg-sky-500/10 px-3 py-1.5 text-xs font-semibold text-sky-200 transition hover:bg-sky-500/20"
            >
              {importOpen ? (
                <X className="h-3.5 w-3.5" />
              ) : (
                <Upload className="h-3.5 w-3.5" />
              )}
              <span>{importOpen ? 'Tutup Import' : 'Import Excel/JSON/CSV'}</span>
            </button>

            <button
              id="btn-add-pull-history"
              type="button"
              onClick={() => (formOpen ? setFormOpen(false) : openForm())}
              className="inline-flex items-center gap-1.5 rounded-lg bg-yellow-500/20 px-3 py-1.5 text-xs font-semibold text-yellow-200 ring-1 ring-yellow-400/35 transition hover:bg-yellow-500/30"
            >
              {formOpen ? <X className="h-3.5 w-3.5" /> : <Plus className="h-3.5 w-3.5" />}
              <span>{formOpen ? 'Tutup Form' : 'Catat Pull B5'}</span>
            </button>
          </div>
        )}
      </div>

      {expanded && (
        <>

      {/* Tab per Game (Genshin, HSR, Endfield, Silver Palace) */}
      <div
        role="tablist"
        aria-label="Pilih game untuk Pull Tracker"
        className="mb-4 flex flex-wrap items-center gap-1.5 rounded-xl border border-slate-800/80 bg-[#0c1018] p-1.5"
      >
        {GAME_ORDER.filter((gid) => selectedGames.includes(gid)).map((gid) => {
          const g = GAMES[gid];
          const isActive = effectiveGame === gid;
          const count = countsByGame[gid] ?? 0;
          return (
            <button
              key={gid}
              role="tab"
              aria-selected={isActive}
              type="button"
              onClick={() => {
                setActiveGame(gid);
                setActiveBannerFilter('all');
                setShowAllEntries(false);
              }}
              className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition ${
                isActive
                  ? g.pillActiveClass
                  : 'border-transparent text-slate-400 hover:bg-slate-800/70 hover:text-slate-200'
              }`}
            >
              <span className={`h-2 w-2 rounded-full ${g.dotClass}`} />
              <span>{g.shortName}</span>
              <span className="rounded-full bg-slate-950/70 px-1.5 py-0.5 font-mono text-[10px]">
                {count}
              </span>
            </button>
          );
        })}
      </div>

      {error && (
        <div
          role="alert"
          className="mb-3 rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-200"
        >
          {error}
        </div>
      )}

      {/* Kartu Pity Masing-Masing Banner (Karakter, Weapon/LC, Standard) */}
      <div className="mb-4 grid grid-cols-1 gap-2.5 md:grid-cols-3">
        {bannerCards.map((card) => {
          const Icon = card.icon;
          const selected = activeBannerFilter === card.key;
          return (
            <button
              key={card.key}
              type="button"
              onClick={() =>
                setActiveBannerFilter((prev) =>
                  prev === card.key ? 'all' : card.key
                )
              }
              className={`rounded-xl border p-3.5 text-left transition ${
                selected
                  ? 'border-sky-400/60 bg-sky-500/10 ring-1 ring-sky-400/30'
                  : 'border-slate-800/90 bg-[#0c1018] hover:border-slate-700'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-100">
                  <span
                    className={`flex h-6 w-6 items-center justify-center rounded-lg border ${card.accentCls}`}
                  >
                    <Icon className="h-3.5 w-3.5" />
                  </span>
                  {card.title}
                </span>
                <span className="rounded-full bg-slate-900 px-2 py-0.5 font-mono text-[10px] font-bold text-yellow-300">
                  {card.stats.totalFiveStars} B5
                </span>
              </div>

              <div className="mt-2.5 grid grid-cols-3 gap-2 border-t border-slate-800/70 pt-2.5">
                <div>
                  <span className="block text-[10px] text-slate-500">
                    Avg Pity
                  </span>
                  <span className="font-mono text-sm font-bold text-slate-100">
                    {card.stats.totalFiveStars > 0
                      ? card.stats.averagePity
                      : '-'}
                  </span>
                </div>
                <div>
                  <span className="block text-[10px] text-slate-500">
                    Tercepat
                  </span>
                  <span className="font-mono text-sm font-bold text-sky-300">
                    {card.stats.earliestPity !== null
                      ? card.stats.earliestPity
                      : '-'}
                  </span>
                </div>
                <div>
                  <span className="block text-[10px] text-slate-500">
                    {card.key === 'standard' ? 'Total Pull' : 'Win 50/50'}
                  </span>
                  <span className="font-mono text-sm font-bold text-emerald-300">
                    {card.key === 'standard'
                      ? card.stats.totalPullsSpent || '-'
                      : card.stats.fiftyFiftyWinRate !== null
                        ? `${card.stats.fiftyFiftyWinRate}%`
                        : '-'}
                  </span>
                </div>
              </div>

              {card.currentPity !== undefined && (
                <div className="mt-2 rounded-lg bg-purple-500/15 px-2 py-1 font-mono text-[10px] text-purple-200">
                  Pity berjalan saat ini: <strong>{card.currentPity}</strong>
                </div>
              )}
            </button>
          );
        })}
      </div>

      {/* Sub-filter Banner + Ringkasan Aktif */}
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          {(
            [
              { id: 'all', label: `Semua (${gameEntries.length})` },
              {
                id: 'character',
                label: `Karakter (${bannerBreakdown.character.totalFiveStars})`,
              },
              {
                id: 'weapon',
                label: `${weaponBannerTitle} (${bannerBreakdown.weapon.totalFiveStars})`,
              },
              {
                id: 'standard',
                label: `Standard (${bannerBreakdown.standard.totalFiveStars})`,
              },
            ] as const
          ).map((tab) => {
            const active = activeBannerFilter === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  setActiveBannerFilter(tab.id);
                  setShowAllEntries(false);
                }}
                className={`rounded-lg border px-2.5 py-1 text-[11px] font-semibold transition ${
                  active
                    ? 'border-amber-400/50 bg-amber-500/15 text-amber-200'
                    : 'border-slate-800 bg-slate-900/70 text-slate-400 hover:text-slate-200'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-2 font-mono text-[11px] text-slate-400">
          <span>
            Total: <strong className="text-yellow-300">{stats.totalFiveStars} B5</strong>
          </span>
          {stats.totalFiveStars > 0 && (
            <>
              <span>•</span>
              <span>
                Avg Pity: <strong className="text-slate-200">{stats.averagePity}</strong>
              </span>
            </>
          )}
          {stats.fiftyFiftyWinRate !== null && (
            <>
              <span>•</span>
              <span>
                50/50:{' '}
                <strong className="text-emerald-300">
                  {stats.fiftyFiftyWinRate}% ({stats.fiftyFiftyWins}W/{stats.fiftyFiftyLosses}L)
                </strong>
              </span>
            </>
          )}
        </div>
      </div>

      {/* Grafik Distribusi Pity & Tren 12 Pull Terakhir */}
      {visibleEntries.length > 0 && (
        <div className="mb-4 grid grid-cols-1 gap-3 lg:grid-cols-2">
          <div className="rounded-xl border border-slate-800/80 bg-[#0c1018] p-3.5">
            <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-200">
                <BarChart3 className="h-3.5 w-3.5 text-amber-300" />
                <span>
                  Distribusi Pity — {activeGameMeta.shortName}
                  {activeBannerFilter !== 'all'
                    ? ` (${BANNER_LABELS[activeBannerFilter]})`
                    : ''}
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-1.5 font-mono text-[10px] text-slate-400">
                {distribution.characterAvgPity !== null && (
                  <span className="rounded bg-slate-900 px-1.5 py-0.5">
                    Char: <strong className="text-slate-200">{distribution.characterAvgPity}</strong>
                  </span>
                )}
                {distribution.weaponAvgPity !== null && (
                  <span className="rounded bg-slate-900 px-1.5 py-0.5">
                    Weap: <strong className="text-slate-200">{distribution.weaponAvgPity}</strong>
                  </span>
                )}
                {distribution.standardAvgPity !== null && (
                  <span className="rounded bg-slate-900 px-1.5 py-0.5">
                    Std: <strong className="text-slate-200">{distribution.standardAvgPity}</strong>
                  </span>
                )}
              </div>
            </div>
            <div className="space-y-2">
              {distribution.buckets.map((bucket) => (
                <div key={bucket.id} className="space-y-1">
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="text-slate-300">
                      {bucket.label}{' '}
                      <span className="font-mono text-[10px] text-slate-500">
                        ({bucket.rangeLabel})
                      </span>
                    </span>
                    <span className="font-mono text-slate-400">
                      {bucket.count} ({bucket.percent}%)
                    </span>
                  </div>
                  <div className="h-2 w-full overflow-hidden rounded-full bg-slate-900">
                    <div
                      className={`h-full rounded-full transition-all ${bucket.barClass}`}
                      style={{
                        width: `${bucket.count > 0 ? Math.max(4, bucket.percent) : 0}%`,
                      }}
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="rounded-xl border border-slate-800/80 bg-[#0c1018] p-3.5">
            <div className="mb-2.5 flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-slate-200">
                Tren {recentTrend.length} Pull B5 Terakhir
              </span>
              <span className="font-mono text-[10px] text-slate-500">
                Kiri: lama → Kanan: baru
              </span>
            </div>
            <div className="flex h-28 items-end gap-1.5 pt-2">
              {recentTrend.map((entry) => {
                const heightPct = Math.max(
                  14,
                  Math.min(100, Math.round((entry.pity / 90) * 100))
                );
                const barCls =
                  entry.result === 'lost'
                    ? 'bg-rose-400/85'
                    : entry.pity <= 30
                      ? 'bg-emerald-400/90'
                      : entry.pity <= 75
                        ? 'bg-amber-400/85'
                        : 'bg-sky-400/85';
                return (
                  <div
                    key={entry.id}
                    className="group flex h-full flex-1 flex-col items-center justify-end gap-1"
                    title={`${entry.itemName} (${BANNER_LABELS[entry.bannerType]}) • Pity ${entry.pity} • ${RESULT_BADGE[entry.result].label}`}
                  >
                    <span className="font-mono text-[9px] font-bold text-slate-400 group-hover:text-slate-100">
                      {entry.pity}
                    </span>
                    <div
                      className={`w-full max-w-[26px] rounded-t-md transition-all group-hover:brightness-125 ${barCls}`}
                      style={{ height: `${heightPct}%` }}
                    />
                    <span className="w-full truncate text-center text-[9px] text-slate-500">
                      {entry.itemName.slice(0, 4)}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Luck Rating & Monthly Pull Spending Chart */}
          <div className="rounded-xl border border-slate-800/80 bg-[#0c1018] p-3.5 lg:col-span-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span
                  className={`rounded-lg border px-2 py-0.5 font-mono text-xs font-bold ${luckRating.badgeClass}`}
                >
                  Grade {luckRating.tier} • {luckRating.score}/100
                </span>
                <span className="text-xs font-semibold text-slate-200">
                  {luckRating.label}
                </span>
              </div>
              <span className="text-[11px] text-slate-400">
                {luckRating.summary}
              </span>
            </div>

            {monthlyTimeline.length > 0 && (
              <div className="mt-3 border-t border-slate-800/70 pt-3">
                <div className="mb-2 flex items-center justify-between text-[11px]">
                  <span className="font-semibold text-slate-300">
                    Volume Pull per Bulan (Maks. 8 Bulan Terakhir)
                  </span>
                  <span className="font-mono text-[10px] text-slate-500">
                    Total pull &amp; jumlah B5
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-8">
                  {monthlyTimeline.map((m) => {
                    const maxPulls = Math.max(
                      1,
                      ...monthlyTimeline.map((x) => x.pulls)
                    );
                    const pct = Math.max(
                      12,
                      Math.round((m.pulls / maxPulls) * 100)
                    );
                    return (
                      <div
                        key={m.monthKey}
                        className="flex flex-col justify-end rounded-lg border border-slate-800/70 bg-slate-950/70 p-2"
                        title={`${m.label}: ${m.pulls} pull (${m.fiveStars} B5, avg pity ${m.avgPity})`}
                      >
                        <div className="flex h-16 items-end justify-center pb-1">
                          <div
                            className="w-6 rounded-t bg-gradient-to-t from-sky-500/80 to-indigo-400/90"
                            style={{ height: `${pct}%` }}
                          />
                        </div>
                        <span className="text-center font-mono text-[10px] font-bold text-slate-200">
                          {m.pulls}
                        </span>
                        <span className="text-center text-[9px] text-amber-300">
                          {m.fiveStars}★ (avg {m.avgPity})
                        </span>
                        <span className="mt-0.5 text-center font-mono text-[9px] text-slate-500">
                          {m.label}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Direct HSR Warp History Sync Panel */}
      {hsrSyncOpen && (
        <form
          onSubmit={handleHsrWarpSync}
          className="mb-4 space-y-3 rounded-xl border border-purple-500/35 bg-[#0c1018] p-3.5"
        >
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <p className="text-xs font-semibold text-purple-200">
                Sync Langsung Riwayat Warp Honkai: Star Rail
              </p>
              <p className="mt-0.5 text-[11px] text-slate-400">
                1. Buka HSR → <strong>Warp</strong> → <strong>View Details</strong> → tab{' '}
                <strong>Records</strong>. 2. Salin URL Warp via PowerShell di PC (atau salin langsung URL{' '}
                <code className="font-mono text-purple-300">getGachaLog</code>). 3. Tempel di bawah.
              </p>
            </div>
            <button
              type="button"
              onClick={() => void handleCopyHsrScript()}
              className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-purple-500/35 bg-purple-500/10 px-2.5 py-1.5 text-[11px] font-semibold text-purple-200 transition hover:bg-purple-500/20"
            >
              {hsrScriptCopied ? (
                <>
                  <Check className="h-3.5 w-3.5 text-emerald-400" />
                  <span className="text-emerald-300">Script Tersalin!</span>
                </>
              ) : (
                <>
                  <Copy className="h-3.5 w-3.5" />
                  <span>Salin Script PowerShell (PC)</span>
                </>
              )}
            </button>
          </div>

          <div className="rounded-lg border border-slate-800/90 bg-slate-950/80 px-3 py-2 font-mono text-[10px] leading-relaxed text-slate-400">
            <p className="line-clamp-2 break-all">{HSR_POWERSHELL_SCRIPT}</p>
          </div>

          <div className="flex flex-col gap-2 sm:flex-row">
            <input
              id="input-hsr-warp-url"
              type="url"
              required
              value={hsrWarpUrl}
              onChange={(e) => {
                setHsrWarpUrl(e.target.value);
                setHsrSyncError(null);
              }}
              placeholder="Tempel URL https://public-operation-hkrpg-sg.hoyoverse.com/common/gacha_record/api/getGachaLog?..."
              className="w-full flex-1 rounded-lg border border-slate-800 bg-slate-950 px-3 py-2 font-mono text-xs text-slate-100 placeholder:text-slate-600 outline-none focus:border-purple-400/60"
            />
            <button
              id="btn-submit-hsr-warp"
              type="submit"
              disabled={hsrSyncing}
              className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-lg bg-purple-500 px-4 py-2 text-xs font-semibold text-white transition hover:bg-purple-400 disabled:opacity-50"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${hsrSyncing ? 'animate-spin' : ''}`}
              />
              <span>
                {hsrSyncing ? 'Menarik Riwayat...' : 'Tarik & Simpan HSR'}
              </span>
            </button>
          </div>

          <p className="text-[10px] text-slate-500">
            Authkey hanya dipakai sekali untuk menarik data dari server resmi HoYoverse dan tidak pernah disimpan di database.
          </p>

          {hsrSyncError && (
            <p className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-2.5 py-1.5 text-xs text-rose-200">
              {hsrSyncError}
            </p>
          )}

          {hsrSyncSummary && (
            <div className="space-y-2 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3 py-2.5 text-xs text-emerald-100">
              <p className="font-semibold">
                Sync HSR selesai{hsrSyncSummary.uid ? ` (UID ${hsrSyncSummary.uid})` : ''}:{' '}
                {hsrSyncSummary.totalPullsScanned} pull terpindai →{' '}
                <strong>{hsrSyncSummary.savedCount} B5 baru disimpan</strong>
                {hsrSyncSummary.duplicateCount > 0
                  ? ` (${hsrSyncSummary.duplicateCount} duplikat dilewati)`
                  : ''}
                .
              </p>
              <div className="flex flex-wrap items-center gap-2 font-mono text-[11px] text-emerald-200/90">
                <span className="rounded bg-slate-950/60 px-2 py-0.5">
                  Pity Karakter: <strong>{hsrSyncSummary.currentPityByBanner.character}</strong>
                </span>
                <span className="rounded bg-slate-950/60 px-2 py-0.5">
                  Pity Light Cone: <strong>{hsrSyncSummary.currentPityByBanner.weapon}</strong>
                </span>
                <span className="rounded bg-slate-950/60 px-2 py-0.5">
                  Pity Standard: <strong>{hsrSyncSummary.currentPityByBanner.standard}</strong>
                </span>
              </div>
            </div>
          )}
        </form>
      )}

      {/* Bulk Import Panel */}
      {importOpen && (
        <div className="mb-4 space-y-3 rounded-xl border border-sky-500/30 bg-[#0c1018] p-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="text-xs font-semibold text-sky-200">
                Import Pull History (Excel .xlsx Paimon.moe, JSON, atau CSV)
              </p>
              <p className="text-[11px] text-slate-400">
                Pilih file <strong>.xlsx</strong> langsung dari Paimon.moe atau tempel JSON/CSV — otomatis mendeteksi pity, 50/50, &amp; melewati duplikat.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <select
                aria-label="Game default untuk import"
                value={importGameId}
                onChange={(e) => setImportGameId(e.target.value as GameId)}
                className="rounded-lg border border-slate-800 bg-slate-950 px-2.5 py-1.5 text-xs text-slate-200 outline-none focus:border-sky-400/60"
              >
                {GAME_ORDER.map((id) => (
                  <option key={id} value={id}>
                    Default: {GAMES[id].shortName}
                  </option>
                ))}
              </select>
              <input
                ref={importFileRef}
                type="file"
                accept=".xlsx,.xls,.json,.csv,.tsv,.txt"
                onChange={handleImportFile}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => importFileRef.current?.click()}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs font-medium text-slate-200 hover:bg-slate-800"
              >
                <FileUp className="h-3.5 w-3.5 text-sky-300" />
                Pilih File (.xlsx / .json / .csv)
              </button>
            </div>
          </div>

          {excelParsed && (
            <div className="flex items-center justify-between gap-2 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-xs text-emerald-200">
              <span>
                File Excel dimuat: <strong className="font-mono">{excelParsed.fileName}</strong>
              </span>
              <button
                type="button"
                onClick={() => setExcelParsed(null)}
                className="rounded px-2 py-0.5 text-[11px] text-emerald-300 hover:bg-emerald-500/20"
              >
                Hapus
              </button>
            </div>
          )}

          <textarea
            rows={4}
            value={importRawText}
            onChange={(e) => {
              setExcelParsed(null);
              setImportRawText(e.target.value);
              setImportMessage(null);
            }}
            placeholder={
              'Klik "Pilih File" di atas untuk upload Excel (.xlsx) Paimon.moe, atau tempel JSON/CSV di sini:\nFurina,76,character,won,2026-03-10\nAcheron,64,character,guaranteed,2026-04-02,hsr'
            }
            className="w-full rounded-lg border border-slate-800 bg-slate-950 px-3 py-2 font-mono text-[11px] text-slate-200 placeholder:text-slate-600 outline-none focus:border-sky-400/60"
          />

          {importPreview && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-800 bg-slate-950/70 px-3 py-2 text-xs">
              <div className="flex flex-wrap items-center gap-2 text-slate-300">
                <span className="rounded bg-sky-500/15 px-2 py-0.5 font-mono text-[10px] font-semibold text-sky-300">
                  {FORMAT_LABELS[importPreview.format]}
                </span>
                <span>
                  Terdeteksi <strong>{importPreview.entries.length}</strong> B5
                </span>
                <span className="text-emerald-300">
                  • <strong>{importPreview.unique.length}</strong> baru
                </span>
                {importPreview.duplicateCount > 0 && (
                  <span className="text-amber-300">
                    • {importPreview.duplicateCount} duplikat dilewati
                  </span>
                )}
                {importPreview.warnings.length > 0 && (
                  <span className="text-rose-300">
                    • {importPreview.warnings[0]}
                  </span>
                )}
              </div>

              <button
                type="button"
                disabled={importing || importPreview.unique.length === 0}
                onClick={handleConfirmImport}
                className="rounded-lg bg-sky-500 px-3 py-1.5 text-xs font-semibold text-slate-950 transition hover:bg-sky-400 disabled:opacity-45"
              >
                {importing
                  ? 'Mengimpor...'
                  : `Simpan ${importPreview.unique.length} Pull Baru`}
              </button>
            </div>
          )}

          {importMessage && (
            <p
              className={`rounded-lg border px-2.5 py-1.5 text-xs ${
                importMessage.ok
                  ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-200'
                  : 'border-rose-500/30 bg-rose-500/10 text-rose-200'
              }`}
            >
              {importMessage.text}
            </p>
          )}
        </div>
      )}

      {/* Manual Entry / Edit Form */}
      {formOpen && (
        <form
          id="pull-history-form"
          onSubmit={handleSubmit}
          className={`mb-4 space-y-3 rounded-xl border bg-[#0c1018] p-3.5 ${
            editingEntryId ? 'border-amber-400/50' : 'border-slate-800'
          }`}
        >
          {editingEntryId && (
            <div className="flex items-center justify-between gap-2 rounded-lg border border-amber-400/30 bg-amber-500/10 px-3 py-1.5 text-xs text-amber-200">
              <span>
                Mode Edit Pull B5 — ubah nama, pity, banner, status 50/50, tanggal, atau catatan
              </span>
              <button
                type="button"
                onClick={() => {
                  setEditingEntryId(null);
                  setFormOpen(false);
                }}
                className="rounded px-2 py-0.5 text-[11px] font-semibold text-amber-300 hover:bg-amber-500/20"
              >
                Batal
              </button>
            </div>
          )}
          {formError && (
            <p className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-2.5 py-1.5 text-xs text-rose-200">
              {formError}
            </p>
          )}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            <div>
              <label className="mb-1 block text-[11px] font-medium text-slate-400">
                Game
              </label>
              <select
                value={gameId}
                onChange={(e) => setGameId(e.target.value as GameId)}
                className="w-full rounded-lg border border-slate-800 bg-slate-950 px-2.5 py-2 text-xs text-slate-100 outline-none focus:border-yellow-400/60"
              >
                {GAME_ORDER.map((id) => (
                  <option key={id} value={id}>
                    {GAMES[id].name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-[11px] font-medium text-slate-400">
                Nama B5 (Karakter / Senjata)
              </label>
              <input
                type="text"
                required
                maxLength={100}
                value={itemName}
                onChange={(e) => setItemName(e.target.value)}
                placeholder="Mis. Furina / Staff of Homa"
                className="w-full rounded-lg border border-slate-800 bg-slate-950 px-2.5 py-2 text-xs text-slate-100 placeholder:text-slate-600 outline-none focus:border-yellow-400/60"
              />
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="mb-1 block text-[11px] font-medium text-slate-400">
                  Pity
                </label>
                <input
                  type="number"
                  min={1}
                  max={200}
                  required
                  value={pity}
                  onChange={(e) => setPity(e.target.value)}
                  className="w-full rounded-lg border border-slate-800 bg-slate-950 px-2.5 py-2 font-mono text-xs text-slate-100 outline-none focus:border-yellow-400/60"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-medium text-slate-400">
                  Banner
                </label>
                <select
                  value={bannerType}
                  onChange={(e) =>
                    setBannerType(e.target.value as PullBannerType)
                  }
                  className="w-full rounded-lg border border-slate-800 bg-slate-950 px-2.5 py-2 text-xs text-slate-100 outline-none focus:border-yellow-400/60"
                >
                  <option value="character">Karakter</option>
                  <option value="weapon">Weapon / LC</option>
                  <option value="standard">Standard</option>
                </select>
              </div>
            </div>

            <div>
              <label className="mb-1 block text-[11px] font-medium text-slate-400">
                Status 50/50
              </label>
              <select
                value={result}
                onChange={(e) => setResult(e.target.value as PullResultType)}
                className="w-full rounded-lg border border-slate-800 bg-slate-950 px-2.5 py-2 text-xs text-slate-100 outline-none focus:border-yellow-400/60"
              >
                <option value="won">Menang 50/50</option>
                <option value="lost">Kalah 50/50</option>
                <option value="guaranteed">Guaranteed (Rate-On)</option>
                <option value="standard">Standard Banner</option>
              </select>
            </div>

            <div>
              <label className="mb-1 block text-[11px] font-medium text-slate-400">
                Waktu Pull (WIB)
              </label>
              <input
                type="datetime-local"
                value={pulledAtInput}
                onChange={(e) => setPulledAtInput(e.target.value)}
                className="w-full rounded-lg border border-slate-800 bg-slate-950 px-2.5 py-2 text-xs text-slate-100 outline-none focus:border-yellow-400/60"
              />
            </div>

            <div>
              <label className="mb-1 block text-[11px] font-medium text-slate-400">
                Catatan (opsional)
              </label>
              <input
                type="text"
                maxLength={300}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Mis. Early pity di multi ke-2!"
                className="w-full rounded-lg border border-slate-800 bg-slate-950 px-2.5 py-2 text-xs text-slate-100 placeholder:text-slate-600 outline-none focus:border-yellow-400/60"
              />
            </div>
          </div>

          <div className="flex justify-end gap-2">
            {editingEntryId && (
              <button
                type="button"
                onClick={() => {
                  setEditingEntryId(null);
                  setFormOpen(false);
                }}
                className="rounded-lg border border-slate-700 bg-slate-900 px-3.5 py-1.5 text-xs font-medium text-slate-300 transition hover:bg-slate-800 hover:text-white"
              >
                Batal
              </button>
            )}
            <button
              type="submit"
              disabled={submitting}
              className="rounded-lg bg-yellow-400 px-4 py-1.5 text-xs font-semibold text-slate-950 transition hover:bg-yellow-300 disabled:opacity-50"
            >
              {submitting
                ? 'Menyimpan...'
                : editingEntryId
                  ? 'Simpan Perubahan'
                  : 'Simpan Pull B5'}
            </button>
          </div>
        </form>
      )}

      {/* Daftar Pull B5 */}
      {visibleEntries.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-800 bg-[#0c1018]/60 px-4 py-6 text-center text-xs text-slate-500">
          Belum ada catatan pull B5 untuk{' '}
          <strong className="text-slate-300">{activeGameMeta.name}</strong>
          {activeBannerFilter !== 'all'
            ? ` (${BANNER_LABELS[activeBannerFilter]})`
            : ''}
          . Klik <strong className="text-slate-300">Catat Pull B5</strong>,{' '}
          <strong className="text-slate-300">Import Excel/JSON/CSV</strong>, atau{' '}
          <strong className="text-slate-300">Sync HSR Warp</strong>.
        </div>
      ) : (
        <div className="space-y-2">
          {(showAllEntries ? visibleEntries : visibleEntries.slice(0, 20)).map(
            (entry) => {
              const resMeta = RESULT_BADGE[entry.result];
              const pityColor =
                entry.pity <= 40
                  ? 'text-emerald-300'
                  : entry.pity <= 75
                    ? 'text-amber-300'
                    : 'text-rose-300';

              return (
                <div
                  key={entry.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-800/80 bg-[#151a26] px-3 py-2.5"
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <PullItemAvatar
                      key={`${entry.gameId}-${entry.bannerType}-${entry.itemName}`}
                      gameId={entry.gameId}
                      bannerType={entry.bannerType}
                      itemName={entry.itemName}
                      iconMap={itemIconMap}
                    />
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="truncate text-xs font-bold text-slate-100 sm:text-sm">
                          {entry.itemName}
                        </span>
                        <span className="rounded bg-slate-800 px-1.5 py-0.5 text-[10px] text-slate-400">
                          {BANNER_LABELS[entry.bannerType]}
                        </span>
                        <span
                          className={`rounded border px-1.5 py-0.5 text-[10px] font-medium ${resMeta.cls}`}
                        >
                          {resMeta.label}
                        </span>
                      </div>
                      <p
                        className="mt-0.5 text-[11px] text-slate-400"
                        suppressHydrationWarning
                      >
                        {formatWibShortDate(entry.pulledAt)}
                        {entry.notes ? ` • ${entry.notes}` : ''}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5">
                    <span
                      className={`rounded-lg bg-slate-900 px-2.5 py-1 font-mono text-xs font-bold ${pityColor}`}
                    >
                      Pity {entry.pity}
                    </span>
                    {onUpdateEntry && (
                      <button
                        type="button"
                        onClick={() => openEditForm(entry)}
                        aria-label={`Edit pull ${entry.itemName}`}
                        title="Edit data pull ini"
                        className="rounded-lg p-1.5 text-slate-500 transition hover:bg-sky-500/15 hover:text-sky-300"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => void onDeleteEntry(entry.id)}
                      aria-label={`Hapus pull ${entry.itemName}`}
                      title="Hapus data pull ini"
                      className="rounded-lg p-1.5 text-slate-500 transition hover:bg-rose-500/15 hover:text-rose-300"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              );
            }
          )}
          {visibleEntries.length > 20 && (
            <div className="pt-1 text-center">
              <button
                type="button"
                onClick={() => setShowAllEntries((v) => !v)}
                className="rounded-lg border border-slate-800 bg-slate-900 px-3.5 py-1.5 text-xs font-medium text-slate-300 transition hover:border-slate-700 hover:text-white"
              >
                {showAllEntries
                  ? 'Tampilkan 20 terbaru saja'
                  : `Tampilkan semua (${visibleEntries.length} pull B5)`}
              </button>
            </div>
          )}
        </div>
      )}
        </>
      )}
    </section>
  );
}
