'use client';

import { FormEvent, useState } from 'react';
import {
  Check,
  Flame,
  Hammer,
  Minus,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import { GAME_ORDER, GAMES } from '@/lib/games';
import {
  DOMAIN_SCHEDULE_PRESETS,
  createPresetPrefarmItems,
  formatDomainDaysLabel,
  isDomainOpenToday,
} from '@/lib/prefarm';
import {
  GameId,
  PrefarmItem,
  PrefarmPlan,
  PrefarmPlanFormValues,
} from '@/types/event';

interface PrefarmTrackerPanelProps {
  plans: PrefarmPlan[];
  selectedGames: GameId[];
  now: number;
  error: string | null;
  onAddPlan: (values: PrefarmPlanFormValues) => Promise<void>;
  onUpdateItems: (plan: PrefarmPlan, items: PrefarmItem[]) => Promise<void>;
  onDeletePlan: (id: string) => Promise<void>;
}

export function PrefarmTrackerPanel({
  plans,
  selectedGames,
  now,
  error,
  onAddPlan,
  onUpdateItems,
  onDeletePlan,
}: PrefarmTrackerPanelProps) {
  const [formOpen, setFormOpen] = useState(false);
  const [gameId, setGameId] = useState<GameId>(selectedGames[0] ?? 'genshin');
  const [characterName, setCharacterName] = useState('');
  const [schedulePreset, setSchedulePreset] = useState('every_day');
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const visiblePlans = plans.filter((p) => selectedGames.includes(p.gameId));
  const openTodayCount = visiblePlans.filter((p) =>
    isDomainOpenToday(p.domainDays, now)
  ).length;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setFormError(null);
    if (!characterName.trim()) {
      setFormError('Nama karakter wajib diisi.');
      return;
    }

    const preset =
      DOMAIN_SCHEDULE_PRESETS.find((p) => p.id === schedulePreset) ??
      DOMAIN_SCHEDULE_PRESETS[0];

    try {
      setSubmitting(true);
      await onAddPlan({
        gameId,
        characterName: characterName.trim(),
        domainDays: preset.days,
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

  return (
    <section
      aria-labelledby="prefarm-heading"
      className="rounded-2xl border border-slate-800/80 bg-[#11151f] p-4 sm:p-5"
    >
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-500/15 text-emerald-300">
            <Hammer className="h-4 w-4" />
          </div>
          <div>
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
              Checklist material karakter + highlight otomatis jadwal domain WIB hari ini
            </p>
          </div>
        </div>

        <button
          id="btn-add-prefarm"
          type="button"
          onClick={() => setFormOpen((v) => !v)}
          className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-500/20 px-3 py-1.5 text-xs font-semibold text-emerald-200 ring-1 ring-emerald-400/35 transition hover:bg-emerald-500/30"
        >
          {formOpen ? <X className="h-3.5 w-3.5" /> : <Plus className="h-3.5 w-3.5" />}
          <span>{formOpen ? 'Tutup Form' : 'Tambah Pre-Farm'}</span>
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
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <label className="mb-1 block text-[11px] font-medium text-slate-400">
                Game
              </label>
              <select
                value={gameId}
                onChange={(e) => setGameId(e.target.value as GameId)}
                className="w-full rounded-lg border border-slate-800 bg-slate-950 px-2.5 py-2 text-xs text-slate-100 outline-none focus:border-emerald-400/60"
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

          <div className="flex items-center justify-between gap-2">
            <p className="text-[11px] text-slate-500">
              Template material otomatis dibuat sesuai game yang dipilih.
            </p>
            <button
              type="submit"
              disabled={submitting}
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
          <strong className="text-slate-300">Tambah Pre-Farm</strong> untuk melacak boss drops, talent books, dan jadwal domain harian.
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
                      (acc, i) => acc + Math.min(1, i.current / Math.max(1, i.target)),
                      0
                    ) /
                      totalItems) *
                      100
                  );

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
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span
                        className={`inline-flex items-center gap-1 rounded border px-1.5 py-0.5 text-[10px] font-semibold ${game.badgeClass}`}
                      >
                        <span className={`h-1.5 w-1.5 rounded-full ${game.dotClass}`} />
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
                    <h3 className="mt-2 text-sm font-bold text-slate-100">
                      {plan.characterName}
                    </h3>
                    {plan.notes && (
                      <p className="mt-0.5 text-[11px] text-slate-400">
                        {plan.notes}
                      </p>
                    )}
                  </div>

                  <div className="flex items-center gap-2">
                    <span className="rounded bg-slate-800 px-2 py-0.5 font-mono text-[11px] font-bold text-emerald-300">
                      {avgPercent}% ({doneItems}/{totalItems})
                    </span>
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

                <div className="space-y-2">
                  {plan.items.map((item) => {
                    const isDone = item.current >= item.target;
                    const pct = Math.min(
                      100,
                      Math.round((item.current / Math.max(1, item.target)) * 100)
                    );
                    const step = item.target >= 100 ? 10 : item.target >= 30 ? 5 : 1;

                    return (
                      <div
                        key={item.id}
                        className="rounded-lg border border-slate-800/80 bg-[#0c1018] px-3 py-2"
                      >
                        <div className="flex items-center justify-between gap-2 text-xs">
                          <span
                            className={
                              isDone
                                ? 'text-slate-500 line-through'
                                : 'font-medium text-slate-200'
                            }
                          >
                            {item.label}
                          </span>
                          <div className="flex items-center gap-1.5">
                            <span className="font-mono text-[11px] text-slate-300">
                              {item.current}/{item.target}
                            </span>
                            <button
                              type="button"
                              disabled={item.current <= 0}
                              onClick={() => adjustItem(plan, item.id, -step)}
                              aria-label={`Kurangi ${item.label}`}
                              className="rounded border border-slate-700 bg-slate-900 p-0.5 text-slate-300 hover:bg-slate-800 disabled:opacity-35"
                            >
                              <Minus className="h-3 w-3" />
                            </button>
                            <button
                              type="button"
                              disabled={isDone}
                              onClick={() => adjustItem(plan, item.id, step)}
                              aria-label={`Tambah ${item.label}`}
                              className="rounded border border-slate-700 bg-slate-900 p-0.5 text-slate-300 hover:bg-slate-800 disabled:opacity-35"
                            >
                              <Plus className="h-3 w-3" />
                            </button>
                            <button
                              type="button"
                              onClick={() => adjustItem(plan, item.id, 'full')}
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
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
