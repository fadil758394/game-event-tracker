'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Timestamp,
  collection,
  deleteDoc,
  doc,
  onSnapshot,
  setDoc,
} from 'firebase/firestore';
import { db, isFirebaseConfigured } from '@/lib/firebase';
import {
  PATCH_OVERRIDES_STORAGE_KEY,
  PatchCycleOverride,
  PatchOverridesMap,
  sanitizePatchOverrides,
} from '@/lib/patches';
import { GameId } from '@/types/event';

const VALID_GAMES: GameId[] = ['genshin', 'hsr', 'endfield', 'silver_palace'];

function readLocalOverrides(): PatchOverridesMap {
  try {
    const raw = window.localStorage.getItem(PATCH_OVERRIDES_STORAGE_KEY);
    if (!raw) return {};
    return sanitizePatchOverrides(JSON.parse(raw));
  } catch {
    return {};
  }
}

function writeLocalOverrides(map: PatchOverridesMap): void {
  try {
    window.localStorage.setItem(
      PATCH_OVERRIDES_STORAGE_KEY,
      JSON.stringify(map)
    );
  } catch {
    // ignore storage errors
  }
}

function toMs(val: unknown): number | null {
  if (val instanceof Timestamp) return val.toMillis();
  if (typeof val === 'number' && Number.isFinite(val)) return val;
  if (
    val &&
    typeof val === 'object' &&
    'toMillis' in val &&
    typeof (val as { toMillis: unknown }).toMillis === 'function'
  ) {
    return (val as { toMillis: () => number }).toMillis();
  }
  return null;
}

export interface UsePatchOverridesResult {
  /** Override gabungan: Firestore (owner) sebagai basis, ditimpa override lokal bila ada */
  overrides: PatchOverridesMap;
  /** Daftar gameId yang jadwalnya sedang tersinkron dari kalibrasi Owner di Firestore */
  cloudSyncedGames: GameId[];
  saveOverride: (gameId: GameId, override: PatchCycleOverride) => Promise<void>;
  resetOverride: (gameId: GameId) => Promise<void>;
  replaceLocalOverrides: (map: PatchOverridesMap) => void;
}

/**
 * Sinkronisasi kalibrasi Siklus Patch & Livestream:
 * - Semua pengunjung (owner maupun non-owner) otomatis mendengarkan koleksi publik
 *   `patch_overrides` di Cloud Firestore secara real-time.
 * - Saat owner mengedit/mereset kalibrasi, perubahan langsung ditulis ke Firestore
 *   sehingga semua akun non-owner langsung tersinkron.
 * - Akun non-owner tetap bisa mengkalibrasi lokal di browser mereka sendiri jika mau.
 */
