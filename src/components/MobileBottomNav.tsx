'use client';

import {
  CalendarRange,
  Gift,
  LayoutGrid,
  ListChecks,
  Newspaper,
  ScrollText,
  Trophy,
} from 'lucide-react';
import { DashboardTab } from '@/types/event';

interface MobileBottomNavProps {
  activeTab: DashboardTab;
  onSelectTab: (tab: DashboardTab) => void;
  urgentBadgeCount: number;
  redeemBadgeCount: number;
}

const MOBILE_TABS: Array<{
  id: DashboardTab;
  label: string;
  icon: typeof LayoutGrid;
}> = [
  { id: 'all', label: 'Semua', icon: LayoutGrid },
  { id: 'overview', label: 'Ringkas', icon: ListChecks },
  { id: 'timeline', label: 'Timeline', icon: CalendarRange },
  { id: 'planner', label: 'Planner', icon: Gift },
  { id: 'meta', label: 'Meta', icon: Trophy },
  { id: 'updates', label: 'Update', icon: ScrollText },
  { id: 'feed', label: 'Berita', icon: Newspaper },
];

export function MobileBottomNav({
  activeTab,
  onSelectTab,
  urgentBadgeCount,
  redeemBadgeCount,
}: MobileBottomNavProps) {
  return (
    <nav
      aria-label="Navigasi bawah mobile"
      className="fixed inset-x-0 bottom-0 z-40 border-t border-slate-800/90 bg-[#0b0f17]/95 backdrop-blur-md md:hidden"
      style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}
    >
      <div className="mx-auto grid max-w-lg grid-cols-7 px-1 py-1.5">
        {MOBILE_TABS.map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          const badge =
            tab.id === 'overview'
              ? urgentBadgeCount
              : tab.id === 'planner'
                ? redeemBadgeCount
                : 0;
          const badgeClass =
            tab.id === 'overview'
              ? 'bg-rose-500 text-white'
              : 'bg-emerald-500 text-slate-950';

          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => {
                onSelectTab(tab.id);
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
              className={`relative flex flex-col items-center justify-center gap-0.5 rounded-xl py-1.5 text-[10px] font-semibold transition ${
                active
                  ? 'bg-sky-500/15 text-sky-300'
                  : 'text-slate-400 active:bg-slate-800/70'
              }`}
            >
              <span className="relative">
                <Icon className="h-4 w-4" />
                {badge > 0 && (
                  <span
                    className={`absolute -right-2.5 -top-1.5 inline-flex min-w-[16px] items-center justify-center rounded-full px-1 text-[9px] font-bold leading-4 ${badgeClass}`}
                  >
                    {badge > 9 ? '9+' : badge}
                  </span>
                )}
              </span>
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>
    </nav>
  );
}
