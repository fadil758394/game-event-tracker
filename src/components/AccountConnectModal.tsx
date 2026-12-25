'use client';

import { FormEvent, useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  Eye,
  EyeOff,
  KeyRound,
  ShieldCheck,
  Trash2,
  X,
} from 'lucide-react';
import {
  UserSyncCredentials,
  hasAnyUserSyncCredentials,
} from '@/lib/sync/userCredentials';

interface AccountConnectModalProps {
  initialCredentials: UserSyncCredentials;
  isOwner: boolean;
  onSave: (creds: UserSyncCredentials) => void;
  onClear: () => void;
  onClose: () => void;
}

export function AccountConnectModal({
  initialCredentials,
  isOwner,
  onSave,
  onClear,
  onClose,
}: AccountConnectModalProps) {
  const [hoyolabCookie, setHoyolabCookie] = useState(
    initialCredentials.hoyolabCookie || ''
  );
  const [genshinUid, setGenshinUid] = useState(
    initialCredentials.genshinUid || ''
  );
  const [hsrUid, setHsrUid] = useState(initialCredentials.hsrUid || '');
  const [skportToken, setSkportToken] = useState(
    initialCredentials.skportAccountToken || ''
  );
  const [skportRole, setSkportRole] = useState(
    initialCredentials.skportGameRole || ''
  );
  const [showSecrets, setShowSecrets] = useState(false);
  const [guideOpen, setGuideOpen] = useState(false);

  const hasSaved = hasAnyUserSyncCredentials(initialCredentials);

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    onSave({
      hoyolabCookie: hoyolabCookie.trim() || undefined,
      genshinUid: genshinUid.trim() || undefined,
      hsrUid: hsrUid.trim() || undefined,
      skportAccountToken: skportToken.trim() || undefined,
      skportGameRole: skportRole.trim() || undefined,
    });
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="connect-account-title"
    >
      <div className="flex max-h-[90vh] w-full max-w-lg flex-col overflow-hidden rounded-2xl border border-slate-800 bg-[#11151f] shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-800/80 px-5 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-sky-500/15 text-sky-300 ring-1 ring-sky-500/30">
              <KeyRound className="h-4 w-4" />
            </div>
            <div>
              <h2
                id="connect-account-title"
                className="text-sm font-bold text-slate-100"
              >
                Hubungkan Akun HoYoLAB &amp; SKPORT
              </h2>
              <p className="text-[11px] text-slate-400">
                Muat profil in-game, daftar karakter, &amp; stamina akunmu sendiri
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup modal koneksi akun"
            className="rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-800 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form
          onSubmit={handleSubmit}
          className="space-y-4 overflow-y-auto px-5 py-4"
        >
          <div className="flex items-start gap-2 rounded-xl border border-emerald-500/25 bg-emerald-500/10 p-3 text-[11px] leading-relaxed text-emerald-100/90">
            <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-300" />
            <div>
              <p className="font-semibold text-emerald-200">
                Privasi Terjaga (Disimpan Lokal di Browser Kamu)
              </p>
              <p className="mt-0.5 text-emerald-100/80">
                Cookie HoYoLAB &amp; token SKPORT hanya disimpan di{' '}
                <code className="font-mono">localStorage</code> perangkat ini dan
                tidak pernah disimpan ke database/server.
                {isOwner &&
                  ' Sebagai owner, kosongkan form ini jika ingin memakai env server Vercel.'}
              </p>
            </div>
          </div>

          {/* Panduan Singkat */}
          <div className="rounded-xl border border-slate-800 bg-[#0c1018]">
            <button
              type="button"
              onClick={() => setGuideOpen((v) => !v)}
              className="flex w-full items-center justify-between px-3.5 py-2.5 text-left text-xs font-semibold text-slate-200 hover:text-white"
            >
              <span>Cara mengambil Cookie HoYoLAB &amp; Token SKPORT</span>
              {guideOpen ? (
                <ChevronUp className="h-4 w-4 text-slate-400" />
              ) : (
                <ChevronDown className="h-4 w-4 text-slate-400" />
              )}
            </button>
            {guideOpen && (
              <div className="space-y-2 border-t border-slate-800/80 px-3.5 py-3 text-[11px] leading-relaxed text-slate-300">
                <div>
                  <p className="font-semibold text-sky-300">
                    1. HoYoLAB (Genshin Impact &amp; Honkai: Star Rail):
                  </p>
                  <p className="mt-0.5 text-slate-400">
                    Login di{' '}
                    <a
                      href="https://www.hoyolab.com/"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-sky-400 underline"
                    >
                      hoyolab.com
                    </a>{' '}
                    → buka DevTools (F12) → tab <strong>Application</strong> →{' '}
                    <strong>Cookies</strong> → salin nilai{' '}
                    <code className="font-mono text-slate-200">ltuid_v2</code>{' '}
                    dan{' '}
                    <code className="font-mono text-slate-200">ltoken_v2</code>{' '}
                    (format:{' '}
                    <code className="font-mono text-slate-200">
                      ltuid_v2=...; ltoken_v2=...
                    </code>
                    ). Pastikan <em>Battle Chronicle</em> &amp;{' '}
                    <em>Real-Time Notes</em> aktif di aplikasi HoYoLAB.
                  </p>
                </div>
                <div>
                  <p className="font-semibold text-amber-300">
                    2. SKPORT (Arknights: Endfield):
                  </p>
                  <p className="mt-0.5 text-slate-400">
                    Login di{' '}
                    <a
                      href="https://game.skport.com/endfield/sign-in"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-amber-400 underline"
                    >
                      game.skport.com
                    </a>{' '}
                    → buka DevTools (F12) → tab <strong>Application</strong> →{' '}
                    <strong>Cookies</strong> → salin nilai{' '}
                    <code className="font-mono text-slate-200">
                      ACCOUNT_TOKEN
                    </code>
                    .
                  </p>
                </div>
              </div>
            )}
          </div>

          <div className="flex items-center justify-end">
            <button
              type="button"
              onClick={() => setShowSecrets((v) => !v)}
              className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-400 hover:text-slate-200"
            >
              {showSecrets ? (
                <EyeOff className="h-3.5 w-3.5" />
              ) : (
                <Eye className="h-3.5 w-3.5" />
              )}
              <span>{showSecrets ? 'Sembunyikan token' : 'Tampilkan token'}</span>
            </button>
          </div>

          {/* HoYoLAB Section */}
          <div className="space-y-2.5 rounded-xl border border-slate-800/90 bg-[#151a26] p-3.5">
            <p className="text-xs font-bold text-sky-300">
              HoYoLAB (Genshin Impact &amp; Honkai: Star Rail)
            </p>
            <div>
              <label className="mb-1 block text-[11px] text-slate-400">
                HoYoLAB Cookie (ltuid_v2 &amp; ltoken_v2)
              </label>
              <input
                type={showSecrets ? 'text' : 'password'}
                value={hoyolabCookie}
                onChange={(e) => setHoyolabCookie(e.target.value)}
                placeholder="ltuid_v2=123456; ltoken_v2=v2_..."
                className="w-full rounded-lg border border-slate-700/80 bg-slate-950 px-3 py-2 font-mono text-xs text-slate-100 placeholder:text-slate-600 focus:border-sky-500/60 focus:outline-none"
              />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="mb-1 block text-[10px] text-slate-400">
                  UID Genshin (opsional)
                </label>
                <input
                  type="text"
                  value={genshinUid}
                  onChange={(e) => setGenshinUid(e.target.value)}
                  placeholder="Auto dari cookie"
                  className="w-full rounded-lg border border-slate-700/80 bg-slate-950 px-2.5 py-1.5 font-mono text-xs text-slate-100 placeholder:text-slate-600 focus:border-sky-500/60 focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-[10px] text-slate-400">
                  UID HSR (opsional)
                </label>
                <input
                  type="text"
                  value={hsrUid}
                  onChange={(e) => setHsrUid(e.target.value)}
                  placeholder="Auto dari cookie"
                  className="w-full rounded-lg border border-slate-700/80 bg-slate-950 px-2.5 py-1.5 font-mono text-xs text-slate-100 placeholder:text-slate-600 focus:border-sky-500/60 focus:outline-none"
                />
              </div>
            </div>
          </div>

          {/* SKPORT Section */}
          <div className="space-y-2.5 rounded-xl border border-slate-800/90 bg-[#151a26] p-3.5">
            <p className="text-xs font-bold text-amber-300">
              SKPORT (Arknights: Endfield)
            </p>
            <div>
              <label className="mb-1 block text-[11px] text-slate-400">
                SKPORT ACCOUNT_TOKEN
              </label>
              <input
                type={showSecrets ? 'text' : 'password'}
                value={skportToken}
                onChange={(e) => setSkportToken(e.target.value)}
                placeholder="Tempel nilai cookie ACCOUNT_TOKEN..."
                className="w-full rounded-lg border border-slate-700/80 bg-slate-950 px-3 py-2 font-mono text-xs text-slate-100 placeholder:text-slate-600 focus:border-amber-500/60 focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block text-[10px] text-slate-400">
                SKPORT Game Role (opsional, cth. 3_roleId_serverId)
              </label>
              <input
                type="text"
                value={skportRole}
                onChange={(e) => setSkportRole(e.target.value)}
                placeholder="Auto dari binding akun SKPORT"
                className="w-full rounded-lg border border-slate-700/80 bg-slate-950 px-2.5 py-1.5 font-mono text-xs text-slate-100 placeholder:text-slate-600 focus:border-amber-500/60 focus:outline-none"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-800/80 pt-3">
            {hasSaved ? (
              <button
                type="button"
                onClick={() => {
                  onClear();
                  onClose();
                }}
                className="inline-flex items-center gap-1.5 rounded-lg border border-rose-500/35 bg-rose-500/10 px-3 py-2 text-xs font-semibold text-rose-200 transition hover:bg-rose-500/20"
              >
                <Trash2 className="h-3.5 w-3.5" />
                Putuskan Akun
              </button>
            ) : (
              <span />
            )}

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="rounded-lg px-3 py-2 text-xs font-medium text-slate-400 hover:text-slate-200"
              >
                Batal
              </button>
              <button
                type="submit"
                className="rounded-lg bg-sky-500 px-4 py-2 text-xs font-semibold text-slate-950 transition hover:bg-sky-400"
              >
                Simpan &amp; Sync
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
