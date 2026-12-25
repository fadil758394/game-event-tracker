'use client';

import { FormEvent, useState } from 'react';
import {
  BookOpen,
  Compass,
  ExternalLink,
  Gift,
  Link2,
  MapPin,
  Pencil,
  Plus,
  RotateCcw,
  Sparkles,
  X,
} from 'lucide-react';
import { GAME_ORDER, GAMES } from '@/lib/games';
import {
  QuickLinkBuiltinOverrides,
  QuickLinkItem,
  resolveQuickLinks,
} from '@/lib/quickLinks';
import { GameId } from '@/types/event';

interface QuickLinksBarProps {
  selectedGames: GameId[];
  customLinks: QuickLinkItem[];
  builtinOverrides: QuickLinkBuiltinOverrides;
  onAddCustomLink: (link: Omit<QuickLinkItem, 'id' | 'category' | 'isCustom'>) => void;
  onEditLink: (
    item: QuickLinkItem,
    updated: Omit<QuickLinkItem, 'id' | 'category' | 'isCustom'>
  ) => void;
  onDeleteLink: (item: QuickLinkItem) => void;
  onResetBuiltinLinks: () => void;
}

function getCategoryIcon(category: QuickLinkItem['category']) {
  switch (category) {
    case 'checkin':
      return Sparkles;
    case 'map':
      return MapPin;
    case 'redeem':
      return Gift;
    case 'wiki':
      return BookOpen;
    case 'guide':
      return Compass;
    default:
      return Link2;
  }
}

