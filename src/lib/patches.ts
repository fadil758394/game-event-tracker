import { DAY_MS } from '@/lib/time';
import { GameEvent, GameId } from '@/types/event';

export const PATCH_OVERRIDES_STORAGE_KEY =
  'game-event-tracker-patch-overrides-v1';

export interface PatchCycleConfig {
  gameId: GameId;
  /** Versi jangkar, misal "5.3" atau "3.0" */
  anchorVersion: string;
  /** Tanggal rilis versi jangkar (UTC epoch ms, jam 10:00 WIB) */
  anchorReleaseMs: number;
  /** Durasi 1 siklus patch dalam hari (umumnya 42 hari = 6 minggu) */
  cycleDays: number;
  /** Jumlah hari sebelum patch baru untuk Special Program Livestream (umumnya 12 hari, Jumat) */
  livestreamOffsetDays: number;
  /** Jam mulai livestream dalam menit dari 00:00 WIB (misal 19:00 = 1140) */
  livestreamWibMinutes: number;
  /** Batas minor version sebelum naik major (misal 8 berarti x.8 -> (x+1).0) */
  maxMinorBeforeMajor: number;
  /** Apakah siklus 6-mingguan sudah mapan atau masih estimasi */
  isEstimatedCadence?: boolean;
}

export interface PatchCycleOverride {
  anchorVersion: string;
  anchorReleaseMs: number;
  cycleDays: number;
  /** Opsional: jadwal livestream manual (UTC epoch ms) jika berbeda dari kalkulasi otomatis */
  livestreamMs?: number | null;
  /** Opsional: versi patch berikutnya manual (misal "1.1" atau "4.0") */
  nextVersion?: string | null;
  /** Opsional: tanggal mulai patch berikutnya manual (UTC epoch ms) */
  nextReleaseMs?: number | null;
  /** Opsional: tanggal mulai Phase 2 manual (UTC epoch ms) */
  phase2StartMs?: number | null;
}

export type PatchOverridesMap = Partial<Record<GameId, PatchCycleOverride>>;

export interface ComputedPatchStatus {
  gameId: GameId;
  currentVersion: string;
  nextVersion: string;
  cycleDays: number;
  currentReleaseMs: number;
  phase2StartMs: number;
  nextReleaseMs: number;
  livestreamMs: number;
  currentPhase: 1 | 2;
  elapsedDays: number;
  progressPercent: number;
  livestreamPassed: boolean;
  isEstimatedCadence: boolean;
  syncedFromEventTitle?: string;
}

/**
 * Anchor default berbasis jadwal rilis 10:00 WIB (03:00 UTC).
 * Pengguna dapat mengkalibrasi ulang kapan saja dari panel Patch Cycle.
 */
export const DEFAULT_PATCH_CONFIGS: Record<GameId, PatchCycleConfig> = {
  genshin: {
    gameId: 'genshin',
    anchorVersion: '5.3',
    // 1 Jan 2025 10:00 WIB = 2025-01-01T03:00:00Z
    anchorReleaseMs: Date.UTC(2025, 0, 1, 3, 0, 0),
    cycleDays: 42,
    livestreamOffsetDays: 12,
    livestreamWibMinutes: 19 * 60, // 19:00 WIB
    maxMinorBeforeMajor: 8,
  },
  hsr: {
    gameId: 'hsr',
    anchorVersion: '3.0',
    // 15 Jan 2025 10:00 WIB = 2025-01-15T03:00:00Z
    anchorReleaseMs: Date.UTC(2025, 0, 15, 3, 0, 0),
    cycleDays: 42,
    livestreamOffsetDays: 12,
    livestreamWibMinutes: 18 * 60 + 30, // 18:30 WIB
    maxMinorBeforeMajor: 7,
  },
  endfield: {
    gameId: 'endfield',
    anchorVersion: '1.0',
    // Anchor estimasi siklus 42 hari — bisa dikalibrasi pengguna
    anchorReleaseMs: Date.UTC(2026, 0, 22, 3, 0, 0),
    cycleDays: 42,
    livestreamOffsetDays: 10,
    livestreamWibMinutes: 19 * 60,
    maxMinorBeforeMajor: 9,
    isEstimatedCadence: true,
  },
  silver_palace: {
    gameId: 'silver_palace',
    anchorVersion: '1.0',
    // Global Launch 14 Des 2026 11:00 UTC+8 = 10:00 WIB (Phase 2: 4 Jan 2027, v1.1: 25 Jan 2027)
    anchorReleaseMs: Date.UTC(2026, 11, 14, 3, 0, 0),
    cycleDays: 42,
    livestreamOffsetDays: 10,
    livestreamWibMinutes: 19 * 60,
    maxMinorBeforeMajor: 9,
    isEstimatedCadence: false,
  },
};

