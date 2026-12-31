import { DashboardTab } from '@/types/event';

export type DashboardPanelId =
  | 'today_focus'
  | 'daily_streak'
  | 'quick_links'
  | 'game_profile'
  | 'daily_reset'
  | 'priority_events'
  | 'patch_cycle'
  | 'endgame_tracker'
  | 'timeline'
  | 'redeem_codes'
  | 'gacha_planner'
  | 'gacha_simulator'
  | 'prefarm_tracker'
  | 'pull_history'
  | 'meta_guides'
  | 'patch_notes'
  | 'x_feed';

export interface DashboardPanelConfig {
  id: DashboardPanelId;
  label: string;
  description: string;
  group: Exclude<DashboardTab, 'all'>;
}

export const DASHBOARD_PANELS: DashboardPanelConfig[] = [
  {
    id: 'today_focus',
    label: 'Fokus Hari Ini',
    description: 'Ringkasan cepat urgent, daily, stamina, & alert browser',
    group: 'overview',
  },
  {
    id: 'daily_streak',
    label: 'Daily Streak & Rekap',
    description: 'Streak harian, progress bulan ini, dan ringkasan endgame',
    group: 'overview',
  },
  {
    id: 'quick_links',
    label: 'Quick Links',
    description: 'Pintasan cepat ke HoYoLAB, map interaktif, wiki, & link custom',
    group: 'overview',
  },
  {
    id: 'game_profile',
    label: 'Profil Akun In-Game',
    description: 'UID, level, dan roster karakter milikmu dari HoYoLAB/SKPORT',
    group: 'overview',
  },
  {
    id: 'daily_reset',
    label: 'Daily & Weekly Reset',
    description: 'Checklist harian/mingguan dan live stamina/resin',
    group: 'overview',
  },
  {
    id: 'priority_events',
    label: 'Prioritas Event (< 3 Hari)',
    description: 'Event aktif yang segera berakhir dengan countdown real-time',
    group: 'overview',
  },
  {
    id: 'patch_cycle',
    label: 'Siklus Patch & Livestream',
    description: 'Estimasi tanggal rilis patch baru dan livestream tiap game',
    group: 'overview',
  },
  {
    id: 'endgame_tracker',
    label: 'Endgame Cycle Tracker',
    description: 'Progres bintang Spiral Abyss, Theater, MoC, PF, & AS',
    group: 'overview',
  },
  {
    id: 'timeline',
    label: 'Timeline Gantt & Kalender',
    description: 'Jadwal visual Gantt horizontal, daftar event, & kalender bulanan',
    group: 'timeline',
  },
  {
    id: 'redeem_codes',
    label: 'Redeem Code Tracker',
    description: 'Kode redeem aktif, bulk paste livestream, & 1-klik klaim',
    group: 'planner',
  },
  {
    id: 'gacha_planner',
    label: 'Gacha Planner',
    description: 'Kalkulator proyeksi tabungan primogem/jade & target banner',
    group: 'planner',
  },
  {
    id: 'gacha_simulator',
    label: 'Gacha Pull Simulator',
    description: 'Sandbox pull 1x/10x dengan soft pity & simulasi peluang Monte Carlo',
    group: 'planner',
  },
  {
    id: 'prefarm_tracker',
    label: 'Pre-farm Material Tracker',
    description: 'Jadwal domain hari ini & checklist farming material karakter',
    group: 'planner',
  },
  {
    id: 'pull_history',
    label: 'Riwayat Pull B5 & Statistik',
    description: 'Log pull B5, import Paimon.moe/SRS, & grafik distribusi pity',
    group: 'planner',
  },
  {
    id: 'meta_guides',
    label: 'Meta & Build Hub',
    description: 'Tier List ala Prydwen, Team List, & rekomendasi build',
    group: 'meta',
  },
  {
    id: 'patch_notes',
    label: 'Rangkuman Update & Patch Notes',
    description: 'Rangkuman resmi DEV Comm, versi baru, dan catatan patch tiap game',
    group: 'updates',
  },
  {
    id: 'x_feed',
    label: 'Berita Resmi & Feed X',
    description: 'Berita resmi game & postingan X yang disematkan',
    group: 'feed',
  },
];

const VALID_PANEL_ID_SET = new Set<string>(DASHBOARD_PANELS.map((p) => p.id));

export const HIDDEN_PANELS_STORAGE_KEY = 'game-event-tracker-hidden-panels-v1';

export function sanitizeHiddenPanels(raw: unknown): DashboardPanelId[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<DashboardPanelId>();
  const out: DashboardPanelId[] = [];
  for (const item of raw) {
    if (typeof item === 'string' && VALID_PANEL_ID_SET.has(item)) {
      const id = item as DashboardPanelId;
      if (!seen.has(id)) {
        seen.add(id);
        out.push(id);
      }
    }
    if (out.length >= 20) break;
  }
  return out;
}

export function isPanelVisible(
  panelId: DashboardPanelId,
  hiddenPanels: DashboardPanelId[]
): boolean {
  return !hiddenPanels.includes(panelId);
}
