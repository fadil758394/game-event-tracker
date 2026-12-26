'use client';

import { ChangeEvent, useRef, useState } from 'react';
import {
  Bell,
  BellOff,
  Download,
  Eye,
  EyeOff,
  Keyboard,
  LayoutGrid,
  RotateCcw,
  Settings2,
  Upload,
  X,
} from 'lucide-react';
import {
  BrowserAlertPermission,
  BrowserAlertPrefs,
} from '@/hooks/useBrowserAlerts';
import { EndgameProgressMap } from '@/hooks/useEndgameTracker';
import { ManualProfilesMap } from '@/hooks/useGameProfiles';
import {
  DASHBOARD_PANELS,
  DashboardPanelId,
  sanitizeHiddenPanels,
} from '@/lib/dashboardLayout';
import { GAME_ORDER, GAMES } from '@/lib/games';
import { PatchOverridesMap, sanitizePatchOverrides } from '@/lib/patches';
import {
  QuickLinkBuiltinOverrides,
  QuickLinkItem,
  sanitizeCustomQuickLinks,
  sanitizeQuickLinkOverrides,
} from '@/lib/quickLinks';
import {
  GachaPlan,
  GameEvent,
  GameId,
  GameMetaGuide,
  PinnedXPost,
  PrefarmPlan,
  PullHistoryEntry,
  RedeemCode,
} from '@/types/event';

export interface AppBackupPayload {
  version: 1;
  exportedAt: number;
  events: GameEvent[];
  redeemCodes: RedeemCode[];
  gachaPlans: GachaPlan[];
  endgameProgress: EndgameProgressMap;
  pinnedXPosts: PinnedXPost[];
  prefarmPlans?: PrefarmPlan[];
  pullHistory?: PullHistoryEntry[];
  hiatusGames: GameId[];
  customQuickLinks?: QuickLinkItem[];
  quickLinkOverrides?: QuickLinkBuiltinOverrides;
  hiddenPanels?: DashboardPanelId[];
  patchOverrides?: PatchOverridesMap;
  metaGuides?: Partial<Record<GameId, GameMetaGuide>>;
  manualProfiles?: ManualProfilesMap;
}

interface SettingsBackupModalProps {
  mode: 'firestore' | 'local';
  hiatusGames: GameId[];
  onToggleHiatusGame: (gameId: GameId) => void;
  hiddenPanels: DashboardPanelId[];
  onToggleHiddenPanel: (panelId: DashboardPanelId) => void;
  onResetHiddenPanels: () => void;
  alertPermission: BrowserAlertPermission;
  alertPrefs: BrowserAlertPrefs;
  onToggleAlert: () => Promise<boolean>;
  onUpdateAlertPrefs: (patch: Partial<BrowserAlertPrefs>) => void;
  onTestAlert: () => Promise<boolean>;
  backupData: Omit<AppBackupPayload, 'version' | 'exportedAt'>;
  onImportBackup: (payload: AppBackupPayload) => Promise<string>;
  onClose: () => void;
}

const SHORTCUTS = [
  { key: 'Ctrl+K', desc: 'Buka Command Palette (cari event, karakter, aksi)' },
  { key: 'N', desc: 'Buka form Tambah Event baru' },
  { key: '/', desc: 'Fokus ke kolom pencarian event' },
  { key: '1 – 4', desc: 'Toggle filter game (Genshin, HSR, Endfield, Silver Palace)' },
  { key: '?', desc: 'Buka modal Pengaturan & Backup ini' },
  { key: 'Esc', desc: 'Tutup modal yang sedang terbuka' },
];