export function incrementVersion(
  anchorVersion: string,
  steps: number,
  maxMinor = 8
): string {
  const match = anchorVersion.trim().match(/^(\d+)\.(\d+)$/);
  if (!match) return anchorVersion.trim() || '1.0';
  let major = Number(match[1]);
  let minor = Number(match[2]);
  const safeMax = Math.max(1, maxMinor);

  if (steps >= 0) {
    for (let i = 0; i < steps; i++) {
      if (minor >= safeMax) {
        major += 1;
        minor = 0;
      } else {
        minor += 1;
      }
    }
  } else {
    for (let i = 0; i < Math.abs(steps); i++) {
      if (minor <= 0) {
        if (major > 0) {
          major -= 1;
          minor = safeMax;
        }
      } else {
        minor -= 1;
      }
    }
  }
  return `${major}.${minor}`;
}

export function computePatchStatus(
  gameId: GameId,
  nowMs: number,
  overrides?: PatchOverridesMap,
  events?: GameEvent[]
): ComputedPatchStatus {
  const base = DEFAULT_PATCH_CONFIGS[gameId];
  const ov = overrides?.[gameId];

  const anchorVersion = ov?.anchorVersion?.trim() || base.anchorVersion;
  const anchorReleaseMs =
    typeof ov?.anchorReleaseMs === 'number' && Number.isFinite(ov.anchorReleaseMs)
      ? ov.anchorReleaseMs
      : base.anchorReleaseMs;
  const baseCycleDays =
    typeof ov?.cycleDays === 'number' && ov.cycleDays >= 14 && ov.cycleDays <= 120
      ? Math.round(ov.cycleDays)
      : base.cycleDays;

  const hasManualNextRelease =
    typeof ov?.nextReleaseMs === 'number' &&
    Number.isFinite(ov.nextReleaseMs) &&
    ov.nextReleaseMs > anchorReleaseMs;
  const manualNextVersion = ov?.nextVersion?.trim() || null;

  const cycleMs = baseCycleDays * DAY_MS;
  // Jika sekarang masih di dalam jendela manual nextReleaseMs, jangan lompat siklus
  const rawCycleOffset =
    hasManualNextRelease && nowMs < (ov!.nextReleaseMs as number)
      ? 0
      : Math.max(0, Math.floor((nowMs - anchorReleaseMs) / cycleMs));

  const currentReleaseMs = anchorReleaseMs + rawCycleOffset * cycleMs;
  let nextReleaseMs =
    rawCycleOffset === 0 && hasManualNextRelease
      ? (ov!.nextReleaseMs as number)
      : currentReleaseMs + cycleMs;

  const effectiveCycleDays = Math.max(
    1,
    Math.round((nextReleaseMs - currentReleaseMs) / DAY_MS)
  );

  const hasManualPhase2 =
    rawCycleOffset === 0 &&
    typeof ov?.phase2StartMs === 'number' &&
    Number.isFinite(ov.phase2StartMs) &&
    ov.phase2StartMs > currentReleaseMs &&
    ov.phase2StartMs < nextReleaseMs;

  const phase2StartMs = hasManualPhase2
    ? (ov!.phase2StartMs as number)
    : currentReleaseMs + Math.floor((nextReleaseMs - currentReleaseMs) / 2);

  // Hitung jadwal livestream (Jumat ~12 hari sebelum patch berikutnya, jam WIB)
  const rawLivestreamDay =
    nextReleaseMs - base.livestreamOffsetDays * DAY_MS;
  // Normalisasi ke 00:00 WIB lalu tambah menit WIB
  const WIB_OFFSET_MS = 7 * 60 * 60 * 1000;
  const dayStartWibUtc =
    Math.floor((rawLivestreamDay + WIB_OFFSET_MS) / DAY_MS) * DAY_MS -
    WIB_OFFSET_MS;
  const hasManualLivestream =
    typeof ov?.livestreamMs === 'number' && Number.isFinite(ov.livestreamMs);

  let livestreamMs = hasManualLivestream
    ? (ov!.livestreamMs as number)
    : dayStartWibUtc + base.livestreamWibMinutes * 60_000;

  let syncedFromEventTitle: string | undefined;

  // Sinkronisasi opsional jika ada event maintenance/livestream resmi dari scraper
  if (events && events.length > 0) {
    const upcomingGameEvents = events
      .filter(
        (ev) =>
          ev.gameId === gameId &&
          !ev.isHidden &&
          ev.endTime > nowMs &&
          ev.startTime <= nextReleaseMs + 14 * DAY_MS
      )
      .sort((a, b) => a.startTime - b.startTime);

    if (!hasManualLivestream) {
      const livestreamEv = upcomingGameEvents.find((ev) =>
        /livestream|special program|preview program/i.test(ev.title)
      );
      if (livestreamEv && livestreamEv.startTime > currentReleaseMs) {
        livestreamMs = livestreamEv.startTime;
        syncedFromEventTitle = livestreamEv.title;
      }
    }

    if (!hasManualNextRelease) {
      const maintEv = upcomingGameEvents.find(
        (ev) =>
          ev.category === 'maintenance' &&
          /version|patch|update|maintenance/i.test(ev.title) &&
          ev.startTime > nowMs &&
          Math.abs(ev.startTime - nextReleaseMs) <= 10 * DAY_MS
      );
      if (maintEv) {
        nextReleaseMs = maintEv.endTime || maintEv.startTime;
        syncedFromEventTitle = syncedFromEventTitle ?? maintEv.title;
      }
    }
  }

  const currentVersion = incrementVersion(
    anchorVersion,
    rawCycleOffset,
    base.maxMinorBeforeMajor
  );
  const nextVersion =
    rawCycleOffset === 0 && manualNextVersion
      ? manualNextVersion
      : incrementVersion(
          anchorVersion,
          rawCycleOffset + 1,
          base.maxMinorBeforeMajor
        );

  const elapsedMs = Math.max(0, nowMs - currentReleaseMs);
  const elapsedDays = Math.min(
    effectiveCycleDays,
    Math.max(1, Math.floor(elapsedMs / DAY_MS) + 1)
  );
  const progressPercent = Math.min(
    100,
    Math.max(
      0,
      Math.round((elapsedMs / Math.max(1, nextReleaseMs - currentReleaseMs)) * 100)
    )
  );
  const currentPhase: 1 | 2 = nowMs >= phase2StartMs ? 2 : 1;

  return {
    gameId,
    currentVersion,
    nextVersion,
    cycleDays: effectiveCycleDays,
    currentReleaseMs,
    phase2StartMs,
    nextReleaseMs,
    livestreamMs,
    currentPhase,
    elapsedDays,
    progressPercent,
    livestreamPassed: nowMs >= livestreamMs,
    isEstimatedCadence: Boolean(base.isEstimatedCadence && !ov),
    syncedFromEventTitle,
  };
}

