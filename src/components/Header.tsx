'use client';

import { useState } from 'react';
import {
  Activity,
  CalendarClock,
  ChevronDown,
  ChevronUp,
  Cloud,
  Database,
  LogIn,
  LogOut,
  Plus,
  RotateCcw,
  Search,
  Settings2,
  ShieldAlert,
  UserCircle2,
} from 'lucide-react';
import { User } from 'firebase/auth';
import { PwaInstallButton } from '@/components/PwaInstallButton';
import { isFirebaseConfigured } from '@/lib/firebase';
import { GAME_ORDER } from '@/lib/games';
import { formatWibClock } from '@/lib/time';
import { GameId, ScraperStatus } from '@/types/event';

interface HeaderProps {
  now: number;
  mode: 'firestore' | 'local';
  user: User | null;
  isOwner: boolean;
  authLoading: boolean;
  signingIn: boolean;
  onSignIn: () => void;
  onSignOut: () => void;
  scraperStatuses: Record<GameId, ScraperStatus | null>;
  onOpenScraperStatus: () => void;
  onOpenCommandPalette: () => void;
  onOpenProfile: () => void;
  onOpenSettings: () => void;
  onAddClick: () => void;
  onSeedDummy: () => void;
}

export function Header({
  now,
  mode,
  user,
  isOwner,
  authLoading,
  signingIn,
  onSignIn,
  onSignOut,
  scraperStatuses,
  onOpenScraperStatus,
  onOpenCommandPalette,
  onOpenProfile,
  onOpenSettings,
  onAddClick,
  onSeedDummy,
}: HeaderProps) {
  const [expanded, setExpanded] = useState(false);

  const statusList = GAME_ORDER.map((id) => scraperStatuses[id]).filter(
    (s): s is ScraperStatus => s !== null
  );
  const okCount = statusList.filter((s) => s.status === 'success').length;
  const errCount = statusList.filter((s) => s.status === 'error').length;

  const scraperPillClass =
    mode === 'local' || statusList.length === 0
      ? 'bg-slate-800/80 text-slate-300 hover:bg-slate-800'
      : errCount > 0
        ? 'bg-rose-500/15 text-rose-300 hover:bg-rose-500/25'
        : 'bg-sky-500/15 text-sky-300 hover:bg-sky-500/25';

  const scraperPillLabel =
    mode === 'local'
      ? 'Status Scraper'
      : statusList.length === 0
        ? 'Scraper: Menunggu'
        : errCount > 0
          ? `Scraper ${okCount}/${GAME_ORDER.length} (${errCount} err)`
          : `Scraper ${okCount}/${GAME_ORDER.length} OK`;

  return (
    <header className="sticky top-0 z-30 border-b border-slate-800/80 bg-[#090b10]/90 backdrop-blur-md">
      <div className="mx-auto max-w-7xl px-4 py-2.5 sm:px-6">
        {/* Baris ringkas utama (selalu tampil, bisa diklik untuk expand/collapse menu atas) */}
        <div className="flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => setExpanded((v) => !v)}
            aria-expanded={expanded}
            className="flex min-w-0 flex-1 items-center gap-2.5 text-left"
            title={expanded ? 'Lipat header atas' : 'Buka menu & aksi header'}
          >
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-slate-800/90 ring-1 ring-slate-700/80">
              <CalendarClock className="h-4.5 w-4.5 text-sky-400" />
            </div>
            <div className="min-w-0">
              <h1 className="truncate text-sm font-bold tracking-tight text-slate-100 sm:text-base">
                Game Event Calendar
              </h1>
              <p
                className="truncate font-mono text-[11px] text-slate-300"
                suppressHydrationWarning
              >
                {now > 0 ? formatWibClock(now) : 'Memuat waktu WIB...'}
              </p>
            </div>
          </button>

          <button
            id="btn-toggle-header"
            type="button"
            onClick={() => setExpanded((v) => !v)}
            aria-expanded={expanded}
            aria-label={expanded ? 'Sembunyikan menu header' : 'Tampilkan menu header'}
            className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-slate-700/80 bg-slate-900/90 px-2.5 py-1.5 text-xs font-medium text-slate-300 transition hover:border-slate-600 hover:bg-slate-800 hover:text-white"
          >
            <span>{expanded ? 'Tutup' : 'Menu'}</span>
            {expanded ? (
              <ChevronUp className="h-3.5 w-3.5" />
            ) : (
              <ChevronDown className="h-3.5 w-3.5" />
            )}
          </button>
        </div>

        {/* Bagian yang bisa di-collapse (default collapsed) */}
        {expanded && (
          <div className="mt-3 flex flex-col gap-3 border-t border-slate-800/70 pt-3 lg:flex-row lg:items-center lg:justify-between">
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400">
              <span
                className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium ${
                  mode === 'firestore'
                    ? 'bg-emerald-500/15 text-emerald-300'
                    : user && !isOwner
                      ? 'bg-rose-500/15 text-rose-300'
                      : 'bg-amber-500/15 text-amber-300'
                }`}
                title={
                  mode === 'firestore'
                    ? 'Tersinkronisasi real-time dengan Cloud Firestore'
                    : user && !isOwner
                      ? 'Akun ini bukan owner database — berjalan dalam mode lokal'
                      : isFirebaseConfigured
                        ? 'Masuk dengan akun Google owner untuk sinkronisasi Cloud Firestore'
                        : 'Menggunakan penyimpanan lokal browser'
                }
              >
                {mode === 'firestore' ? (
                  <>
                    <Cloud className="h-3 w-3" />
                    Firestore Sync
                  </>
                ) : user && !isOwner ? (
                  <>
                    <ShieldAlert className="h-3 w-3" />
                    Non-Owner (Lokal)
                  </>
                ) : (
                  <>
                    <Database className="h-3 w-3" />
                    {isFirebaseConfigured ? 'Belum Login (Lokal)' : 'Mode Demo Lokal'}
                  </>
                )}
              </span>

              <button
                id="btn-scraper-status"
                type="button"
                onClick={onOpenScraperStatus}
                className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium transition ${scraperPillClass}`}
                title="Lihat detail status auto-scraper tiap game"
              >
                <Activity className="h-3 w-3" />
                {scraperPillLabel}
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                id="btn-open-command-palette"
                type="button"
                onClick={onOpenCommandPalette}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700/80 bg-slate-900/90 px-2.5 py-2 text-xs font-medium text-slate-300 transition hover:border-sky-500/45 hover:bg-slate-800 hover:text-white"
                title="Cari cepat event, karakter, kode, atau aksi (Ctrl+K / Cmd+K)"
              >
                <Search className="h-3.5 w-3.5 text-sky-400" />
                <span className="hidden md:inline">Cari Cepat</span>
                <kbd className="hidden rounded border border-slate-700 bg-slate-950 px-1.5 py-0.5 font-mono text-[10px] text-slate-400 sm:inline">
                  Ctrl+K
                </kbd>
              </button>

              <PwaInstallButton />

              {isFirebaseConfigured && !authLoading && (
                user ? (
                  <button
                    id="btn-google-signout"
                    type="button"
                    onClick={onSignOut}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700/80 bg-slate-900 px-3 py-2 text-xs font-medium text-slate-300 transition hover:border-slate-600 hover:bg-slate-800 hover:text-white"
                    title={`Masuk sebagai ${user.email ?? 'Google User'} — klik untuk keluar`}
                  >
                    <LogOut className="h-3.5 w-3.5 text-slate-400" />
                    <span className="hidden max-w-[140px] truncate md:inline">
                      {user.email}
                    </span>
                    <span className="md:hidden">Keluar</span>
                  </button>
                ) : (
                  <button
                    id="btn-google-signin"
                    type="button"
                    disabled={signingIn}
                    onClick={onSignIn}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-500/40 bg-emerald-500/15 px-3 py-2 text-xs font-semibold text-emerald-200 transition hover:bg-emerald-500/25 hover:text-white disabled:opacity-60"
                    title="Masuk dengan Google untuk sinkronisasi Cloud Firestore"
                  >
                    <LogIn className="h-3.5 w-3.5" />
                    <span>{signingIn ? 'Masuk...' : 'Masuk Google'}</span>
                  </button>
                )
              )}

              <button
                id="btn-open-profile"
                type="button"
                onClick={onOpenProfile}
                className="inline-flex items-center gap-1.5 rounded-lg border border-sky-500/35 bg-sky-500/10 px-3 py-2 text-xs font-medium text-sky-200 transition hover:border-sky-400/50 hover:bg-sky-500/20 hover:text-white"
                title="Lompat ke panel Profil In-Game (Genshin, HSR, Endfield, Silver Palace)"
              >
                <UserCircle2 className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Profil</span>
              </button>

              <button
                id="btn-open-settings"
                type="button"
                onClick={onOpenSettings}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700/80 bg-slate-900 px-3 py-2 text-xs font-medium text-slate-300 transition hover:border-slate-600 hover:bg-slate-800 hover:text-white"
                title="Pengaturan, Mode Hiatus, Backup JSON & Shortcuts (?)"
              >
                <Settings2 className="h-3.5 w-3.5" />
                <span className="hidden lg:inline">Pengaturan</span>
              </button>

              <button
                id="btn-reset-dummy"
                type="button"
                onClick={onSeedDummy}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700/80 bg-slate-900 px-3 py-2 text-xs font-medium text-slate-300 transition hover:border-slate-600 hover:bg-slate-800 hover:text-white"
                title="Muat ulang / tambahkan data dummy untuk testing"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Reset Dummy</span>
              </button>

              <button
                id="btn-add-event"
                type="button"
                onClick={onAddClick}
                className="inline-flex items-center gap-1.5 rounded-lg bg-sky-500 px-3.5 py-2 text-xs font-semibold text-slate-950 shadow-sm transition hover:bg-sky-400 active:scale-[0.98] sm:text-sm"
              >
                <Plus className="h-4 w-4 stroke-[2.5]" />
                <span>Tambah Event</span>
              </button>
            </div>
          </div>
        )}
      </div>
    </header>
  );
}
