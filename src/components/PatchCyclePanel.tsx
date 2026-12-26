'use client';

import { FormEvent, useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  Radio,
  Rocket,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import { GAMES } from '@/lib/games';
import {
  PatchCycleOverride,
  PatchOverridesMap,
  computePatchStatus,
} from '@/lib/patches';
import {
  formatWibDateTime,
  formatWibShortDate,
  fromWibDateTimeInput,
  getCountdown,
  toWibDateTimeInput,
} from '@/lib/time';
import { GameEvent, GameId } from '@/types/event';

interface PatchCyclePanelProps {
  now: number;
  selectedGames: GameId[];
  events: GameEvent[];
  overrides: PatchOverridesMap;
  cloudSyncedGames?: GameId[];
  isOwner?: boolean;
  onSaveOverride: (gameId: GameId, override: PatchCycleOverride) => void | Promise<void>;
  onResetOverride: (gameId: GameId) => void | Promise<void>;
}

export function PatchCyclePanel({
  now,
  selectedGames,
  events,
  overrides,
  cloudSyncedGames = [],
  isOwner = false,
  onSaveOverride,
  onResetOverride,
}: PatchCyclePanelProps) {
  const [expanded, setExpanded] = useState(true);
  const [editingGameId, setEditingGameId] = useState<GameId | null>(null);
  const [versionInput, setVersionInput] = useState('');
  const [releaseInput, setReleaseInput] = useState('');
  const [nextVersionInput, setNextVersionInput] = useState('');
  const [nextReleaseInput, setNextReleaseInput] = useState('');
  const [phase2StartInput, setPhase2StartInput] = useState('');
  const [livestreamInput, setLivestreamInput] = useState('');
  const [cycleDaysInput, setCycleDaysInput] = useState('42');

  if (now <= 0 || selectedGames.length === 0) return null;

  const statuses = selectedGames.map((gameId) =>
    computePatchStatus(gameId, now, overrides, events)
  );

  const openEditor = (gameId: GameId) => {
    const st = computePatchStatus(gameId, now, overrides, events);
    const existingOv = overrides[gameId];
    setEditingGameId(gameId);
    setVersionInput(st.currentVersion);
    setReleaseInput(toWibDateTimeInput(st.currentReleaseMs));
    setNextVersionInput(existingOv?.nextVersion ?? st.nextVersion);
    setNextReleaseInput(
      typeof existingOv?.nextReleaseMs === 'number'
        ? toWibDateTimeInput(existingOv.nextReleaseMs)
        : toWibDateTimeInput(st.nextReleaseMs)
    );
    setPhase2StartInput(
      typeof existingOv?.phase2StartMs === 'number'
        ? toWibDateTimeInput(existingOv.phase2StartMs)
        : ''
    );
    setLivestreamInput(
      typeof existingOv?.livestreamMs === 'number'
        ? toWibDateTimeInput(existingOv.livestreamMs)
        : ''
    );
    setCycleDaysInput(String(st.cycleDays));
  };

  const handleSave = (e: FormEvent) => {
    e.preventDefault();
    if (!editingGameId) return;
    const parsedMs = fromWibDateTimeInput(releaseInput);
    const parsedDays = Math.min(120, Math.max(14, Number(cycleDaysInput) || 42));
    if (!versionInput.trim() || !Number.isFinite(parsedMs)) return;

    const trimmedLivestream = livestreamInput.trim();
    const parsedLivestreamMs = trimmedLivestream
      ? fromWibDateTimeInput(trimmedLivestream)
      : null;

    const trimmedNextVersion = nextVersionInput.trim();
    const trimmedNextRelease = nextReleaseInput.trim();
    const parsedNextReleaseMs = trimmedNextRelease
      ? fromWibDateTimeInput(trimmedNextRelease)
      : null;

    const trimmedPhase2Start = phase2StartInput.trim();
    const parsedPhase2StartMs = trimmedPhase2Start
      ? fromWibDateTimeInput(trimmedPhase2Start)
      : null;

    Promise.resolve(onSaveOverride(editingGameId, {
      anchorVersion: versionInput.trim().slice(0, 16),
      anchorReleaseMs: parsedMs,
      cycleDays: Math.round(parsedDays),
      livestreamMs:
        parsedLivestreamMs !== null && Number.isFinite(parsedLivestreamMs)
          ? parsedLivestreamMs
          : null,
      nextVersion: trimmedNextVersion ? trimmedNextVersion.slice(0, 16) : null,
      nextReleaseMs:
        parsedNextReleaseMs !== null &&
        Number.isFinite(parsedNextReleaseMs) &&
        parsedNextReleaseMs > parsedMs
          ? parsedNextReleaseMs
          : null,
      phase2StartMs:
        parsedPhase2StartMs !== null &&
        Number.isFinite(parsedPhase2StartMs) &&
        parsedPhase2StartMs > parsedMs
          ? parsedPhase2StartMs
          : null,
    })).catch(() => {
      window.alert(
        'Tersimpan lokal, tetapi gagal sinkron ke Firestore. Pastikan firestore.rules terbaru sudah dideploy.'
      );
    });
    setEditingGameId(null);
  };

  return (
    <section
      aria-labelledby="patch-cycle-heading"
      className="rounded-2xl border border-slate-800/80 bg-[#11151f] p-4 sm:p-5"
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-indigo-500/15 text-indigo-300 ring-1 ring-indigo-500/30">
            <Rocket className="h-4 w-4" />
          </div>
          <div>
            <h2
              id="patch-cycle-heading"
              className="text-sm font-bold text-slate-100"
            >
              Siklus Patch &amp; Livestream
            </h2>
            <p className="text-[11px] text-slate-400">
              Estimasi fase banner, Special Program Livestream, &amp; update versi
              berikutnya (WIB)
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => setExpanded((v) => !v)}
          className="inline-flex items-center gap-1 rounded-lg border border-slate-800 bg-slate-900/90 px-2.5 py-1.5 text-[11px] font-medium text-slate-300 transition hover:border-slate-700 hover:text-white"
        >
          <span>{expanded ? 'Sembunyikan' : 'Tampilkan'}</span>
          {expanded ? (
            <ChevronUp className="h-3.5 w-3.5" />
          ) : (
            <ChevronDown className="h-3.5 w-3.5" />
          )}
        </button>
      </div>

      {expanded && (
        <div className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-2">
          {statuses.map((st) => {
            const game = GAMES[st.gameId];
            const livestreamCd = getCountdown(st.livestreamMs, now);
            const nextPatchCd = getCountdown(st.nextReleaseMs, now);
            const phase2Cd = getCountdown(st.phase2StartMs, now);
            const isEditing = editingGameId === st.gameId;
            const hasOverride = Boolean(overrides[st.gameId]);
            const isCloudSynced = cloudSyncedGames.includes(st.gameId);

            return (
              <div
                key={st.gameId}
                className="flex flex-col justify-between gap-3 rounded-xl border border-slate-800/90 bg-[#151a26] p-3.5"
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span
                        className={`inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 text-[11px] font-semibold ${game.badgeClass}`}
                      >
                        <span
                          className={`h-1.5 w-1.5 rounded-full ${game.dotClass}`}
                        />
                        {game.shortName}
                      </span>
                      <span className="rounded-md bg-slate-800 px-2 py-0.5 font-mono text-[11px] font-bold text-slate-100">
                        v{st.currentVersion}
                      </span>
                      <span className="rounded-md bg-indigo-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-indigo-300">
                        Phase {st.currentPhase}
                      </span>
                      {st.isEstimatedCadence && (
                        <span className="rounded bg-slate-800/80 px-1.5 py-0.5 text-[10px] text-slate-400">
                          Estimasi
                        </span>
                      )}
                      {isCloudSynced ? (
                        <span
                          className="rounded bg-emerald-500/15 px-1.5 py-0.5 text-[10px] font-medium text-emerald-300"
                          title="Jadwal ini tersinkron dari kalibrasi Owner di Cloud Firestore"
                        >
                          {isOwner ? 'Cloud Sync' : 'Sinkron Owner'}
                        </span>
                      ) : (
                        hasOverride && (
                          <span className="rounded bg-sky-500/15 px-1.5 py-0.5 text-[10px] text-sky-300">
                            Terkalibrasi Lokal
                          </span>
                        )
                      )}
                    </div>

                    <button
                      type="button"
                      onClick={() =>
                        isEditing ? setEditingGameId(null) : openEditor(st.gameId)
                      }
                      title="Kalibrasi versi & tanggal rilis patch"
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-800 bg-slate-900/90 px-2 py-1 text-[10px] font-medium text-slate-400 transition hover:border-slate-700 hover:text-slate-200"
                    >
                      {isEditing ? (
                        <X className="h-3 w-3" />
                      ) : (
                        <SlidersHorizontal className="h-3 w-3" />
                      )}
                      <span>{isEditing ? 'Batal' : 'Kalibrasi'}</span>
                    </button>
                  </div>

                  {/* Progress bar siklus patch */}
                  <div className="mt-3">
                    <div className="mb-1 flex items-center justify-between text-[11px] text-slate-400">
                      <span>
                        Hari ke-{st.elapsedDays} / {st.cycleDays}
                      </span>
                      <span className="font-mono text-slate-300">
                        {st.progressPercent}%
                      </span>
                    </div>
                    <div className="relative h-2 overflow-hidden rounded-full bg-slate-900">
                      <div
                        className="h-full rounded-full transition-all"
                        style={{
                          width: `${st.progressPercent}%`,
                          backgroundColor: game.accentHex,
                        }}
                      />
                      {/* Penanda tengah Phase 2 */}
                      <div
                        className="absolute inset-y-0 left-1/2 w-px bg-slate-400/50"
                        title={`Phase 2: ${formatWibShortDate(st.phase2StartMs)}`}
                      />
                    </div>
                  </div>
                </div>

                {isEditing ? (
                  <form
                    onSubmit={handleSave}
                    className="space-y-2 rounded-lg border border-slate-800 bg-[#0c1018] p-2.5"
                  >
                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label className="mb-1 block text-[10px] text-slate-400">
                          Versi Saat Ini
                        </label>
                        <input
                          type="text"
                          value={versionInput}
                          onChange={(e) => setVersionInput(e.target.value)}
                          placeholder="1.0"
                          className="w-full rounded-md border border-slate-800 bg-slate-950 px-2 py-1 text-xs text-slate-100 outline-none focus:border-sky-500/60"
                        />
                      </div>
                      <div>
                        <label className="mb-1 block text-[10px] text-slate-400">
                          Durasi (Hari)
                        </label>
                        <input
                          type="number"
                          min={14}
                          max={120}
                          value={cycleDaysInput}
                          onChange={(e) => setCycleDaysInput(e.target.value)}
                          className="w-full rounded-md border border-slate-800 bg-slate-950 px-2 py-1 text-xs text-slate-100 outline-none focus:border-sky-500/60"
                        />
                      </div>
                    </div>
                    <div>
                      <label className="mb-1 block text-[10px] text-slate-400">
                        Tanggal Rilis Versi Ini (WIB)
                      </label>
                      <input
                        type="datetime-local"
                        value={releaseInput}
                        onChange={(e) => setReleaseInput(e.target.value)}
                        className="w-full rounded-md border border-slate-800 bg-slate-950 px-2 py-1 text-xs text-slate-100 outline-none focus:border-sky-500/60"
                      />
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label className="mb-1 block text-[10px] text-slate-400">
                          Next Patch / Versi Berikutnya
                        </label>
                        <input
                          type="text"
                          value={nextVersionInput}
                          onChange={(e) => setNextVersionInput(e.target.value)}
                          placeholder={st.nextVersion}
                          className="w-full rounded-md border border-slate-800 bg-slate-950 px-2 py-1 text-xs text-slate-100 outline-none focus:border-sky-500/60"
                        />
                      </div>
                      <div>
                        <label className="mb-1 block text-[10px] text-slate-400">
                          Mulai Phase 2 (WIB — opsional)
                        </label>
                        <input
                          type="datetime-local"
                          value={phase2StartInput}
                          onChange={(e) => setPhase2StartInput(e.target.value)}
                          className="w-full rounded-md border border-slate-800 bg-slate-950 px-2 py-1 text-xs text-slate-100 outline-none focus:border-sky-500/60"
                        />
                      </div>
                    </div>
                    <div>
                      <label className="mb-1 block text-[10px] text-slate-400">
                        Mulai Next Patch v{nextVersionInput.trim() || st.nextVersion} (WIB — opsional)
                      </label>
                      <input
                        type="datetime-local"
                        value={nextReleaseInput}
                        onChange={(e) => setNextReleaseInput(e.target.value)}
                        className="w-full rounded-md border border-slate-800 bg-slate-950 px-2 py-1 text-xs text-slate-100 outline-none focus:border-sky-500/60"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-[10px] text-slate-400">
                        Jadwal Livestream v{nextVersionInput.trim() || st.nextVersion} (WIB — opsional)
                      </label>
                      <input
                        type="datetime-local"
                        value={livestreamInput}
                        onChange={(e) => setLivestreamInput(e.target.value)}
                        className="w-full rounded-md border border-slate-800 bg-slate-950 px-2 py-1 text-xs text-slate-100 outline-none focus:border-sky-500/60"
                      />
                    </div>
                    {isOwner && (
                      <p className="text-[10px] text-emerald-300/90">
                        Disimpan ke Cloud Firestore — akun non-owner otomatis tersinkron.
                      </p>
                    )}
                    <div className="flex items-center justify-between pt-1">
                      {hasOverride ? (
                        <button
                          type="button"
                          onClick={() => {
                            void onResetOverride(st.gameId);
                            setEditingGameId(null);
                          }}
                          className="text-[11px] font-medium text-rose-300 hover:underline"
                        >
                          Reset Default
                        </button>
                      ) : (
                        <span />
                      )}
                      <button
                        type="submit"
                        className="rounded-md bg-sky-500 px-3 py-1 text-[11px] font-semibold text-slate-950 hover:bg-sky-400"
                      >
                        Simpan
                      </button>
                    </div>
                  </form>
                ) : (
                  <div className="grid grid-cols-2 gap-2 border-t border-slate-800/70 pt-2.5 text-[11px]">
                    <div className="rounded-lg bg-[#0d111a] p-2">
                      <div className="flex items-center gap-1 text-slate-400">
                        <Radio className="h-3 w-3 text-rose-400" />
                        <span>Livestream v{st.nextVersion}</span>
                      </div>
                      <p
                        className="mt-1 font-mono text-xs font-semibold text-slate-100"
                        title={formatWibDateTime(st.livestreamMs)}
                        suppressHydrationWarning
                      >
                        {st.livestreamPassed ? 'Sudah lewat' : livestreamCd.label}
                      </p>
                      <p className="mt-0.5 text-[10px] text-slate-500">
                        {formatWibShortDate(st.livestreamMs)} WIB
                      </p>
                    </div>

                    <div className="rounded-lg bg-[#0d111a] p-2">
                      <div className="flex items-center gap-1 text-slate-400">
                        <Rocket className="h-3 w-3 text-sky-400" />
                        <span>
                          {st.currentPhase === 1
                            ? `Phase 2 / v${st.nextVersion}`
                            : `Rilis v${st.nextVersion}`}
                        </span>
                      </div>
                      <p
                        className="mt-1 font-mono text-xs font-semibold text-slate-100"
                        title={formatWibDateTime(st.nextReleaseMs)}
                        suppressHydrationWarning
                      >
                        {nextPatchCd.label}
                      </p>
                      <p className="mt-0.5 truncate text-[10px] text-slate-500">
                        {st.currentPhase === 1
                          ? `P2: ${phase2Cd.label} (${formatWibShortDate(st.phase2StartMs)})`
                          : `${formatWibShortDate(st.nextReleaseMs)} WIB`}
                      </p>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
