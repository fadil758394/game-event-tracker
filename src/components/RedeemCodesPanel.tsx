'use client';

import { FormEvent, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  ExternalLink,
  CalendarCheck2,
  Gift,
  Loader2,
  Plus,
  Trash2,
  X,
  Zap,
} from 'lucide-react';
import { isFirebaseConfigured } from '@/lib/firebase';
import { GAME_ORDER, GAMES, buildRedeemUrl } from '@/lib/games';
import type {
  HoYoCheckInResult,
  HoYoRedeemItemResult,
} from '@/lib/sync/hoyoAutomation';
import { UserSyncCredentials } from '@/lib/sync/userCredentials';
import {
  formatWibDateTime,
  fromWibDateTimeInput,
  getCountdown,
} from '@/lib/time';
import { GameId, RedeemCode, RedeemCodeFormValues } from '@/types/event';

interface RedeemCodesPanelProps {
  codes: RedeemCode[];
  selectedGames: GameId[];
  now: number;
  error: string | null;
  user?: User | null;
  canSyncCloud?: boolean;
  userCredentials?: UserSyncCredentials;
  onAddCode: (values: RedeemCodeFormValues) => Promise<void>;
  onToggleClaimed: (item: RedeemCode) => Promise<void>;
  onDeleteCode: (id: string) => Promise<void>;
}

