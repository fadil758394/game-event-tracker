import React from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { CheckSquare, Clock, Square } from 'lucide-react-native';
import { GAMES } from '../lib/games';
import {
  RESET_TASKS,
  getDailyResetWindow,
  getWeeklyResetWindow,
} from '../lib/resets';
import { getCountdown } from '../lib/time';
import { ChecklistTimestamps, ResetTaskDefinition } from '../types/event';

interface ChecklistScreenProps {
  checkedMap: ChecklistTimestamps;
  nowMs: number;
  onToggleTask: (taskId: string, currentlyChecked: boolean) => void;
}

export function ChecklistScreen({
  checkedMap,
  nowMs,
  onToggleTask,
}: ChecklistScreenProps) {
  const dailyWindow = getDailyResetWindow(nowMs);
  const weeklyWindow = getWeeklyResetWindow(nowMs);
  const dailyResetCountdown = getCountdown(dailyWindow.nextResetMs, nowMs);
  const weeklyResetCountdown = getCountdown(weeklyWindow.nextResetMs, nowMs);

  const dailyTasks = RESET_TASKS.filter((t) => t.cadence === 'daily');
  const weeklyTasks = RESET_TASKS.filter((t) => t.cadence === 'weekly');

  const isTaskChecked = (task: ResetTaskDefinition): boolean => {
    const ts = checkedMap[task.id];
    if (!ts) return false;
    const boundary =
      task.cadence === 'daily'
        ? dailyWindow.lastResetMs
        : weeklyWindow.lastResetMs;
    return ts >= boundary;
  };

  const dailyDoneCount = dailyTasks.filter(isTaskChecked).length;
  const weeklyDoneCount = weeklyTasks.filter(isTaskChecked).length;

  const renderTask = (task: ResetTaskDefinition) => {
    const checked = isTaskChecked(task);
    const game = GAMES[task.gameId];

    return (
      <Pressable
        key={task.id}
        onPress={() => onToggleTask(task.id, checked)}
        style={[
          styles.taskCard,
          { borderLeftColor: game.accentHex },
          checked && styles.taskCardDone,
        ]}
      >
        <View style={styles.checkboxWrap}>
          {checked ? (
            <CheckSquare size={22} color="#34d399" />
          ) : (
            <Square size={22} color="#64748b" />
          )}
        </View>
        <View style={styles.taskBody}>
          <Text style={[styles.gameTag, { color: game.accentHex }]}>
            {game.name}
          </Text>
          <Text style={[styles.taskLabel, checked && styles.taskLabelDone]}>
            {task.label}
          </Text>
          <Text style={styles.taskHint}>{task.hint}</Text>
        </View>
      </Pressable>
    );
  };

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.content}
    >
      <View style={styles.sectionHeader}>
        <View>
          <Text style={styles.sectionTitle}>
            Daily Reset ({dailyDoneCount}/{dailyTasks.length})
          </Text>
          <View style={styles.resetRow}>
            <Clock size={12} color="#94a3b8" />
            <Text style={styles.resetText}>
              Reset 03:00 WIB • {dailyResetCountdown.label}
            </Text>
          </View>
        </View>
        <View style={styles.progressPill}>
          <Text style={styles.progressText}>
            {Math.round((dailyDoneCount / dailyTasks.length) * 100)}%
          </Text>
        </View>
      </View>

      <View style={styles.progressTrack}>
        <View
          style={[
            styles.progressFill,
            { width: `${(dailyDoneCount / dailyTasks.length) * 100}%` },
          ]}
        />
      </View>

      <View style={styles.taskList}>{dailyTasks.map(renderTask)}</View>

      <View style={[styles.sectionHeader, styles.weeklyHeader]}>
        <View>
          <Text style={styles.sectionTitle}>
            Weekly Reset ({weeklyDoneCount}/{weeklyTasks.length})
          </Text>
          <View style={styles.resetRow}>
            <Clock size={12} color="#94a3b8" />
            <Text style={styles.resetText}>
              Reset Senin 03:00 WIB • {weeklyResetCountdown.label}
            </Text>
          </View>
        </View>
        <View style={styles.progressPill}>
          <Text style={styles.progressText}>
            {Math.round((weeklyDoneCount / weeklyTasks.length) * 100)}%
          </Text>
        </View>
      </View>

      <View style={styles.taskList}>{weeklyTasks.map(renderTask)}</View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  content: { padding: 16, paddingBottom: 28 },
  sectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 10,
  },
  weeklyHeader: { marginTop: 22 },
  sectionTitle: { color: '#f8fafc', fontSize: 16, fontWeight: '700' },
  resetRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    marginTop: 3,
  },
  resetText: {
    color: '#94a3b8',
    fontSize: 12,
    fontVariant: ['tabular-nums'],
  },
  progressPill: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
    backgroundColor: 'rgba(52, 211, 153, 0.14)',
    borderWidth: 1,
    borderColor: 'rgba(52, 211, 153, 0.35)',
  },
  progressText: { color: '#34d399', fontSize: 12, fontWeight: '700' },
  progressTrack: {
    height: 6,
    borderRadius: 999,
    backgroundColor: '#1e293b',
    overflow: 'hidden',
    marginBottom: 14,
  },
  progressFill: {
    height: '100%',
    backgroundColor: '#34d399',
    borderRadius: 999,
  },
  taskList: { gap: 10 },
  taskCard: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    backgroundColor: '#111622',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#1e293b',
    borderLeftWidth: 4,
    padding: 14,
    gap: 12,
  },
  taskCardDone: { opacity: 0.6 },
  checkboxWrap: { paddingTop: 2 },
  taskBody: { flex: 1, gap: 3 },
  gameTag: { fontSize: 11, fontWeight: '700', textTransform: 'uppercase' },
  taskLabel: { color: '#f8fafc', fontSize: 14, fontWeight: '700' },
  taskLabelDone: { textDecorationLine: 'line-through', color: '#94a3b8' },
  taskHint: { color: '#94a3b8', fontSize: 12, lineHeight: 17 },
});