export function usePatchOverrides(canSyncCloud: boolean): UsePatchOverridesResult {
  const [cloudOverrides, setCloudOverrides] = useState<PatchOverridesMap>({});
  const [localOverrides, setLocalOverrides] = useState<PatchOverridesMap>({});

  // Muat override lokal dari localStorage saat mount
  useEffect(() => {
    const timer = setTimeout(() => {
      setLocalOverrides(readLocalOverrides());
    }, 0);
    return () => clearTimeout(timer);
  }, []);

  // Dengarkan koleksi `patch_overrides` dari Firestore untuk SEMUA user (owner & non-owner)
  useEffect(() => {
    if (!isFirebaseConfigured || !db) return;

    const colRef = collection(db, 'patch_overrides');
    const unsubscribe = onSnapshot(
      colRef,
      (snapshot) => {
        const next: PatchOverridesMap = {};
        snapshot.forEach((docSnap) => {
          const gameId = docSnap.id as GameId;
          if (!VALID_GAMES.includes(gameId)) return;
          const data = docSnap.data();
          const anchorReleaseMs = toMs(data.anchorReleaseAt);
          const cycleDays = Number(data.cycleDays);
          const anchorVersion =
            typeof data.anchorVersion === 'string' ? data.anchorVersion.trim() : '';
          if (
            !anchorVersion ||
            anchorReleaseMs === null ||
            !Number.isFinite(cycleDays) ||
            cycleDays < 14 ||
            cycleDays > 120
          ) {
            return;
          }
          const livestreamMs = toMs(data.livestreamAt);
          const nextVersion =
            typeof data.nextVersion === 'string' && data.nextVersion.trim()
              ? data.nextVersion.trim().slice(0, 16)
              : null;
          const nextReleaseMs = toMs(data.nextReleaseAt);
          const phase2StartMs = toMs(data.phase2StartAt);
          next[gameId] = {
            anchorVersion: anchorVersion.slice(0, 16),
            anchorReleaseMs,
            cycleDays: Math.round(cycleDays),
            ...(livestreamMs !== null ? { livestreamMs } : {}),
            ...(nextVersion !== null ? { nextVersion } : {}),
            ...(nextReleaseMs !== null ? { nextReleaseMs } : {}),
            ...(phase2StartMs !== null ? { phase2StartMs } : {}),
          };
        });
        setCloudOverrides(next);
      },
      () => {
        // Jika rules belum dideploy atau offline, tetap fallback mulus ke localOverrides/default
      }
    );

    return () => unsubscribe();
  }, []);

  const overrides = useMemo<PatchOverridesMap>(() => {
    // Jika owner login, cloudOverrides adalah sumber kebenaran utama (ditambah local bila belum tersimpan).
    // Jika non-owner, cloudOverrides (dari owner) jadi basis, dan localOverrides (jika user ubah sendiri) menimpa.
    if (canSyncCloud) {
      return { ...localOverrides, ...cloudOverrides };
    }
    return { ...cloudOverrides, ...localOverrides };
  }, [canSyncCloud, cloudOverrides, localOverrides]);

  const cloudSyncedGames = useMemo<GameId[]>(
    () =>
      VALID_GAMES.filter(
        (id) => Boolean(cloudOverrides[id]) && (canSyncCloud || !localOverrides[id])
      ),
    [canSyncCloud, cloudOverrides, localOverrides]
  );

  const saveOverride = useCallback(
    async (gameId: GameId, override: PatchCycleOverride) => {
      const cleanedNextVersion =
        typeof override.nextVersion === 'string' && override.nextVersion.trim()
          ? override.nextVersion.trim().slice(0, 16)
          : null;
      const cleanedNextReleaseMs =
        typeof override.nextReleaseMs === 'number' &&
        Number.isFinite(override.nextReleaseMs)
          ? override.nextReleaseMs
          : null;
      const cleanedPhase2StartMs =
        typeof override.phase2StartMs === 'number' &&
        Number.isFinite(override.phase2StartMs)
          ? override.phase2StartMs
          : null;

      const cleaned: PatchCycleOverride = {
        anchorVersion: override.anchorVersion.trim().slice(0, 16),
        anchorReleaseMs: override.anchorReleaseMs,
        cycleDays: Math.min(120, Math.max(14, Math.round(override.cycleDays))),
        ...(typeof override.livestreamMs === 'number' &&
        Number.isFinite(override.livestreamMs)
          ? { livestreamMs: override.livestreamMs }
          : {}),
        ...(cleanedNextVersion !== null ? { nextVersion: cleanedNextVersion } : {}),
        ...(cleanedNextReleaseMs !== null
          ? { nextReleaseMs: cleanedNextReleaseMs }
          : {}),
        ...(cleanedPhase2StartMs !== null
          ? { phase2StartMs: cleanedPhase2StartMs }
          : {}),
      };

      // Simpan lokal lebih dulu agar perubahan langsung terlihat walau cloud gagal
      setLocalOverrides((prev) => {
        const next: PatchOverridesMap = { ...prev, [gameId]: cleaned };
        writeLocalOverrides(next);
        return next;
      });

      if (canSyncCloud && isFirebaseConfigured && db) {
        setCloudOverrides((prev) => ({ ...prev, [gameId]: cleaned }));
        const ref = doc(db, 'patch_overrides', gameId);
        await setDoc(ref, {
          gameId,
          anchorVersion: cleaned.anchorVersion,
          anchorReleaseAt: Timestamp.fromMillis(cleaned.anchorReleaseMs),
          cycleDays: cleaned.cycleDays,
          livestreamAt:
            typeof cleaned.livestreamMs === 'number'
              ? Timestamp.fromMillis(cleaned.livestreamMs)
              : null,
          nextVersion: cleanedNextVersion,
          nextReleaseAt:
            cleanedNextReleaseMs !== null
              ? Timestamp.fromMillis(cleanedNextReleaseMs)
              : null,
          phase2StartAt:
            cleanedPhase2StartMs !== null
              ? Timestamp.fromMillis(cleanedPhase2StartMs)
              : null,
          updatedAt: Timestamp.now(),
        });
      }
    },
    [canSyncCloud]
  );

  const resetOverride = useCallback(
    async (gameId: GameId) => {
      if (canSyncCloud && isFirebaseConfigured && db) {
        try {
          await deleteDoc(doc(db, 'patch_overrides', gameId));
        } catch {
          // ignore if doc doesn't exist
        }
      }

      setLocalOverrides((prev) => {
        const next: PatchOverridesMap = { ...prev };
        delete next[gameId];
        writeLocalOverrides(next);
        return next;
      });
    },
    [canSyncCloud]
  );

  const replaceLocalOverrides = useCallback((map: PatchOverridesMap) => {
    const sanitized = sanitizePatchOverrides(map);
    setLocalOverrides(sanitized);
    writeLocalOverrides(sanitized);
  }, []);

  return {
    overrides,
    cloudSyncedGames,
    saveOverride,
    resetOverride,
    replaceLocalOverrides,
  };
}
