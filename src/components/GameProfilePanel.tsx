'use client';

import { useState } from 'react';
import {
  AlertTriangle,
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  KeyRound,
  Pencil,
  RefreshCw,
  Sparkles,
  Trash2,
  UserCircle2,
  Users,
} from 'lucide-react';
import { ManualProfilesMap } from '@/hooks/useGameProfiles';
import { GAMES, GAME_ORDER } from '@/lib/games';
import { formatWibTime } from '@/lib/time';
import {
  GameId,
  GameProfileCharacter,
  GameProfileData,
  GameProfilesResponse,
  ManualGameProfile,
} from '@/types/event';

interface GameProfilePanelProps {
  now: number;
  selectedGames: GameId[];
  expanded: boolean;
  onToggleExpanded: () => void;
  profilesData: GameProfilesResponse | null;
  loading: boolean;
  error: string | null;
  canFetch: boolean;
  usingPersonalCredentials?: boolean;
  onRefresh: (force?: boolean) => Promise<void>;
  onOpenConnectModal: () => void;
  manualProfiles: ManualProfilesMap;
  onSaveManualProfile: (gameId: GameId, profile: ManualGameProfile) => void;
  onClearManualProfile: (gameId: GameId) => void;
}

const ENV_HINT_BY_GAME: Record<GameId, string> = {
  genshin: 'HOYOLAB_COOKIE',
  hsr: 'HOYOLAB_COOKIE',
  endfield: 'SKPORT_ACCOUNT_TOKEN',
  silver_palace: '',
};

function getRarityClasses(rarity: number): {
  border: string;
  bg: string;
  starText: string;
} {
  if (rarity >= 6) {
    return {
      border: 'border-orange-400/50',
      bg: 'from-orange-500/20 to-amber-500/10',
      starText: 'text-orange-300',
    };
  }
  if (rarity === 5) {
    return {
      border: 'border-amber-400/45',
      bg: 'from-amber-500/20 to-yellow-500/10',
      starText: 'text-amber-300',
    };
  }
  return {
    border: 'border-purple-400/40',
    bg: 'from-purple-500/15 to-indigo-500/10',
    starText: 'text-purple-300',
  };
}

function CharacterAvatar({
  character,
  rarityClass,
}: {
  character: GameProfileCharacter;
  rarityClass: { border: string; bg: string; starText: string };
}) {
  const [failed, setFailed] = useState(false);
  const initial = character.name.trim().slice(0, 2).toUpperCase();

  return (
    <div
      className={`group relative flex items-center gap-2 rounded-xl border bg-gradient-to-br p-1.5 transition hover:brightness-110 ${rarityClass.border} ${rarityClass.bg}`}
      title={`${character.name} • Lv.${character.level}${
        character.rankPrefix !== undefined && character.rank !== undefined
          ? ` • ${character.rankPrefix}${character.rank}`
          : ''
      }${character.element ? ` • ${character.element}` : ''}`}
    >
      <div className="relative h-9 w-9 shrink-0 overflow-hidden rounded-lg bg-slate-900/90 ring-1 ring-white/10">
        {character.iconUrl && !failed ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={character.iconUrl}
            alt={character.name}
            loading="lazy"
            referrerPolicy="no-referrer"
            onError={() => setFailed(true)}
            className="h-full w-full object-cover"
          />
        ) : (
          <div className="flex h-full w-full items-center justify-center text-[11px] font-bold text-slate-300">
            {initial}
          </div>
        )}
      </div>

      <div className="min-w-0 flex-1">
        <p className="truncate text-[11px] font-semibold text-slate-100">
          {character.name}
        </p>
        <div className="mt-0.5 flex flex-wrap items-center gap-1 text-[10px]">
          <span className="font-mono text-slate-300">Lv.{character.level}</span>
          {character.rankPrefix && typeof character.rank === 'number' && (
            <span
              className={`rounded px-1 font-mono text-[9px] font-bold ${
                character.rank > 0
                  ? 'bg-slate-950/70 text-amber-200'
                  : 'bg-slate-950/50 text-slate-400'
              }`}
            >
              {character.rankPrefix}
              {character.rank}
            </span>
          )}
          <span className={`text-[9px] font-semibold ${rarityClass.starText}`}>
            {character.rarity}★
          </span>
        </div>
      </div>
    </div>
  );
}

