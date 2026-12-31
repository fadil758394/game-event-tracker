'use client';

import { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  BookOpen,
  Calendar,
  ChevronDown,
  ChevronUp,
  Edit3,
  ExternalLink,
  FileText,
  Globe,
  Plus,
  Save,
  ScrollText,
  Sparkles,
  StickyNote,
  Trash2,
  VolumeX,
} from 'lucide-react';
import { PatchNoteModal } from '@/components/PatchNoteModal';
import { GAMES, GAME_ORDER } from '@/lib/games';
import { formatWibDateTime } from '@/lib/time';
import { GameId, PatchNote, PatchNoteFormValues } from '@/types/event';

interface PatchNotesPanelProps {
  patchNotes: PatchNote[];
  loading: boolean;
  error: string | null;
  selectedGames: GameId[];
  searchQuery: string;
  onAddPatchNote: (values: PatchNoteFormValues) => Promise<void>;
  onUpdatePatchNote: (
    note: PatchNote,
    values: PatchNoteFormValues
  ) => Promise<void>;
  onSavePersonalNote: (noteId: string, personalNote: string) => Promise<void>;
  onDeletePatchNote: (noteId: string) => Promise<void>;
}

type EndfieldViewMode = 'reader' | 'summary' | 'embed';
type ReaderFontSize = 'base' | 'lg' | 'xl';

interface EndfieldArticleCacheEntry {
  status: 'loading' | 'success' | 'error';
  html?: string;
  error?: string;
}

function isEmbeddableEndfieldUrl(note: PatchNote): boolean {
  return (
    note.gameId === 'endfield' &&
    /^https:\/\/endfield\.gryphline\.com\/[a-z]{2}(?:-[a-z]{2})?\/news\/[0-9]{1,12}\/?$/i.test(
      note.sourceUrl
    )
  );
}

const READER_FONT_CLASS: Record<ReaderFontSize, string> = {
  base: 'text-[15px] leading-7',
  lg: 'text-[17px] leading-8',
  xl: 'text-[19px] leading-9',
};

