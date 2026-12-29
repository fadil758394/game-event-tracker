import React, { useMemo, useState } from 'react';
import {
  FlatList,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import {
  AlertTriangle,
  Calendar,
  CalendarClock,
  CheckCircle2,
  Circle,
  List,
  Plus,
  X,
} from 'lucide-react-native';
import { MonthlyCalendarView } from '../components/MonthlyCalendarView';
import { AddEventInput } from '../hooks/useEvents';
import { CATEGORY_LABELS, GAME_ORDER, GAMES } from '../lib/games';
import {
  PRIORITY_WINDOW_MS,
  formatWibDateTime,
  getCountdown,
} from '../lib/time';
import { EventCategory, GameEvent, GameId } from '../types/event';

interface EventsScreenProps {
  events: GameEvent[];
  nowMs: number;
  onToggleCompleted: (eventId: string) => void;
  onAddEvent: (input: AddEventInput) => void;
}

const CATEGORIES: EventCategory[] = [
  'event',
  'banner',
  'endgame',
  'maintenance',
  'other',
];

export function EventsScreen({
  events,
  nowMs,
  onToggleCompleted,
  onAddEvent,
}: EventsScreenProps) {
  const [selectedGame, setSelectedGame] = useState<GameId | 'all'>('all');
  const [viewMode, setViewMode] = useState<'list' | 'calendar'>('list');
  const [showCompleted, setShowCompleted] = useState<boolean>(false);
  const [modalOpen, setModalOpen] = useState<boolean>(false);

  const [formGame, setFormGame] = useState<GameId>('genshin');
  const [formCategory, setFormCategory] = useState<EventCategory>('event');
  const [formTitle, setFormTitle] = useState<string>('');
  const [formDays, setFormDays] = useState<string>('7');
  const [formDesc, setFormDesc] = useState<string>('');

  const filteredEvents = useMemo(() => {
    return events
      .filter((ev) => !ev.isHidden)
      .filter((ev) => (selectedGame === 'all' ? true : ev.gameId === selectedGame))
      .filter((ev) => (showCompleted ? true : !ev.completed))
      .sort((a, b) => {
        if (a.completed !== b.completed) return a.completed ? 1 : -1;
        return a.endTime - b.endTime;
      });
  }, [events, selectedGame, showCompleted]);

  const urgentEvents = useMemo(() => {
    return filteredEvents.filter((ev) => {
      if (ev.completed) return false;
      const diff = ev.endTime - nowMs;
      return diff > 0 && diff <= PRIORITY_WINDOW_MS;
    });
  }, [filteredEvents, nowMs]);

  const handleCreate = () => {
    if (!formTitle.trim()) return;
    const days = Math.max(1, parseInt(formDays, 10) || 7);
    onAddEvent({
      gameId: formGame,
      title: formTitle.trim(),
      category: formCategory,
      durationDays: days,
      description: formDesc.trim() || undefined,
    });
    setFormTitle('');
    setFormDesc('');
    setFormDays('7');
    setModalOpen(false);
  };

  const renderEventCard = ({ item }: { item: GameEvent }) => {
    const game = GAMES[item.gameId];
    const countdown = getCountdown(item.endTime, nowMs);
    const isUpcoming = item.startTime > nowMs;

    const badgeColor =
      countdown.urgency === 'critical'
        ? '#f43f5e'
        : countdown.urgency === 'warning'
        ? '#f59e0b'
        : countdown.urgency === 'ended'
        ? '#64748b'
        : '#38bdf8';

    return (
      <View
        style={[
          styles.card,
          { borderLeftColor: game.accentHex },
          item.completed && styles.cardCompleted,
        ]}
      >
        <View style={styles.cardTopRow}>
          <View style={styles.badgeRow}>
            <View
              style={[
                styles.gamePill,
                { backgroundColor: game.accentBg, borderColor: game.accentBorder },
              ]}
            >
              <View style={[styles.dot, { backgroundColor: game.accentHex }]} />
              <Text style={[styles.gamePillText, { color: game.accentHex }]}>
                {game.shortName}
              </Text>
            </View>
            <View style={styles.catPill}>
              <Text style={styles.catPillText}>
                {CATEGORY_LABELS[item.category]}
              </Text>
            </View>
          </View>

          <Pressable
            onPress={() => onToggleCompleted(item.id)}
            hitSlop={10}
            style={styles.checkBtn}
          >
            {item.completed ? (
              <CheckCircle2 size={22} color="#34d399" />
            ) : (
              <Circle size={22} color="#64748b" />
            )}
          </Pressable>
        </View>

        <Text
          style={[styles.eventTitle, item.completed && styles.eventTitleDone]}
        >
          {item.title}
        </Text>

        {item.description ? (
          <Text style={styles.eventDesc} numberOfLines={2}>
            {item.description}
          </Text>
        ) : null}

        <View style={styles.cardFooter}>
          <View style={styles.timeInfo}>
            <CalendarClock size={14} color="#94a3b8" />
            <Text style={styles.timeText}>
              {isUpcoming
                ? `Mulai: ${formatWibDateTime(item.startTime)}`
                : `Selesai: ${formatWibDateTime(item.endTime)}`}
            </Text>
          </View>
          <View
            style={[
              styles.countdownBadge,
              { borderColor: badgeColor, backgroundColor: `${badgeColor}1f` },
            ]}
          >
            <Text style={[styles.countdownText, { color: badgeColor }]}>
              {isUpcoming ? 'Mendatang' : countdown.label}
            </Text>
          </View>
        </View>
      </View>
    );
  };

  return (
    <View style={styles.container}>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        style={styles.filterBar}
        contentContainerStyle={styles.filterContent}
      >
        <Pressable
          onPress={() => setSelectedGame('all')}
          style={[
            styles.filterChip,
            selectedGame === 'all' && styles.filterChipActive,
          ]}
        >
          <Text
            style={[
              styles.filterChipText,
              selectedGame === 'all' && styles.filterChipTextActive,
            ]}
          >
            Semua ({events.filter((e) => !e.isHidden && !e.completed).length})
          </Text>
        </Pressable>
        {GAME_ORDER.map((gid) => {
          const g = GAMES[gid];
          const active = selectedGame === gid;
          return (
            <Pressable
              key={gid}
              onPress={() => setSelectedGame(gid)}
              style={[
                styles.filterChip,
                active && {
                  backgroundColor: g.accentBg,
                  borderColor: g.accentHex,
                },
              ]}
            >
              <View style={[styles.dot, { backgroundColor: g.accentHex }]} />
              <Text
                style={[
                  styles.filterChipText,
                  active && { color: g.accentHex, fontWeight: '700' },
                ]}
              >
                {g.shortName}
              </Text>
            </Pressable>
          );
        })}
      </ScrollView>

      <View style={styles.subHeader}>
        <View style={{ flexDirection: 'row', gap: 6 }}>
          <Pressable
            onPress={() =>
              setViewMode((v) => (v === 'list' ? 'calendar' : 'list'))
            }
            style={[
              styles.toggleBtn,
              viewMode === 'calendar' && styles.filterChipActive,
            ]}
          >
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
              {viewMode === 'calendar' ? (
                <List size={13} color="#38bdf8" />
              ) : (
                <Calendar size={13} color="#94a3b8" />
              )}
              <Text
                style={[
                  styles.toggleBtnText,
                  viewMode === 'calendar' && { color: '#38bdf8' },
                ]}
              >
                {viewMode === 'calendar' ? 'Daftar' : 'Kalender'}
              </Text>
            </View>
          </Pressable>

          {viewMode === 'list' ? (
            <Pressable
              onPress={() => setShowCompleted((v) => !v)}
              style={styles.toggleBtn}
            >
              <Text style={styles.toggleBtnText}>
                {showCompleted ? 'Sembunyi Selesai' : 'Lihat Selesai'}
              </Text>
            </Pressable>
          ) : null}
        </View>

        <Pressable onPress={() => setModalOpen(true)} style={styles.addBtn}>
          <Plus size={16} color="#090b10" />
          <Text style={styles.addBtnText}>Tambah</Text>
        </Pressable>
      </View>

      {viewMode === 'calendar' ? (
        <MonthlyCalendarView events={filteredEvents} nowMs={nowMs} />
      ) : (
      <FlatList
        data={filteredEvents}
        keyExtractor={(item) => item.id}
        renderItem={renderEventCard}
        contentContainerStyle={styles.listContent}
        ListHeaderComponent={
          urgentEvents.length > 0 ? (
            <View style={styles.urgentBanner}>
              <View style={styles.urgentHeader}>
                <AlertTriangle size={16} color="#fbbf24" />
                <Text style={styles.urgentTitle}>
                  Prioritas &lt; 3 Hari ({urgentEvents.length} Event)
                </Text>
              </View>
              {urgentEvents.slice(0, 3).map((ev) => {
                const cd = getCountdown(ev.endTime, nowMs);
                return (
                  <View key={ev.id} style={styles.urgentRow}>
                    <Text style={styles.urgentName} numberOfLines={1}>
                      • [{GAMES[ev.gameId].shortName}] {ev.title}
                    </Text>
                    <Text style={styles.urgentCountdown}>{cd.label}</Text>
                  </View>
                );
              })}
            </View>
          ) : undefined
        }
        ListEmptyComponent={
          <View style={styles.emptyBox}>
            <Text style={styles.emptyText}>
              Tidak ada event aktif untuk filter ini.
            </Text>
          </View>
        }
      />
      )}

      <Modal
        visible={modalOpen}
        animationType="slide"
        transparent
        onRequestClose={() => setModalOpen(false)}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Tambah Event Manual</Text>
              <Pressable onPress={() => setModalOpen(false)} hitSlop={8}>
                <X size={20} color="#94a3b8" />
              </Pressable>
            </View>

            <Text style={styles.inputLabel}>Pilih Game</Text>
            <View style={styles.optionWrap}>
              {GAME_ORDER.map((gid) => {
                const g = GAMES[gid];
                const selected = formGame === gid;
                return (
                  <Pressable
                    key={gid}
                    onPress={() => setFormGame(gid)}
                    style={[
                      styles.optionChip,
                      selected && {
                        borderColor: g.accentHex,
                        backgroundColor: g.accentBg,
                      },
                    ]}
                  >
                    <Text
                      style={[
                        styles.optionChipText,
                        selected && { color: g.accentHex },
                      ]}
                    >
                      {g.shortName}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            <Text style={styles.inputLabel}>Kategori</Text>
            <View style={styles.optionWrap}>
              {CATEGORIES.map((cat) => {
                const selected = formCategory === cat;
                return (
                  <Pressable
                    key={cat}
                    onPress={() => setFormCategory(cat)}
                    style={[
                      styles.optionChip,
                      selected && styles.optionChipSelected,
                    ]}
                  >
                    <Text
                      style={[
                        styles.optionChipText,
                        selected && styles.optionChipTextSelected,
                      ]}
                    >
                      {CATEGORY_LABELS[cat]}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            <Text style={styles.inputLabel}>Judul Event</Text>
            <TextInput
              value={formTitle}
              onChangeText={setFormTitle}
              placeholder="Contoh: Imaginarium Theater Reset"
              placeholderTextColor="#64748b"
              style={styles.input}
            />

            <Text style={styles.inputLabel}>Durasi (hari dari sekarang)</Text>
            <TextInput
              value={formDays}
              onChangeText={setFormDays}
              keyboardType="number-pad"
              placeholder="7"
              placeholderTextColor="#64748b"
              style={styles.input}
            />

            <Text style={styles.inputLabel}>Catatan Singkat (opsional)</Text>
            <TextInput
              value={formDesc}
              onChangeText={setFormDesc}
              placeholder="Reward atau target yang perlu dikejar"
              placeholderTextColor="#64748b"
              style={styles.input}
            />

            <Pressable onPress={handleCreate} style={styles.submitBtn}>
              <Text style={styles.submitBtnText}>Simpan Event</Text>
            </Pressable>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  filterBar: { maxHeight: 48, marginBottom: 8 },
  filterContent: { paddingHorizontal: 16, gap: 8, alignItems: 'center' },
  filterChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: '#1e293b',
    backgroundColor: '#111622',
  },
  filterChipActive: {
    borderColor: '#38bdf8',
    backgroundColor: 'rgba(56, 189, 248, 0.16)',
  },
  filterChipText: { color: '#94a3b8', fontSize: 13, fontWeight: '600' },
  filterChipTextActive: { color: '#e0f2fe' },
  dot: { width: 8, height: 8, borderRadius: 4 },
  subHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 16,
    marginBottom: 10,
  },
  toggleBtn: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    backgroundColor: '#111622',
    borderWidth: 1,
    borderColor: '#1e293b',
  },
  toggleBtnText: { color: '#94a3b8', fontSize: 12, fontWeight: '600' },
  addBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 8,
    backgroundColor: '#38bdf8',
  },
  addBtnText: { color: '#090b10', fontSize: 12, fontWeight: '700' },
  listContent: { paddingHorizontal: 16, paddingBottom: 24, gap: 12 },
  urgentBanner: {
    backgroundColor: 'rgba(245, 158, 11, 0.1)',
    borderWidth: 1,
    borderColor: 'rgba(245, 158, 11, 0.35)',
    borderRadius: 14,
    padding: 12,
    marginBottom: 4,
    gap: 6,
  },
  urgentHeader: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  urgentTitle: { color: '#fcd34d', fontSize: 13, fontWeight: '700' },
  urgentRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 8,
  },
  urgentName: { color: '#e2e8f0', fontSize: 12, flex: 1 },
  urgentCountdown: {
    color: '#fbbf24',
    fontSize: 12,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  card: {
    backgroundColor: '#111622',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#1e293b',
    borderLeftWidth: 4,
    padding: 14,
    gap: 8,
  },
  cardCompleted: { opacity: 0.55 },
  cardTopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  badgeRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  gamePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
    borderWidth: 1,
  },
  gamePillText: { fontSize: 11, fontWeight: '700' },
  catPill: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
    backgroundColor: '#1e293b',
  },
  catPillText: { color: '#cbd5e1', fontSize: 11, fontWeight: '600' },
  checkBtn: { padding: 2 },
  eventTitle: { color: '#f8fafc', fontSize: 15, fontWeight: '700' },
  eventTitleDone: { textDecorationLine: 'line-through', color: '#94a3b8' },
  eventDesc: { color: '#94a3b8', fontSize: 13, lineHeight: 18 },
  cardFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 4,
    gap: 8,
  },
  timeInfo: { flexDirection: 'row', alignItems: 'center', gap: 5, flex: 1 },
  timeText: { color: '#94a3b8', fontSize: 11 },
  countdownBadge: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
    borderWidth: 1,
  },
  countdownText: {
    fontSize: 11,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  emptyBox: { padding: 32, alignItems: 'center' },
  emptyText: { color: '#64748b', fontSize: 14 },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.7)',
    justifyContent: 'flex-end',
  },
  modalCard: {
    backgroundColor: '#111622',
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    padding: 20,
    borderTopWidth: 1,
    borderColor: '#1e293b',
    gap: 10,
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 4,
  },
  modalTitle: { color: '#f8fafc', fontSize: 17, fontWeight: '700' },
  inputLabel: { color: '#cbd5e1', fontSize: 12, fontWeight: '600' },
  optionWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  optionChip: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#334155',
    backgroundColor: '#090b10',
  },
  optionChipSelected: {
    borderColor: '#38bdf8',
    backgroundColor: 'rgba(56, 189, 248, 0.16)',
  },
  optionChipText: { color: '#94a3b8', fontSize: 12, fontWeight: '600' },
  optionChipTextSelected: { color: '#38bdf8' },
  input: {
    backgroundColor: '#090b10',
    borderWidth: 1,
    borderColor: '#334155',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    color: '#f8fafc',
    fontSize: 14,
  },
  submitBtn: {
    backgroundColor: '#38bdf8',
    borderRadius: 12,
    paddingVertical: 13,
    alignItems: 'center',
    marginTop: 6,
  },
  submitBtnText: { color: '#090b10', fontSize: 14, fontWeight: '700' },
});