export function sanitizePatchOverrides(raw: unknown): PatchOverridesMap {
  if (!raw || typeof raw !== 'object') return {};
  const out: PatchOverridesMap = {};
  const validGames: GameId[] = ['genshin', 'hsr', 'endfield', 'silver_palace'];

  for (const gameId of validGames) {
    const entry = (raw as Record<string, unknown>)[gameId];
    if (!entry || typeof entry !== 'object') continue;
    const obj = entry as Partial<PatchCycleOverride>;
    if (
      typeof obj.anchorVersion === 'string' &&
      obj.anchorVersion.trim() &&
      typeof obj.anchorReleaseMs === 'number' &&
      Number.isFinite(obj.anchorReleaseMs) &&
      typeof obj.cycleDays === 'number' &&
      obj.cycleDays >= 14 &&
      obj.cycleDays <= 120
    ) {
      const livestreamMs =
        typeof obj.livestreamMs === 'number' && Number.isFinite(obj.livestreamMs)
          ? obj.livestreamMs
          : null;
      const nextVersion =
        typeof obj.nextVersion === 'string' && obj.nextVersion.trim()
          ? obj.nextVersion.trim().slice(0, 16)
          : null;
      const nextReleaseMs =
        typeof obj.nextReleaseMs === 'number' && Number.isFinite(obj.nextReleaseMs)
          ? obj.nextReleaseMs
          : null;
      const phase2StartMs =
        typeof obj.phase2StartMs === 'number' && Number.isFinite(obj.phase2StartMs)
          ? obj.phase2StartMs
          : null;
      out[gameId] = {
        anchorVersion: obj.anchorVersion.trim().slice(0, 16),
        anchorReleaseMs: obj.anchorReleaseMs,
        cycleDays: Math.round(obj.cycleDays),
        ...(livestreamMs !== null ? { livestreamMs } : {}),
        ...(nextVersion !== null ? { nextVersion } : {}),
        ...(nextReleaseMs !== null ? { nextReleaseMs } : {}),
        ...(phase2StartMs !== null ? { phase2StartMs } : {}),
      };
    }
  }
  return out;
}
