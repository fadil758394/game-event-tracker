'use client';

import { useState } from 'react';
import { Plus, Save, Trash2, X } from 'lucide-react';
import { GAMES, GAME_ORDER } from '@/lib/games';
import {
  GameId,
  PatchNote,
  PatchNoteFormValues,
  PatchNoteSection,
} from '@/types/event';

interface PatchNoteModalProps {
  open: boolean;
  editingNote: PatchNote | null;
  defaultGameId?: GameId;
  onClose: () => void;
  onSubmit: (values: PatchNoteFormValues) => Promise<void>;
}

interface SectionDraft {
  heading: string;
  body: string;
  bulletsText: string;
}

function toSectionDrafts(sections?: PatchNoteSection[]): SectionDraft[] {
  if (!sections || sections.length === 0) {
    return [{ heading: '', body: '', bulletsText: '' }];
  }
  return sections.map((sec) => ({
    heading: sec.heading,
    body: sec.body ?? '',
    bulletsText: sec.bullets.join('\n'),
  }));
}

export function PatchNoteModal({
  open,
  editingNote,
  defaultGameId = 'endfield',
  onClose,
  onSubmit,
}: PatchNoteModalProps) {
  const [gameId, setGameId] = useState<GameId>(
    editingNote?.gameId ?? defaultGameId
  );
  const [versionLabel, setVersionLabel] = useState<string>(
    editingNote?.versionLabel ?? 'v2.0'
  );
  const [title, setTitle] = useState<string>(editingNote?.title ?? '');
  const [releaseDateText, setReleaseDateText] = useState<string>(
    editingNote?.releaseDateText ?? ''
  );
  const [sourceUrl, setSourceUrl] = useState<string>(
    editingNote?.sourceUrl ?? ''
  );
  const [imageUrl, setImageUrl] = useState<string>(editingNote?.imageUrl ?? '');
  const [summary, setSummary] = useState<string>(editingNote?.summary ?? '');
  const [highlightsText, setHighlightsText] = useState<string>(
    (editingNote?.highlights ?? []).join('\n')
  );
  const [sections, setSections] = useState<SectionDraft[]>(() =>
    toSectionDrafts(editingNote?.sections)
  );
  const [personalNote, setPersonalNote] = useState<string>(
    editingNote?.personalNote ?? ''
  );
  const [saving, setSaving] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  if (!open) return null;

  const handleAddSection = () => {
    if (sections.length >= 20) return;
    setSections((prev) => [...prev, { heading: '', body: '', bulletsText: '' }]);
  };

  const handleRemoveSection = (idx: number) => {
    setSections((prev) => prev.filter((_, i) => i !== idx));
  };

  const handleUpdateSection = (
    idx: number,
    field: keyof SectionDraft,
    value: string
  ) => {
    setSections((prev) =>
      prev.map((sec, i) => (i === idx ? { ...sec, [field]: value } : sec))
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanTitle = title.trim();
    if (!cleanTitle) {
      setError('Judul rangkuman update wajib diisi.');
      return;
    }

    const cleanSourceUrl = sourceUrl.trim();
    if (cleanSourceUrl && !/^https?:\/\//i.test(cleanSourceUrl)) {
      setError('URL sumber harus diawali http:// atau https://.');
      return;
    }

    const cleanImageUrl = imageUrl.trim();
    if (cleanImageUrl && !/^https?:\/\//i.test(cleanImageUrl)) {
      setError('URL gambar cover harus diawali http:// atau https://.');
      return;
    }

    const parsedHighlights = highlightsText
      .split('\n')
      .map((line) => line.trim())
      .filter(Boolean)
      .slice(0, 10);

    const parsedSections: PatchNoteSection[] = sections
      .map((sec) => {
        const heading = sec.heading.trim();
        const body = sec.body.trim();
        const bullets = sec.bulletsText
          .split('\n')
          .map((line) => line.trim())
          .filter(Boolean)
          .slice(0, 20);
        if (!heading && !body && bullets.length === 0) return null;
        return {
          heading: heading || 'Detail',
          ...(body ? { body } : {}),
          bullets,
        };
      })
      .filter((s): s is PatchNoteSection => s !== null)
      .slice(0, 25);

    setSaving(true);
    setError(null);
    try {
      await onSubmit({
        gameId,
        versionLabel: versionLabel.trim() || 'Update',
        title: cleanTitle,
        summary: summary.trim(),
        highlights: parsedHighlights,
        sections: parsedSections,
        releaseDateText: releaseDateText.trim() || undefined,
        publishedAt: editingNote?.publishedAt ?? Date.now(),
        sourceUrl: cleanSourceUrl,
        imageUrl: cleanImageUrl || undefined,
        personalNote: personalNote.trim() || undefined,
      });
      onClose();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Gagal menyimpan rangkuman update.'
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label={editingNote ? 'Edit Rangkuman Update' : 'Tambah Rangkuman Update'}
    >
      <div className="flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-slate-800 bg-[#0d131f] shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-800 px-5 py-4">
          <div>
            <h3 className="text-base font-bold text-slate-100">
              {editingNote ? 'Edit Rangkuman Update' : 'Tambah Rangkuman Update'}
            </h3>
            <p className="text-xs text-slate-400">
              {editingNote?.source === 'scraper'
                ? 'Hasil editan manual tidak akan ditimpa oleh scraper otomatis.'
                : 'Simpan ringkasan DEV Comm, livestream, atau patch notes resmi.'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-800 hover:text-slate-100"
            aria-label="Tutup modal"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex-1 space-y-4 overflow-y-auto p-5">
          {error && (
            <div className="rounded-xl border border-rose-500/35 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-200">
              {error}
            </div>
          )}

          <div className="grid gap-3 sm:grid-cols-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-300">
                Game
              </label>
              <select
                value={gameId}
                onChange={(e) => setGameId(e.target.value as GameId)}
                className="w-full rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-slate-100 focus:border-sky-500 focus:outline-none"
              >
                {GAME_ORDER.map((id) => (
                  <option key={id} value={id}>
                    {GAMES[id].name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-300">
                Label Versi
              </label>
              <input
                type="text"
                value={versionLabel}
                onChange={(e) => setVersionLabel(e.target.value)}
                placeholder="v2.0 / DEV Comm"
                maxLength={40}
                className="w-full rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-slate-100 focus:border-sky-500 focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-300">
                Tanggal Rilis (Opsional)
              </label>
              <input
                type="text"
                value={releaseDateText}
                onChange={(e) => setReleaseDateText(e.target.value)}
                placeholder="7 Jan 2027"
                maxLength={60}
                className="w-full rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-slate-100 focus:border-sky-500 focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-slate-300">
              Judul Artikel / Patch
            </label>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="[The Pallid's End] Version DEV Comm"
              maxLength={200}
              required
              className="w-full rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-slate-100 focus:border-sky-500 focus:outline-none"
            />
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-300">
                URL Artikel Resmi
              </label>
              <input
                type="url"
                value={sourceUrl}
                onChange={(e) => setSourceUrl(e.target.value)}
                placeholder="https://endfield.gryphline.com/en-us/news/3821"
                maxLength={500}
                className="w-full rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-slate-100 focus:border-sky-500 focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-300">
                URL Cover Banner (Opsional)
              </label>
              <input
                type="url"
                value={imageUrl}
                onChange={(e) => setImageUrl(e.target.value)}
                placeholder="https://..."
                maxLength={1000}
                className="w-full rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-slate-100 focus:border-sky-500 focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-slate-300">
              Ringkasan Pembuka
            </label>
            <textarea
              rows={3}
              value={summary}
              onChange={(e) => setSummary(e.target.value)}
              placeholder="Ringkasan singkat isi update versi terbaru..."
              maxLength={1000}
              className="w-full rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-slate-100 focus:border-sky-500 focus:outline-none"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-slate-300">
              Sorotan & Hadiah Utama (1 poin per baris)
            </label>
            <textarea
              rows={3}
              value={highlightsText}
              onChange={(e) => setHighlightsText(e.target.value)}
              placeholder="Total 18.500+ Oroberyl & 15 Headhunting Permit&#10;Region baru Gypsosia + mode Shattered Protocol"
              className="w-full rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-slate-100 focus:border-sky-500 focus:outline-none"
            />
          </div>

          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <label className="text-xs font-semibold text-slate-200">
                Bagian Rangkuman ({sections.length})
              </label>
              <button
                type="button"
                onClick={handleAddSection}
                className="inline-flex items-center gap-1 rounded-lg border border-sky-500/40 bg-sky-500/15 px-2.5 py-1 text-xs font-semibold text-sky-300 transition hover:bg-sky-500/25"
              >
                <Plus className="h-3.5 w-3.5" />
                Tambah Bagian
              </button>
            </div>

            {sections.map((sec, idx) => (
              <div
                key={idx}
                className="space-y-2 rounded-xl border border-slate-800 bg-slate-900/60 p-3"
              >
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    value={sec.heading}
                    onChange={(e) =>
                      handleUpdateSection(idx, 'heading', e.target.value)
                    }
                    placeholder={`Judul Bagian #${idx + 1} (mis. AIC Factory Updates)`}
                    maxLength={140}
                    className="flex-1 rounded-lg border border-slate-700 bg-slate-950 px-3 py-1.5 text-sm font-medium text-slate-100 focus:border-sky-500 focus:outline-none"
                  />
                  {sections.length > 1 && (
                    <button
                      type="button"
                      onClick={() => handleRemoveSection(idx)}
                      className="rounded-lg p-1.5 text-slate-400 transition hover:bg-rose-500/15 hover:text-rose-300"
                      aria-label="Hapus bagian"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  )}
                </div>
                <input
                  type="text"
                  value={sec.body}
                  onChange={(e) =>
                    handleUpdateSection(idx, 'body', e.target.value)
                  }
                  placeholder="Pengantar singkat bagian (opsional)"
                  maxLength={1000}
                  className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-1.5 text-xs text-slate-200 focus:border-sky-500 focus:outline-none"
                />
                <textarea
                  rows={3}
                  value={sec.bulletsText}
                  onChange={(e) =>
                    handleUpdateSection(idx, 'bulletsText', e.target.value)
                  }
                  placeholder="Daftar poin detail (1 poin per baris)..."
                  className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-1.5 text-xs text-slate-200 focus:border-sky-500 focus:outline-none"
                />
              </div>
            ))}
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-slate-300">
              Catatan Pribadi (Opsional)
            </label>
            <textarea
              rows={2}
              value={personalNote}
              onChange={(e) => setPersonalNote(e.target.value)}
              placeholder="Mis. Target pull Warfarin, jangan lupa pre-register sebelum 7 Jan..."
              maxLength={1000}
              className="w-full rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-slate-100 focus:border-sky-500 focus:outline-none"
            />
          </div>

          <div className="flex items-center justify-end gap-2 border-t border-slate-800 pt-4">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-slate-700 bg-slate-900 px-4 py-2 text-xs font-semibold text-slate-300 transition hover:bg-slate-800"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-1.5 rounded-xl bg-sky-500 px-4 py-2 text-xs font-bold text-slate-950 transition hover:bg-sky-400 disabled:opacity-50"
            >
              <Save className="h-3.5 w-3.5" />
              {saving ? 'Menyimpan...' : 'Simpan Rangkuman'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
