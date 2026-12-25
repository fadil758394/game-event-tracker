'use client';

import { FormEvent, useState } from 'react';
import {
  Calendar,
  CalendarPlus,
  Check,
  Clock,
  Download,
  ExternalLink,
  ListChecks,
  Pencil,
  Plus,
  Save,
  StickyNote,
  Trash2,
  X,
} from 'lucide-react';
import { buildGoogleCalendarUrl, downloadEventIcs } from '@/lib/calendar';
import { CATEGORY_LABELS, GAMES } from '@/lib/games';
import { formatWibDateTime, getCountdown } from '@/lib/time';
import { EventSubtask, GameEvent } from '@/types/event';
import { EventBannerImage } from './EventBannerImage';

interface EventDetailModalProps {
  event: GameEvent | null;
  now: number;
  onClose: () => void;
  onToggleComplete: (event: GameEvent) => void;
  onSaveNote: (event: GameEvent, note: string) => Promise<void>;
  onSaveSubtasks: (event: GameEvent, subtasks: EventSubtask[]) => Promise<void>;
  onEdit: (event: GameEvent) => void;
  onDelete: (event: GameEvent) => void;
}

export function EventDetailModal({
  event,
  now,
  onClose,
  onToggleComplete,
  onSaveNote,
  onSaveSubtasks,
  onEdit,
  onDelete,
}: EventDetailModalProps) {
  if (!event) return null;

  return (
    <EventDetailModalBody
      key={event.id}
      event={event}
      now={now}
      onClose={onClose}
      onToggleComplete={onToggleComplete}
      onSaveNote={onSaveNote}
      onSaveSubtasks={onSaveSubtasks}
      onEdit={onEdit}
      onDelete={onDelete}
    />
  );
}

interface EventDetailModalBodyProps extends Omit<EventDetailModalProps, 'event'> {
  event: GameEvent;
}

