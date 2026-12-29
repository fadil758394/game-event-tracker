import React, { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { ChevronLeft, ChevronRight } from 'lucide-react-native';
import { GAMES } from '../lib/games';
import { DAY_MS, WIB_OFFSET_MS, formatWibDateTime } from '../lib/time';
import { GameEvent } from '../types/event';

const MONTH_NAMES = [
  'Januari',
  'Februari',
  'Maret',
  'April',
  'Mei',
  'Juni',
  'Juli',
  'Agustus',
  'September',
  'Oktober',
  'November',
  'Desember',
];
const DAY_HEADERS = ['Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab', 'Min'];

interface MonthlyCalendarViewProps {
  events: GameEvent[];
  nowMs: number;
}

export function MonthlyCalendarView({
  events,
  nowMs,
}: MonthlyCalendarViewProps) {
  const initialWib = new Date(nowMs + WIB_OFFSET_MS);
  const [year, setYear] = useState(initialWib.getUTCFullYear());
  const [month, setMonth] = useState(initialWib.getUTCMonth());
  const [selectedDay, setSelectedDay] = useState(initialWib.getUTCDate());

  const todayWib = new Date(nowMs + WIB_OFFSET_MS);
  const isCurrentMonth =
    todayWib.getUTCFullYear() === year && todayWib.getUTCMonth() === month;

  const { cells, daysInMonth } = useMemo(() => {
    const firstWeekday = (new Date(Date.UTC(year, month, 1)).getUTCDay() + 6) % 7;
    const totalDays = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
    const grid: Array<number | null> = [];
    for (let i = 0; i < firstWeekday; i++) grid.push(null);
    for (let d = 1; d <= totalDays; d++) grid.push(d);
    while (grid.length % 7 !== 0) grid.push(null);
    return { cells: grid, daysInMonth: totalDays };
  }, [year, month]);

  const eventsForDay = (day: number): GameEvent[] => {
    const dayStartUtc = Date.UTC(year, month, day, 0, 0, 0) - WIB_OFFSET_MS;
    const dayEndUtc = dayStartUtc + DAY_MS - 1;
    return events.filter(
      (ev) => !ev.isHidden && ev.startTime <= dayEndUtc && ev.endTime >= dayStartUtc
    );
  };

  const activeDay = Math.min(selectedDay, daysInMonth);
  const selectedEvents = eventsForDay(activeDay);

  const prevMonth = () => {
    if (month === 0) {
      setYear((y) => y - 1);
      setMonth(11);
    } else {
      setMonth((m) => m - 1);
    }
    setSelectedDay(1);
  };

  const nextMonth = () => {
    if (month === 11) {
      setYear((y) => y + 1);
      setMonth(0);
    } else {
      setMonth((m) => m + 1);
    }
    setSelectedDay(1);
  };

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <View style={styles.monthHeader}>
        <Pressable onPress={prevMonth} style={styles.navBtn} hitSlop={8}>
          <ChevronLeft size={18} color="#e2e8f0" />
        </Pressable>
        <Text style={styles.monthTitle}>
          {MONTH_NAMES[month]} {year}
        </Text>
        <Pressable onPress={nextMonth} style={styles.navBtn} hitSlop={8}>
          <ChevronRight size={18} color="#e2e8f0" />
        </Pressable>
      </View>

      <View style={styles.weekHeader}>
        {DAY_HEADERS.map((d) => (
          <Text key={d} style={styles.weekHeaderText}>
            {d}
          </Text>
        ))}
      </View>

      <View style={styles.grid}>
        {cells.map((day, idx) => {
          if (day === null) {
            return <View key={`empty-${idx}`} style={styles.cell} />;
          }
          const dayEvs = eventsForDay(day);
          const uniqueGames = Array.from(new Set(dayEvs.map((e) => e.gameId)));
          const isToday = isCurrentMonth && day === todayWib.getUTCDate();
          const isSelected = day === activeDay;

          return (
            <Pressable
              key={`day-${day}`}
              onPress={() => setSelectedDay(day)}
              style={[
                styles.cell,
                isToday && styles.cellToday,
                isSelected && styles.cellSelected,
              ]}
            >
              <Text
                style={[
                  styles.dayNum,
                  isToday && styles.dayNumToday,
                  isSelected && styles.dayNumSelected,
                ]}
              >
                {day}
              </Text>
              <View style={styles.dotRow}>
                {uniqueGames.slice(0, 4).map((gid) => (
                  <View
                    key={gid}
                    style={[
                      styles.gameDot,
                      { backgroundColor: GAMES[gid].accentHex },
                    ]}
                  />
                ))}
              </View>
            </Pressable>
          );
        })}
      </View>

      <View style={styles.selectedSection}>
        <Text style={styles.selectedTitle}>
          Event pada {activeDay} {MONTH_NAMES[month]} {year} ({selectedEvents.length})
        </Text>
        {selectedEvents.length === 0 ? (
          <Text style={styles.emptyText}>
            Tidak ada event aktif pada tanggal ini.
          </Text>
        ) : (
          selectedEvents.map((ev) => {
            const game = GAMES[ev.gameId];
            return (
              <View
                key={ev.id}
                style={[styles.eventRow, { borderLeftColor: game.accentHex }]}
              >
                <Text style={[styles.gameTag, { color: game.accentHex }]}>
                  {game.shortName}
                </Text>
                <Text style={styles.eventTitle}>{ev.title}</Text>
                <Text style={styles.eventDate}>
                  Selesai: {formatWibDateTime(ev.endTime)}
                </Text>
              </View>
            );
          })
        )}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { paddingHorizontal: 16, paddingBottom: 24, gap: 12 },
  monthHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  navBtn: {
    padding: 8,
    borderRadius: 10,
    backgroundColor: '#111622',
    borderWidth: 1,
    borderColor: '#1e293b',
  },
  monthTitle: { color: '#f8fafc', fontSize: 16, fontWeight: '700' },
  weekHeader: { flexDirection: 'row' },
  weekHeaderText: {
    flex: 1,
    textAlign: 'center',
    color: '#64748b',
    fontSize: 11,
    fontWeight: '700',
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    backgroundColor: '#111622',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#1e293b',
    padding: 6,
  },
  cell: {
    width: '14.285%',
    aspectRatio: 1,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 10,
    gap: 3,
  },
  cellToday: {
    borderWidth: 1,
    borderColor: '#38bdf8',
  },
  cellSelected: {
    backgroundColor: 'rgba(56, 189, 248, 0.22)',
  },
  dayNum: { color: '#cbd5e1', fontSize: 13, fontWeight: '600' },
  dayNumToday: { color: '#38bdf8', fontWeight: '800' },
  dayNumSelected: { color: '#ffffff', fontWeight: '800' },
  dotRow: { flexDirection: 'row', gap: 2, height: 5 },
  gameDot: { width: 5, height: 5, borderRadius: 3 },
  selectedSection: { gap: 8, marginTop: 4 },
  selectedTitle: { color: '#f8fafc', fontSize: 14, fontWeight: '700' },
  emptyText: { color: '#64748b', fontSize: 13 },
  eventRow: {
    backgroundColor: '#111622',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#1e293b',
    borderLeftWidth: 4,
    padding: 12,
    gap: 3,
  },
  gameTag: { fontSize: 10, fontWeight: '700', textTransform: 'uppercase' },
  eventTitle: { color: '#f8fafc', fontSize: 14, fontWeight: '700' },
  eventDate: { color: '#94a3b8', fontSize: 11 },
});
