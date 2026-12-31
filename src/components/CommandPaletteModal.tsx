'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  CalendarRange,
  ExternalLink,
  Gift,
  KeyRound,
  LayoutGrid,
  ListChecks,
  Newspaper,
  Plus,
  RefreshCw,
  Search,
  Settings2,
  Trophy,
  X,
} from 'lucide-react';
import { GAMES, GAME_ORDER, buildRedeemUrl } from '@/lib/games';
import { QuickLinkItem } from '@/lib/quickLinks';
import {
  DashboardTab,
  GameEvent,
  GameId,
  GameMetaGuide,
  RedeemCode,
} from '@/types/event';

interface CommandItem {
  id: string;
  group: 'Aksi Cepat' | 'Tab' | 'Event' | 'Karakter Meta' | 'Kode Redeem' | 'Quick Links';
  title: string;
  subtitle: string;
  badge?: string;
  badgeClass?: string;
  keywords: string;
  onSelect: () => void;
}

interface CommandPaletteModalProps {
  now: number;
  events: GameEvent[];
  redeemCodes: RedeemCode[];
  metaGuides: Record<GameId, GameMetaGuide>;
  quickLinks: QuickLinkItem[];
  onClose: () => void;
  onSelectTab: (tab: DashboardTab) => void;
  onSelectEvent: (event: GameEvent) => void;
  onFocusMetaCharacter: (gameId: GameId, name: string) => void;
  onOpenAddEvent: () => void;
  onOpenSettings: () => void;
  onOpenConnectAccount: () => void;
  onOpenScraperStatus: () => void;
  onRefreshDailySync: () => void;
  onRefreshEndgameSync: () => void;
}

const TAB_ITEMS: Array<{ id: DashboardTab; label: string; desc: string }> = [
  { id: 'all', label: 'Semua Panel', desc: 'Tampilkan seluruh dashboard' },
  { id: 'overview', label: 'Ringkasan', desc: 'Streak, Profil, Daily, Prioritas, Endgame' },
  { id: 'timeline', label: 'Timeline & Kalender', desc: 'Gantt horizontal, Daftar, & Kalender bulanan' },
  { id: 'planner', label: 'Planner & Kode', desc: 'Redeem Code, Gacha Planner, Pre-farm, Pull History' },
  { id: 'meta', label: 'Meta & Build Hub', desc: 'Tier List ala Prydwen, Team List, & Build' },
  { id: 'updates', label: 'Update & Patch Notes', desc: 'Rangkuman DEV Comm, versi baru, & hadiah update resmi' },
  { id: 'feed', label: 'Berita & Feed X', desc: 'Berita resmi game & postingan X disematkan' },
];