export function SettingsBackupModal({
  mode,
  hiatusGames,
  onToggleHiatusGame,
  hiddenPanels,
  onToggleHiddenPanel,
  onResetHiddenPanels,
  alertPermission,
  alertPrefs,
  onToggleAlert,
  onUpdateAlertPrefs,
  onTestAlert,
  backupData,
  onImportBackup,
  onClose,
}: SettingsBackupModalProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [importStatus, setImportStatus] = useState<{
    ok: boolean;
    message: string;
  } | null>(null);
  const [importing, setImporting] = useState(false);
  const [testAlertStatus, setTestAlertStatus] = useState<string | null>(null);

  const handleExportJson = () => {
    const payload: AppBackupPayload = {
      version: 1,
      exportedAt: Date.now(),
      ...backupData,
    };
    const json = JSON.stringify(payload, null, 2);
    const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const dateSlug = new Date().toISOString().slice(0, 10);
    const link = document.createElement('a');
    link.href = url;
    link.download = `game-event-tracker-backup-${dateSlug}.json`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const handleFileChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setImporting(true);
    setImportStatus(null);
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as Partial<AppBackupPayload>;
      if (!parsed || typeof parsed !== 'object' || parsed.version !== 1) {
        throw new Error('Format file backup tidak dikenali (harus versi 1).');
      }
      const message = await onImportBackup({
        version: 1,
        exportedAt: Number(parsed.exportedAt ?? Date.now()),
        events: Array.isArray(parsed.events) ? parsed.events : [],
        redeemCodes: Array.isArray(parsed.redeemCodes) ? parsed.redeemCodes : [],
        gachaPlans: Array.isArray(parsed.gachaPlans) ? parsed.gachaPlans : [],
        endgameProgress:
          parsed.endgameProgress && typeof parsed.endgameProgress === 'object'
            ? parsed.endgameProgress
            : {},
        pinnedXPosts: Array.isArray(parsed.pinnedXPosts)
          ? parsed.pinnedXPosts
          : [],
        prefarmPlans: Array.isArray(parsed.prefarmPlans)
          ? parsed.prefarmPlans
          : [],
        pullHistory: Array.isArray(parsed.pullHistory)
          ? parsed.pullHistory
          : [],
        hiatusGames: Array.isArray(parsed.hiatusGames)
          ? parsed.hiatusGames
          : [],
        customQuickLinks: sanitizeCustomQuickLinks(parsed.customQuickLinks),
        quickLinkOverrides: sanitizeQuickLinkOverrides(
          parsed.quickLinkOverrides
        ),
        hiddenPanels: sanitizeHiddenPanels(parsed.hiddenPanels),
        patchOverrides: sanitizePatchOverrides(parsed.patchOverrides),
        metaGuides:
          parsed.metaGuides && typeof parsed.metaGuides === 'object'
            ? parsed.metaGuides
            : undefined,
        manualProfiles:
          parsed.manualProfiles && typeof parsed.manualProfiles === 'object'
            ? parsed.manualProfiles
            : undefined,
      });
      setImportStatus({ ok: true, message });
    } catch (err) {
      setImportStatus({
        ok: false,
        message:
          err instanceof Error ? err.message : 'Gagal membaca file backup JSON.',
      });
    } finally {
      setImporting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 p-0 backdrop-blur-sm sm:items-center sm:p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="settings-modal-title"
    >
      <div
        className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-t-2xl border border-slate-800 bg-[#11151f] p-5 shadow-2xl sm:rounded-2xl sm:p-6"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-4 flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-slate-800 text-sky-400">
              <Settings2 className="h-4 w-4" />
            </div>
            <div>
              <h3
                id="settings-modal-title"
                className="text-base font-bold text-slate-100"
              >
                Pengaturan, Hiatus &amp; Backup
              </h3>
              <p className="text-xs text-slate-400">
                Atur game aktif, cadangkan data JSON, &amp; lihat keyboard shortcuts
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup pengaturan"
            className="rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-800 hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Section 1: Mode Hiatus / Sembunyikan Game */}
        <div className="rounded-xl border border-slate-800/90 bg-[#0c1018] p-3.5">
          <h4 className="text-xs font-bold text-slate-200">
            Mode Hiatus / Sembunyikan Game
          </h4>
          <p className="mt-0.5 text-[11px] text-slate-400">
            Sembunyikan game yang sedang vakum dari dashboard utama tanpa menghapus datanya.
          </p>

          <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
            {GAME_ORDER.map((gameId) => {
              const game = GAMES[gameId];
              const isHiatus = hiatusGames.includes(gameId);
              const isLastActive =
                !isHiatus && hiatusGames.length >= GAME_ORDER.length - 1;

              return (
                <button
                  key={gameId}
                  type="button"
                  disabled={isLastActive}
                  onClick={() => onToggleHiatusGame(gameId)}
                  className={`flex items-center justify-between gap-2 rounded-lg border px-3 py-2 text-xs font-medium transition disabled:cursor-not-allowed disabled:opacity-50 ${
                    isHiatus
                      ? 'border-slate-800 bg-slate-950/60 text-slate-500'
                      : 'border-slate-700 bg-slate-900 text-slate-200 hover:border-slate-600'
                  }`}
                >
                  <span className="inline-flex items-center gap-2">
                    <span
                      className={`h-2 w-2 rounded-full ${game.dotClass} ${
                        isHiatus ? 'opacity-30' : ''
                      }`}
                    />
                    <span className={isHiatus ? 'line-through' : ''}>
                      {game.shortName}
                    </span>
                  </span>
                  <span className="inline-flex items-center gap-1 text-[10px]">
                    {isHiatus ? (
                      <>
                        <EyeOff className="h-3 w-3 text-slate-500" />
                        Hiatus
                      </>
                    ) : (
                      <>
                        <Eye className="h-3 w-3 text-emerald-400" />
                        Aktif
                      </>
                    )}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Section 1B: Kustomisasi Panel Dashboard */}
        <div className="mt-4 rounded-xl border border-slate-800/90 bg-[#0c1018] p-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              <LayoutGrid className="h-3.5 w-3.5 text-sky-400" />
              <h4 className="text-xs font-bold text-slate-200">
                Kustomisasi Panel Dashboard
              </h4>
              {hiddenPanels.length > 0 && (
                <span className="rounded-full bg-amber-500/15 px-2 py-0.5 font-mono text-[10px] font-semibold text-amber-300">
                  {hiddenPanels.length} disembunyikan
                </span>
              )}
            </div>
            {hiddenPanels.length > 0 && (
              <button
                type="button"
                onClick={onResetHiddenPanels}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-900 px-2 py-1 text-[10px] font-medium text-slate-300 hover:bg-slate-800 hover:text-white"
              >
                <RotateCcw className="h-3 w-3" />
                Tampilkan Semua
              </button>
            )}
          </div>
          <p className="mt-0.5 text-[11px] text-slate-400">
            Sembunyikan panel yang jarang dipakai agar dashboard lebih ringkas &amp; cepat.
          </p>

          <div className="mt-3 grid max-h-48 grid-cols-1 gap-1.5 overflow-y-auto pr-1 sm:grid-cols-2">
            {DASHBOARD_PANELS.map((panel) => {
              const hidden = hiddenPanels.includes(panel.id);
              return (
                <button
                  key={panel.id}
                  type="button"
                  onClick={() => onToggleHiddenPanel(panel.id)}
                  title={panel.description}
                  className={`flex items-center justify-between gap-2 rounded-lg border px-2.5 py-1.5 text-left text-[11px] font-medium transition ${
                    hidden
                      ? 'border-slate-800/80 bg-slate-950/60 text-slate-500'
                      : 'border-slate-700/80 bg-slate-900/90 text-slate-200 hover:border-slate-600'
                  }`}
                >
                  <span className={hidden ? 'truncate line-through' : 'truncate'}>
                    {panel.label}
                  </span>
                  {hidden ? (
                    <EyeOff className="h-3 w-3 shrink-0 text-slate-500" />
                  ) : (
                    <Eye className="h-3 w-3 shrink-0 text-emerald-400" />
                  )}
                </button>
              );
            })}
          </div>
        </div>

        {/* Section 2: Notifikasi Browser / PWA */}
        <div className="mt-4 rounded-xl border border-slate-800/90 bg-[#0c1018] p-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h4 className="text-xs font-bold text-slate-200">
                Notifikasi Browser / PWA (Stamina &amp; Event)
              </h4>
              <p className="mt-0.5 text-[11px] text-slate-400">
                Pengingat lokal saat tab/PWA terbuka sebelum stamina penuh atau event berakhir.
              </p>
            </div>

            {alertPermission !== 'unsupported' && (
              <button
                type="button"
                onClick={() => void onToggleAlert()}
                className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-[11px] font-semibold transition ${
                  alertPrefs.enabled && alertPermission === 'granted'
                    ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300'
                    : 'border-slate-700 bg-slate-900 text-slate-300 hover:border-slate-600'
                }`}
              >
                {alertPrefs.enabled && alertPermission === 'granted' ? (
                  <>
                    <Bell className="h-3.5 w-3.5" />
                    Aktif
                  </>
                ) : (
                  <>
                    <BellOff className="h-3.5 w-3.5" />
                    Nonaktif
                  </>
                )}
              </button>
            )}
          </div>

          {alertPermission === 'unsupported' ? (
            <p className="mt-2 text-[11px] text-slate-500">
              Browser ini tidak mendukung Web Notifications API.
            </p>
          ) : alertPermission === 'denied' ? (
            <p className="mt-2 text-[11px] text-rose-300">
              Izin notifikasi diblokir browser. Buka pengaturan izin situs di browser untuk mengaktifkannya kembali.
            </p>
          ) : (
            <div className="mt-3 space-y-2.5">
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                <label className="flex flex-col gap-1 text-[11px] text-slate-400">
                  <span>Ingatkan Stamina Sebelum Penuh</span>
                  <select
                    value={alertPrefs.staminaLeadMinutes}
                    onChange={(e) =>
                      onUpdateAlertPrefs({
                        staminaLeadMinutes: Number(e.target.value),
                      })
                    }
                    className="rounded-lg border border-slate-800 bg-slate-950 px-2.5 py-1.5 text-xs text-slate-200 outline-none focus:border-sky-500/60"
                  >
                    <option value={30}>30 menit sebelumnya</option>
                    <option value={60}>1 jam sebelumnya</option>
                    <option value={120}>2 jam sebelumnya</option>
                    <option value={180}>3 jam sebelumnya</option>
                  </select>
                </label>

                <label className="flex flex-col gap-1 text-[11px] text-slate-400">
                  <span>Ingatkan Event Sebelum Habis</span>
                  <select
                    value={alertPrefs.eventLeadHours}
                    onChange={(e) =>
                      onUpdateAlertPrefs({
                        eventLeadHours: Number(e.target.value),
                      })
                    }
                    className="rounded-lg border border-slate-800 bg-slate-950 px-2.5 py-1.5 text-xs text-slate-200 outline-none focus:border-sky-500/60"
                  >
                    <option value={1}>1 jam sebelumnya</option>
                    <option value={3}>3 jam sebelumnya</option>
                    <option value={6}>6 jam sebelumnya</option>
                    <option value={12}>12 jam sebelumnya</option>
                    <option value={24}>24 jam sebelumnya</option>
                  </select>
                </label>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={async () => {
                    const ok = await onTestAlert();
                    setTestAlertStatus(
                      ok
                        ? 'Notifikasi tes terkirim!'
                        : 'Izin notifikasi belum diberikan.'
                    );
                  }}
                  className="rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-[11px] font-medium text-slate-200 transition hover:bg-slate-800"
                >
                  Tes Notifikasi
                </button>
                {testAlertStatus && (
                  <span className="text-[11px] text-sky-300">
                    {testAlertStatus}
                  </span>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Section 3: Backup & Import JSON */}
        <div className="mt-4 rounded-xl border border-slate-800/90 bg-[#0c1018] p-3.5">
          <h4 className="text-xs font-bold text-slate-200">
            Backup &amp; Restore Data (JSON)
          </h4>
          <p className="mt-0.5 text-[11px] text-slate-400">
            Simpan cadangan event, catatan pribadi, sub-checklist, kode redeem, gacha planner, &amp; endgame progress.
          </p>

          <div className="mt-3 flex flex-wrap items-center gap-2">
            <button
              id="btn-export-backup-json"
              type="button"
              onClick={handleExportJson}
              className="inline-flex items-center gap-1.5 rounded-lg bg-sky-500/20 px-3 py-2 text-xs font-semibold text-sky-200 ring-1 ring-sky-400/35 transition hover:bg-sky-500/30"
            >
              <Download className="h-3.5 w-3.5" />
              Export Backup (.json)
            </button>

            <button
              id="btn-import-backup-json"
              type="button"
              disabled={importing}
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-xs font-semibold text-slate-200 transition hover:bg-slate-800 disabled:opacity-50"
            >
              <Upload className="h-3.5 w-3.5" />
              {importing ? 'Mengimpor...' : 'Import Backup (.json)'}
            </button>

            <input
              ref={fileInputRef}
              type="file"
              accept="application/json,.json"
              onChange={handleFileChange}
              className="hidden"
            />
          </div>

          <p className="mt-2 text-[10px] text-slate-500">
            {mode === 'firestore'
              ? 'Mode Cloud: Import akan menambahkan event manual, kode redeem, gacha planner, dan progres endgame dari file ke Firestore.'
              : 'Mode Lokal: Import akan memulihkan seluruh data ke penyimpanan lokal browser.'}
          </p>

          {importStatus && (
            <p
              className={`mt-2 rounded-lg border px-2.5 py-1.5 text-[11px] ${
                importStatus.ok
                  ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-200'
                  : 'border-rose-500/30 bg-rose-500/10 text-rose-200'
              }`}
            >
              {importStatus.message}
            </p>
          )}
        </div>

        {/* Section 3: Keyboard Shortcuts */}
        <div className="mt-4 rounded-xl border border-slate-800/90 bg-[#0c1018] p-3.5">
          <div className="mb-2 flex items-center gap-1.5">
            <Keyboard className="h-3.5 w-3.5 text-slate-400" />
            <h4 className="text-xs font-bold text-slate-200">
              Keyboard Shortcuts (Desktop)
            </h4>
          </div>
          <ul className="space-y-1.5 text-[11px]">
            {SHORTCUTS.map((s) => (
              <li
                key={s.key}
                className="flex items-center justify-between gap-2 text-slate-400"
              >
                <span>{s.desc}</span>
                <kbd className="rounded border border-slate-700 bg-slate-900 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-slate-200">
                  {s.key}
                </kbd>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </div>
  );
}
