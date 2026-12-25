'use client';

import { useEffect, useMemo, useState } from 'react';
import { ExternalLink, LogIn, ShieldAlert, X } from 'lucide-react';
import { DailyResetPanel } from '@/components/DailyResetPanel';
import { EventDetailModal } from '@/components/EventDetailModal';
import { EventFormModal } from '@/components/EventFormModal';
import { FilterBar } from '@/components/FilterBar';
import { Header } from '@/components/Header';
import { HiddenEventsModal } from '@/components/HiddenEventsModal';
import { PriorityPanel } from '@/components/PriorityPanel';
import { ScraperStatusModal } from '@/components/ScraperStatusModal';
import { TimelineGantt } from '@/components/TimelineGantt';
import { XFeedPanel } from '@/components/XFeedPanel';
import { useAuth } from '@/hooks/useAuth';
import { useDailyChecklist } from '@/hooks/useDailyChecklist';
import { useDailySync } from '@/hooks/useDailySync';
import { useEvents } from '@/hooks/useEvents';
import { usePinnedXPosts } from '@/hooks/usePinnedXPosts';
import { useScraperStatus } from '@/hooks/useScraperStatus';
import { OWNER_EMAIL, isFirebaseConfigured } from '@/lib/firebase';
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
    user,
    authLoading,
    signingIn,
    authError,
    showBrowserFallback,
    isOwner,
    canSyncCloud,
    signInWithGoogle,
    signOutUser,
    clearAuthError,
  } = useAuth();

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
  } = useEvents(canSyncCloud);

  const { statuses: scraperStatuses } = useScraperStatus(canSyncCloud);
  const { checkedMap, toggleTask, markTasksDone } =
    useDailyChecklist(canSyncCloud);
  const {
    syncData,
    syncing: dailySyncing,
    syncError: dailySyncError,
    canFetchSync,
    refreshSync,
  } = useDailySync({
    user,
    canSyncCloud,
    onTasksAutoCompleted: (taskIds, syncedAt) => {
      void markTasksDone(taskIds, syncedAt);
    },
  });
  const {
    posts: pinnedXPosts,
    error: pinnedXError,
    addPinnedPost,
    deletePinnedPost,
  } = usePinnedXPosts(canSyncCloud);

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

  const currentHref =
    typeof window !== 'undefined' ? window.location.href : '/';

  return (
    <div className="min-h-screen bg-[#090b10] pb-14">
      <Header
        now={now}
        mode={mode}
        user={user}
        isOwner={isOwner}
        authLoading={authLoading}
        signingIn={signingIn}
        onSignIn={signInWithGoogle}
        onSignOut={signOutUser}
        scraperStatuses={scraperStatuses}
        onOpenScraperStatus={() => setScraperModalOpen(true)}
        onAddClick={handleOpenAdd}
        onSeedDummy={seedDummyData}
      />

      <main className="mx-auto max-w-7xl space-y-5 px-4 pt-5 sm:px-6">
        {/* Banner prompt login Google jika Firebase aktif & user belum login */}
        {isFirebaseConfigured && !authLoading && !user && (
          <div className="flex flex-col gap-3 rounded-2xl border border-sky-500/30 bg-sky-500/10 px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between">
            <div className="text-xs leading-relaxed text-sky-100">
              <p className="font-semibold text-sky-200">
                Masuk dengan Google untuk Sinkronisasi Cloud Firestore
              </p>
              <p className="mt-0.5 text-sky-200/80">
                Saat ini menampilkan data lokal. Login dengan akun owner untuk
                memuat jadwal auto-scraper, catatan pribadi, &amp; checklist
                real-time antar PC dan HP.
              </p>
            </div>
            <button
              type="button"
              disabled={signingIn}
              onClick={signInWithGoogle}
              className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-xl bg-sky-500 px-4 py-2 text-xs font-semibold text-slate-950 transition hover:bg-sky-400 disabled:opacity-60"
            >
              <LogIn className="h-3.5 w-3.5" />
              {signingIn ? 'Menghubungkan...' : 'Masuk dengan Google'}
            </button>
          </div>
        )}

        {/* Banner peringatan jika login dengan akun bukan owner */}
        {isFirebaseConfigured && !authLoading && user && !isOwner && (
          <div className="flex flex-col gap-2 rounded-2xl border border-amber-500/35 bg-amber-500/10 px-4 py-3 text-xs text-amber-200 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-start gap-2">
              <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-amber-300" />
              <p>
                Kamu masuk sebagai <strong>{user.email}</strong>, tetapi akses
                Cloud Firestore dikunci khusus untuk akun owner (
                <code className="font-mono">{OWNER_EMAIL}</code>). Saat ini
                berjalan dalam mode lokal.
              </p>
            </div>
            <button
              type="button"
              onClick={signOutUser}
              className="shrink-0 rounded-lg border border-amber-400/40 bg-amber-500/15 px-3 py-1.5 text-xs font-semibold text-amber-100 hover:bg-amber-500/25"
            >
              Ganti Akun
            </button>
          </div>
        )}

        {/* Error autentikasi + link fallback buka di browser */}
        {authError && (
          <div
            role="alert"
            className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-rose-500/35 bg-rose-500/10 px-4 py-3 text-xs text-rose-200"
          >
            <div className="flex flex-wrap items-center gap-2">
              <span>{authError}</span>
              {showBrowserFallback && (
                <a
                  href={currentHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 rounded-md border border-rose-400/40 bg-rose-500/20 px-2.5 py-1 font-semibold text-rose-100 hover:bg-rose-500/30"
                >
                  <ExternalLink className="h-3 w-3" />
                  Open in Browser to Sign In
                </a>
              )}
            </div>
            <button
              type="button"
              onClick={clearAuthError}
              aria-label="Tutup pesan error login"
              className="rounded p-1 text-rose-300 hover:bg-rose-500/20"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}

        {error && (
          <div
            role="alert"
            className="rounded-xl border border-rose-500/35 bg-rose-500/10 px-4 py-3 text-xs text-rose-200"
          >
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

        {loading || authLoading || now === 0 ? (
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
              syncData={syncData}
              syncing={dailySyncing}
              syncError={dailySyncError}
              canFetchSync={canFetchSync}
              onRefreshSync={refreshSync}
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

            <XFeedPanel
              selectedGames={selectedGames}
              searchQuery={searchQuery}
              posts={pinnedXPosts}
              error={pinnedXError}
              onAddPost={addPinnedPost}
              onDeletePost={deletePinnedPost}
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
