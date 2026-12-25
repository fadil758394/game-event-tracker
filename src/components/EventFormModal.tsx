'use client';

import { FormEvent, useState } from 'react';
import { X } from 'lucide-react';
import { CATEGORY_LABELS, GAME_ORDER, GAMES } from '@/lib/games';
import { DAY_MS, fromWibDateTimeInput, toWibDateTimeInput } from '@/lib/time';
import { EventCategory, EventFormValues, GameEvent, GameId } from '@/types/event';
import { EventBannerImage } from './EventBannerImage';

interface EventFormModalProps {
  editingEvent: GameEvent | null;
  onClose: () => void;
  onSubmit: (values: EventFormValues, editingId?: string) => Promise<void>;
}

const CATEGORIES: EventCategory[] = [
  'event',
  'banner',
  'endgame',
  'maintenance',
  'other',
];

export function EventFormModal({
  editingEvent,
  onClose,
  onSubmit,
}: EventFormModalProps) {
  const [gameId, setGameId] = useState<GameId>(editingEvent?.gameId ?? 'genshin');
  const [title, setTitle] = useState(editingEvent?.title ?? '');
  const [category, setCategory] = useState<EventCategory>(
    editingEvent?.category ?? 'event'
  );
  const [startInput, setStartInput] = useState(() =>
    toWibDateTimeInput(editingEvent?.startTime ?? Date.now())
  );
  const [endInput, setEndInput] = useState(() =>
    toWibDateTimeInput(editingEvent?.endTime ?? Date.now() + 7 * DAY_MS)
  );
  const [description, setDescription] = useState(editingEvent?.description ?? '');
  const [personalNote, setPersonalNote] = useState(
    editingEvent?.personalNote ?? ''
  );
  const [sourceUrl, setSourceUrl] = useState(editingEvent?.sourceUrl ?? '');
  const [imageUrl, setImageUrl] = useState(editingEvent?.imageUrl ?? '');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!title.trim()) {
      setError('Judul event wajib diisi.');
      return;
    }

    const startTime = fromWibDateTimeInput(startInput);
    const endTime = fromWibDateTimeInput(endInput);

    if (endTime <= startTime) {
      setError('Waktu berakhir harus lebih lambat dari waktu mulai.');
      return;
    }

    try {
      setSubmitting(true);
      await onSubmit(
        {
          gameId,
          title: title.trim(),
          category,
          startTime,
          endTime,
          description: description.trim(),
          personalNote: personalNote.trim(),
          sourceUrl: sourceUrl.trim(),
          imageUrl: imageUrl.trim(),
        },
        editingEvent?.id
      );
      onClose();
    } catch (err) {
      console.error(err);
      setError('Gagal menyimpan event. Coba lagi.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/75 p-0 backdrop-blur-sm sm:items-center sm:p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="form-modal-title"
    >
      <div
        className="max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-t-2xl border border-slate-800 bg-[#11151f] p-5 shadow-2xl sm:rounded-2xl sm:p-6"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-4 flex items-center justify-between">
          <div>
            <h3
              id="form-modal-title"
              className="text-base font-bold text-slate-100 sm:text-lg"
            >
              {editingEvent ? 'Edit Event' : 'Tambah Event Manual'}
            </h3>
            <p className="text-xs text-slate-400">
              Semua input jam menggunakan zona waktu WIB (UTC+7)
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup form"
            className="rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-800 hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          {/* Game & Category */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label
                htmlFor="input-game"
                className="mb-1.5 block text-xs font-medium text-slate-300"
              >
                Game
              </label>
              <select
                id="input-game"
                value={gameId}
                onChange={(e) => setGameId(e.target.value as GameId)}
                className="w-full rounded-xl border border-slate-700/80 bg-[#0c1018] px-3 py-2.5 text-sm text-slate-100 outline-none focus:border-sky-500"
              >
                {GAME_ORDER.map((id) => (
                  <option key={id} value={id}>
                    {GAMES[id].name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="input-category"
                className="mb-1.5 block text-xs font-medium text-slate-300"
              >
                Kategori
              </label>
              <select
                id="input-category"
                value={category}
                onChange={(e) => setCategory(e.target.value as EventCategory)}
                className="w-full rounded-xl border border-slate-700/80 bg-[#0c1018] px-3 py-2.5 text-sm text-slate-100 outline-none focus:border-sky-500"
              >
                {CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {CATEGORY_LABELS[cat]}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Title */}
          <div>
            <label
              htmlFor="input-title"
              className="mb-1.5 block text-xs font-medium text-slate-300"
            >
              Nama Event
            </label>
            <input
              id="input-title"
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Contoh: Spiral Abyss Reset / Redeem Code Livestream"
              className="w-full rounded-xl border border-slate-700/80 bg-[#0c1018] px-3.5 py-2.5 text-sm text-slate-100 placeholder:text-slate-500 outline-none focus:border-sky-500"
            />
          </div>

          {/* Start & End time (WIB) */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label
                htmlFor="input-start"
                className="mb-1.5 block text-xs font-medium text-slate-300"
              >
                Mulai (WIB)
              </label>
              <input
                id="input-start"
                type="datetime-local"
                required
                value={startInput}
                onChange={(e) => setStartInput(e.target.value)}
                className="w-full rounded-xl border border-slate-700/80 bg-[#0c1018] px-3 py-2.5 font-mono text-xs text-slate-100 outline-none focus:border-sky-500"
              />
            </div>

            <div>
              <label
                htmlFor="input-end"
                className="mb-1.5 block text-xs font-medium text-slate-300"
              >
                Berakhir (WIB)
              </label>
              <input
                id="input-end"
                type="datetime-local"
                required
                value={endInput}
                onChange={(e) => setEndInput(e.target.value)}
                className="w-full rounded-xl border border-slate-700/80 bg-[#0c1018] px-3 py-2.5 font-mono text-xs text-slate-100 outline-none focus:border-sky-500"
              />
            </div>
          </div>

          {/* Description */}
          <div>
            <label
              htmlFor="input-description"
              className="mb-1.5 block text-xs font-medium text-slate-300"
            >
              Deskripsi / Reward (Opsional)
            </label>
            <textarea
              id="input-description"
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Contoh: 800 Stellar Jade, reset Senin jam 03:00 WIB"
              className="w-full resize-none rounded-xl border border-slate-700/80 bg-[#0c1018] px-3.5 py-2.5 text-sm text-slate-100 placeholder:text-slate-500 outline-none focus:border-sky-500"
            />
          </div>

          {/* Personal Note */}
          <div>
            <label
              htmlFor="input-form-personal-note"
              className="mb-1.5 block text-xs font-medium text-amber-300"
            >
              Catatan Pribadi (Opsional — tidak ditimpa auto-scraper)
            </label>
            <textarea
              id="input-form-personal-note"
              rows={2}
              maxLength={1000}
              value={personalNote}
              onChange={(e) => setPersonalNote(e.target.value)}
              placeholder="Contoh: tinggal stage 4, kumpulin pull dulu..."
              className="w-full resize-none rounded-xl border border-slate-700/80 bg-[#0c1018] px-3.5 py-2.5 text-sm text-slate-100 placeholder:text-slate-500 outline-none focus:border-amber-400"
            />
          </div>

          {/* Source URL */}
          <div>
            <label
              htmlFor="input-url"
              className="mb-1.5 block text-xs font-medium text-slate-300"
            >
              Link Referensi (Opsional)
            </label>
            <input
              id="input-url"
              type="url"
              value={sourceUrl}
              onChange={(e) => setSourceUrl(e.target.value)}
              placeholder="https://..."
              className="w-full rounded-xl border border-slate-700/80 bg-[#0c1018] px-3.5 py-2.5 text-sm text-slate-100 placeholder:text-slate-500 outline-none focus:border-sky-500"
            />
          </div>

          {/* Banner Image URL */}
          <div>
            <label
              htmlFor="input-image-url"
              className="mb-1.5 block text-xs font-medium text-slate-300"
            >
              URL Gambar Banner (Opsional)
            </label>
            <input
              id="input-image-url"
              type="url"
              value={imageUrl}
              onChange={(e) => setImageUrl(e.target.value)}
              placeholder="https://.../banner.webp"
              className="w-full rounded-xl border border-slate-700/80 bg-[#0c1018] px-3.5 py-2.5 text-sm text-slate-100 placeholder:text-slate-500 outline-none focus:border-sky-500"
            />
            {imageUrl.trim() && (
              <div className="mt-2 overflow-hidden rounded-lg border border-slate-800 bg-[#0c1018]">
                <EventBannerImage
                  src={imageUrl}
                  alt="Preview banner"
                  className="h-16 w-full object-cover object-center"
                />
              </div>
            )}
          </div>

          {error && (
            <p className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-300">
              {error}
            </p>
          )}

          <div className="flex items-center justify-end gap-2 border-t border-slate-800/80 pt-4">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-slate-700 bg-slate-900 px-4 py-2 text-xs font-medium text-slate-300 transition hover:bg-slate-800"
            >
              Batal
            </button>
            <button
              id="btn-submit-event"
              type="submit"
              disabled={submitting}
              className="rounded-lg bg-sky-500 px-4 py-2 text-xs font-semibold text-slate-950 transition hover:bg-sky-400 disabled:opacity-60"
            >
              {submitting
                ? 'Menyimpan...'
                : editingEvent
                  ? 'Simpan Perubahan'
                  : 'Tambahkan Event'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