export function QuickLinksBar({
  selectedGames,
  customLinks,
  builtinOverrides,
  onAddCustomLink,
  onEditLink,
  onDeleteLink,
  onResetBuiltinLinks,
}: QuickLinksBarProps) {
  const [formOpen, setFormOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<QuickLinkItem | null>(null);
  const [gameId, setGameId] = useState<GameId | 'all'>(selectedGames[0] ?? 'all');
  const [label, setLabel] = useState('');
  const [url, setUrl] = useState('');
  const [error, setError] = useState<string | null>(null);

  const allResolvedLinks = resolveQuickLinks(customLinks, builtinOverrides);
  const visibleLinks = allResolvedLinks.filter(
    (item) => item.gameId === 'all' || selectedGames.includes(item.gameId)
  );

  const hasBuiltinChanges =
    Object.keys(builtinOverrides.edited).length > 0 ||
    builtinOverrides.hiddenIds.length > 0;

  const openAddForm = () => {
    setEditingItem(null);
    setGameId(selectedGames[0] ?? 'all');
    setLabel('');
    setUrl('');
    setError(null);
    setFormOpen(true);
  };

  const openEditForm = (item: QuickLinkItem) => {
    setEditingItem(item);
    setGameId(item.gameId);
    setLabel(item.label);
    setUrl(item.url);
    setError(null);
    setFormOpen(true);
  };

  const closeForm = () => {
    setFormOpen(false);
    setEditingItem(null);
    setError(null);
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    const trimmedLabel = label.trim();
    const trimmedUrl = url.trim();
    if (!trimmedLabel) {
      setError('Nama shortcut wajib diisi.');
      return;
    }
    if (!/^https?:\/\//i.test(trimmedUrl)) {
      setError('URL harus diawali https:// atau http://');
      return;
    }
    const payload = {
      gameId,
      label: trimmedLabel.slice(0, 60),
      url: trimmedUrl.slice(0, 500),
    };

    if (editingItem) {
      onEditLink(editingItem, payload);
    } else {
      onAddCustomLink(payload);
    }

    setLabel('');
    setUrl('');
    setEditingItem(null);
    setFormOpen(false);
  };

  return (
    <section
      aria-label="Quick Links Hub"
      className="rounded-2xl border border-slate-800/80 bg-[#11151f] p-3.5 sm:p-4"
    >
      <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Link2 className="h-3.5 w-3.5 text-sky-400" />
          <h2 className="text-xs font-bold uppercase tracking-wider text-slate-300">
            Quick Links Hub
          </h2>
          <span className="rounded-full bg-slate-800 px-1.5 py-0.5 text-[10px] font-medium text-slate-400">
            {visibleLinks.length}
          </span>
        </div>

        <div className="flex items-center gap-1.5">
          {hasBuiltinChanges && (
            <button
              type="button"
              onClick={onResetBuiltinLinks}
              title="Kembalikan semua link bawaan yang diubah atau dihapus"
              className="inline-flex items-center gap-1 rounded-lg border border-slate-800 bg-slate-900/90 px-2 py-1 text-[11px] font-medium text-slate-400 transition hover:border-slate-700 hover:text-slate-200"
            >
              <RotateCcw className="h-3 w-3" />
              <span>Reset Default</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => (formOpen ? closeForm() : openAddForm())}
            className="inline-flex items-center gap-1 rounded-lg border border-slate-700/80 bg-slate-900 px-2.5 py-1 text-[11px] font-semibold text-slate-200 transition hover:border-sky-500/40 hover:text-sky-200"
          >
            {formOpen ? <X className="h-3 w-3" /> : <Plus className="h-3 w-3" />}
            <span>{formOpen ? 'Tutup' : 'Tambah Link'}</span>
          </button>
        </div>
      </div>

      {formOpen && (
        <form
          onSubmit={handleSubmit}
          className="mb-3 space-y-2.5 rounded-xl border border-slate-800 bg-[#0c1018] p-3"
        >
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold text-sky-300">
              {editingItem ? `Edit Shortcut: ${editingItem.label}` : 'Tambah Shortcut Baru'}
            </span>
          </div>
          {error && (
            <p className="text-[11px] font-medium text-rose-300">{error}</p>
          )}
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-12">
            <select
              value={gameId}
              onChange={(e) => setGameId(e.target.value as GameId | 'all')}
              className="rounded-lg border border-slate-800 bg-slate-950 px-2.5 py-1.5 text-xs text-slate-200 outline-none focus:border-sky-500/60 sm:col-span-3"
            >
              <option value="all">Semua Game</option>
              {GAME_ORDER.map((id) => (
                <option key={id} value={id}>
                  {GAMES[id].shortName}
                </option>
              ))}
            </select>
            <input
              type="text"
              value={label}
              onChange={(e) => setLabel(e.target.value)}
              placeholder="Label (mis. Paimon.moe / Build)"
              maxLength={60}
              className="rounded-lg border border-slate-800 bg-slate-950 px-2.5 py-1.5 text-xs text-slate-100 outline-none focus:border-sky-500/60 sm:col-span-4"
            />
            <input
              type="url"
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              placeholder="https://..."
              maxLength={500}
              className="rounded-lg border border-slate-800 bg-slate-950 px-2.5 py-1.5 text-xs text-slate-100 outline-none focus:border-sky-500/60 sm:col-span-5"
            />
          </div>
          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={closeForm}
              className="rounded-lg px-2.5 py-1.5 text-[11px] font-medium text-slate-400 hover:text-slate-200"
            >
              Batal
            </button>
            <button
              type="submit"
              className="rounded-lg bg-sky-500 px-3 py-1.5 text-[11px] font-semibold text-slate-950 transition hover:bg-sky-400"
            >
              {editingItem ? 'Simpan Perubahan' : 'Simpan Shortcut'}
            </button>
          </div>
        </form>
      )}

      {visibleLinks.length === 0 ? (
        <p className="text-xs text-slate-500">
          Belum ada shortcut untuk game yang dipilih. Klik &quot;Tambah Link&quot; atau &quot;Reset Default&quot;.
        </p>
      ) : (
        <div className="flex flex-wrap items-center gap-2">
          {visibleLinks.map((item) => {
            const Icon = getCategoryIcon(item.category);
            const game = item.gameId !== 'all' ? GAMES[item.gameId] : null;
            return (
              <div
                key={item.id}
                className="group inline-flex items-center rounded-xl border border-slate-800 bg-[#151a26] transition hover:border-slate-700"
              >
                <a
                  href={item.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 py-1.5 pl-2.5 pr-1.5 text-[11px] font-medium text-slate-200 hover:text-white"
                >
                  {game ? (
                    <span
                      className={`h-1.5 w-1.5 shrink-0 rounded-full ${game.dotClass}`}
                      title={game.name}
                    />
                  ) : (
                    <Icon className="h-3 w-3 shrink-0 text-sky-400" />
                  )}
                  <span>{item.label}</span>
                  <ExternalLink className="h-2.5 w-2.5 text-slate-500 transition group-hover:text-slate-300" />
                </a>

                <div className="flex items-center pr-1">
                  <button
                    type="button"
                    onClick={() => openEditForm(item)}
                    aria-label={`Edit shortcut ${item.label}`}
                    title="Edit link"
                    className="rounded-md p-1 text-slate-500 transition hover:bg-sky-500/15 hover:text-sky-300"
                  >
                    <Pencil className="h-2.5 w-2.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onDeleteLink(item)}
                    aria-label={`Hapus shortcut ${item.label}`}
                    title="Hapus link"
                    className="rounded-md p-1 text-slate-500 transition hover:bg-rose-500/15 hover:text-rose-300"
                  >
                    <X className="h-3 w-3" />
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
