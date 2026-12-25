'use client';

import { useEffect, useMemo, useState } from 'react';
import { EventDetailModal } from '@/components/EventDetailModal';
import { EventFormModal } from '@/components/EventFormModal';
import { FilterBar } from '@/components/FilterBar';
import { Header } from '@/components/Header';
import { PriorityPanel } from '@/components/PriorityPanel';
import { TimelineGantt } from '@/components/TimelineGantt';
import { useEvents } from '@/hooks/useEvents';
import { GAME_ORDER } from '@/lib/games';
import { EventFormValues, GameEvent, GameId } from '@/types/event';

export default function HomePage() {
  const {
    events,
    loading,
    error,
    mode,
    toggleComplete,
    addEvent,
    updateEvent,
    deleteEvent,
    seedDummyData,
  } = useEvents();

  const [now, setNow] = useState<number>(0);
  const [selectedGames, setSelectedGames] = useState<GameId[]>([...GAME_ORDER]);
  const [showCompleted, setShowCompleted] = useState<boolean>(true);
  const [detailEventId, setDetailEventId] = useState<string | null>(null);
  const [formOpen, setFormOpen] = useState<boolean>(false);
  const [editingEvent, setEditingEvent] = useState<GameEvent | null>(null);

  // Real-time 1-second ticker untuk countdown WIB (dimulai di client setelah mount)
  useEffect(() => {
    const initialTick = setTimeout(() => setNow(Date.now()), 0);
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => {
      clearTimeout(initialTick);
      clearInterval(timer);
    };
  }, []);

  const handleToggleGame = (gameId: GameId) => {
    setSelectedGames((prev) => {
      if (prev.includes(gameId)) {
        if (prev.length === 1) return [...GAME_ORDER];
        return prev.filter((id) => id !== gameId);
      }
      return [...prev, gameId];
    });
  };

  const handleSelectAllGames = () => {
    setSelectedGames([...GAME_ORDER]);
  };

  const countsByGame = useMemo(() => {
    const counts: Record<GameId, number> = {
      genshin: 0,
      hsr: 0,
      endfield: 0,
      silver_palace: 0,
    };
    for (const ev of events) {
      if (!ev.completed && ev.endTime > now) {
        counts[ev.gameId] = (counts[ev.gameId] ?? 0) + 1;
      }
    }
    return counts;
  }, [events, now]);

  const completedCount = useMemo(
    () => events.filter((e) => e.completed).length,
    [events]
  );

  const filteredByGame = useMemo(
    () => events.filter((ev) => selectedGames.includes(ev.gameId)),
    [events, selectedGames]
  );

  const visibleTimelineEvents = useMemo(
    () =>
      filteredByGame.filter((ev) => (showCompleted ? true : !ev.completed)),
    [filteredByGame, showCompleted]
  );

  const selectedDetailEvent = useMemo(
    () => events.find((e) => e.id === detailEventId) ?? null,
    [events, detailEventId]
  );

  const handleOpenAdd = () => {
    setEditingEvent(null);
    setFormOpen(true);
  };

  const handleOpenEdit = (ev: GameEvent) => {
    setDetailEventId(null);
    setEditingEvent(ev);
    setFormOpen(true);
  };

  const handleFormSubmit = async (
    values: EventFormValues,
    editingId?: string
  ) => {
    if (editingId) {
      await updateEvent(editingId, values);
    } else {
      await addEvent(values);
    }
  };

  return (
    <div className="min-h-screen bg-[#090b10] pb-14">
      <Header
        now={now}
        mode={mode}
        onAddClick={handleOpenAdd}
        onSeedDummy={seedDummyData}
      />

      <main className="mx-auto max-w-7xl space-y-5 px-4 pt-5 sm:px-6">
        {error && (
          <div className="rounded-xl border border-rose-500/35 bg-rose-500/10 px-4 py-3 text-xs text-rose-200">
            {error}
          </div>
        )}

        <FilterBar
          selectedGames={selectedGames}
          onToggleGame={handleToggleGame}
          onSelectAllGames={handleSelectAllGames}
          showCompleted={showCompleted}
          onToggleShowCompleted={() => setShowCompleted((v) => !v)}
          countsByGame={countsByGame}
          completedCount={completedCount}
        />

        {loading || now === 0 ? (
          <div className="space-y-4">
            <div className="h-44 animate-pulse rounded-2xl border border-slate-800/80 bg-[#11151f]" />
            <div className="h-80 animate-pulse rounded-2xl border border-slate-800/80 bg-[#11151f]" />
          </div>
        ) : (
          <>
            <PriorityPanel
              events={filteredByGame}
              now={now}
              onToggleComplete={toggleComplete}
              onSelectEvent={(ev) => setDetailEventId(ev.id)}
            />

            <TimelineGantt
              events={visibleTimelineEvents}
              selectedGames={selectedGames}
              now={now}
              onSelectEvent={(ev) => setDetailEventId(ev.id)}
              onToggleComplete={toggleComplete}
            />
          </>
        )}
      </main>

      <EventDetailModal
        event={selectedDetailEvent}
        now={now}
        onClose={() => setDetailEventId(null)}
        onToggleComplete={toggleComplete}
        onEdit={handleOpenEdit}
        onDelete={deleteEvent}
      />

      {formOpen && (
        <EventFormModal
          key={editingEvent?.id ?? 'new-event'}
          editingEvent={editingEvent}
          onClose={() => {
            setFormOpen(false);
            setEditingEvent(null);
          }}
          onSubmit={handleFormSubmit}
        />
      )}
    </div>
  );
}
