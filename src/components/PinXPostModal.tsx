'use client';

import { useMemo, useState } from 'react';
import { CheckCircle2, Pin, X } from 'lucide-react';
import { GAMES, GAME_ORDER, X_POST_TAG_LABELS } from '@/lib/games';
import { parseXPostUrl } from '@/lib/xWidgets';
import { GameId, PinnedXPostFormValues, XPostTag } from '@/types/event';

interface PinXPostModalProps {
  defaultGameId?: GameId;
  onClose: () => void;
  onSubmit: (values: PinnedXPostFormValues) => Promise<void>;
}

const ALL_TAGS: XPostTag[] = [
  'redeem_code',
  'livestream',
  'announcement',
  'guide',
  'other',
];

export function PinXPostModal({
  defaultGameId = 'genshin',
  onClose,
  onSubmit,
}: PinXPostModalProps) {
  const [rawUrl, setRawUrl] = useState('');
  const [gameId, setGameId] = useState<GameId>(defaultGameId);
  const [userPickedGame, setUserPickedGame] = useState(false);
  const [tag, setTag] = useState<XPostTag>('redeem_code');
  const [note, setNote] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const parsed = useMemo(() => parseXPostUrl(rawUrl), [rawUrl]);

  const effectiveGameId: GameId =
    !userPickedGame && parsed?.detectedGameId ? parsed.detectedGameId : gameId;

  const handleGameSelect = (nextGame: GameId) => {
    setGameId(nextGame);
    setUserPickedGame(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (!parsed) {
      setErrorMsg(
        'Masukkan link postingan X yang valid (contoh: https://x.com/Genshin_7/status/1234567890).'
      );
      return;
    }

    setSubmitting(true);
    try {
      await onSubmit({
        gameId: effectiveGameId,
        tweetId: parsed.tweetId,
        url: parsed.canonicalUrl,
        authorHandle: parsed.authorHandle,
        tag,
        note: note.trim(),
      });
      onClose();
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Gagal menyematkan postingan X.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="pin-x-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
    >
      <div className="w-full max-w-lg rounded-2xl border border-slate-800 bg-[#11151f] shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-800 px-5 py-4">
          <div className="flex items-center gap-2">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-sky-500/15 text-sky-400">
              <Pin className="h-4 w-4" />
            </div>
            <div>
              <h2
                id="pin-x-modal-title"
                className="text-sm font-bold text-slate-100"
              >
                Pin Postingan X Penting
              </h2>
              <p className="text-[11px] text-slate-400">
                Simpan post redeem code, livestream, atau pengumuman resmi
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup modal"
            className="rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-800 hover:text-slate-100"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 p-5">
          {errorMsg && (
            <div
              role="alert"
              className="rounded-xl border border-rose-500/35 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-200"
            >
              {errorMsg}
            </div>
          )}

          <div>
            <label
              htmlFor="input-x-post-url"
              className="mb-1.5 block text-xs font-semibold text-slate-200"
            >
              Link Postingan X <span className="text-rose-400">*</span>
            </label>
            <input
              id="input-x-post-url"
              type="url"
              required
              autoFocus
              value={rawUrl}
              onChange={(e) => setRawUrl(e.target.value)}
              placeholder="https://x.com/houkaistarrail/status/1234567890..."
              className="w-full rounded-xl border border-slate-700/80 bg-slate-950/80 px-3.5 py-2.5 text-xs text-slate-100 placeholder:text-slate-500 focus:border-sky-500 focus:outline-none focus:ring-2 focus:ring-sky-500/30"
            />
            {parsed && (
              <p className="mt-1.5 flex items-center gap-1.5 text-[11px] text-emerald-300">
                <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                <span>
                  Post ID <code className="font-mono">{parsed.tweetId}</code>
                  {parsed.authorHandle ? ` (@${parsed.authorHandle})` : ''}
                  {parsed.detectedGameId
                    ? ` — terdeteksi ${GAMES[parsed.detectedGameId].shortName}`
                    : ''}
                </span>
              </p>
            )}
          </div>

          <div>
            <span className="mb-1.5 block text-xs font-semibold text-slate-200">
              Game
            </span>
            <div className="grid grid-cols-2 gap-2">
              {GAME_ORDER.map((id) => {
                const cfg = GAMES[id];
                const active = effectiveGameId === id;
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => handleGameSelect(id)}
                    className={`flex items-center gap-2 rounded-xl border px-3 py-2 text-left text-xs font-medium transition ${
                      active
                        ? cfg.pillActiveClass
                        : 'border-slate-800 bg-slate-950/60 text-slate-400 hover:border-slate-700 hover:text-slate-200'
                    }`}
                  >
                    <span className={`h-2 w-2 rounded-full ${cfg.dotClass}`} />
                    <span className="truncate">{cfg.name}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <span className="mb-1.5 block text-xs font-semibold text-slate-200">
              Kategori Tag
            </span>
            <div className="flex flex-wrap gap-1.5">
              {ALL_TAGS.map((t) => {
                const active = tag === t;
                return (
                  <button
                    key={t}
                    type="button"
                    onClick={() => setTag(t)}
                    className={`rounded-lg border px-2.5 py-1.5 text-xs font-medium transition ${
                      active
                        ? 'border-sky-400/50 bg-sky-500/20 text-sky-200'
                        : 'border-slate-800 bg-slate-950/60 text-slate-400 hover:border-slate-700 hover:text-slate-200'
                    }`}
                  >
                    {X_POST_TAG_LABELS[t]}
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <label
              htmlFor="input-x-post-note"
              className="mb-1.5 block text-xs font-semibold text-slate-200"
            >
              Catatan Singkat{' '}
              <span className="font-normal text-slate-500">(opsional)</span>
            </label>
            <textarea
              id="input-x-post-note"
              rows={3}
              maxLength={500}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Contoh: Kode redeem ABC123XYZ (berlaku s.d. besok 11:00 WIB)"
              className="w-full resize-none rounded-xl border border-slate-700/80 bg-slate-950/80 px-3.5 py-2.5 text-xs text-slate-100 placeholder:text-slate-500 focus:border-sky-500 focus:outline-none focus:ring-2 focus:ring-sky-500/30"
            />
            <div className="mt-1 text-right text-[10px] text-slate-500">
              {note.length}/500
            </div>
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
              disabled={submitting || !parsed}
              className="inline-flex items-center gap-1.5 rounded-xl bg-sky-500 px-4 py-2 text-xs font-semibold text-slate-950 transition hover:bg-sky-400 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <Pin className="h-3.5 w-3.5" />
              {submitting ? 'Menyimpan...' : 'Simpan Pin'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
