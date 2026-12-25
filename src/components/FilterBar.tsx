'use client';

import { Eye, EyeOff, Filter } from 'lucide-react';
import { GAME_ORDER, GAMES } from '@/lib/games';
import { GameId } from '@/types/event';

interface FilterBarProps {
  selectedGames: GameId[];
  onToggleGame: (gameId: GameId) => void;
  onSelectAllGames: () => void;
  showCompleted: boolean;
  onToggleShowCompleted: () => void;
  countsByGame: Record<GameId, number>;
  completedCount: number;
}

export function FilterBar({
  selectedGames,
  onToggleGame,
  onSelectAllGames,
  showCompleted,
  onToggleShowCompleted,
  countsByGame,
  completedCount,
}: FilterBarProps) {
  const allSelected = selectedGames.length === GAME_ORDER.length;

  return (
    <section
      aria-label="Filter game dan status selesai"
      className="flex flex-col gap-3 rounded-2xl border border-slate-800/80 bg-[#11151f] p-3.5 sm:flex-row sm:items-center sm:justify-between sm:p-4"
    >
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
            allSelected
              ? 'border-slate-500 bg-slate-700/70 text-white'
              : 'border-slate-800 bg-slate-900/70 text-slate-400 hover:border-slate-700 hover:text-slate-200'
          }`}
        >
          Semua
        </button>

        {GAME_ORDER.map((gameId) => {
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

      <div className="flex items-center justify-between border-t border-slate-800/80 pt-2.5 sm:justify-end sm:border-t-0 sm:pt-0">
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
    </section>
  );
}