export function RedeemCodesPanel({
  codes,
  selectedGames,
  now,
  error,
  user,
  canSyncCloud,
  userCredentials,
  onAddCode,
  onToggleClaimed,
  onDeleteCode,
}: RedeemCodesPanelProps) {
  const [expanded, setExpanded] = useState(false);
  const [redeemingIds, setRedeemingIds] = useState<string[]>([]);
  const [autoRedeemFeedback, setAutoRedeemFeedback] = useState<
    Record<string, HoYoRedeemItemResult>
  >({});
  const [autoActionError, setAutoActionError] = useState<string | null>(null);
  const [checkingIn, setCheckingIn] = useState(false);
  const [checkInResults, setCheckInResults] = useState<HoYoCheckInResult[] | null>(
    null
  );
  const [formOpen, setFormOpen] = useState(false);
  const [showClaimed, setShowClaimed] = useState(true);
  const [autoMarkClaimed, setAutoMarkClaimed] = useState(true);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const [gameId, setGameId] = useState<GameId>(selectedGames[0] ?? 'genshin');
  const [codeInput, setCodeInput] = useState('');
  const [rewardsInput, setRewardsInput] = useState('');
  const [expiresInput, setExpiresInput] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const filtered = codes.filter((c) => {
    if (!selectedGames.includes(c.gameId)) return false;
    if (!showClaimed && c.claimed) return false;
    return true;
  });

  const unclaimedActive = codes.filter(
    (c) =>
      selectedGames.includes(c.gameId) &&
      !c.claimed &&
      (!c.expiresAt || c.expiresAt > now)
  );
  const unclaimedCount = unclaimedActive.length;
  const quickClaimableCodes = unclaimedActive.filter((c) =>
    GAMES[c.gameId].redeemUrlBase.endsWith('=')
  );
  const hoyoAutoClaimableCodes = unclaimedActive.filter(
    (c) => c.gameId === 'genshin' || c.gameId === 'hsr'
  );
  const usingPersonalHoYoCookie = Boolean(userCredentials?.hoyolabCookie?.trim());
  const usingPersonalSkportToken = Boolean(
    userCredentials?.skportAccountToken?.trim()
  );
  const usingPersonalCheckInCreds =
    usingPersonalHoYoCookie || usingPersonalSkportToken;
  const canUseHoYoAuto =
    usingPersonalHoYoCookie ||
    (isFirebaseConfigured ? Boolean(canSyncCloud && user) : true);
  const canUseDailyCheckIn =
    usingPersonalCheckInCreds ||
    (isFirebaseConfigured ? Boolean(canSyncCloud && user) : true);

  const buildAuthHeaders = async (
    usePersonalCreds = usingPersonalHoYoCookie
  ): Promise<Record<string, string>> => {
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      Accept: 'application/json',
    };
    if (!usePersonalCreds && isFirebaseConfigured && user) {
      const idToken = await user.getIdToken();
      headers.Authorization = `Bearer ${idToken}`;
    }
    return headers;
  };

  const handleAutoRedeem = async (targetItems: RedeemCode[]) => {
    const batch = targetItems
      .filter((c) => c.gameId === 'genshin' || c.gameId === 'hsr')
      .slice(0, 5);
    if (batch.length === 0 || redeemingIds.length > 0) return;

    setAutoActionError(null);
    setRedeemingIds(batch.map((b) => b.id));
    try {
      const headers = await buildAuthHeaders();
      const res = await fetch('/api/hoyo-redeem', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          items: batch.map((b) => ({
            id: b.id,
            gameId: b.gameId,
            code: b.code,
          })),
          userCredentials: usingPersonalHoYoCookie ? userCredentials : undefined,
        }),
        cache: 'no-store',
      });
      const json = (await res.json()) as {
        results?: HoYoRedeemItemResult[];
        error?: string;
      };
      if (!res.ok) {
        throw new Error(json.error || `Gagal Auto-Redeem (HTTP ${res.status})`);
      }

      const list = Array.isArray(json.results) ? json.results : [];
      setAutoRedeemFeedback((prev) => {
        const next = { ...prev };
        for (const r of list) {
          if (r.id) next[r.id] = r;
        }
        return next;
      });

      for (const r of list) {
        if (!r.markAsClaimed || !r.id) continue;
        const matched = batch.find((b) => b.id === r.id);
        if (matched && !matched.claimed) {
          void onToggleClaimed(matched);
        }
      }
    } catch (err) {
      setAutoActionError(
        err instanceof Error ? err.message : 'Gagal menjalankan Auto-Redeem.'
      );
    } finally {
      setRedeemingIds([]);
    }
  };

  const handleDailyCheckIn = async () => {
    if (checkingIn) return;
    setAutoActionError(null);
    setCheckingIn(true);
    try {
      const headers = await buildAuthHeaders(usingPersonalCheckInCreds);
      const res = await fetch('/api/hoyo-checkin', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          userCredentials: usingPersonalCheckInCreds ? userCredentials : undefined,
        }),
        cache: 'no-store',
      });
      const json = (await res.json()) as {
        results?: HoYoCheckInResult[];
        error?: string;
      };
      if (!res.ok) {
        throw new Error(json.error || `Gagal Daily Check-In (HTTP ${res.status})`);
      }
      setCheckInResults(Array.isArray(json.results) ? json.results : []);
    } catch (err) {
      setAutoActionError(
        err instanceof Error ? err.message : 'Gagal menjalankan Daily Check-In.'
      );
    } finally {
      setCheckingIn(false);
    }
  };

  const handleCopy = async (item: RedeemCode) => {
    try {
      await navigator.clipboard.writeText(item.code);
      setCopiedId(item.id);
      setTimeout(() => setCopiedId((prev) => (prev === item.id ? null : prev)), 1800);
    } catch {
      // Clipboard API unavailable
    }
  };

  const handleClaimAll = () => {
    const batch = quickClaimableCodes.slice(0, 5);
    for (const item of batch) {
      const href =
        item.sourceUrl?.trim() || buildRedeemUrl(item.gameId, item.code);
      window.open(href, '_blank', 'noopener,noreferrer');
      if (autoMarkClaimed && !item.claimed) {
        void onToggleClaimed(item);
      }
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setFormError(null);

    const parsedCodes = Array.from(
      new Set(
        codeInput
          .split(/[\s,;]+/)
          .map((c) => c.trim().toUpperCase())
          .filter((c) => c.length >= 3 && c.length <= 64)
      )
    ).slice(0, 10);

    if (parsedCodes.length === 0) {
      setFormError('Minimal 1 kode redeem valid wajib diisi.');
      return;
    }

    let expiresAt: number | null = null;
    if (expiresInput.trim()) {
      const parsed = fromWibDateTimeInput(expiresInput);
      if (!Number.isFinite(parsed)) {
        setFormError('Format tanggal kedaluwarsa tidak valid.');
        return;
      }
      expiresAt = parsed;
    }

    try {
      setSubmitting(true);
      const existingSet = new Set(
        codes
          .filter((c) => c.gameId === gameId)
          .map((c) => c.code.trim().toUpperCase())
      );
      const toCreate = parsedCodes.filter((c) => !existingSet.has(c));
      if (toCreate.length === 0) {
        setFormError('Semua kode tersebut sudah ada di daftar.');
        return;
      }
      for (const normalized of toCreate) {
        await onAddCode({
          gameId,
          code: normalized,
          rewards: rewardsInput.trim() || 'Hadiah in-game',
          expiresAt,
          sourceUrl: buildRedeemUrl(gameId, normalized),
        });
      }
      setCodeInput('');
      setRewardsInput('');
      setExpiresInput('');
      setFormOpen(false);
    } catch (err) {
      setFormError(
        err instanceof Error ? err.message : 'Gagal menyimpan kode redeem.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <section
      aria-labelledby="redeem-codes-heading"
      className="rounded-2xl border border-slate-800/80 bg-[#11151f] p-4 sm:p-5"
    >
      <div
        className={`flex flex-wrap items-center justify-between gap-3 ${
          expanded ? 'mb-4' : ''
        }`}
      >
        <button
          type="button"
          onClick={() => setExpanded((v) => !v)}
          aria-expanded={expanded}
          className="flex min-w-0 flex-1 items-center gap-2.5 text-left"
        >
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-amber-500/15 text-amber-300">
            <Gift className="h-4 w-4" />
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h2
                id="redeem-codes-heading"
                className="text-sm font-bold tracking-tight text-slate-100 sm:text-base"
              >
                Redeem Code Tracker
              </h2>
              {unclaimedCount > 0 ? (
                <span className="rounded-full bg-amber-500/20 px-2 py-0.5 font-mono text-[10px] font-bold text-amber-300">
                  {unclaimedCount} belum diklaim
                </span>
              ) : (
                <span className="rounded-full bg-emerald-500/15 px-2 py-0.5 font-mono text-[10px] font-medium text-emerald-300">
                  Semua diklaim
                </span>
              )}
            </div>
            <p className="text-xs text-slate-400">
              1-klik salin &amp; klaim, atau paste beberapa kode livestream sekaligus
            </p>
          </div>
        </button>

        <div className="flex flex-wrap items-center gap-2">
          {expanded && (
            <>
              <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-800 bg-slate-900/80 px-2.5 py-1.5 text-[11px] text-slate-300">
                <input
                  type="checkbox"
                  checked={autoMarkClaimed}
                  onChange={(e) => setAutoMarkClaimed(e.target.checked)}
                  className="h-3.5 w-3.5 accent-emerald-400"
                />
                <span>Auto-tandai saat klaim</span>
              </label>

              {canUseDailyCheckIn && (
                <button
                  type="button"
                  disabled={checkingIn}
                  onClick={handleDailyCheckIn}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-500/35 bg-emerald-500/15 px-2.5 py-1.5 text-xs font-semibold text-emerald-200 transition hover:bg-emerald-500/25 disabled:opacity-50"
                  title="Klaim Daily Check-In (Genshin, HSR & Endfield) sekarang"
                >
                  {checkingIn ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <CalendarCheck2 className="h-3.5 w-3.5" />
                  )}
                  <span>Daily Check-In</span>
                </button>
              )}

              {canUseHoYoAuto && hoyoAutoClaimableCodes.length > 0 && (
                <button
                  type="button"
                  disabled={redeemingIds.length > 0}
                  onClick={() => handleAutoRedeem(hoyoAutoClaimableCodes)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-purple-500/40 bg-purple-500/15 px-2.5 py-1.5 text-xs font-semibold text-purple-200 transition hover:bg-purple-500/25 disabled:opacity-50"
                  title="Klaim otomatis hingga 5 kode Genshin/HSR langsung lewat API HoYoverse (jeda 5 detik/kode)"
                >
                  {redeemingIds.length > 0 ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Zap className="h-3.5 w-3.5" />
                  )}
                  <span>
                    Auto-Redeem ({Math.min(5, hoyoAutoClaimableCodes.length)})
                  </span>
                </button>
              )}

              {quickClaimableCodes.length > 1 && (
                <button
                  type="button"
                  onClick={handleClaimAll}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-sky-500/35 bg-sky-500/10 px-2.5 py-1.5 text-xs font-semibold text-sky-300 transition hover:bg-sky-500/20"
                  title="Buka tab klaim resmi untuk maksimal 5 kode belum diklaim sekaligus"
                >
                  <ExternalLink className="h-3.5 w-3.5" />
                  <span>
                    Buka Tab ({Math.min(5, quickClaimableCodes.length)})
                  </span>
                </button>
              )}

              <button
                type="button"
                onClick={() => setShowClaimed((v) => !v)}
                className="rounded-lg border border-slate-800 bg-slate-900 px-2.5 py-1.5 text-xs font-medium text-slate-300 transition hover:border-slate-700 hover:text-white"
              >
                {showClaimed ? 'Sembunyikan diklaim' : 'Tampilkan diklaim'}
              </button>

              <button
                id="btn-add-redeem-code"
                type="button"
                onClick={() => setFormOpen((v) => !v)}
                className="inline-flex items-center gap-1.5 rounded-lg bg-amber-500/20 px-3 py-1.5 text-xs font-semibold text-amber-200 ring-1 ring-amber-400/35 transition hover:bg-amber-500/30"
              >
                {formOpen ? <X className="h-3.5 w-3.5" /> : <Plus className="h-3.5 w-3.5" />}
                <span>{formOpen ? 'Tutup Form' : 'Tambah Kode'}</span>
              </button>
            </>
          )}

          <button
            id="btn-toggle-redeem-codes"
            type="button"
            onClick={() => setExpanded((v) => !v)}
            aria-expanded={expanded}
            aria-label={expanded ? 'Lipat Redeem Code Tracker' : 'Buka Redeem Code Tracker'}
            className="inline-flex items-center gap-1 rounded-lg border border-slate-800 bg-slate-900 px-2.5 py-1.5 text-xs font-medium text-slate-300 transition hover:border-slate-700 hover:text-white"
          >
            <span>{expanded ? 'Lipat' : 'Buka'}</span>
            {expanded ? (
              <ChevronUp className="h-3.5 w-3.5" />
            ) : (
              <ChevronDown className="h-3.5 w-3.5" />
            )}
          </button>
        </div>
      </div>

      {expanded && (
        <>

      {error && (
        <div
          role="alert"
          className="mb-3 rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-200"
        >
          {error}
        </div>
      )}

      {autoActionError && (
        <div
          role="alert"
          className="mb-3 flex items-start justify-between gap-2 rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-200"
        >
          <span>{autoActionError}</span>
          <button
            type="button"
            onClick={() => setAutoActionError(null)}
            aria-label="Tutup pesan error"
            className="shrink-0 text-rose-300 transition hover:text-white"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {checkInResults && checkInResults.length > 0 && (
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-xs text-emerald-100">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
            {checkInResults.map((res) => (
              <span key={res.gameId} className="inline-flex items-center gap-1.5">
                <span className="font-semibold">{res.gameLabel}:</span>
                <span className="text-emerald-200/90">{res.message}</span>
              </span>
            ))}
          </div>
          <button
            type="button"
            onClick={() => setCheckInResults(null)}
            aria-label="Tutup hasil check-in"
            className="shrink-0 text-emerald-300 transition hover:text-white"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {formOpen && (
        <form
          onSubmit={handleSubmit}
          className="mb-4 space-y-3 rounded-xl border border-slate-800 bg-[#0c1018] p-3.5"
        >
          {formError && (
            <p className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-2.5 py-1.5 text-xs text-rose-200">
              {formError}
            </p>
          )}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <label className="mb-1 block text-[11px] font-medium text-slate-400">
                Game
              </label>
              <select
                value={gameId}
                onChange={(e) => setGameId(e.target.value as GameId)}
                className="w-full rounded-lg border border-slate-800 bg-slate-950 px-2.5 py-2 text-xs text-slate-100 outline-none focus:border-amber-400/60"
              >
                {GAME_ORDER.map((id) => (
                  <option key={id} value={id}>
                    {GAMES[id].name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-[11px] font-medium text-slate-400">
                Kode Redeem (bisa paste banyak kode)
              </label>
              <input
                type="text"
                required
                maxLength={400}
                value={codeInput}
                onChange={(e) => setCodeInput(e.target.value.toUpperCase())}
                placeholder="Mis. CODE1, CODE2, CODE3"
                className="w-full rounded-lg border border-slate-800 bg-slate-950 px-2.5 py-2 font-mono text-xs text-slate-100 placeholder:text-slate-600 outline-none focus:border-amber-400/60"
              />
            </div>

            <div>
              <label className="mb-1 block text-[11px] font-medium text-slate-400">
                Hadiah / Catatan
              </label>
              <input
                type="text"
                maxLength={200}
                value={rewardsInput}
                onChange={(e) => setRewardsInput(e.target.value)}
                placeholder="Mis. 100 Primogem + 10 Ore"
                className="w-full rounded-lg border border-slate-800 bg-slate-950 px-2.5 py-2 text-xs text-slate-100 placeholder:text-slate-600 outline-none focus:border-amber-400/60"
              />
            </div>

            <div>
              <label className="mb-1 block text-[11px] font-medium text-slate-400">
                Kedaluwarsa (WIB, opsional)
              </label>
              <input
                type="datetime-local"
                value={expiresInput}
                onChange={(e) => setExpiresInput(e.target.value)}
                className="w-full rounded-lg border border-slate-800 bg-slate-950 px-2.5 py-2 text-xs text-slate-100 outline-none focus:border-amber-400/60"
              />
            </div>
          </div>

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={submitting}
              className="rounded-lg bg-amber-400 px-4 py-1.5 text-xs font-semibold text-slate-950 transition hover:bg-amber-300 disabled:opacity-50"
            >
              {submitting ? 'Menyimpan...' : 'Simpan Kode'}
            </button>
          </div>
        </form>
      )}

      {filtered.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-800 bg-[#0c1018]/60 px-4 py-6 text-center text-xs text-slate-500">
          Belum ada kode redeem untuk filter game saat ini. Klik{' '}
          <strong className="text-slate-300">Tambah Kode</strong> saat ada livestream atau pengumuman baru.
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-2.5 md:grid-cols-2">
          {filtered.map((item) => {
            const game = GAMES[item.gameId];
            const isExpired =
              item.expiresAt !== null && now > 0 && item.expiresAt <= now;
            const countdown =
              item.expiresAt !== null && now > 0
                ? getCountdown(item.expiresAt, now)
                : null;
            const redeemHref =
              item.sourceUrl?.trim() || buildRedeemUrl(item.gameId, item.code);

            return (
              <div
                key={item.id}
                className={`flex flex-col justify-between gap-2.5 rounded-xl border p-3.5 transition ${
                  item.claimed || isExpired
                    ? 'border-slate-800/70 bg-[#0c1018]/60 opacity-70'
                    : 'border-slate-800 bg-[#151a26]'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span
                        className={`inline-flex items-center gap-1 rounded border px-1.5 py-0.5 text-[10px] font-semibold ${game.badgeClass}`}
                      >
                        <span className={`h-1.5 w-1.5 rounded-full ${game.dotClass}`} />
                        {game.shortName}
                      </span>
                      {item.id.startsWith('auto_') && (
                        <span className="rounded border border-emerald-500/30 bg-emerald-500/10 px-1.5 py-0.5 text-[10px] font-medium text-emerald-300">
                          Auto
                        </span>
                      )}
                      {isExpired ? (
                        <span className="rounded bg-rose-500/15 px-1.5 py-0.5 text-[10px] font-medium text-rose-300">
                          Kedaluwarsa
                        </span>
                      ) : countdown ? (
                        <span
                          className={`rounded px-1.5 py-0.5 font-mono text-[10px] font-medium ${
                            countdown.urgency === 'critical'
                              ? 'bg-rose-500/20 text-rose-300'
                              : 'bg-slate-800 text-slate-300'
                          }`}
                          title={
                            item.expiresAt
                              ? formatWibDateTime(item.expiresAt)
                              : undefined
                          }
                          suppressHydrationWarning
                        >
                          {countdown.label}
                        </span>
                      ) : (
                        <span className="rounded bg-slate-800/80 px-1.5 py-0.5 text-[10px] text-slate-400">
                          Tanpa batas / belum pasti
                        </span>
                      )}
                    </div>

                    <p
                      className={`mt-2 font-mono text-sm font-bold tracking-wider ${
                        item.claimed
                          ? 'text-slate-400 line-through'
                          : 'text-slate-100'
                      }`}
                    >
                      {item.code}
                    </p>
                    <p className="mt-0.5 text-xs text-slate-400">
                      {item.rewards}
                    </p>
                    {autoRedeemFeedback[item.id] && (
                      <p
                        className={`mt-1.5 rounded-md border px-2 py-1 text-[11px] font-medium ${
                          autoRedeemFeedback[item.id].markAsClaimed
                            ? 'border-emerald-500/35 bg-emerald-500/10 text-emerald-200'
                            : 'border-amber-500/35 bg-amber-500/10 text-amber-200'
                        }`}
                      >
                        {autoRedeemFeedback[item.id].message}
                      </p>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={() => onDeleteCode(item.id)}
                    aria-label={`Hapus kode ${item.code}`}
                    className="rounded-lg p-1.5 text-slate-500 transition hover:bg-rose-500/15 hover:text-rose-300"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>

                <div className="flex flex-wrap items-center gap-2 border-t border-slate-800/70 pt-2.5">
                  <button
                    type="button"
                    onClick={() => handleCopy(item)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700/80 bg-slate-900 px-2.5 py-1 text-[11px] font-medium text-slate-200 transition hover:border-slate-600 hover:bg-slate-800"
                  >
                    {copiedId === item.id ? (
                      <>
                        <Check className="h-3 w-3 text-emerald-400" />
                        <span className="text-emerald-300">Tersalin</span>
                      </>
                    ) : (
                      <>
                        <Copy className="h-3 w-3" />
                        <span>Salin</span>
                      </>
                    )}
                  </button>

                  {canUseHoYoAuto &&
                    !item.claimed &&
                    !isExpired &&
                    (item.gameId === 'genshin' || item.gameId === 'hsr') && (
                      <button
                        type="button"
                        disabled={redeemingIds.length > 0}
                        onClick={() => handleAutoRedeem([item])}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-purple-500/40 bg-purple-500/15 px-2.5 py-1 text-[11px] font-semibold text-purple-200 transition hover:bg-purple-500/25 disabled:opacity-50"
                      >
                        {redeemingIds.includes(item.id) ? (
                          <Loader2 className="h-3 w-3 animate-spin" />
                        ) : (
                          <Zap className="h-3 w-3" />
                        )}
                        <span>Auto-Redeem</span>
                      </button>
                    )}

                  <a
                    href={redeemHref}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={() => {
                      void handleCopy(item);
                      if (autoMarkClaimed && !item.claimed) {
                        void onToggleClaimed(item);
                      }
                    }}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-sky-500/35 bg-sky-500/10 px-2.5 py-1 text-[11px] font-medium text-sky-300 transition hover:bg-sky-500/20"
                  >
                    <ExternalLink className="h-3 w-3" />
                    <span>Salin &amp; Klaim</span>
                  </a>

                  <button
                    type="button"
                    onClick={() => onToggleClaimed(item)}
                    className={`ml-auto inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[11px] font-semibold transition ${
                      item.claimed
                        ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300'
                        : 'border-slate-700 bg-slate-900 text-slate-300 hover:border-emerald-500/40 hover:text-emerald-200'
                    }`}
                  >
                    <Check className="h-3 w-3" />
                    <span>{item.claimed ? 'Sudah Diklaim' : 'Tandai Diklaim'}</span>
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
        </>
      )}
    </section>
  );
}