function ProfileAvatar({
  avatarUrl,
  fallbackText,
  accentHex,
}: {
  avatarUrl?: string;
  fallbackText: string;
  accentHex: string;
}) {
  const [failed, setFailed] = useState(false);

  return (
    <div
      className="relative flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-slate-700/80 bg-slate-900"
      style={{ boxShadow: `0 0 0 1px ${accentHex}33` }}
    >
      {avatarUrl && !failed ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={avatarUrl}
          alt={fallbackText}
          loading="lazy"
          referrerPolicy="no-referrer"
          onError={() => setFailed(true)}
          className="h-full w-full object-cover"
        />
      ) : (
        <span
          className="text-sm font-bold uppercase"
          style={{ color: accentHex }}
        >
          {fallbackText.slice(0, 2)}
        </span>
      )}
    </div>
  );
}

export function GameProfilePanel({
  now,
  selectedGames,
  expanded,
  onToggleExpanded,
  profilesData,
  loading,
  error,
  canFetch,
  usingPersonalCredentials = false,
  onRefresh,
  onOpenConnectModal,
  manualProfiles,
  onSaveManualProfile,
  onClearManualProfile,
}: GameProfilePanelProps) {
  const [copiedUidKey, setCopiedUidKey] = useState<string | null>(null);
  const [expandedRoster, setExpandedRoster] = useState<Partial<Record<GameId, boolean>>>({});
  const [editingManualGame, setEditingManualGame] = useState<GameId | null>(null);
  const [manualDraft, setManualDraft] = useState<ManualGameProfile>({
    nickname: '',
    uid: '',
    serverName: 'Asia',
    level: '',
    note: '',
  });

  const visibleGameIds = GAME_ORDER.filter((id) => selectedGames.includes(id));

  const connectedCount = visibleGameIds.filter((id) => {
    const apiProfile = profilesData?.profiles[id];
    if (apiProfile?.status === 'ok') return true;
    const manual = manualProfiles[id];
    return Boolean(manual && (manual.nickname || manual.uid));
  }).length;

  const cooldownRemainingMs =
    profilesData && now > 0
      ? Math.max(0, profilesData.nextAllowedSyncAt - now)
      : 0;
  const inCooldown = cooldownRemainingMs > 0;
  const cooldownMin = Math.ceil(cooldownRemainingMs / 60000);

  const handleCopyUid = async (key: string, uid: string) => {
    try {
      await navigator.clipboard.writeText(uid);
      setCopiedUidKey(key);
      setTimeout(() => {
        setCopiedUidKey((cur) => (cur === key ? null : cur));
      }, 1800);
    } catch {
      // ignore clipboard errors
    }
  };

  const openManualEditor = (gameId: GameId) => {
    const existing = manualProfiles[gameId];
    setManualDraft({
      nickname: existing?.nickname || '',
      uid: existing?.uid || '',
      serverName: existing?.serverName || 'Asia',
      level: existing?.level || '',
      note: existing?.note || '',
    });
    setEditingManualGame(gameId);
  };

  const handleSubmitManual = (e: React.FormEvent, gameId: GameId) => {
    e.preventDefault();
    if (!manualDraft.nickname.trim() && !manualDraft.uid.trim()) return;
    onSaveManualProfile(gameId, manualDraft);
    setEditingManualGame(null);
  };

  const renderProfileCard = (gameId: GameId) => {
    const game = GAMES[gameId];
    const info: GameProfileData | undefined = profilesData?.profiles[gameId];
    const manual = manualProfiles[gameId];
    const isEditingManual = editingManualGame === gameId;
    const isRosterExpanded = Boolean(expandedRoster[gameId]);

    // Mode manual untuk game yang belum ada API resmi (Silver Palace)
    if (info?.status === 'unsupported' || (!info && gameId === 'silver_palace')) {
      return (
        <div
          key={gameId}
          className="relative flex flex-col justify-between gap-3 overflow-hidden rounded-xl border border-slate-800/80 bg-[#151a26] p-3.5"
        >
          <div
            className="pointer-events-none absolute inset-x-0 top-0 h-0.5 opacity-80"
            style={{ backgroundColor: game.accentHex }}
          />

          <div className="flex items-start justify-between gap-2">
            <div className="flex items-center gap-3">
              <ProfileAvatar
                fallbackText={manual?.nickname || game.shortName}
                accentHex={game.accentHex}
              />
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span
                    className={`inline-flex items-center gap-1 rounded border px-1.5 py-0.5 text-[10px] font-semibold ${game.badgeClass}`}
                  >
                    <span className={`h-1.5 w-1.5 rounded-full ${game.dotClass}`} />
                    {game.name}
                  </span>
                  <span className="rounded bg-slate-800/90 px-1.5 py-0.5 text-[10px] text-slate-400">
                    Manual
                  </span>
                </div>
                {manual && (manual.nickname || manual.uid) ? (
                  <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5">
                    <span className="truncate text-sm font-bold text-slate-100">
                      {manual.nickname || 'Player'}
                    </span>
                    {manual.level && (
                      <span className="rounded-md bg-slate-800/90 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-slate-200">
                        Lv.{manual.level}
                      </span>
                    )}
                    {manual.serverName && (
                      <span className="text-[11px] text-slate-400">
                        {manual.serverName}
                      </span>
                    )}
                  </div>
                ) : (
                  <p className="mt-1 text-xs text-slate-400">
                    Belum ada API resmi. Simpan kartu profil manual di sini.
                  </p>
                )}
              </div>
            </div>

            {!isEditingManual && (
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => openManualEditor(gameId)}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-700/80 bg-slate-900/90 px-2 py-1 text-[11px] font-medium text-slate-300 transition hover:border-slate-600 hover:text-white"
                >
                  <Pencil className="h-3 w-3" />
                  {manual ? 'Edit' : 'Isi Profil'}
                </button>
                {manual && (
                  <button
                    type="button"
                    onClick={() => onClearManualProfile(gameId)}
                    aria-label={`Hapus profil manual ${game.name}`}
                    className="rounded-lg border border-slate-800 bg-slate-900/80 p-1 text-slate-400 transition hover:border-rose-500/40 hover:text-rose-300"
                  >
                    <Trash2 className="h-3 w-3" />
                  </button>
                )}
              </div>
            )}
          </div>

          {isEditingManual ? (
            <form
              onSubmit={(e) => handleSubmitManual(e, gameId)}
              className="space-y-2 rounded-lg border border-slate-800 bg-slate-950/60 p-2.5"
            >
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="text"
                  placeholder="Nickname"
                  value={manualDraft.nickname}
                  onChange={(e) =>
                    setManualDraft((d) => ({ ...d, nickname: e.target.value }))
                  }
                  className="rounded-lg border border-slate-700/80 bg-slate-900 px-2.5 py-1.5 text-xs text-slate-100 placeholder:text-slate-500 focus:border-rose-400 focus:outline-none"
                />
                <input
                  type="text"
                  placeholder="UID"
                  value={manualDraft.uid}
                  onChange={(e) =>
                    setManualDraft((d) => ({ ...d, uid: e.target.value }))
                  }
                  className="rounded-lg border border-slate-700/80 bg-slate-900 px-2.5 py-1.5 font-mono text-xs text-slate-100 placeholder:text-slate-500 focus:border-rose-400 focus:outline-none"
                />
                <input
                  type="text"
                  placeholder="Server (cth. Asia)"
                  value={manualDraft.serverName}
                  onChange={(e) =>
                    setManualDraft((d) => ({ ...d, serverName: e.target.value }))
                  }
                  className="rounded-lg border border-slate-700/80 bg-slate-900 px-2.5 py-1.5 text-xs text-slate-100 placeholder:text-slate-500 focus:border-rose-400 focus:outline-none"
                />
                <input
                  type="text"
                  placeholder="Level"
                  value={manualDraft.level}
                  onChange={(e) =>
                    setManualDraft((d) => ({ ...d, level: e.target.value }))
                  }
                  className="rounded-lg border border-slate-700/80 bg-slate-900 px-2.5 py-1.5 font-mono text-xs text-slate-100 placeholder:text-slate-500 focus:border-rose-400 focus:outline-none"
                />
              </div>
              <div className="flex items-center justify-end gap-1.5">
                <button
                  type="button"
                  onClick={() => setEditingManualGame(null)}
                  className="rounded-lg px-2.5 py-1 text-[11px] font-medium text-slate-400 hover:text-slate-200"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="rounded-lg bg-rose-500 px-3 py-1 text-[11px] font-semibold text-white hover:bg-rose-400"
                >
                  Simpan
                </button>
              </div>
            </form>
          ) : (
            manual?.uid && (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => void handleCopyUid(`${gameId}-manual`, manual.uid)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-800 bg-slate-900/90 px-2.5 py-1 font-mono text-[11px] text-slate-300 transition hover:border-slate-700 hover:text-white"
                  title="Klik untuk salin UID"
                >
                  <span>UID {manual.uid}</span>
                  {copiedUidKey === `${gameId}-manual` ? (
                    <Check className="h-3 w-3 text-emerald-400" />
                  ) : (
                    <Copy className="h-3 w-3 text-slate-500" />
                  )}
                </button>
              </div>
            )
          )}
        </div>
      );
    }

    const visibleChars = info?.characters
      ? isRosterExpanded
        ? info.characters
        : info.characters.slice(0, 6)
      : [];

    return (
      <div
        key={gameId}
        className="relative flex flex-col justify-between gap-3 overflow-hidden rounded-xl border border-slate-800/80 bg-[#151a26] p-3.5"
      >
        <div
          className="pointer-events-none absolute inset-x-0 top-0 h-0.5 opacity-85"
          style={{ backgroundColor: game.accentHex }}
        />

        {/* Header Kartu */}
        <div className="flex items-start justify-between gap-2.5">
          <div className="flex min-w-0 items-center gap-3">
            <ProfileAvatar
              avatarUrl={info?.avatarUrl}
              fallbackText={info?.nickname || game.shortName}
              accentHex={game.accentHex}
            />
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-1.5">
                <span
                  className={`inline-flex items-center gap-1 rounded border px-1.5 py-0.5 text-[10px] font-semibold ${game.badgeClass}`}
                >
                  <span className={`h-1.5 w-1.5 rounded-full ${game.dotClass}`} />
                  {game.name}
                </span>

                {info?.status === 'ok' && info.level !== undefined && (
                  <span className="rounded-md bg-slate-800/95 px-1.5 py-0.5 font-mono text-[10px] font-bold text-slate-100">
                    {info.levelLabel || 'Lv.'} {info.level}
                    {info.worldLevel !== undefined ? ` • WL ${info.worldLevel}` : ''}
                  </span>
                )}

                {info?.status === 'unconfigured' && (
                  <span className="rounded bg-slate-800/90 px-1.5 py-0.5 text-[10px] text-slate-400">
                    Belum terhubung
                  </span>
                )}

                {info?.status === 'error' && (
                  <span className="inline-flex items-center gap-1 rounded bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-medium text-amber-300">
                    <AlertTriangle className="h-2.5 w-2.5" />
                    Gagal muat
                  </span>
                )}
              </div>

              {info?.status === 'ok' ? (
                <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5">
                  <h3 className="truncate text-sm font-bold text-slate-100">
                    {info.nickname || 'Unknown Player'}
                  </h3>
                  {info.serverName && (
                    <span className="text-[11px] text-slate-400">
                      {info.serverName}
                    </span>
                  )}
                </div>
              ) : info?.status === 'unconfigured' ? (
                <p className="mt-1 text-[11px] text-slate-500">
                  Isi env{' '}
                  <code className="font-mono text-slate-400">
                    {ENV_HINT_BY_GAME[gameId]}
                  </code>{' '}
                  di Vercel untuk menampilkan profil otomatis.
                </p>
              ) : info?.status === 'error' ? (
                <p className="mt-1 line-clamp-2 text-[11px] text-amber-200/85">
                  {info.errorMessage || 'Tidak dapat memuat profil akun.'}
                </p>
              ) : loading ? (
                <div className="mt-1.5 h-4 w-36 animate-pulse rounded bg-slate-800/70" />
              ) : (
                <p className="mt-1 text-[11px] text-slate-500">
                  {canFetch
                    ? 'Belum ada data profil. Klik Sync Profil untuk memuat.'
                    : 'Klik "Hubungkan Akun" untuk memakai Cookie HoYoLAB / Token SKPORT milikmu.'}
                </p>
              )}
            </div>
          </div>

          {info?.status === 'ok' && info.uid && (
            <button
              type="button"
              onClick={() => void handleCopyUid(gameId, info.uid!)}
              className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-slate-800 bg-slate-900/90 px-2 py-1 font-mono text-[10px] text-slate-300 transition hover:border-slate-700 hover:text-white"
              title="Salin UID"
            >
              <span>{info.uid}</span>
              {copiedUidKey === gameId ? (
                <Check className="h-3 w-3 text-emerald-400" />
              ) : (
                <Copy className="h-3 w-3 text-slate-500" />
              )}
            </button>
          )}
        </div>

        {/* Statistik Utama */}
        {info?.status === 'ok' && info.stats.length > 0 && (
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {info.stats.map((stat) => (
              <div
                key={stat.label}
                className="rounded-lg border border-slate-800/80 bg-slate-900/75 px-2.5 py-1.5"
              >
                <p className="truncate text-[10px] text-slate-400">
                  {stat.label}
                </p>
                <p className="mt-0.5 truncate font-mono text-xs font-bold text-slate-100">
                  {stat.value}
                </p>
              </div>
            ))}
          </div>
        )}

        {/* Peringatan halus jika Battle Chronicle roster gagal (misal CAPTCHA/private) */}
        {info?.status === 'ok' && info.detailWarning && info.characters.length === 0 && (
          <p className="rounded-lg border border-amber-500/25 bg-amber-500/10 px-2.5 py-1.5 text-[10px] text-amber-200/90">
            Roster karakter belum termuat: {info.detailWarning}
          </p>
        )}

        {/* Daftar Karakter / Operator Unggulan */}
        {info?.status === 'ok' && visibleChars.length > 0 && (
          <div className="space-y-2 border-t border-slate-800/70 pt-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wide text-slate-400">
                <Users className="h-3 w-3" />
                {gameId === 'endfield' ? 'Operator Unggulan' : 'Karakter Unggulan'}
                {info.totalCharacters ? ` (${info.totalCharacters})` : ''}
              </span>

              {info.characters.length > 6 && (
                <button
                  type="button"
                  onClick={() =>
                    setExpandedRoster((prev) => ({
                      ...prev,
                      [gameId]: !prev[gameId],
                    }))
                  }
                  className="text-[10px] font-semibold text-sky-400 transition hover:text-sky-300"
                >
                  {isRosterExpanded
                    ? 'Ringkas'
                    : `Lihat Semua (${info.characters.length})`}
                </button>
              )}
            </div>

            <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3">
              {visibleChars.map((ch) => (
                <CharacterAvatar
                  key={ch.id}
                  character={ch}
                  rarityClass={getRarityClasses(ch.rarity)}
                />
              ))}
            </div>
          </div>
        )}
      </div>
    );
  };

  return (
    <section
      id="game-profile-panel"
      aria-labelledby="game-profile-heading"
      className="scroll-mt-24 rounded-2xl border border-slate-800/80 bg-[#11151f] p-4 sm:p-5"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          id="btn-toggle-profile-panel"
          type="button"
          onClick={onToggleExpanded}
          className="flex flex-1 items-center gap-2.5 text-left"
        >
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-sky-500/15 text-sky-300 ring-1 ring-sky-500/30">
            <UserCircle2 className="h-4 w-4" />
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h2
                id="game-profile-heading"
                className="text-sm font-bold text-slate-100"
              >
                Profil In-Game
              </h2>
              <span className="inline-flex items-center gap-1 rounded-full bg-slate-800/90 px-2 py-0.5 text-[10px] font-semibold text-slate-300">
                <Sparkles className="h-2.5 w-2.5 text-sky-400" />
                {connectedCount}/{visibleGameIds.length} Terhubung
              </span>
              {usingPersonalCredentials && (
                <span className="rounded-full bg-emerald-500/15 px-2 py-0.5 text-[10px] font-semibold text-emerald-300">
                  Akun Pribadi
                </span>
              )}
            </div>
            <p className="text-[11px] text-slate-400" suppressHydrationWarning>
              {profilesData?.syncedAt && now > 0
                ? `Sinkronisasi profil terakhir ${formatWibTime(profilesData.syncedAt, now)}`
                : canFetch
                  ? 'Kartu akun, statistik utama, & karakter unggulan dari HoYoLAB dan SKPORT'
                  : 'Hubungkan Cookie HoYoLAB / Token SKPORT milikmu untuk memuat profil in-game'}
            </p>
          </div>
          <span className="ml-auto rounded-lg p-1 text-slate-400 hover:bg-slate-800/70 hover:text-slate-200">
            {expanded ? (
              <ChevronUp className="h-4 w-4" />
            ) : (
              <ChevronDown className="h-4 w-4" />
            )}
          </span>
        </button>

        <div className="flex items-center gap-2">
          <button
            id="btn-connect-accounts"
            type="button"
            onClick={onOpenConnectModal}
            className="inline-flex items-center gap-1.5 rounded-lg border border-sky-500/35 bg-sky-500/10 px-2.5 py-1.5 text-[11px] font-semibold text-sky-200 transition hover:border-sky-400/50 hover:bg-sky-500/20 hover:text-white"
            title="Hubungkan Cookie HoYoLAB & Token SKPORT milikmu sendiri (disimpan lokal di browser)"
          >
            <KeyRound className="h-3.5 w-3.5" />
            <span>
              {usingPersonalCredentials ? 'Kelola Akun' : 'Hubungkan Akun'}
            </span>
          </button>

          {canFetch && (
            <button
              id="btn-refresh-profiles"
              type="button"
              disabled={loading || inCooldown}
              onClick={() => void onRefresh(true)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700/80 bg-slate-900 px-2.5 py-1.5 text-[11px] font-semibold text-slate-200 transition hover:border-sky-500/40 hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-55"
              title={
                inCooldown
                  ? `Cooldown anti-CAPTCHA aktif (${cooldownMin} menit lagi)`
                  : 'Perbarui profil in-game dari HoYoLAB & SKPORT'
              }
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`}
              />
              <span>
                {loading
                  ? 'Memuat...'
                  : inCooldown
                    ? `Tunggu ${cooldownMin}m`
                    : 'Sync Profil'}
              </span>
            </button>
          )}
        </div>
      </div>

      {error && (
        <div
          role="alert"
          className="mt-3 rounded-xl border border-amber-500/35 bg-amber-500/10 px-3 py-2 text-xs text-amber-200"
        >
          {error}
        </div>
      )}

      {expanded && (
        <div className="mt-4 grid grid-cols-1 gap-3.5 lg:grid-cols-2">
          {visibleGameIds.map((gameId) => renderProfileCard(gameId))}
        </div>
      )}
    </section>
  );
}
