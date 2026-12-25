'use client';

import { FormEvent, useMemo, useState } from 'react';
import { Plus, Star, Trash2, X } from 'lucide-react';
import { GAME_ORDER, GAMES } from '@/lib/games';
import { calculatePullStats } from '@/lib/pullStats';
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
  onAddEntry: (values: PullHistoryFormValues) => Promise<void>;
  onDeleteEntry: (id: string) => Promise<void>;
}

const BANNER_LABELS: Record<PullBannerType, string> = {
  character: 'Karakter',
  weapon: 'Weapon / LC',
  standard: 'Standard',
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

export function PullHistoryPanel({
  entries,
  selectedGames,
  now,
  error,
  onAddEntry,
  onDeleteEntry,
}: PullHistoryPanelProps) {
  const [formOpen, setFormOpen] = useState(false);
  const [gameId, setGameId] = useState<GameId>(selectedGames[0] ?? 'genshin');
  const [bannerType, setBannerType] = useState<PullBannerType>('character');
  const [itemName, setItemName] = useState('');
  const [pity, setPity] = useState('76');
  const [result, setResult] = useState<PullResultType>('won');
  const [pulledAtInput, setPulledAtInput] = useState('');
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const visibleEntries = useMemo(
    () => entries.filter((e) => selectedGames.includes(e.gameId)),
    [entries, selectedGames]
  );

  const stats = useMemo(
    () => calculatePullStats(visibleEntries),
    [visibleEntries]
  );

  const openForm = () => {
    setGameId(selectedGames[0] ?? 'genshin');
    setPulledAtInput(now > 0 ? toWibDateTimeInput(now) : '');
    setFormError(null);
    setFormOpen(true);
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
      await onAddEntry({
        gameId,
        bannerType,
        itemName: itemName.trim(),
        pity: Math.max(1, Number(pity) || 1),
        result,
        pulledAt,
        notes: notes.trim(),
      });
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

  return (
    <section
      aria-labelledby="pull-history-heading"
      className="rounded-2xl border border-slate-800/80 bg-[#11151f] p-4 sm:p-5"
    >
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-yellow-500/15 text-yellow-300">
            <Star className="h-4 w-4" />
          </div>
          <div>
            <h2
              id="pull-history-heading"
              className="text-sm font-bold tracking-tight text-slate-100 sm:text-base"
            >
              5-Star Pull History &amp; 50/50 Tracker
            </h2>
            <p className="text-xs text-slate-400">
              Catat hasil gacha B5 untuk memantau rata-rata pity dan win-rate 50/50
            </p>
          </div>
        </div>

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

      {error && (
        <div
          role="alert"
          className="mb-3 rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-200"
        >
          {error}
        </div>
      )}

      {/* Summary Stats */}
      <div className="mb-4 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
        <div className="rounded-xl border border-slate-800/80 bg-[#0c1018] p-3">
          <span className="text-[10px] uppercase tracking-wider text-slate-500">
            Total B5
          </span>
          <p className="mt-0.5 font-mono text-lg font-bold text-yellow-300">
            {stats.totalFiveStars}
          </p>
        </div>
        <div className="rounded-xl border border-slate-800/80 bg-[#0c1018] p-3">
          <span className="text-[10px] uppercase tracking-wider text-slate-500">
            Rata-rata Pity
          </span>
          <p className="mt-0.5 font-mono text-lg font-bold text-slate-100">
            {stats.totalFiveStars > 0 ? stats.averagePity : '-'}
          </p>
        </div>
        <div className="rounded-xl border border-slate-800/80 bg-[#0c1018] p-3">
          <span className="text-[10px] uppercase tracking-wider text-slate-500">
            Win-Rate 50/50
          </span>
          <p className="mt-0.5 font-mono text-lg font-bold text-emerald-300">
            {stats.fiftyFiftyWinRate !== null
              ? `${stats.fiftyFiftyWinRate}%`
              : '-'}
          </p>
          {stats.fiftyFiftyWins + stats.fiftyFiftyLosses > 0 && (
            <span className="font-mono text-[10px] text-slate-500">
              {stats.fiftyFiftyWins}W / {stats.fiftyFiftyLosses}L
            </span>
          )}
        </div>
        <div className="rounded-xl border border-slate-800/80 bg-[#0c1018] p-3">
          <span className="text-[10px] uppercase tracking-wider text-slate-500">
            Pity Tercepat
          </span>
          <p className="mt-0.5 font-mono text-lg font-bold text-sky-300">
            {stats.earliestPity !== null ? `${stats.earliestPity}` : '-'}
          </p>
        </div>
      </div>

      {formOpen && (
        <form
          onSubmit={handleSubmit}
          className="mb-4 space-y-3 rounded-xl border border-slate-800 bg-[#0c1018] p-3.5"
        >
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
                placeholder="Mis. Furina / Acheron"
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

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={submitting}
              className="rounded-lg bg-yellow-400 px-4 py-1.5 text-xs font-semibold text-slate-950 transition hover:bg-yellow-300 disabled:opacity-50"
            >
              {submitting ? 'Menyimpan...' : 'Simpan Pull B5'}
            </button>
          </div>
        </form>
      )}

      {visibleEntries.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-800 bg-[#0c1018]/60 px-4 py-6 text-center text-xs text-slate-500">
          Belum ada catatan pull B5 untuk filter game saat ini. Klik{' '}
          <strong className="text-slate-300">Catat Pull B5</strong> setiap kali dapat karakter/senjata B5.
        </div>
      ) : (
        <div className="space-y-2">
          {visibleEntries.slice(0, 20).map((entry) => {
            const game = GAMES[entry.gameId];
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
                className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-800/80 bg-[#151a26] px-3.5 py-2.5"
              >
                <div className="flex min-w-0 items-center gap-2.5">
                  <span
                    className={`inline-flex shrink-0 items-center gap-1 rounded border px-1.5 py-0.5 text-[10px] font-semibold ${game.badgeClass}`}
                  >
                    <span className={`h-1.5 w-1.5 rounded-full ${game.dotClass}`} />
                    {game.shortName}
                  </span>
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

                <div className="flex items-center gap-2">
                  <span
                    className={`rounded-lg bg-slate-900 px-2.5 py-1 font-mono text-xs font-bold ${pityColor}`}
                  >
                    Pity {entry.pity}
                  </span>
                  <button
                    type="button"
                    onClick={() => void onDeleteEntry(entry.id)}
                    aria-label={`Hapus pull ${entry.itemName}`}
                    className="rounded-lg p-1.5 text-slate-500 transition hover:bg-rose-500/15 hover:text-rose-300"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