export function PatchNotesPanel({
  patchNotes,
  loading,
  error,
  selectedGames,
  searchQuery,
  onAddPatchNote,
  onUpdatePatchNote,
  onSavePersonalNote,
  onDeletePatchNote,
}: PatchNotesPanelProps) {
  const [activeGameFilter, setActiveGameFilter] = useState<GameId | 'all'>(
    'all'
  );
  const [selectedNoteId, setSelectedNoteId] = useState<string | null>(null);
  const [endfieldViewMode, setEndfieldViewMode] =
    useState<EndfieldViewMode>('reader');
  const [readerFontSize, setReaderFontSize] = useState<ReaderFontSize>('lg');
  const [embedZoom, setEmbedZoom] = useState<number>(125);
  const [articleCache, setArticleCache] = useState<
    Record<string, EndfieldArticleCacheEntry>
  >({});
  const [collapsedSections, setCollapsedSections] = useState<
    Record<string, boolean>
  >({});
  const [modalOpen, setModalOpen] = useState<boolean>(false);
  const [editingNote, setEditingNote] = useState<PatchNote | null>(null);
  const [noteDraftMap, setNoteDraftMap] = useState<Record<string, string>>({});
  const [savingNoteId, setSavingNoteId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const visibleGameIds = useMemo(
    () => GAME_ORDER.filter((id) => selectedGames.includes(id)),
    [selectedGames]
  );

  const effectiveGameFilter: GameId | 'all' =
    activeGameFilter === 'all' || visibleGameIds.includes(activeGameFilter)
      ? activeGameFilter
      : 'all';

  const filteredNotes = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return patchNotes.filter((note) => {
      if (!selectedGames.includes(note.gameId)) return false;
      if (effectiveGameFilter !== 'all' && note.gameId !== effectiveGameFilter) {
        return false;
      }
      if (!q) return true;
      const inTitle = note.title.toLowerCase().includes(q);
      const inVersion = note.versionLabel.toLowerCase().includes(q);
      const inSummary = note.summary.toLowerCase().includes(q);
      const inHighlights = note.highlights.some((h) =>
        h.toLowerCase().includes(q)
      );
      const inSections = note.sections.some(
        (s) =>
          s.heading.toLowerCase().includes(q) ||
          (s.body ?? '').toLowerCase().includes(q) ||
          s.bullets.some((b) => b.toLowerCase().includes(q))
      );
      return inTitle || inVersion || inSummary || inHighlights || inSections;
    });
  }, [patchNotes, selectedGames, effectiveGameFilter, searchQuery]);

  const activeNote = useMemo(() => {
    if (filteredNotes.length === 0) return null;
    if (selectedNoteId) {
      const found = filteredNotes.find((n) => n.id === selectedNoteId);
      if (found) return found;
    }
    return filteredNotes[0];
  }, [filteredNotes, selectedNoteId]);

  const activeEndfieldUrl =
    activeNote && isEmbeddableEndfieldUrl(activeNote)
      ? activeNote.sourceUrl
      : null;

  useEffect(() => {
    if (!activeEndfieldUrl || endfieldViewMode !== 'reader') return;
    if (articleCache[activeEndfieldUrl]) return;

    let cancelled = false;
    fetch(`/api/endfield-article?url=${encodeURIComponent(activeEndfieldUrl)}`)
      .then(async (res) => {
        const json = (await res.json()) as { html?: string; error?: string };
        if (!res.ok || !json.html) {
          throw new Error(json.error || `HTTP ${res.status}`);
        }
        if (cancelled) return;
        setArticleCache((prev) => ({
          ...prev,
          [activeEndfieldUrl]: { status: 'success', html: json.html },
        }));
      })
      .catch((err) => {
        if (cancelled) return;
        setArticleCache((prev) => ({
          ...prev,
          [activeEndfieldUrl]: {
            status: 'error',
            error:
              err instanceof Error
                ? err.message
                : 'Gagal memuat artikel resmi.',
          },
        }));
      });

    return () => {
      cancelled = true;
    };
  }, [activeEndfieldUrl, endfieldViewMode, articleCache]);

  const countByGame = useMemo(() => {
    const counts: Record<GameId, number> = {
      genshin: 0,
      hsr: 0,
      endfield: 0,
      silver_palace: 0,
    };
    for (const note of patchNotes) {
      if (selectedGames.includes(note.gameId)) {
        counts[note.gameId] += 1;
      }
    }
    return counts;
  }, [patchNotes, selectedGames]);

  const toggleSection = (noteId: string, idx: number) => {
    const key = `${noteId}::${idx}`;
    setCollapsedSections((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const setAllSectionsCollapsed = (note: PatchNote, collapsed: boolean) => {
    const next: Record<string, boolean> = { ...collapsedSections };
    note.sections.forEach((_, idx) => {
      next[`${note.id}::${idx}`] = collapsed;
    });
    setCollapsedSections(next);
  };

  const handleOpenCreate = () => {
    setEditingNote(null);
    setModalOpen(true);
  };

  const handleOpenEdit = (note: PatchNote) => {
    setEditingNote(note);
    setModalOpen(true);
  };

  const handleSavePersonal = async (note: PatchNote) => {
    const draft = noteDraftMap[note.id] ?? note.personalNote ?? '';
    setSavingNoteId(note.id);
    try {
      await onSavePersonalNote(note.id, draft);
    } finally {
      setSavingNoteId(null);
    }
  };

  const handleDelete = async (noteId: string) => {
    await onDeletePatchNote(noteId);
    setConfirmDeleteId(null);
    if (selectedNoteId === noteId) {
      setSelectedNoteId(null);
    }
  };

  return (
    <section className="rounded-2xl border border-slate-800/80 bg-[#0d131f]/80 p-4 shadow-xl sm:p-5">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-800/80 pb-4">
        <div className="flex items-start gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-amber-500/30 bg-amber-500/15 text-amber-300">
            <ScrollText className="h-5 w-5" />
          </div>
          <div>
            <h2 className="text-base font-bold text-slate-100 sm:text-lg">
              Rangkuman Update & Patch Notes Resmi
            </h2>
            <p className="text-xs text-slate-400">
              Ringkasan DEV Comm, catatan versi, dan hadiah update terbaru yang
              diambil otomatis dari situs resmi tiap game.
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={handleOpenCreate}
          className="inline-flex items-center gap-1.5 rounded-xl border border-sky-500/40 bg-sky-500/15 px-3 py-2 text-xs font-semibold text-sky-300 transition hover:bg-sky-500/25"
        >
          <Plus className="h-4 w-4" />
          Tambah Manual
        </button>
      </div>

      {/* Filter Game */}
      <div className="mt-3.5 flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => setActiveGameFilter('all')}
          className={`rounded-xl border px-3 py-1.5 text-xs font-semibold transition ${
            effectiveGameFilter === 'all'
              ? 'border-sky-500/50 bg-sky-500/20 text-sky-200'
              : 'border-slate-800 bg-slate-900/70 text-slate-400 hover:border-slate-700 hover:text-slate-200'
          }`}
        >
          Semua ({patchNotes.filter((n) => selectedGames.includes(n.gameId)).length})
        </button>

        {visibleGameIds.map((gid) => {
          const meta = GAMES[gid];
          const active = effectiveGameFilter === gid;
          return (
            <button
              key={gid}
              type="button"
              onClick={() => setActiveGameFilter(gid)}
              className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold transition ${
                active
                  ? meta.pillActiveClass
                  : 'border-slate-800 bg-slate-900/70 text-slate-400 hover:border-slate-700 hover:text-slate-200'
              }`}
            >
              <span className={`h-2 w-2 rounded-full ${meta.dotClass}`} />
              <span>{meta.shortName}</span>
              <span className="opacity-70">({countByGame[gid]})</span>
            </button>
          );
        })}
      </div>

      {error && (
        <div className="mt-3 flex items-center gap-2 rounded-xl border border-amber-500/30 bg-amber-500/10 px-3.5 py-2.5 text-xs text-amber-200">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Body */}
      {loading ? (
        <div className="mt-6 grid gap-4 lg:grid-cols-12">
          <div className="space-y-2.5 lg:col-span-4">
            {[0, 1, 2].map((i) => (
              <div
                key={i}
                className="h-24 animate-pulse rounded-xl border border-slate-800 bg-slate-900/70"
              />
            ))}
          </div>
          <div className="h-96 animate-pulse rounded-2xl border border-slate-800 bg-slate-900/70 lg:col-span-8" />
        </div>
      ) : filteredNotes.length === 0 ? (
        <div className="mt-6 rounded-2xl border border-dashed border-slate-800 bg-slate-900/40 px-6 py-12 text-center">
          <BookOpen className="mx-auto h-8 w-8 text-slate-600" />
          <p className="mt-3 text-sm font-semibold text-slate-300">
            Belum ada rangkuman update untuk filter ini
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Auto-scraper GitHub Actions akan otomatis mendeteksi artikel versi
            baru / DEV Comm, atau kamu bisa klik &ldquo;Tambah Manual&rdquo;.
          </p>
        </div>
      ) : (
        <div className="mt-5 grid gap-5 lg:grid-cols-12">
          {/* Daftar Patch Notes */}
          <div
            className={
              activeEndfieldUrl && endfieldViewMode === 'embed'
                ? 'flex gap-2.5 overflow-x-auto pb-1 lg:col-span-12'
                : 'space-y-2.5 lg:col-span-4'
            }
          >
            {filteredNotes.map((note) => {
              const game = GAMES[note.gameId];
              const isSelected = activeNote?.id === note.id;
              return (
                <button
                  key={note.id}
                  type="button"
                  onClick={() => setSelectedNoteId(note.id)}
                  className={`${
                    activeEndfieldUrl && endfieldViewMode === 'embed'
                      ? 'min-w-[260px] shrink-0'
                      : 'w-full'
                  } rounded-xl border p-3.5 text-left transition ${
                    isSelected
                      ? 'border-sky-500/50 bg-sky-500/10 shadow-md shadow-sky-950/30'
                      : 'border-slate-800/90 bg-slate-900/60 hover:border-slate-700 hover:bg-slate-900'
                  }`}
                >
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span
                      className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[10px] font-bold ${game.badgeClass}`}
                    >
                      <span className={`h-1.5 w-1.5 rounded-full ${game.dotClass}`} />
                      {game.shortName}
                    </span>
                    <span className="rounded-md border border-amber-500/35 bg-amber-500/15 px-2 py-0.5 text-[10px] font-bold text-amber-200">
                      {note.versionLabel}
                    </span>
                    {note.releaseDateText && (
                      <span className="ml-auto text-[10px] font-medium text-emerald-300">
                        Rilis {note.releaseDateText}
                      </span>
                    )}
                  </div>

                  <h3 className="mt-2 line-clamp-2 text-sm font-bold text-slate-100">
                    {note.title}
                  </h3>

                  {note.summary && (
                    <p className="mt-1 line-clamp-2 text-xs text-slate-400">
                      {note.summary}
                    </p>
                  )}

                  <div className="mt-2.5 flex items-center justify-between text-[11px] text-slate-500">
                    <span>{formatWibDateTime(note.publishedAt)} WIB</span>
                    <span>{note.sections.length} bagian</span>
                  </div>
                </button>
              );
            })}
          </div>

          {/* Reader View */}
          {activeNote && (
            <article
              className={`rounded-2xl border border-slate-800/90 bg-slate-950/70 p-4 sm:p-6 ${
                activeEndfieldUrl && endfieldViewMode === 'embed'
                  ? 'lg:col-span-12'
                  : 'lg:col-span-8'
              }`}
            >
              {/* Top Meta */}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <span
                    className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-bold ${GAMES[activeNote.gameId].badgeClass}`}
                  >
                    <span
                      className={`h-2 w-2 rounded-full ${GAMES[activeNote.gameId].dotClass}`}
                    />
                    {GAMES[activeNote.gameId].name}
                  </span>
                  <span className="rounded-lg border border-amber-500/35 bg-amber-500/15 px-2.5 py-1 text-xs font-bold text-amber-200">
                    {activeNote.versionLabel}
                  </span>
                  {activeNote.releaseDateText && (
                    <span className="inline-flex items-center gap-1 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-1 text-xs font-semibold text-emerald-300">
                      <Calendar className="h-3.5 w-3.5" />
                      Rilis: {activeNote.releaseDateText}
                    </span>
                  )}
                  <span className="rounded-lg border border-slate-800 bg-slate-900 px-2 py-1 text-[11px] text-slate-400">
                    {activeNote.source === 'manual'
                      ? 'Manual'
                      : activeNote.userEdited
                        ? 'Scraper · Diedit Owner'
                        : 'Auto-Scraper'}
                  </span>
                </div>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => handleOpenEdit(activeNote)}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs font-medium text-slate-300 transition hover:border-sky-500/50 hover:text-sky-200"
                  >
                    <Edit3 className="h-3.5 w-3.5" />
                    Edit
                  </button>

                  {confirmDeleteId === activeNote.id ? (
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => handleDelete(activeNote.id)}
                        className="rounded-lg bg-rose-500 px-2.5 py-1.5 text-xs font-bold text-white hover:bg-rose-400"
                      >
                        Konfirmasi
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(null)}
                        className="rounded-lg border border-slate-700 px-2 py-1.5 text-xs text-slate-400 hover:text-slate-200"
                      >
                        Batal
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteId(activeNote.id)}
                      className="rounded-lg border border-slate-800 bg-slate-900 p-1.5 text-slate-400 transition hover:border-rose-500/40 hover:text-rose-300"
                      aria-label="Hapus rangkuman update"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              </div>

              <h3 className="mt-3 text-lg font-extrabold leading-snug text-slate-50 sm:text-xl">
                {activeNote.title}
              </h3>

              <div className="mt-1.5 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-400">
                <div className="flex flex-wrap items-center gap-3">
                  <span>Dipublikasikan: {formatWibDateTime(activeNote.publishedAt)} WIB</span>
                  {activeNote.sourceUrl && (
                    <a
                      href={activeNote.sourceUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 font-semibold text-sky-400 hover:text-sky-300 hover:underline"
                    >
                      Buka di Tab Baru
                      <ExternalLink className="h-3.5 w-3.5" />
                    </a>
                  )}
                </div>

                {isEmbeddableEndfieldUrl(activeNote) && (
                  <div className="inline-flex flex-wrap rounded-lg border border-slate-800 bg-slate-900 p-0.5 text-[11px] font-semibold">
                    <button
                      type="button"
                      onClick={() => setEndfieldViewMode('reader')}
                      className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 transition ${
                        endfieldViewMode === 'reader'
                          ? 'bg-amber-500/20 text-amber-200'
                          : 'text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      <FileText className="h-3.5 w-3.5" />
                      Baca Rapi
                    </button>
                    <button
                      type="button"
                      onClick={() => setEndfieldViewMode('summary')}
                      className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 transition ${
                        endfieldViewMode === 'summary'
                          ? 'bg-sky-500/20 text-sky-200'
                          : 'text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      <BookOpen className="h-3.5 w-3.5" />
                      Ringkas
                    </button>
                    <button
                      type="button"
                      onClick={() => setEndfieldViewMode('embed')}
                      className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 transition ${
                        endfieldViewMode === 'embed'
                          ? 'bg-emerald-500/20 text-emerald-200'
                          : 'text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      <Globe className="h-3.5 w-3.5" />
                      Web Asli
                    </button>
                  </div>
                )}
              </div>

              {isEmbeddableEndfieldUrl(activeNote) &&
              endfieldViewMode === 'reader' ? (
                <div className="mt-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-800/80 bg-slate-900/70 px-3.5 py-2 text-[11px]">
                    <span className="inline-flex items-center gap-1.5 font-medium text-emerald-300">
                      <VolumeX className="h-3.5 w-3.5" />
                      Mode baca resmi · tanpa musik · lengkap dengan gambar/GIF
                    </span>
                    <div className="flex items-center gap-1">
                      <span className="mr-1 text-slate-400">Ukuran teks:</span>
                      {(
                        [
                          { id: 'base', label: 'A' },
                          { id: 'lg', label: 'A+' },
                          { id: 'xl', label: 'A++' },
                        ] as const
                      ).map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => setReaderFontSize(opt.id)}
                          className={`rounded-md px-2 py-0.5 font-bold transition ${
                            readerFontSize === opt.id
                              ? 'bg-sky-500/25 text-sky-200'
                              : 'text-slate-400 hover:bg-slate-800 hover:text-slate-200'
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  {(() => {
                    const entry = articleCache[activeNote.sourceUrl];
                    if (!entry) {
                      return (
                        <div className="space-y-3 rounded-xl border border-slate-800 bg-slate-900/40 p-5">
                          <div className="h-4 w-2/3 animate-pulse rounded bg-slate-800" />
                          <div className="h-4 w-full animate-pulse rounded bg-slate-800" />
                          <div className="h-4 w-5/6 animate-pulse rounded bg-slate-800" />
                          <div className="h-48 w-full animate-pulse rounded-xl bg-slate-800" />
                        </div>
                      );
                    }
                    if (entry.status === 'error') {
                      return (
                        <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-4 text-xs text-amber-200">
                          <p className="font-semibold">
                            Gagal memuat artikel lengkap otomatis ({entry.error}).
                          </p>
                          <p className="mt-1 text-amber-200/80">
                            Coba beralih ke tab &ldquo;Ringkas&rdquo; atau &ldquo;Web Asli&rdquo;.
                          </p>
                        </div>
                      );
                    }
                    return (
                      <div
                        className={`rounded-2xl border border-slate-800/80 bg-slate-900/40 p-5 text-slate-200 sm:p-7 ${READER_FONT_CLASS[readerFontSize]} [&_a]:font-semibold [&_a]:text-sky-400 [&_a]:underline [&_h1]:mb-3 [&_h1]:mt-7 [&_h1]:border-l-4 [&_h1]:border-amber-400 [&_h1]:pl-3 [&_h1]:text-xl [&_h1]:font-extrabold [&_h1]:text-amber-200 [&_h2]:mb-2 [&_h2]:mt-6 [&_h2]:text-lg [&_h2]:font-bold [&_h2]:text-slate-100 [&_h3]:mb-2 [&_h3]:mt-5 [&_h3]:text-base [&_h3]:font-bold [&_h3]:text-slate-100 [&_img]:my-4 [&_img]:w-full [&_img]:rounded-xl [&_img]:border [&_img]:border-slate-800 [&_p]:mb-3.5 [&_strong]:font-bold [&_strong]:text-slate-50`}
                        dangerouslySetInnerHTML={{ __html: entry.html ?? '' }}
                      />
                    );
                  })()}
                </div>
              ) : isEmbeddableEndfieldUrl(activeNote) &&
                endfieldViewMode === 'embed' ? (
                <div className="mt-4 space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-800/80 bg-slate-900/70 px-3.5 py-2 text-[11px]">
                    <span className="text-slate-400">
                      Catatan: tombol suara di halaman asli tidak bisa dikontrol
                      otomatis karena batas keamanan browser. Untuk baca tanpa
                      musik & teks lebih besar, gunakan mode{' '}
                      <button
                        type="button"
                        onClick={() => setEndfieldViewMode('reader')}
                        className="font-semibold text-amber-300 underline hover:text-amber-200"
                      >
                        Baca Rapi
                      </button>
                      .
                    </span>
                    <div className="flex items-center gap-1">
                      <span className="mr-1 text-slate-400">Zoom:</span>
                      {[100, 125, 150].map((pct) => (
                        <button
                          key={pct}
                          type="button"
                          onClick={() => setEmbedZoom(pct)}
                          className={`rounded-md px-2 py-0.5 font-semibold transition ${
                            embedZoom === pct
                              ? 'bg-emerald-500/20 text-emerald-200'
                              : 'text-slate-400 hover:bg-slate-800 hover:text-slate-200'
                          }`}
                        >
                          {pct}%
                        </button>
                      ))}
                    </div>
                  </div>
                  <div className="overflow-auto rounded-xl border border-slate-800 bg-slate-950">
                    <div
                      style={{
                        width: `${embedZoom}%`,
                        height: `${Math.round(78 * (100 / embedZoom))}vh`,
                        minHeight: '600px',
                        transformOrigin: 'top left',
                      }}
                    >
                      <iframe
                        key={activeNote.sourceUrl}
                        src={activeNote.sourceUrl}
                        title={activeNote.title}
                        allow="autoplay 'none'"
                        className="h-full w-full bg-white"
                        style={{
                          transform: `scale(${embedZoom / 100})`,
                          transformOrigin: 'top left',
                          width: `${(100 / embedZoom) * 100}%`,
                          height: `${(100 / embedZoom) * 100}%`,
                        }}
                        loading="lazy"
                        referrerPolicy="no-referrer-when-downgrade"
                      />
                    </div>
                  </div>
                </div>
              ) : (
                <>
              {/* Cover Image */}
              {activeNote.imageUrl && (
                <div className="mt-4 overflow-hidden rounded-xl border border-slate-800 bg-slate-900">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={activeNote.imageUrl}
                    alt={activeNote.title}
                    className="max-h-60 w-full object-cover"
                    loading="lazy"
                  />
                </div>
              )}

              {/* Summary */}
              {activeNote.summary && (
                <p className="mt-4 text-sm leading-relaxed text-slate-300">
                  {activeNote.summary}
                </p>
              )}

              {/* Highlights */}
              {activeNote.highlights.length > 0 && (
                <div className="mt-5 rounded-xl border border-amber-500/25 bg-amber-500/5 p-4">
                  <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-amber-300">
                    <Sparkles className="h-4 w-4" />
                    Sorotan & Hadiah Utama
                  </div>
                  <ul className="mt-2.5 space-y-2">
                    {activeNote.highlights.map((item, idx) => (
                      <li
                        key={idx}
                        className="flex items-start gap-2 text-xs leading-relaxed text-slate-200 sm:text-sm"
                      >
                        <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-amber-400" />
                        <span>{item}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {/* Structured Sections */}
              {activeNote.sections.length > 0 && (
                <div className="mt-6 space-y-3">
                  <div className="flex items-center justify-between">
                    <h4 className="text-xs font-bold uppercase tracking-wider text-slate-400">
                      Rincian Pembaruan ({activeNote.sections.length} Bagian)
                    </h4>
                    <div className="flex items-center gap-2 text-[11px]">
                      <button
                        type="button"
                        onClick={() => setAllSectionsCollapsed(activeNote, false)}
                        className="text-sky-400 hover:text-sky-300"
                      >
                        Buka Semua
                      </button>
                      <span className="text-slate-700">|</span>
                      <button
                        type="button"
                        onClick={() => setAllSectionsCollapsed(activeNote, true)}
                        className="text-slate-400 hover:text-slate-200"
                      >
                        Tutup Semua
                      </button>
                    </div>
                  </div>

                  {activeNote.sections.map((section, idx) => {
                    const isCollapsed = Boolean(
                      collapsedSections[`${activeNote.id}::${idx}`]
                    );
                    return (
                      <div
                        key={idx}
                        className="overflow-hidden rounded-xl border border-slate-800/90 bg-slate-900/50"
                      >
                        <button
                          type="button"
                          onClick={() => toggleSection(activeNote.id, idx)}
                          className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left transition hover:bg-slate-800/50"
                        >
                          <span className="text-sm font-bold text-slate-100">
                            {section.heading}
                          </span>
                          {isCollapsed ? (
                            <ChevronDown className="h-4 w-4 shrink-0 text-slate-400" />
                          ) : (
                            <ChevronUp className="h-4 w-4 shrink-0 text-slate-400" />
                          )}
                        </button>

                        {!isCollapsed && (
                          <div className="border-t border-slate-800/70 px-4 py-3.5 text-xs leading-relaxed text-slate-300 sm:text-sm">
                            {section.body && (
                              <p className="mb-2.5 text-slate-300">
                                {section.body}
                              </p>
                            )}
                            {section.bullets.length > 0 && (
                              <ul className="space-y-2">
                                {section.bullets.map((bullet, bIdx) => (
                                  <li
                                    key={bIdx}
                                    className="flex items-start gap-2.5"
                                  >
                                    <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-sky-400/80" />
                                    <span>{bullet}</span>
                                  </li>
                                ))}
                              </ul>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
                </>
              )}

              {/* Personal Note */}
              <div className="mt-6 rounded-xl border border-slate-800 bg-slate-900/50 p-4">
                <div className="flex items-center justify-between gap-2">
                  <label
                    htmlFor={`patch-note-personal-${activeNote.id}`}
                    className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-300"
                  >
                    <StickyNote className="h-3.5 w-3.5 text-sky-400" />
                    Catatan Pribadi
                  </label>
                  <button
                    type="button"
                    disabled={savingNoteId === activeNote.id}
                    onClick={() => handleSavePersonal(activeNote)}
                    className="inline-flex items-center gap-1 rounded-lg border border-sky-500/40 bg-sky-500/15 px-2.5 py-1 text-[11px] font-semibold text-sky-300 transition hover:bg-sky-500/25 disabled:opacity-50"
                  >
                    <Save className="h-3 w-3" />
                    {savingNoteId === activeNote.id ? 'Menyimpan...' : 'Simpan'}
                  </button>
                </div>
                <textarea
                  id={`patch-note-personal-${activeNote.id}`}
                  rows={2}
                  value={
                    noteDraftMap[activeNote.id] ?? activeNote.personalNote ?? ''
                  }
                  onChange={(e) =>
                    setNoteDraftMap((prev) => ({
                      ...prev,
                      [activeNote.id]: e.target.value,
                    }))
                  }
                  placeholder="Tulis pengingat pribadi untuk patch ini (mis. target gacha, jadwal pre-register, material yang perlu disiapkan)..."
                  maxLength={1000}
                  className="mt-2 w-full rounded-lg border border-slate-800 bg-slate-950/90 px-3 py-2 text-xs text-slate-200 placeholder:text-slate-600 focus:border-sky-500 focus:outline-none"
                />
              </div>
            </article>
          )}
        </div>
      )}

      {/* Modal Add / Edit */}
      {modalOpen && (
        <PatchNoteModal
          key={editingNote?.id ?? 'new'}
          open={modalOpen}
          editingNote={editingNote}
          defaultGameId={
            effectiveGameFilter === 'all' ? 'endfield' : effectiveGameFilter
          }
          onClose={() => {
            setModalOpen(false);
            setEditingNote(null);
          }}
          onSubmit={async (values) => {
            if (editingNote) {
              await onUpdatePatchNote(editingNote, values);
            } else {
              await onAddPatchNote(values);
            }
          }}
        />
      )}
    </section>
  );
}
