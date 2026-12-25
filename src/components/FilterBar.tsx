'use client';

import {
  ArchiveRestore,
  Eye,
  EyeOff,
  Filter,
  Search,
  Tag,
  X,
} from 'lucide-react';
import { CATEGORY_LABELS, GAME_ORDER, GAMES } from '@/lib/games';
import { EventCategory, GameId } from '@/types/event';

const CATEGORY_ORDER: EventCategory[] = [
  'event',
  'banner',
  'endgame',
  'maintenance',
  'other',
];

interface FilterBarProps {
  availableGames?: GameId[];
  selectedGames: GameId[];
  onToggleGame: (gameId: GameId) => void;
  onSelectAllGames: () => void;
  selectedCategories: EventCategory[];
  onToggleCategory: (category: EventCategory) => void;
  onSelectAllCategories: () => void;
  searchQuery: string;
  onSearchChange: (value: string) => void;
  showCompleted: boolean;
  onToggleShowCompleted: () => void;
  countsByGame: Record<GameId, number>;
  countsByCategory: Record<EventCategory, number>;
  completedCount: number;
  hiddenCount: number;
  onOpenHiddenEvents: () => void;
}

export function FilterBar({
  availableGames = GAME_ORDER,
  selectedGames,
  onToggleGame,
  onSelectAllGames,
  selectedCategories,
  onToggleCategory,
  onSelectAllCategories,
  searchQuery,
  onSearchChange,
  showCompleted,
  onToggleShowCompleted,
  countsByGame,
  countsByCategory,
  completedCount,
  hiddenCount,
  onOpenHiddenEvents,
}: FilterBarProps) {
  const allGamesSelected = selectedGames.length === availableGames.length;
  const allCategoriesSelected =
    selectedCategories.length === CATEGORY_ORDER.length;

  return (
    <section
      aria-label="Filter game, kategori, pencarian, dan status selesai"
      className="space-y-3 rounded-2xl border border-slate-800/80 bg-[#11151f] p-3.5 sm:p-4"
    >
      {/* Row 1: Game filter + Completed & Hidden controls */}
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap items-center gap-2">
          <span className="mr-1 inline-flex items-center gap-1.5 text-xs font-medium text-slate-400">
            <Filter className="h-3.5 w-3.5" />
            Game:
          </span>

          <button
            id="filter-all-games"
            type="button"
            onClick={onSelectAllGames}
            className={`rounded-full border px-3 py-1.5 text-xs font-medium transition ${
              allGamesSelected
                ? 'border-slate-500 bg-slate-700/70 text-white'
                : 'border-slate-800 bg-slate-900/70 text-slate-400 hover:border-slate-700 hover:text-slate-200'
            }`}
          >
            Semua
          </button>

          {availableGames.map((gameId) => {
            const game = GAMES[gameId];
            const active = selectedGames.includes(gameId);
            return (
              <button
                key={gameId}
                id={`filter-game-${gameId}`}
                type="button"
                onClick={() => onToggleGame(gameId)}
                aria-pressed={active}
                className={`inline-flex items-center gap-2 rounded-full border px-3 py-1.5 text-xs font-medium transition ${
                  active
                    ? game.pillActiveClass
                    : 'border-slate-800 bg-slate-900/60 text-slate-500 hover:border-slate-700 hover:text-slate-300'
                }`}
              >
                <span
                  className={`h-2 w-2 rounded-full ${game.dotClass} ${
                    active ? 'opacity-100' : 'opacity-40'
                  }`}
                />
                <span>{game.shortName}</span>
                <span className="rounded-full bg-black/25 px-1.5 py-0.2 font-mono text-[10px]">
                  {countsByGame[gameId] ?? 0}
                </span>
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-2 border-t border-slate-800/80 pt-2.5 lg:border-t-0 lg:pt-0">
          {hiddenCount > 0 && (
            <button
              id="btn-hidden-events"
              type="button"
              onClick={onOpenHiddenEvents}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700/80 bg-slate-900/80 px-3 py-1.5 text-xs font-medium text-slate-300 transition hover:border-slate-600 hover:text-white"
              title="Lihat dan pulihkan event yang sempat disembunyikan"
            >
              <ArchiveRestore className="h-3.5 w-3.5 text-slate-400" />
              <span>Tersembunyi</span>
              <span className="rounded-full bg-slate-800 px-1.5 py-0.5 font-mono text-[10px] text-slate-300">
                {hiddenCount}
              </span>
            </button>
          )}

          <button
            id="toggle-show-completed"
            type="button"
            onClick={onToggleShowCompleted}
            aria-pressed={showCompleted}
            className={`inline-flex items-center gap-2 rounded-xl border px-3 py-1.5 text-xs font-medium transition ${
              showCompleted
                ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-200'
                : 'border-slate-800 bg-slate-900/70 text-slate-400 hover:border-slate-700 hover:text-slate-200'
            }`}
          >
            {showCompleted ? (
              <Eye className="h-3.5 w-3.5 text-emerald-400" />
            ) : (
              <EyeOff className="h-3.5 w-3.5 text-slate-500" />
            )}
            <span>Tampilkan yang selesai</span>
            <span className="rounded-full bg-black/30 px-1.5 py-0.5 font-mono text-[10px]">
              {completedCount}
            </span>
          </button>
        </div>
      </div>

      {/* Row 2: Category filter + Search bar */}
      <div className="flex flex-col gap-3 border-t border-slate-800/70 pt-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="mr-1 inline-flex items-center gap-1.5 text-xs font-medium text-slate-400">
            <Tag className="h-3.5 w-3.5" />
            Kategori:
          </span>

          <button
            id="filter-all-categories"
            type="button"
            onClick={onSelectAllCategories}
            className={`rounded-lg border px-2.5 py-1 text-[11px] font-medium transition ${
              allCategoriesSelected
                ? 'border-sky-500/50 bg-sky-500/15 text-sky-200'
                : 'border-slate-800 bg-slate-900/70 text-slate-400 hover:border-slate-700 hover:text-slate-200'
            }`}
          >
            Semua
          </button>

          {CATEGORY_ORDER.map((cat) => {
            const active = selectedCategories.includes(cat);
            return (
              <button
                key={cat}
                id={`filter-category-${cat}`}
                type="button"
                onClick={() => onToggleCategory(cat)}
                aria-pressed={active}
                className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[11px] font-medium transition ${
                  active
                    ? 'border-slate-600 bg-slate-800 text-slate-100'
                    : 'border-slate-800/80 bg-slate-950/50 text-slate-500 hover:border-slate-700 hover:text-slate-300'
                }`}
              >
                <span>{CATEGORY_LABELS[cat]}</span>
                <span className="font-mono text-[10px] text-slate-400">
                  {countsByCategory[cat] ?? 0}
                </span>
              </button>
            );
          })}
        </div>

        {/* Search input */}
        <div className="relative w-full lg:w-72">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-500" />
          <input
            id="input-search-events"
            type="search"
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder="Cari event atau catatan..."
            className="w-full rounded-xl border border-slate-800 bg-[#0c1018] py-1.5 pl-8 pr-8 text-xs text-slate-100 placeholder:text-slate-500 outline-none transition focus:border-sky-500/60"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => onSearchChange('')}
              aria-label="Hapus pencarian"
              className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-0.5 text-slate-400 hover:text-white"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      </div>
    </section>
  );
}