export function CommandPaletteModal({
  now,
  events,
  redeemCodes,
  metaGuides,
  quickLinks,
  onClose,
  onSelectTab,
  onSelectEvent,
  onFocusMetaCharacter,
  onOpenAddEvent,
  onOpenSettings,
  onOpenConnectAccount,
  onOpenScraperStatus,
  onRefreshDailySync,
  onRefreshEndgameSync,
}: CommandPaletteModalProps) {
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  const allItems = useMemo<CommandItem[]>(() => {
    const list: CommandItem[] = [];

    // 1. Aksi Cepat
    list.push(
      {
        id: 'action-add-event',
        group: 'Aksi Cepat',
        title: 'Tambah Event Baru',
        subtitle: 'Buka form tambah event manual (WIB)',
        badge: 'N',
        keywords: 'tambah event baru add create manual',
        onSelect: () => {
          onClose();
          onOpenAddEvent();
        },
      },
      {
        id: 'action-settings',
        group: 'Aksi Cepat',
        title: 'Pengaturan, Layout Panel & Backup JSON',
        subtitle: 'Atur panel tampil/sembunyi, Mode Hiatus, Alert & Backup',
        badge: '?',
        keywords: 'pengaturan settings backup export import hiatus layout panel',
        onSelect: () => {
          onClose();
          onOpenSettings();
        },
      },
      {
        id: 'action-sync-daily',
        group: 'Aksi Cepat',
        title: 'Sync Daily & Stamina (HoYoLAB / SKPORT)',
        subtitle: 'Muat ulang stamina, resin, & checklist harian otomatis',
        keywords: 'sync daily stamina resin trailblaze hoyolab skport refresh',
        onSelect: () => {
          onClose();
          onSelectTab('overview');
          onRefreshDailySync();
        },
      },
      {
        id: 'action-sync-endgame',
        group: 'Aksi Cepat',
        title: 'Sync Endgame Battle Chronicle',
        subtitle: 'Sinkronisasi bintang Spiral Abyss, Theater, MoC, PF, AS',
        keywords: 'sync endgame abyss theater moc pf as battle chronicle hoyolab',
        onSelect: () => {
          onClose();
          onSelectTab('overview');
          onRefreshEndgameSync();
        },
      },
      {
        id: 'action-connect',
        group: 'Aksi Cepat',
        title: 'Hubungkan Akun HoYoLAB / SKPORT (BYOK)',
        subtitle: 'Atur cookie / token pribadi untuk sync profil & stamina',
        keywords: 'connect akun cookie token hoyolab skport byok',
        onSelect: () => {
          onClose();
          onOpenConnectAccount();
        },
      },
      {
        id: 'action-scraper',
        group: 'Aksi Cepat',
        title: 'Lihat Status Auto-Scraper',
        subtitle: 'Cek hasil sinkronisasi wiki & picu scraper manual',
        keywords: 'scraper status wiki sync github actions',
        onSelect: () => {
          onClose();
          onOpenScraperStatus();
        },
      }
    );

    // 2. Tab Navigasi
    for (const tab of TAB_ITEMS) {
      list.push({
        id: `tab-${tab.id}`,
        group: 'Tab',
        title: `Buka Tab: ${tab.label}`,
        subtitle: tab.desc,
        keywords: `tab ${tab.label} ${tab.desc} ${tab.id}`.toLowerCase(),
        onSelect: () => {
          onSelectTab(tab.id);
          onClose();
        },
      });
    }

    // 3. Event Aktif
    const activeEvents = events
      .filter((ev) => now === 0 || ev.endTime > now)
      .sort((a, b) => a.endTime - b.endTime)
      .slice(0, 60);

    for (const ev of activeEvents) {
      const game = GAMES[ev.gameId];
      list.push({
        id: `ev-${ev.id}`,
        group: 'Event',
        title: ev.title,
        subtitle: `${game.name}${ev.completed ? ' • Selesai' : ''}`,
        badge: game.shortName,
        badgeClass: game.badgeClass,
        keywords: `${ev.title} ${game.name} ${game.shortName} ${ev.category} ${ev.personalNote ?? ''}`.toLowerCase(),
        onSelect: () => {
          onClose();
          onSelectEvent(ev);
        },
      });
    }

    // 4. Karakter Meta & Tier List
    for (const gid of GAME_ORDER) {
      const guide = metaGuides[gid];
      const game = GAMES[gid];
      if (!guide) continue;
      for (const ch of guide.characters) {
        list.push({
          id: `meta-${gid}-${ch.id}`,
          group: 'Karakter Meta',
          title: ch.name,
          subtitle: `${game.shortName} • ${ch.element || '-'} • ${ch.role || '-'}`,
          badge: ch.tier,
          badgeClass: game.badgeClass,
          keywords: `${ch.name} ${game.name} ${game.shortName} ${ch.tier} ${ch.element} ${ch.role} tier build`.toLowerCase(),
          onSelect: () => {
            onFocusMetaCharacter(gid, ch.name);
            onClose();
          },
        });
      }
    }

    // 5. Kode Redeem Belum Diklaim
    for (const rc of redeemCodes) {
      if (rc.claimed) continue;
      if (rc.expiresAt && now > 0 && rc.expiresAt <= now) continue;
      const game = GAMES[rc.gameId];
      list.push({
        id: `code-${rc.id}`,
        group: 'Kode Redeem',
        title: rc.code,
        subtitle: `${game.shortName} • ${rc.rewards}`,
        badge: 'Klaim',
        badgeClass: game.badgeClass,
        keywords: `${rc.code} ${rc.rewards} ${game.name} ${game.shortName} redeem kode`.toLowerCase(),
        onSelect: () => {
          const href = rc.sourceUrl?.trim() || buildRedeemUrl(rc.gameId, rc.code);
          void navigator.clipboard?.writeText(rc.code).catch(() => {});
          window.open(href, '_blank', 'noopener,noreferrer');
          onClose();
        },
      });
    }

    // 6. Quick Links
    for (const link of quickLinks) {
      const gameLabel =
        link.gameId === 'all' ? 'Semua Game' : GAMES[link.gameId].shortName;
      list.push({
        id: `link-${link.id}`,
        group: 'Quick Links',
        title: link.label,
        subtitle: `${gameLabel} • ${link.url}`,
        keywords: `${link.label} ${gameLabel} ${link.url} link`.toLowerCase(),
        onSelect: () => {
          window.open(link.url, '_blank', 'noopener,noreferrer');
          onClose();
        },
      });
    }

    return list;
  }, [
    events,
    metaGuides,
    now,
    onClose,
    onFocusMetaCharacter,
    onOpenAddEvent,
    onOpenConnectAccount,
    onOpenScraperStatus,
    onOpenSettings,
    onRefreshDailySync,
    onRefreshEndgameSync,
    onSelectEvent,
    onSelectTab,
    quickLinks,
    redeemCodes,
  ]);

  const filteredItems = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) {
      // Saat kosong, tampilkan Aksi Cepat + Tab + 5 Event teratas
      return allItems
        .filter((item) => item.group === 'Aksi Cepat' || item.group === 'Tab')
        .slice(0, 12);
    }
    const tokens = q.split(/\s+/).filter(Boolean);
    return allItems
      .filter((item) => tokens.every((tok) => item.keywords.includes(tok)))
      .slice(0, 24);
  }, [allItems, query]);

  const safeActiveIndex =
    filteredItems.length === 0
      ? 0
      : Math.min(activeIndex, filteredItems.length - 1);

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (filteredItems.length > 0) {
        setActiveIndex((prev) => (prev + 1) % filteredItems.length);
      }
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      if (filteredItems.length > 0) {
        setActiveIndex(
          (prev) => (prev - 1 + filteredItems.length) % filteredItems.length
        );
      }
    } else if (e.key === 'Enter') {
      e.preventDefault();
      filteredItems[safeActiveIndex]?.onSelect();
    } else if (e.key === 'Escape') {
      e.preventDefault();
      onClose();
    }
  };

  const renderIcon = (item: CommandItem) => {
    if (item.id === 'action-add-event') return <Plus className="h-3.5 w-3.5 text-sky-400" />;
    if (item.id === 'action-settings') return <Settings2 className="h-3.5 w-3.5 text-slate-300" />;
    if (item.id === 'action-connect') return <KeyRound className="h-3.5 w-3.5 text-amber-300" />;
    if (item.id === 'action-scraper') return <Activity className="h-3.5 w-3.5 text-emerald-300" />;
    if (item.id.startsWith('action-sync')) return <RefreshCw className="h-3.5 w-3.5 text-sky-300" />;
    if (item.group === 'Tab') {
      if (item.id === 'tab-timeline') return <CalendarRange className="h-3.5 w-3.5 text-sky-300" />;
      if (item.id === 'tab-planner') return <Gift className="h-3.5 w-3.5 text-amber-300" />;
      if (item.id === 'tab-meta') return <Trophy className="h-3.5 w-3.5 text-yellow-300" />;
      if (item.id === 'tab-feed') return <Newspaper className="h-3.5 w-3.5 text-purple-300" />;
      if (item.id === 'tab-overview') return <ListChecks className="h-3.5 w-3.5 text-emerald-300" />;
      return <LayoutGrid className="h-3.5 w-3.5 text-slate-300" />;
    }
    if (item.group === 'Karakter Meta') return <Trophy className="h-3.5 w-3.5 text-amber-300" />;
    if (item.group === 'Kode Redeem') return <Gift className="h-3.5 w-3.5 text-amber-300" />;
    if (item.group === 'Quick Links') return <ExternalLink className="h-3.5 w-3.5 text-slate-400" />;
    return <CalendarRange className="h-3.5 w-3.5 text-sky-400" />;
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center bg-black/70 px-4 pt-[12vh] backdrop-blur-sm"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Command Palette pencarian cepat"
    >
      <div
        className="w-full max-w-xl overflow-hidden rounded-2xl border border-slate-700/80 bg-[#11151f] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
        onKeyDown={handleKeyDown}
      >
        <div className="flex items-center gap-2.5 border-b border-slate-800 px-4 py-3">
          <Search className="h-4 w-4 shrink-0 text-sky-400" />
          <input
            ref={inputRef}
            id="command-palette-input"
            type="text"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setActiveIndex(0);
            }}
            placeholder="Cari event, karakter Tier List, kode redeem, quick link, atau aksi..."
            className="w-full bg-transparent text-sm text-slate-100 placeholder:text-slate-500 outline-none"
          />
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup Command Palette"
            className="rounded-lg p-1 text-slate-400 hover:bg-slate-800 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="max-h-[58vh] overflow-y-auto p-2">
          {filteredItems.length === 0 ? (
            <div className="px-4 py-8 text-center text-xs text-slate-500">
              Tidak ada hasil untuk &ldquo;{query}&rdquo;. Coba kata kunci lain
              seperti nama karakter, event, atau aksi.
            </div>
          ) : (
            <ul className="space-y-1">
              {filteredItems.map((item, idx) => {
                const isActive = idx === safeActiveIndex;
                return (
                  <li key={item.id}>
                    <button
                      type="button"
                      onMouseEnter={() => setActiveIndex(idx)}
                      onClick={item.onSelect}
                      className={`flex w-full items-center justify-between gap-3 rounded-xl px-3 py-2 text-left transition ${
                        isActive
                          ? 'bg-sky-500/15 text-white ring-1 ring-sky-400/35'
                          : 'text-slate-300 hover:bg-slate-800/70'
                      }`}
                    >
                      <div className="flex min-w-0 items-center gap-2.5">
                        <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-slate-900 ring-1 ring-slate-800">
                          {renderIcon(item)}
                        </span>
                        <div className="min-w-0">
                          <p className="truncate text-xs font-semibold text-slate-100">
                            {item.title}
                          </p>
                          <p className="truncate text-[11px] text-slate-400">
                            {item.subtitle}
                          </p>
                        </div>
                      </div>
                      <div className="flex shrink-0 items-center gap-1.5">
                        {item.badge && (
                          <span
                            className={`rounded border px-1.5 py-0.5 font-mono text-[10px] font-semibold ${
                              item.badgeClass ??
                              'border-slate-700 bg-slate-900 text-slate-300'
                            }`}
                          >
                            {item.badge}
                          </span>
                        )}
                        <span className="hidden rounded bg-slate-900 px-1.5 py-0.5 text-[10px] text-slate-500 sm:inline">
                          {item.group}
                        </span>
                      </div>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-800/80 bg-[#0c1018] px-4 py-2 text-[11px] text-slate-500">
          <div className="flex items-center gap-3">
            <span>
              <kbd className="rounded border border-slate-700 bg-slate-900 px-1 py-0.5 font-mono text-[10px] text-slate-300">
                ↑↓
              </kbd>{' '}
              Navigasi
            </span>
            <span>
              <kbd className="rounded border border-slate-700 bg-slate-900 px-1 py-0.5 font-mono text-[10px] text-slate-300">
                Enter
              </kbd>{' '}
              Pilih
            </span>
            <span>
              <kbd className="rounded border border-slate-700 bg-slate-900 px-1 py-0.5 font-mono text-[10px] text-slate-300">
                Esc
              </kbd>{' '}
              Tutup
            </span>
          </div>
          <span className="font-mono text-[10px]">
            {filteredItems.length} hasil
          </span>
        </div>
      </div>
    </div>
  );
}
