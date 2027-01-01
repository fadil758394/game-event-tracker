'use client';

import { FormEvent, useMemo, useState } from 'react';
import {
  Calculator,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Pencil,
  Plus,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { calculateGachaProjection, calculateMultiBannerRoadmap } from '@/lib/gacha';
import { GAME_ORDER, GAMES } from '@/lib/games';
import {
  DAY_MS,
  formatWibShortDate,
  fromWibDateTimeInput,
  toWibDateTimeInput,
} from '@/lib/time';
import {
  GachaPlan,
  GachaPlanFormValues,
  GameEvent,
  GameId,
} from '@/types/event';

interface GachaPlannerPanelProps {
  plans: GachaPlan[];
  events: GameEvent[];
  selectedGames: GameId[];
  now: number;
  error: string | null;
  onAddPlan: (values: GachaPlanFormValues) => Promise<void>;
  onUpdatePlan: (id: string, values: GachaPlanFormValues) => Promise<void>;
  onDeletePlan: (id: string) => Promise<void>;
}

export function GachaPlannerPanel({
  plans,
  events,
  selectedGames,
  now,
  error,
  onAddPlan,
  onUpdatePlan,
  onDeletePlan,
}: GachaPlannerPanelProps) {
  const [expanded, setExpanded] = useState(false);
  const [formOpen, setFormOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);

  const [gameId, setGameId] = useState<GameId>(selectedGames[0] ?? 'genshin');
  const [targetName, setTargetName] = useState('');
  const [targetDateInput, setTargetDateInput] = useState('');
  const [currentCurrency, setCurrentCurrency] = useState('0');
  const [currentPulls, setCurrentPulls] = useState('0');
  const [pityCount, setPityCount] = useState('0');
  const [guaranteed, setGuaranteed] = useState(false);
  const [targetPulls, setTargetPulls] = useState('160');
  const [monthlyPass, setMonthlyPass] = useState(true);
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const visiblePlans = useMemo(
    () => plans.filter((p) => selectedGames.includes(p.gameId)),
    [plans, selectedGames]
  );

  const roadmapGames = useMemo(
    () =>
      GAME_ORDER.filter(
        (gid) =>
          selectedGames.includes(gid) &&
          visiblePlans.filter((p) => p.gameId === gid).length >= 2
      ),
    [selectedGames, visiblePlans]
  );

  const [roadmapGame, setRoadmapGame] = useState<GameId | null>(null);
  const activeRoadmapGame =
    roadmapGame && roadmapGames.includes(roadmapGame)
      ? roadmapGame
      : (roadmapGames[0] ?? null);

  const roadmap = useMemo(
    () =>
      activeRoadmapGame
        ? calculateMultiBannerRoadmap(visiblePlans, activeRoadmapGame, now, events)
        : null,
    [activeRoadmapGame, events, now, visiblePlans]
  );

  const openNewForm = () => {
    setEditingId(null);
    setGameId(selectedGames[0] ?? 'genshin');
    setTargetName('');
    setTargetDateInput(
      now > 0 ? toWibDateTimeInput(now + 30 * DAY_MS) : ''
    );
    setCurrentCurrency('0');
    setCurrentPulls('0');
    setPityCount('0');
    setGuaranteed(false);
    setTargetPulls('160');
    setMonthlyPass(true);
    setNotes('');
    setFormError(null);
    setFormOpen(true);
  };

  const openEditForm = (plan: GachaPlan) => {
    setEditingId(plan.id);
    setGameId(plan.gameId);
    setTargetName(plan.targetName);
    setTargetDateInput(toWibDateTimeInput(plan.targetDate));
    setCurrentCurrency(String(plan.currentCurrency));
    setCurrentPulls(String(plan.currentPulls));
    setPityCount(String(plan.pityCount));
    setGuaranteed(plan.guaranteed);
    setTargetPulls(String(plan.targetPulls));
    setMonthlyPass(plan.monthlyPass);
    setNotes(plan.notes ?? '');
    setFormError(null);
    setFormOpen(true);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setFormError(null);

    if (!targetName.trim()) {
      setFormError('Nama target karakter/banner wajib diisi.');
      return;
    }
    if (!targetDateInput.trim()) {
      setFormError('Tanggal target (WIB) wajib diisi.');
      return;
    }
    const targetDateMs = fromWibDateTimeInput(targetDateInput);
    if (!Number.isFinite(targetDateMs)) {
      setFormError('Tanggal target (WIB) tidak valid.');
      return;
    }

    const values: GachaPlanFormValues = {
      gameId,
      targetName: targetName.trim(),
      targetDate: targetDateMs,
      currentCurrency: Number(currentCurrency) || 0,
      currentPulls: Number(currentPulls) || 0,
      pityCount: Number(pityCount) || 0,
      guaranteed,
      targetPulls: Math.max(1, Number(targetPulls) || 90),
      monthlyPass,
      notes: notes.trim(),
    };

    try {
      setSubmitting(true);
      if (editingId) {
        await onUpdatePlan(editingId, values);
      } else {
        await onAddPlan(values);
      }
      setFormOpen(false);
      setEditingId(null);
    } catch (err) {
      setFormError(
        err instanceof Error ? err.message : 'Gagal menyimpan rencana gacha.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const activeGameConfig = GAMES[gameId];

  return (
    <section
      aria-labelledby="gacha-planner-heading"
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
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-purple-500/15 text-purple-300">
            <Calculator className="h-4 w-4" />
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h2
                id="gacha-planner-heading"
                className="text-sm font-bold tracking-tight text-slate-100 sm:text-base"
              >
                Gacha Savings Planner
              </h2>
              {visiblePlans.length > 0 && (
                <span className="rounded-full bg-slate-800 px-2 py-0.5 font-mono text-[10px] font-semibold text-slate-300">
                  {visiblePlans.length} Target
                </span>
              )}
            </div>
            <p className="text-xs text-slate-400">
              Estimasi tabungan pull sampai banner target (daily + endgame + event aktif)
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
            id="btn-add-gacha-plan"
            type="button"
            onClick={() => (formOpen ? setFormOpen(false) : openNewForm())}
            className="inline-flex items-center gap-1.5 rounded-lg bg-purple-500/20 px-3 py-1.5 text-xs font-semibold text-purple-200 ring-1 ring-purple-400/35 transition hover:bg-purple-500/30"
          >
            {formOpen ? <X className="h-3.5 w-3.5" /> : <Plus className="h-3.5 w-3.5" />}
            <span>{formOpen ? 'Tutup Form' : 'Tambah Target'}</span>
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
          className="mb-4 space-y-3 rounded-xl border border-slate-800 bg-[#0c1018] p-4"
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
                className="w-full rounded-lg border border-slate-800 bg-slate-950 px-2.5 py-2 text-xs text-slate-100 outline-none focus:border-purple-400/60"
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
                Target Karakter / Banner
              </label>
              <input
                type="text"
                required
                maxLength={120}
                value={targetName}
                onChange={(e) => setTargetName(e.target.value)}
                placeholder="Mis. Skirk C0R1 / Phainon"
                className="w-full rounded-lg border border-slate-800 bg-slate-950 px-2.5 py-2 text-xs text-slate-100 placeholder:text-slate-600 outline-none focus:border-purple-400/60"
              />
            </div>

            <div>
              <label className="mb-1 block text-[11px] font-medium text-slate-400">
                Tanggal Target / Akhir Banner (WIB)
              </label>
              <input
                type="datetime-local"
                required
                value={targetDateInput}
                onChange={(e) => setTargetDateInput(e.target.value)}
                className="w-full rounded-lg border border-slate-800 bg-slate-950 px-2.5 py-2 text-xs text-slate-100 outline-none focus:border-purple-400/60"
              />
            </div>

            <div>
              <label className="mb-1 block text-[11px] font-medium text-slate-400">
                {activeGameConfig.currencyName} Saat Ini
              </label>
              <input
                type="number"
                min={0}
                value={currentCurrency}
                onChange={(e) => setCurrentCurrency(e.target.value)}
                className="w-full rounded-lg border border-slate-800 bg-slate-950 px-2.5 py-2 font-mono text-xs text-slate-100 outline-none focus:border-purple-400/60"
              />
            </div>

            <div>
              <label className="mb-1 block text-[11px] font-medium text-slate-400">
                Tiket / Pull Siap Pakai
              </label>
              <input
                type="number"
                min={0}
                value={currentPulls}
                onChange={(e) => setCurrentPulls(e.target.value)}
                className="w-full rounded-lg border border-slate-800 bg-slate-950 px-2.5 py-2 font-mono text-xs text-slate-100 outline-none focus:border-purple-400/60"
              />
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="mb-1 block text-[11px] font-medium text-slate-400">
                  Pity Saat Ini
                </label>
                <input
                  type="number"
                  min={0}
                  max={200}
                  value={pityCount}
                  onChange={(e) => setPityCount(e.target.value)}
                  className="w-full rounded-lg border border-slate-800 bg-slate-950 px-2.5 py-2 font-mono text-xs text-slate-100 outline-none focus:border-purple-400/60"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-medium text-slate-400">
                  Target Pull
                </label>
                <input
                  type="number"
                  min={1}
                  max={2000}
                  value={targetPulls}
                  onChange={(e) => setTargetPulls(e.target.value)}
                  className="w-full rounded-lg border border-slate-800 bg-slate-950 px-2.5 py-2 font-mono text-xs text-slate-100 outline-none focus:border-purple-400/60"
                />
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-4 pt-1">
            <label className="inline-flex cursor-pointer items-center gap-2 text-xs text-slate-300">
              <input
                type="checkbox"
                checked={guaranteed}
                onChange={(e) => {
                  const next = e.target.checked;
                  setGuaranteed(next);
                  if (!editingId) {
                    setTargetPulls(next ? '85' : '160');
                  }
                }}
                className="h-3.5 w-3.5 rounded border-slate-700 bg-slate-900 accent-purple-400"
              />
              <span>Rate-On / Guaranteed</span>
            </label>

            <label className="inline-flex cursor-pointer items-center gap-2 text-xs text-slate-300">
              <input
                type="checkbox"
                checked={monthlyPass}
                onChange={(e) => setMonthlyPass(e.target.checked)}
                className="h-3.5 w-3.5 rounded border-slate-700 bg-slate-900 accent-purple-400"
              />
              <span>Aktif {activeGameConfig.monthlyPassName}</span>
            </label>

            <input
              type="text"
              maxLength={500}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Catatan singkat (opsional)..."
              className="min-w-[180px] flex-1 rounded-lg border border-slate-800 bg-slate-950 px-2.5 py-1.5 text-xs text-slate-200 placeholder:text-slate-600 outline-none focus:border-purple-400/60"
            />

            <button
              type="submit"
              disabled={submitting}
              className="rounded-lg bg-purple-500 px-4 py-1.5 text-xs font-semibold text-white transition hover:bg-purple-400 disabled:opacity-50"
            >
              {submitting
                ? 'Menyimpan...'
                : editingId
                  ? 'Perbarui Target'
                  : 'Simpan Target'}
            </button>
          </div>
        </form>
      )}

      {/* Multi-Banner Pull Roadmap (otomatis muncul jika ada >= 2 target di game yang sama) */}
      {roadmap && activeRoadmapGame && (
        <div className="mb-4 rounded-xl border border-purple-500/30 bg-[#0c1018] p-4">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-xs font-bold uppercase tracking-wider text-purple-200">
                Roadmap Multi-Banner Berurutan
              </h3>
              <p className="mt-0.5 text-[11px] text-slate-400">
                Simulasi saldo pull berantai (sisa pull banner sebelumnya otomatis diteruskan ke banner berikutnya).
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              {roadmapGames.map((gid) => {
                const cfg = GAMES[gid];
                return (
                  <button
                    key={gid}
                    type="button"
                    onClick={() => setRoadmapGame(gid)}
                    className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[11px] font-semibold transition ${
                      activeRoadmapGame === gid
                        ? cfg.pillActiveClass
                        : 'border-slate-800 bg-slate-950 text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    <span className={`h-1.5 w-1.5 rounded-full ${cfg.dotClass}`} />
                    {cfg.shortName}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Ringkasan Saldo Roadmap */}
          <div className="mb-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
            <div className="rounded-lg border border-slate-800/80 bg-slate-950/70 px-3 py-2">
              <span className="block text-[10px] text-slate-500">Modal Awal + Pity</span>
              <span className="font-mono text-sm font-bold text-slate-100">
                {roadmap.initialEffectivePulls} pull
              </span>
            </div>
            <div className="rounded-lg border border-slate-800/80 bg-slate-950/70 px-3 py-2">
              <span className="block text-[10px] text-slate-500">Total Pemasukan</span>
              <span className="font-mono text-sm font-bold text-sky-300">
                +{roadmap.totalProjectedIncomePulls} pull
              </span>
            </div>
            <div className="rounded-lg border border-slate-800/80 bg-slate-950/70 px-3 py-2">
              <span className="block text-[10px] text-slate-500">Total Kebutuhan</span>
              <span className="font-mono text-sm font-bold text-purple-200">
                {roadmap.totalTargetPulls} pull
              </span>
            </div>
            <div className="rounded-lg border border-slate-800/80 bg-slate-950/70 px-3 py-2">
              <span className="block text-[10px] text-slate-500">Saldo Akhir</span>
              <span
                className={`font-mono text-sm font-bold ${
                  roadmap.finalBalancePulls >= 0 ? 'text-emerald-300' : 'text-rose-300'
                }`}
              >
                {roadmap.finalBalancePulls >= 0
                  ? `+${roadmap.finalBalancePulls} pull`
                  : `${roadmap.finalBalancePulls} pull`}
              </span>
            </div>
          </div>

          {/* Step Cards Berantai */}
          <div className="grid grid-cols-1 gap-2.5 md:grid-cols-2 lg:grid-cols-3">
            {roadmap.steps.map((step, idx) => {
              const statusStyle =
                step.status === 'safe'
                  ? 'border-emerald-500/35 bg-emerald-500/10 text-emerald-300'
                  : step.status === 'tight'
                    ? 'border-amber-500/35 bg-amber-500/10 text-amber-200'
                    : 'border-rose-500/35 bg-rose-500/10 text-rose-300';
              const statusLabel =
                step.status === 'safe'
                  ? `Aman (+${step.surplusOrDeficit})`
                  : step.status === 'tight'
                    ? `Mepet (${step.surplusOrDeficit})`
                    : `Kurang ${Math.abs(step.surplusOrDeficit)} pull`;
              return (
                <div
                  key={step.planId}
                  className="rounded-xl border border-slate-800/90 bg-slate-950/75 p-3"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-[10px] font-bold text-purple-300">
                      #{idx + 1} • +{step.daysFromPrevious} hari
                    </span>
                    <span
                      className={`rounded-md border px-1.5 py-0.5 font-mono text-[10px] font-semibold ${statusStyle}`}
                    >
                      {statusLabel}
                    </span>
                  </div>
                  <p className="mt-1 truncate text-xs font-bold text-slate-100">
                    {step.targetName}
                  </p>
                  <p className="text-[10px] text-slate-500" suppressHydrationWarning>
                    {formatWibShortDate(step.targetDate)}
                  </p>
                  <div className="mt-2 flex items-center justify-between border-t border-slate-800/70 pt-2 font-mono text-[10px] text-slate-400">
                    <span>
                      Tersedia: <strong className="text-slate-200">{step.availableBeforePull}</strong>
                    </span>
                    <span>
                      Target: <strong className="text-purple-200">{step.targetPulls}</strong>
                    </span>
                    <span>
                      Sisa: <strong className="text-emerald-300">{step.carryoverAfterPull}</strong>
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {visiblePlans.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-800 bg-[#0c1018]/60 px-4 py-6 text-center text-xs text-slate-500">
          Belum ada target tabungan gacha. Klik{' '}
          <strong className="text-slate-300">Tambah Target</strong> untuk menghitung estimasi pull karakter incaranmu.
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
          {visiblePlans.map((plan) => {
            const game = GAMES[plan.gameId];
            const proj = calculateGachaProjection(plan, now, events);
            const isEnough = proj.pullsDelta >= 0;

            return (
              <div
                key={plan.id}
                className="flex flex-col justify-between gap-3 rounded-xl border border-slate-800 bg-[#151a26] p-4"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span
                        className={`inline-flex items-center gap-1 rounded border px-1.5 py-0.5 text-[10px] font-semibold ${game.badgeClass}`}
                      >
                        <span className={`h-1.5 w-1.5 rounded-full ${game.dotClass}`} />
                        {game.shortName}
                      </span>
                      <span className="rounded bg-slate-800 px-1.5 py-0.5 text-[10px] text-slate-300">
                        {plan.guaranteed ? 'Guaranteed' : '50/50'} • Pity {plan.pityCount}
                      </span>
                      {plan.monthlyPass && (
                        <span className="inline-flex items-center gap-1 rounded bg-purple-500/15 px-1.5 py-0.5 text-[10px] text-purple-300">
                          <Sparkles className="h-2.5 w-2.5" />
                          {game.monthlyPassName}
                        </span>
                      )}
                    </div>

                    <h3 className="mt-2 truncate text-sm font-bold text-slate-100">
                      {plan.targetName}
                    </h3>
                    <p className="text-[11px] text-slate-400" suppressHydrationWarning>
                      Target: {formatWibShortDate(plan.targetDate)} ({proj.daysRemaining} hari lagi)
                    </p>
                  </div>

                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => openEditForm(plan)}
                      aria-label={`Edit target ${plan.targetName}`}
                      className="rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-800 hover:text-white"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeletePlan(plan.id)}
                      aria-label={`Hapus target ${plan.targetName}`}
                      className="rounded-lg p-1.5 text-slate-500 transition hover:bg-rose-500/15 hover:text-rose-300"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>

                {/* Progress Bar */}
                <div className="space-y-1.5">
                  <div className="flex items-baseline justify-between text-xs">
                    <span className="font-mono font-bold text-slate-100">
                      {proj.effectivePityPulls}{' '}
                      <span className="font-normal text-slate-400">
                        / {plan.targetPulls} pull efektif
                      </span>
                    </span>
                    <span
                      className={`inline-flex items-center gap-1 font-mono text-[11px] font-semibold ${
                        isEnough ? 'text-emerald-300' : 'text-amber-300'
                      }`}
                    >
                      {isEnough && <CheckCircle2 className="h-3 w-3" />}
                      {isEnough
                        ? `Aman (+${proj.pullsDelta})`
                        : `Kurang ${Math.abs(proj.pullsDelta)} pull`}
                    </span>
                  </div>

                  <div className="h-2 w-full overflow-hidden rounded-full bg-slate-800">
                    <div
                      className={`h-full rounded-full transition-all duration-500 ${
                        isEnough ? 'bg-emerald-400' : 'bg-purple-400'
                      }`}
                      style={{ width: `${proj.progressPercent}%` }}
                    />
                  </div>
                </div>

                {/* Breakdown */}
                <div className="grid grid-cols-2 gap-2 rounded-lg border border-slate-800/80 bg-[#0c1018] p-2.5 text-[11px] sm:grid-cols-4">
                  <div>
                    <span className="block text-[10px] text-slate-500">Saat Ini</span>
                    <span className="font-mono font-semibold text-slate-200">
                      {proj.currentTotalPulls} pull
                    </span>
                  </div>
                  <div>
                    <span className="block text-[10px] text-slate-500">Est. Tambahan</span>
                    <span className="font-mono font-semibold text-sky-300">
                      +{proj.projectedAdditionalPulls} pull
                    </span>
                  </div>
                  <div>
                    <span className="block text-[10px] text-slate-500">Daily+Pass</span>
                    <span className="font-mono text-slate-300">
                      {(proj.dailyIncomeCurrency + proj.monthlyPassCurrency).toLocaleString('id-ID')}
                    </span>
                  </div>
                  <div>
                    <span className="block text-[10px] text-slate-500">Endgame+Event</span>
                    <span className="font-mono text-slate-300">
                      {(proj.endgameIncomeCurrency + proj.estimatedEventCurrency).toLocaleString('id-ID')}
                    </span>
                  </div>
                </div>

                {plan.notes && (
                  <p className="text-[11px] text-slate-400">{plan.notes}</p>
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