function EventDetailModalBody({
  event,
  now,
  onClose,
  onToggleComplete,
  onSaveNote,
  onSaveSubtasks,
  onEdit,
  onDelete,
}: EventDetailModalBodyProps) {
  const [noteDraft, setNoteDraft] = useState(event.personalNote ?? '');
  const [savingNote, setSavingNote] = useState(false);
  const [noteSaved, setNoteSaved] = useState(false);
  const [newSubtaskLabel, setNewSubtaskLabel] = useState('');
  const [savingSubtasks, setSavingSubtasks] = useState(false);

  const game = GAMES[event.gameId];
  const countdown = getCountdown(event.endTime, now);
  const noteChanged = noteDraft.trim() !== (event.personalNote ?? '').trim();
  const subtasks = event.subtasks ?? [];
  const subtasksDone = subtasks.filter((s) => s.done).length;

  const handleSaveNote = async () => {
    try {
      setSavingNote(true);
      await onSaveNote(event, noteDraft);
      setNoteSaved(true);
      setTimeout(() => setNoteSaved(false), 2000);
    } finally {
      setSavingNote(false);
    }
  };

  const handleAddSubtask = async (e: FormEvent) => {
    e.preventDefault();
    const label = newSubtaskLabel.trim();
    if (!label || subtasks.length >= 20) return;
    const next: EventSubtask[] = [
      ...subtasks,
      {
        id: `st_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        label: label.slice(0, 120),
        done: false,
      },
    ];
    setNewSubtaskLabel('');
    try {
      setSavingSubtasks(true);
      await onSaveSubtasks(event, next);
    } finally {
      setSavingSubtasks(false);
    }
  };

  const handleToggleSubtask = async (subtaskId: string) => {
    const next = subtasks.map((st) =>
      st.id === subtaskId ? { ...st, done: !st.done } : st
    );
    try {
      setSavingSubtasks(true);
      await onSaveSubtasks(event, next);
    } finally {
      setSavingSubtasks(false);
    }
  };

  const handleDeleteSubtask = async (subtaskId: string) => {
    const next = subtasks.filter((st) => st.id !== subtaskId);
    try {
      setSavingSubtasks(true);
      await onSaveSubtasks(event, next);
    } finally {
      setSavingSubtasks(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 p-0 backdrop-blur-sm sm:items-center sm:p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="detail-modal-title"
    >
      <div
        className="max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-t-2xl border border-slate-800 bg-[#11151f] p-5 shadow-2xl sm:rounded-2xl sm:p-6"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <span
              className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-xs font-semibold ${game.badgeClass}`}
            >
              <span className={`h-2 w-2 rounded-full ${game.dotClass}`} />
              {game.name}
            </span>
            <span className="rounded-md border border-slate-800 bg-slate-900 px-2 py-1 text-[11px] font-medium text-slate-300">
              {CATEGORY_LABELS[event.category]}
            </span>
            <span className="rounded-md bg-slate-800/80 px-2 py-1 text-[10px] uppercase tracking-wider text-slate-400">
              {event.source === 'scraper' ? 'Auto-Sync' : 'Manual'}
            </span>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup detail"
            className="rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-800 hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {event.imageUrl && (
          <div className="mt-4 overflow-hidden rounded-xl border border-slate-800/90 bg-[#0c1018]">
            <EventBannerImage
              src={event.imageUrl}
              alt={event.title}
              className="max-h-44 w-full object-cover object-center"
            />
          </div>
        )}

        <h3
          id="detail-modal-title"
          className={`mt-4 text-lg font-bold text-slate-100 ${
            event.completed ? 'line-through text-slate-400' : ''
          }`}
        >
          {event.title}
        </h3>

        {event.description && (
          <p className="mt-2 text-sm leading-relaxed text-slate-300">
            {event.description}
          </p>
        )}

        {/* Schedule box */}
        <div className="mt-4 space-y-2.5 rounded-xl border border-slate-800/90 bg-[#0c1018] p-3.5">
          <div className="flex items-center justify-between gap-2 text-xs">
            <span className="inline-flex items-center gap-1.5 text-slate-400">
              <Calendar className="h-3.5 w-3.5" />
              Mulai
            </span>
            <span className="font-mono text-slate-200" suppressHydrationWarning>
              {formatWibDateTime(event.startTime)}
            </span>
          </div>
          <div className="flex items-center justify-between gap-2 text-xs">
            <span className="inline-flex items-center gap-1.5 text-slate-400">
              <Calendar className="h-3.5 w-3.5" />
              Berakhir
            </span>
            <span className="font-mono text-slate-200" suppressHydrationWarning>
              {formatWibDateTime(event.endTime)}
            </span>
          </div>
          <div className="flex items-center justify-between gap-2 border-t border-slate-800/80 pt-2.5 text-xs">
            <span className="inline-flex items-center gap-1.5 text-slate-400">
              <Clock className="h-3.5 w-3.5" />
              Sisa Waktu
            </span>
            <span
              suppressHydrationWarning
              className={`rounded-md px-2 py-0.5 font-mono font-bold ${
                event.completed
                  ? 'bg-emerald-500/15 text-emerald-300'
                  : countdown.urgency === 'critical'
                    ? 'bg-rose-500/20 text-rose-300'
                    : countdown.urgency === 'warning'
                      ? 'bg-amber-500/20 text-amber-300'
                      : 'bg-slate-800 text-slate-200'
              }`}
            >
              {event.completed ? 'Sudah Selesai' : countdown.label}
            </span>
          </div>
        </div>

        {/* Progress Bertahap (Sub-Checklist) */}
        <div className="mt-4 rounded-xl border border-slate-800/90 bg-[#0c1018] p-3.5">
          <div className="mb-2 flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-300">
              <ListChecks className="h-3.5 w-3.5" />
              Progress Bertahap
            </span>
            {subtasks.length > 0 && (
              <span className="rounded bg-emerald-500/15 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-emerald-300">
                {subtasksDone}/{subtasks.length} tahap
              </span>
            )}
          </div>

          {subtasks.length > 0 && (
            <>
              <div className="mb-2.5 h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
                <div
                  className="h-full rounded-full bg-emerald-400 transition-all duration-300"
                  style={{
                    width: `${Math.round((subtasksDone / subtasks.length) * 100)}%`,
                  }}
                />
              </div>
              <ul className="mb-2.5 space-y-1.5">
                {subtasks.map((st) => (
                  <li
                    key={st.id}
                    className="flex items-center justify-between gap-2 rounded-lg border border-slate-800/80 bg-slate-950/60 px-2.5 py-1.5 text-xs"
                  >
                    <button
                      type="button"
                      disabled={savingSubtasks}
                      onClick={() => void handleToggleSubtask(st.id)}
                      className="flex flex-1 items-center gap-2 text-left"
                    >
                      <span
                        className={`flex h-4 w-4 shrink-0 items-center justify-center rounded border transition ${
                          st.done
                            ? 'border-emerald-400 bg-emerald-500 text-slate-950'
                            : 'border-slate-600 bg-slate-900'
                        }`}
                      >
                        {st.done && <Check className="h-3 w-3 stroke-[3]" />}
                      </span>
                      <span
                        className={
                          st.done
                            ? 'text-slate-500 line-through'
                            : 'text-slate-200'
                        }
                      >
                        {st.label}
                      </span>
                    </button>
                    <button
                      type="button"
                      disabled={savingSubtasks}
                      onClick={() => void handleDeleteSubtask(st.id)}
                      aria-label={`Hapus tahap ${st.label}`}
                      className="rounded p-1 text-slate-500 transition hover:bg-rose-500/15 hover:text-rose-300"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </li>
                ))}
              </ul>
            </>
          )}

          <form onSubmit={handleAddSubtask} className="flex items-center gap-2">
            <input
              type="text"
              maxLength={120}
              value={newSubtaskLabel}
              onChange={(e) => setNewSubtaskLabel(e.target.value)}
              placeholder="Tambah tahap (mis. Stage 1, Eksplorasi 50%)..."
              className="flex-1 rounded-lg border border-slate-800 bg-slate-950/70 px-2.5 py-1.5 text-xs text-slate-100 placeholder:text-slate-500 outline-none focus:border-emerald-400/60"
            />
            <button
              type="submit"
              disabled={!newSubtaskLabel.trim() || savingSubtasks || subtasks.length >= 20}
              className="inline-flex items-center gap-1 rounded-lg border border-emerald-500/35 bg-emerald-500/15 px-2.5 py-1.5 text-[11px] font-semibold text-emerald-200 transition hover:bg-emerald-500/25 disabled:opacity-45"
            >
              <Plus className="h-3 w-3" />
              Tambah
            </button>
          </form>
        </div>

        {/* Personal Note (never overwritten by auto-scraper) */}
        <div className="mt-4 rounded-xl border border-slate-800/90 bg-[#0c1018] p-3.5">
          <div className="mb-2 flex items-center justify-between gap-2">
            <label
              htmlFor="input-personal-note"
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-300"
            >
              <StickyNote className="h-3.5 w-3.5" />
              Catatan Pribadi
            </label>
            <span className="text-[10px] text-slate-500">
              Aman dari overwrite auto-scraper
            </span>
          </div>
          <textarea
            id="input-personal-note"
            rows={2}
            maxLength={1000}
            value={noteDraft}
            onChange={(e) => setNoteDraft(e.target.value)}
            placeholder="Misal: tinggal stage terakhir, tabung pull buat fase 2..."
            className="w-full resize-none rounded-lg border border-slate-800 bg-slate-950/70 px-3 py-2 text-xs text-slate-100 placeholder:text-slate-500 outline-none focus:border-amber-400/60"
          />
          <div className="mt-2 flex items-center justify-between gap-2">
            <span className="text-[11px] text-emerald-400">
              {noteSaved ? '✓ Catatan tersimpan' : ''}
            </span>
            <button
              type="button"
              disabled={!noteChanged || savingNote}
              onClick={handleSaveNote}
              className="inline-flex items-center gap-1.5 rounded-lg border border-amber-500/35 bg-amber-500/15 px-3 py-1.5 text-[11px] font-semibold text-amber-200 transition hover:bg-amber-500/25 disabled:cursor-not-allowed disabled:opacity-45"
            >
              <Save className="h-3 w-3" />
              {savingNote ? 'Menyimpan...' : 'Simpan Catatan'}
            </button>
          </div>
        </div>

        {/* External & Calendar Export Links */}
        <div className="mt-3.5 flex flex-wrap items-center gap-2">
          <a
            href={buildGoogleCalendarUrl(event)}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 rounded-lg border border-sky-500/35 bg-sky-500/10 px-3 py-1.5 text-xs font-medium text-sky-300 transition hover:bg-sky-500/20"
          >
            <CalendarPlus className="h-3.5 w-3.5" />
            Google Calendar
          </a>

          <button
            type="button"
            onClick={() => downloadEventIcs(event)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700/80 bg-slate-900 px-3 py-1.5 text-xs font-medium text-slate-300 transition hover:border-slate-600 hover:text-white"
          >
            <Download className="h-3.5 w-3.5" />
            Download .ics
          </button>

          {event.sourceUrl && (
            <a
              href={event.sourceUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-800 bg-slate-950/70 px-3 py-1.5 text-xs font-medium text-slate-300 transition hover:border-slate-700 hover:text-sky-300"
            >
              <ExternalLink className="h-3.5 w-3.5" />
              Sumber Event
            </a>
          )}
        </div>

        {/* Action buttons */}
        <div className="mt-5 flex flex-wrap items-center justify-between gap-2 border-t border-slate-800/80 pt-4">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => onEdit(event)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-xs font-medium text-slate-200 transition hover:border-slate-600 hover:bg-slate-800"
            >
              <Pencil className="h-3.5 w-3.5" />
              Edit
            </button>
            <button
              type="button"
              onClick={() => {
                onDelete(event);
                onClose();
              }}
              className="inline-flex items-center gap-1.5 rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs font-medium text-rose-300 transition hover:bg-rose-500/20"
            >
              <Trash2 className="h-3.5 w-3.5" />
              {event.source === 'scraper' ? 'Sembunyikan' : 'Hapus'}
            </button>
          </div>

          <button
            type="button"
            onClick={() => {
              onToggleComplete(event);
              onClose();
            }}
            className={`inline-flex items-center gap-1.5 rounded-lg px-4 py-2 text-xs font-semibold transition ${
              event.completed
                ? 'border border-slate-700 bg-slate-800 text-slate-200 hover:bg-slate-700'
                : 'bg-emerald-500 text-slate-950 hover:bg-emerald-400'
            }`}
          >
            <Check className="h-4 w-4 stroke-[2.5]" />
            {event.completed ? 'Tandai Belum Selesai' : 'Tandai Selesai'}
          </button>
        </div>
      </div>
    </div>
  );
}
