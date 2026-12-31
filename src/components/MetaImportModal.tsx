'use client';

import { useEffect, useId, useMemo, useState } from 'react';
import {
  Check,
  Code2,
  Copy,
  Download,
  ExternalLink,
  Upload,
  X,
} from 'lucide-react';
import { GAMES } from '@/lib/games';
import {
  ParsedMetaImport,
  PrydwenExtractorMode,
  buildPrydwenExtractorSnippet,
  getPrydwenCharactersUrl,
  getPrydwenTeamUrl,
  getPrydwenTierListUrl,
  parseMetaImportPayload,
} from '@/lib/metaGuides';
import { GameId, GameMetaGuide } from '@/types/event';

interface MetaImportModalProps {
  gameId: GameId;
  currentGuide: GameMetaGuide;
  onImport: (
    incoming: ParsedMetaImport,
    mode: 'merge' | 'replace'
  ) => Promise<void>;
  onClose: () => void;
}

export function MetaImportModal({
  gameId,
  currentGuide,
  onImport,
  onClose,
}: MetaImportModalProps) {
  const game = GAMES[gameId];
  const [jsonInput, setJsonInput] = useState('');
  const [importMode, setImportMode] = useState<'merge' | 'replace'>('merge');
  const [extractorMode, setExtractorMode] =
    useState<PrydwenExtractorMode>('tier_and_builds');
  const [copiedSnippet, setCopiedSnippet] = useState(false);
  const [copiedExport, setCopiedExport] = useState(false);
  const [importing, setImporting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  const snippet = useMemo(
    () => buildPrydwenExtractorSnippet(gameId, extractorMode),
    [gameId, extractorMode]
  );

  const parsedPreview = useMemo(() => {
    if (!jsonInput.trim()) return null;
    return parseMetaImportPayload(jsonInput);
  }, [jsonInput]);

  const handleCopySnippet = async () => {
    try {
      await navigator.clipboard.writeText(snippet);
      setCopiedSnippet(true);
      window.setTimeout(() => setCopiedSnippet(false), 2000);
    } catch {
      // Abaikan jika clipboard ditolak
    }
  };

  const handleExportJson = async () => {
    const payload = JSON.stringify(currentGuide, null, 2);
    try {
      await navigator.clipboard.writeText(payload);
      setCopiedExport(true);
      window.setTimeout(() => setCopiedExport(false), 2000);
    } catch {
      const blob = new Blob([payload], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `meta-guide-${gameId}.json`;
      a.click();
      URL.revokeObjectURL(url);
    }
  };

  const handleApplyImport = async () => {
    if (!parsedPreview || !parsedPreview.ok) return;
    setImporting(true);
    setSubmitError(null);
    try {
      await onImport(parsedPreview.data, importMode);
      onClose();
    } catch {
      setSubmitError('Gagal menyimpan hasil import. Coba lagi.');
    } finally {
      setImporting(false);
    }
  };

  const titleId = useId();

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-3 backdrop-blur-sm sm:p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-slate-800 bg-[#0f141e] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-800/90 px-5 py-4">
          <div>
            <h3 id={titleId} className="text-base font-bold text-slate-100">
              Import dari Prydwen.gg / JSON ({game.name})
            </h3>
            <p className="mt-0.5 text-xs text-slate-400">
              Ambil daftar karakter, tier, tim, &amp; build langsung dari browser
              pribadi Anda, atau unggah file backup JSON.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup modal import"
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-slate-100"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-4 p-5 text-xs">
          {/* Panduan 3 langkah browser pribadi */}
          <div className="rounded-xl border border-sky-500/30 bg-sky-500/10 p-3.5 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="flex items-center gap-1.5 font-semibold text-sky-200">
                <Code2 className="h-4 w-4" />
                Cara Cepat Ambil Data dari Prydwen.gg (Browser Pribadi)
              </p>
              <button
                type="button"
                onClick={handleCopySnippet}
                className="inline-flex items-center gap-1.5 rounded-lg bg-sky-500 px-3 py-1.5 font-semibold text-slate-950 transition hover:bg-sky-400"
              >
                {copiedSnippet ? (
                  <>
                    <Check className="h-3.5 w-3.5" />
                    Snippet Tersalin!
                  </>
                ) : (
                  <>
                    <Copy className="h-3.5 w-3.5" />
                    Salin Browser Snippet
                  </>
                )}
              </button>
            </div>

            {/* Mode Snippet */}
            <div className="flex flex-wrap items-center gap-1.5">
              {(
                [
                  {
                    id: 'tier_and_builds',
                    label: 'Tier List + Top 25 Build & Tim (Disarankan)',
                  },
                  {
                    id: 'single_character',
                    label: '1 Halaman Karakter (Build Lengkap)',
                  },
                  {
                    id: 'tier_only',
                    label: 'Tier List Saja (Instan)',
                  },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setExtractorMode(opt.id)}
                  className={`rounded-lg border px-2.5 py-1 text-[11px] font-semibold transition ${
                    extractorMode === opt.id
                      ? 'border-sky-300/60 bg-sky-500/25 text-sky-100'
                      : 'border-sky-500/20 bg-slate-950/50 text-sky-200/70 hover:text-sky-100'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            <ol className="list-decimal space-y-1 pl-4 text-sky-100/90">
              <li>
                Buka halaman Prydwen di tab browser Anda:
                <span className="ml-1.5 inline-flex flex-wrap gap-1.5">
                  <a
                    href={getPrydwenTierListUrl(gameId)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 rounded border border-sky-400/40 bg-sky-500/15 px-2 py-0.5 font-semibold text-sky-200 hover:bg-sky-500/25"
                  >
                    Tier List
                    <ExternalLink className="h-3 w-3" />
                  </a>
                  <a
                    href={getPrydwenCharactersUrl(gameId)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 rounded border border-sky-400/40 bg-sky-500/15 px-2 py-0.5 font-semibold text-sky-200 hover:bg-sky-500/25"
                  >
                    Characters
                    <ExternalLink className="h-3 w-3" />
                  </a>
                  <a
                    href={getPrydwenTeamUrl(gameId)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 rounded border border-sky-400/40 bg-sky-500/15 px-2 py-0.5 font-semibold text-sky-200 hover:bg-sky-500/25"
                  >
                    Teams / Endgame
                    <ExternalLink className="h-3 w-3" />
                  </a>
                </span>
              </li>
              <li>
                Buka DevTools Console (<kbd className="rounded bg-slate-900 px-1 py-0.5 font-mono text-[10px]">F12</kbd> → tab <strong>Console</strong>). Jika Chrome meminta izin paste, ketik <code className="rounded bg-slate-900 px-1 py-0.5 font-mono text-[10px]">allow pasting</code> lalu Enter, kemudian paste snippet &amp; tekan <strong>Enter</strong>.
              </li>
              <li>
                JSON otomatis tersalin ke clipboard (atau terunduh sebagai file <code className="font-mono">.json</code>) — tinggal <strong>Paste</strong> atau klik <strong>Upload .json</strong> di bawah lalu klik <strong>Terapkan Import</strong>.
              </li>
            </ol>
          </div>

          {/* Paste JSON textarea */}
          <div>
            <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
              <label className="font-semibold text-slate-300">
                Paste JSON Meta Guide (Karakter &amp; Tim)
              </label>
              <div className="flex flex-wrap items-center gap-1.5">
                <label className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-sky-500/40 bg-sky-500/10 px-2.5 py-1 text-[11px] font-semibold text-sky-200 hover:bg-sky-500/20">
                  <Upload className="h-3 w-3" />
                  Upload .json
                  <input
                    type="file"
                    accept=".json,application/json"
                    className="hidden"
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      if (!file) return;
                      file.text().then((txt) => setJsonInput(txt)).catch(() => {});
                      e.target.value = '';
                    }}
                  />
                </label>
                <button
                  type="button"
                  onClick={handleExportJson}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-800/80 px-2.5 py-1 text-[11px] font-semibold text-slate-200 hover:bg-slate-700"
                >
                  {copiedExport ? (
                    <>
                      <Check className="h-3 w-3 text-emerald-400" />
                      JSON Saat Ini Tersalin
                    </>
                  ) : (
                    <>
                      <Download className="h-3 w-3" />
                      Salin Export JSON ({game.shortName})
                    </>
                  )}
                </button>
              </div>
            </div>
            <textarea
              rows={8}
              value={jsonInput}
              onChange={(e) => setJsonInput(e.target.value)}
              placeholder={`{\n  "sourceLabel": "Prydwen.gg",\n  "sourceVersion": "2026-12-26",\n  "characters": [...],\n  "teams": [...]\n}`}
              className="w-full rounded-xl border border-slate-700 bg-slate-950/90 p-3 font-mono text-[11px] text-slate-100 focus:border-sky-500 focus:outline-none"
            />
          </div>

          {/* Live Validation Preview */}
          {parsedPreview && (
            <div
              className={`rounded-xl border px-3.5 py-2.5 ${
                parsedPreview.ok
                  ? 'border-emerald-500/35 bg-emerald-500/10 text-emerald-200'
                  : 'border-rose-500/35 bg-rose-500/10 text-rose-200'
              }`}
            >
              {parsedPreview.ok ? (
                <p>
                  Payload valid: terdeteksi{' '}
                  <strong>{parsedPreview.data.characters.length} karakter</strong>{' '}
                  dan <strong>{parsedPreview.data.teams.length} tim</strong>.
                  {parsedPreview.data.sourceVersion
                    ? ` (Versi: ${parsedPreview.data.sourceVersion})`
                    : ''}
                </p>
              ) : (
                <p>{parsedPreview.error}</p>
              )}
            </div>
          )}

          {submitError && (
            <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-rose-200">
              {submitError}
            </div>
          )}

          {/* Mode Merge vs Replace */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-800 pt-3">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setImportMode('merge')}
                className={`rounded-lg border px-2.5 py-1.5 font-semibold transition ${
                  importMode === 'merge'
                    ? 'border-sky-400/50 bg-sky-500/15 text-sky-200'
                    : 'border-slate-700 bg-slate-900 text-slate-400 hover:text-slate-200'
                }`}
              >
                Gabung (Merge)
              </button>
              <button
                type="button"
                onClick={() => setImportMode('replace')}
                className={`rounded-lg border px-2.5 py-1.5 font-semibold transition ${
                  importMode === 'replace'
                    ? 'border-amber-400/50 bg-amber-500/15 text-amber-200'
                    : 'border-slate-700 bg-slate-900 text-slate-400 hover:text-slate-200'
                }`}
              >
                Timpa (Replace)
              </button>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="rounded-xl border border-slate-700 px-3.5 py-2 font-semibold text-slate-300 hover:bg-slate-800"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={importing || !parsedPreview || !parsedPreview.ok}
                onClick={handleApplyImport}
                className="inline-flex items-center gap-1.5 rounded-xl bg-sky-500 px-4 py-2 font-semibold text-slate-950 transition hover:bg-sky-400 disabled:opacity-50"
              >
                <Upload className="h-3.5 w-3.5" />
                {importing ? 'Mengimpor...' : 'Terapkan Import'}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
