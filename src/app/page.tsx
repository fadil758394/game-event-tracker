'use client';

import { useEffect, useMemo, useState } from 'react';
import { DailyResetPanel } from '@/components/DailyResetPanel';
import { EventDetailModal } from '@/components/EventDetailModal';
import { EventFormModal } from '@/components/EventFormModal';
import { FilterBar } from '@/components/FilterBar';
import { Header } from '@/components/Header';
import { HiddenEventsModal } from '@/components/HiddenEventsModal';
import { PriorityPanel } from '@/components/PriorityPanel';
import { ScraperStatusModal } from '@/components/ScraperStatusModal';
import { TimelineGantt } from '@/components/TimelineGantt';
import { useDailyChecklist } from '@/hooks/useDailyChecklist';
import { useEvents } from '@/hooks/useEvents';
import { useScraperStatus } from '@/hooks/useScraperStatus';
import { GAME_ORDER } from '@/lib/games';
import {
  EventCategory,
  EventFormValues,
  GameEvent,
  GameId,
} from '@/types/event';

const ALL_CATEGORIES: EventCategory[] = [
  'event',
  'banner',
  'endgame',
  'maintenance',
  'other',
];

export default function HomePage() {
  const {
    events,
    hiddenEvents,
    loading,
    error,
    mode,
    toggleComplete,
    addEvent,
    updateEvent,
    savePersonalNote,
    deleteEvent,
    restoreEvent,
    seedDummyData,
  } = useEvents();

  const { statuses: scraperStatuses } = useScraperStatus();
  const { checkedMap, toggleTask } = useDailyChecklist();

  const [now, setNow] = useState<number>(0);
  const [selectedGames, setSelectedGames] = useState<GameId[]>([...GAME_ORDER]);
  const [selectedCategories, setSelectedCategories] = useState<EventCategory[]>(
    [...ALL_CATEGORIES]
  );
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [showCompleted, setShowCompleted] = useState<boolean>(true);
  const [detailEventId, setDetailEventId] = useState<string | null>(null);
  const [formOpen, setFormOpen] = useState<boolean>(false);
  const [editingEvent, setEditingEvent] = useState<GameEvent | null>(null);
  const [scraperModalOpen, setScraperModalOpen] = useState<boolean>(false);
  const [hiddenModalOpen, setHiddenModalOpen] = useState<boolean>(false);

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

  const handleToggleCategory = (category: EventCategory) => {
    setSelectedCategories((prev) => {
      if (prev.includes(category)) {
        if (prev.length === 1) return [...ALL_CATEGORIES];
        return prev.filter((c) => c !== category);
      }
      return [...prev, category];
    });
  };

  const handleSelectAllCategories = () => {
    setSelectedCategories([...ALL_CATEGORIES]);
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

  const countsByCategory = useMemo(() => {
    const counts: Record<EventCategory, number> = {
      event: 0,
      banner: 0,
      endgame: 0,
      maintenance: 0,
      other: 0,
    };
    for (const ev of events) {
      if (
        selectedGames.includes(ev.gameId) &&
        !ev.completed &&
        ev.endTime > now
      ) {
        counts[ev.category] = (counts[ev.category] ?? 0) + 1;
      }
    }
    return counts;
  }, [events, selectedGames, now]);

  const completedCount = useMemo(
    () => events.filter((e) => e.completed).length,
    [events]
  );

  const normalizedSearch = searchQuery.trim().toLowerCase();

  const filteredEvents = useMemo(() => {
    return events.filter((ev) => {
      if (!selectedGames.includes(ev.gameId)) return false;
      if (!selectedCategories.includes(ev.category)) return false;
      if (normalizedSearch) {
        const haystack =
          `${ev.title} ${ev.description ?? ''} ${ev.personalNote ?? ''}`.toLowerCase();
        if (!haystack.includes(normalizedSearch)) return false;
      }
      return true;
    });
  }, [events, selectedGames, selectedCategories, normalizedSearch]);

  const visibleTimelineEvents = useMemo(
    () =>
      filteredEvents.filter((ev) => (showCompleted ? true : !ev.completed)),
    [filteredEvents, showCompleted]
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
        scraperStatuses={scraperStatuses}
        onOpenScraperStatus={() => setScraperModalOpen(true)}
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
          selectedCategories={selectedCategories}
          onToggleCategory={handleToggleCategory}
          onSelectAllCategories={handleSelectAllCategories}
          searchQuery={searchQuery}
          onSearchChange={setSearchQuery}
          showCompleted={showCompleted}
          onToggleShowCompleted={() => setShowCompleted((v) => !v)}
          countsByGame={countsByGame}
          countsByCategory={countsByCategory}
          completedCount={completedCount}
          hiddenCount={hiddenEvents.length}
          onOpenHiddenEvents={() => setHiddenModalOpen(true)}
        />

        {loading || now === 0 ? (
          <div className="space-y-4">
            <div className="h-20 animate-pulse rounded-2xl border border-slate-800/80 bg-[#11151f]" />
            <div className="h-44 animate-pulse rounded-2xl border border-slate-800/80 bg-[#11151f]" />
            <div className="h-80 animate-pulse rounded-2xl border border-slate-800/80 bg-[#11151f]" />
          </div>
        ) : (
          <>
            <DailyResetPanel
              now={now}
              selectedGames={selectedGames}
              checkedMap={checkedMap}
              onToggleTask={toggleTask}
            />

            <PriorityPanel
              events={filteredEvents}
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
        onSaveNote={savePersonalNote}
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

      {scraperModalOpen && (
        <ScraperStatusModal
          statuses={scraperStatuses}
          mode={mode}
          onClose={() => setScraperModalOpen(false)}
        />
      )}

      {hiddenModalOpen && (
        <HiddenEventsModal
          events={hiddenEvents}
          onRestore={restoreEvent}
          onClose={() => setHiddenModalOpen(false)}
        />
      )}
    </div>
  );
}
