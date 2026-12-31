'use client';

import { useEffect, useId, useState } from 'react';
import { Plus, Save, Trash2, Users, X } from 'lucide-react';
import { GAMES } from '@/lib/games';
import { META_TIERS, slugifyMetaId } from '@/lib/metaGuides';
import {
  GameId,
  MetaTeamEntry,
  MetaTeamMember,
  MetaTier,
} from '@/types/event';

interface MetaTeamModalProps {
  gameId: GameId;
  team: MetaTeamEntry | null;
  onSave: (team: MetaTeamEntry) => Promise<void>;
  onDelete?: (teamId: string) => Promise<void>;
  onClose: () => void;
}

export function MetaTeamModal({
  gameId,
  team,
  onSave,
  onDelete,
  onClose,
}: MetaTeamModalProps) {
  const game = GAMES[gameId];

  const [name, setName] = useState(team?.name ?? '');
  const [tier, setTier] = useState<MetaTier>(team?.tier ?? 'T0');
  const [archetype, setArchetype] = useState(team?.archetype ?? '');
  const [members, setMembers] = useState<MetaTeamMember[]>(
    team?.members && team.members.length > 0
      ? team.members
      : [
          { name: '', role: 'Main DPS' },
          { name: '', role: 'Sub-DPS' },
          { name: '', role: 'Support' },
          { name: '', role: 'Sustain' },
        ]
  );
  const [substitutes, setSubstitutes] = useState(team?.substitutes ?? '');
  const [notes, setNotes] = useState(team?.notes ?? '');
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const updateMember = (
    index: number,
    field: keyof MetaTeamMember,
    value: string
  ) => {
    setMembers((prev) =>
      prev.map((m, idx) => (idx === index ? { ...m, [field]: value } : m))
    );
  };

  const addSlot = () => {
    if (members.length >= 4) return;
    setMembers((prev) => [...prev, { name: '', role: 'Support' }]);
  };

  const removeSlot = (index: number) => {
    if (members.length <= 1) return;
    setMembers((prev) => prev.filter((_, idx) => idx !== index));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = name.trim();
    if (!cleanName) {
      setFormError('Nama tim wajib diisi.');
      return;
    }

    const cleanMembers = members
      .map((m) => ({
        name: m.name.trim(),
        role: m.role.trim() || 'Member',
      }))
      .filter((m) => m.name.length > 0);

    if (cleanMembers.length === 0) {
      setFormError('Minimal masukkan 1 nama anggota tim.');
      return;
    }

    const id = team?.id || slugifyMetaId(cleanName);
    if (!id) {
      setFormError('Nama tim tidak valid.');
      return;
    }

    setSaving(true);
    setFormError(null);
    try {
      await onSave({
        id,
        name: cleanName,
        tier,
        archetype: archetype.trim() || 'Meta Comp',
        members: cleanMembers,
        substitutes: substitutes.trim() || undefined,
        notes: notes.trim() || undefined,
      });
      onClose();
    } catch {
      setFormError('Gagal menyimpan tim. Coba lagi.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!team || !onDelete) return;
    if (!window.confirm(`Hapus tim "${team.name}"?`)) return;
    setSaving(true);
    try {
      await onDelete(team.id);
      onClose();
    } finally {
      setSaving(false);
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
        className="max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-2xl border border-slate-800 bg-[#0f141e] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-slate-800/90 px-5 py-4">
          <div className="flex items-center gap-2">
            <Users className="h-4 w-4 text-sky-400" />
            <h3 id={titleId} className="text-base font-bold text-slate-100">
              {team ? `Edit Tim: ${team.name}` : `Tambah Tim (${game.shortName})`}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup modal tim"
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-slate-100"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 p-5 text-xs">
          {formError && (
            <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-rose-200">
              {formError}
            </div>
          )}

          <div className="grid gap-3 sm:grid-cols-3">
            <div className="sm:col-span-2">
              <label className="mb-1 block font-semibold text-slate-300">
                Nama Komposisi Tim *
              </label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Contoh: Castorice HP Hypercarry"
                className="w-full rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-slate-100 focus:border-sky-500 focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block font-semibold text-slate-300">
                Tier Tim
              </label>
              <select
                value={tier}
                onChange={(e) => setTier(e.target.value as MetaTier)}
                className="w-full rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-slate-100 focus:border-sky-500 focus:outline-none"
              >
                {META_TIERS.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="mb-1 block font-semibold text-slate-300">
              Archetype / Gaya Main
            </label>
            <input
              type="text"
              value={archetype}
              onChange={(e) => setArchetype(e.target.value)}
              placeholder="Hypercarry / Melt / Follow-Up / Quickswap"
              className="w-full rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-slate-100 focus:border-sky-500 focus:outline-none"
            />
          </div>

          <div>
            <div className="mb-1.5 flex items-center justify-between">
              <label className="font-semibold text-slate-300">
                Anggota Tim (maks. 4)
              </label>
              {members.length < 4 && (
                <button
                  type="button"
                  onClick={addSlot}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-800 px-2 py-1 text-[11px] font-semibold text-slate-200 hover:bg-slate-700"
                >
                  <Plus className="h-3 w-3" />
                  Tambah Slot
                </button>
              )}
            </div>
            <div className="space-y-2">
              {members.map((member, idx) => (
                <div key={idx} className="grid grid-cols-12 items-center gap-2">
                  <input
                    type="text"
                    value={member.name}
                    onChange={(e) => updateMember(idx, 'name', e.target.value)}
                    placeholder={`Karakter ${idx + 1}`}
                    className="col-span-6 rounded-xl border border-slate-700 bg-slate-900 px-3 py-1.5 text-slate-100 focus:border-sky-500 focus:outline-none"
                  />
                  <input
                    type="text"
                    value={member.role}
                    onChange={(e) => updateMember(idx, 'role', e.target.value)}
                    placeholder="Role"
                    className="col-span-5 rounded-xl border border-slate-700 bg-slate-900 px-3 py-1.5 text-slate-300 focus:border-sky-500 focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => removeSlot(idx)}
                    disabled={members.length <= 1}
                    aria-label="Hapus slot"
                    className="col-span-1 flex items-center justify-center rounded-lg p-1.5 text-slate-500 hover:bg-slate-800 hover:text-rose-300 disabled:opacity-30"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))}
            </div>
          </div>

          <div>
            <label className="mb-1 block font-semibold text-slate-300">
              Opsi Substitusi (opsional)
            </label>
            <input
              type="text"
              value={substitutes}
              onChange={(e) => setSubstitutes(e.target.value)}
              placeholder="Contoh: Hyacine -> Gallagher / Luocha"
              className="w-full rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-slate-100 focus:border-sky-500 focus:outline-none"
            />
          </div>

          <div>
            <label className="mb-1 block font-semibold text-slate-300">
              Catatan Rotasi / Sinergi (opsional)
            </label>
            <textarea
              rows={3}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Urutan skill, syarat Energy, kelebihan tim..."
              className="w-full rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-slate-100 focus:border-sky-500 focus:outline-none"
            />
          </div>

          <div className="flex items-center justify-between border-t border-slate-800 pt-3">
            <div>
              {team && onDelete && (
                <button
                  type="button"
                  disabled={saving}
                  onClick={handleDelete}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-rose-500/35 bg-rose-500/10 px-3 py-2 font-semibold text-rose-200 hover:bg-rose-500/20 disabled:opacity-50"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Hapus Tim
                </button>
              )}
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
                type="submit"
                disabled={saving}
                className="inline-flex items-center gap-1.5 rounded-xl bg-sky-500 px-4 py-2 font-semibold text-slate-950 hover:bg-sky-400 disabled:opacity-60"
              >
                <Save className="h-3.5 w-3.5" />
                {saving ? 'Menyimpan...' : 'Simpan Tim'}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
