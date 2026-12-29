import React, { useState } from 'react';
import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import {
  CheckSquare,
  Clock,
  Minus,
  Package,
  Plus,
  Square,
  Swords,
  Trash2,
  X,
} from 'lucide-react-native';
import {
  EndgameModeItem,
  PrefarmItem,
} from '../hooks/useEndgamePrefarm';
import { GAME_ORDER, GAMES } from '../lib/games';
import {
  RESET_TASKS,
  getDailyResetWindow,
  getWeeklyResetWindow,
} from '../lib/resets';
import { getCountdown } from '../lib/time';
import {
  ChecklistTimestamps,
  GameId,
  ResetTaskDefinition,
} from '../types/event';

interface ChecklistScreenProps {
  checkedMap: ChecklistTimestamps;
  nowMs: number;
  onToggleTask: (taskId: string, currentlyChecked: boolean) => void;
  endgame: EndgameModeItem[];
  onStepEndgameStars: (id: string, delta: number) => void;
  onToggleEndgameFullClear: (id: string) => void;
  prefarm: PrefarmItem[];
  onStepPrefarmCount: (id: string, delta: number) => void;
  onAddPrefarm: (
    gameId: GameId,
    characterName: string,
    materialName: string,
    targetCount: number
  ) => void;
  onDeletePrefarm: (id: string) => void;
}

type SubTab = 'resets' | 'endgame' | 'prefarm';

export function ChecklistScreen({
  checkedMap,
  nowMs,
  onToggleTask,
  endgame,
  onStepEndgameStars,
  onToggleEndgameFullClear,
  prefarm,
  onStepPrefarmCount,
  onAddPrefarm,
  onDeletePrefarm,
}: ChecklistScreenProps) {
  const [subTab, setSubTab] = useState<SubTab>('resets');
  const [prefarmModal, setPrefarmModal] = useState(false);
  const [pfGame, setPfGame] = useState<GameId>('genshin');
  const [pfChar, setPfChar] = useState('');
  const [pfMat, setPfMat] = useState('');
  const [pfTarget, setPfTarget] = useState('46');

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

  const handleSavePrefarm = () => {
    if (!pfChar.trim()) return;
    onAddPrefarm(
      pfGame,
      pfChar.trim(),
      pfMat.trim() || 'Material',
      parseInt(pfTarget, 10) || 46
    );
    setPfChar('');
    setPfMat('');
    setPfTarget('46');
    setPrefarmModal(false);
  };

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
    <View style={styles.container}>
      <View style={styles.subTabs}>
        <Pressable
          onPress={() => setSubTab('resets')}
          style={[
            styles.subTabBtn,
            subTab === 'resets' && styles.subTabBtnActive,
          ]}
        >
          <CheckSquare
            size={14}
            color={subTab === 'resets' ? '#090b10' : '#94a3b8'}
          />
          <Text
            style={[
              styles.subTabText,
              subTab === 'resets' && styles.subTabTextActive,
            ]}
          >
            Reset
          </Text>
        </Pressable>

        <Pressable
          onPress={() => setSubTab('endgame')}
          style={[
            styles.subTabBtn,
            subTab === 'endgame' && styles.subTabBtnActive,
          ]}
        >
          <Swords
            size={14}
            color={subTab === 'endgame' ? '#090b10' : '#94a3b8'}
          />
          <Text
            style={[
              styles.subTabText,
              subTab === 'endgame' && styles.subTabTextActive,
            ]}
          >
            Endgame
          </Text>
        </Pressable>

        <Pressable
          onPress={() => setSubTab('prefarm')}
          style={[
            styles.subTabBtn,
            subTab === 'prefarm' && styles.subTabBtnActive,
          ]}
        >
          <Package
            size={14}
            color={subTab === 'prefarm' ? '#090b10' : '#94a3b8'}
          />
          <Text
            style={[
              styles.subTabText,
              subTab === 'prefarm' && styles.subTabTextActive,
            ]}
          >
            Prefarm
          </Text>
        </Pressable>
      </View>

      {subTab === 'resets' && (
        <ScrollView contentContainerStyle={styles.content}>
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
      )}

      {subTab === 'endgame' && (
        <ScrollView contentContainerStyle={styles.content}>
          <View style={styles.taskList}>
            {endgame.map((item) => {
              const game = GAMES[item.gameId];
              const pct = Math.round((item.currentStars / item.maxStars) * 100);
              const full = item.currentStars >= item.maxStars;
              return (
                <View
                  key={item.id}
                  style={[
                    styles.trackerCard,
                    { borderLeftColor: game.accentHex },
                  ]}
                >
                  <View style={styles.cardTop}>
                    <View>
                      <Text style={[styles.gameTag, { color: game.accentHex }]}>
                        {game.name}
                      </Text>
                      <Text style={styles.taskLabel}>{item.name}</Text>
                      <Text style={styles.taskHint}>{item.rewardLabel}</Text>
                    </View>
                    <Pressable
                      onPress={() => onToggleEndgameFullClear(item.id)}
                      style={[
                        styles.clearBtn,
                        full && styles.clearBtnActive,
                      ]}
                    >
                      <Text
                        style={[
                          styles.clearBtnText,
                          full && styles.clearBtnTextActive,
                        ]}
                      >
                        {full ? 'Full Clear ✓' : 'Full Clear'}
                      </Text>
                    </Pressable>
                  </View>

                  <View style={styles.progressTrackSmall}>
                    <View
                      style={[
                        styles.progressFill,
                        {
                          width: `${pct}%`,
                          backgroundColor: full ? '#34d399' : game.accentHex,
                        },
                      ]}
                    />
                  </View>

                  <View style={styles.stepperRow}>
                    <Text style={styles.counterText}>
                      ★ {item.currentStars} / {item.maxStars}
                    </Text>
                    <View style={styles.stepperBtns}>
                      <Pressable
                        onPress={() => onStepEndgameStars(item.id, -3)}
                        style={styles.stepBtn}
                      >
                        <Text style={styles.stepBtnText}>-3</Text>
                      </Pressable>
                      <Pressable
                        onPress={() => onStepEndgameStars(item.id, -1)}
                        style={styles.stepBtn}
                      >
                        <Minus size={14} color="#e2e8f0" />
                      </Pressable>
                      <Pressable
                        onPress={() => onStepEndgameStars(item.id, 1)}
                        style={styles.stepBtn}
                      >
                        <Plus size={14} color="#e2e8f0" />
                      </Pressable>
                      <Pressable
                        onPress={() => onStepEndgameStars(item.id, 3)}
                        style={styles.stepBtn}
                      >
                        <Text style={styles.stepBtnText}>+3</Text>
                      </Pressable>
                    </View>
                  </View>
                </View>
              );
            })}
          </View>
        </ScrollView>
      )}

      {subTab === 'prefarm' && (
        <ScrollView contentContainerStyle={styles.content}>
          <View style={styles.prefarmHeader}>
            <Text style={styles.metaText}>{prefarm.length} item prefarm</Text>
            <Pressable
              onPress={() => setPrefarmModal(true)}
              style={styles.addBtn}
            >
              <Plus size={15} color="#090b10" />
              <Text style={styles.addBtnText}>Tambah Material</Text>
            </Pressable>
          </View>

          <View style={styles.taskList}>
            {prefarm.map((item) => {
              const game = GAMES[item.gameId];
              const pct = Math.min(
                100,
                Math.round((item.currentCount / item.targetCount) * 100)
              );
              const done = item.currentCount >= item.targetCount;
              return (
                <View
                  key={item.id}
                  style={[
                    styles.trackerCard,
                    { borderLeftColor: game.accentHex },
                  ]}
                >
                  <View style={styles.cardTop}>
                    <View style={{ flex: 1 }}>
                      <Text style={[styles.gameTag, { color: game.accentHex }]}>
                        {game.shortName} • {item.characterName}
                      </Text>
                      <Text style={styles.taskLabel}>{item.materialName}</Text>
                    </View>
                    <Pressable
                      onPress={() => onDeletePrefarm(item.id)}
                      hitSlop={10}
                    >
                      <Trash2 size={16} color="#64748b" />
                    </Pressable>
                  </View>

                  <View style={styles.progressTrackSmall}>
                    <View
                      style={[
                        styles.progressFill,
                        {
                          width: `${pct}%`,
                          backgroundColor: done ? '#34d399' : '#38bdf8',
                        },
                      ]}
                    />
                  </View>

                  <View style={styles.stepperRow}>
                    <Text style={styles.counterText}>
                      {item.currentCount} / {item.targetCount} ({pct}%)
                    </Text>
                    <View style={styles.stepperBtns}>
                      <Pressable
                        onPress={() => onStepPrefarmCount(item.id, -5)}
                        style={styles.stepBtn}
                      >
                        <Text style={styles.stepBtnText}>-5</Text>
                      </Pressable>
                      <Pressable
                        onPress={() => onStepPrefarmCount(item.id, -1)}
                        style={styles.stepBtn}
                      >
                        <Minus size={14} color="#e2e8f0" />
                      </Pressable>
                      <Pressable
                        onPress={() => onStepPrefarmCount(item.id, 1)}
                        style={styles.stepBtn}
                      >
                        <Plus size={14} color="#e2e8f0" />
                      </Pressable>
                      <Pressable
                        onPress={() => onStepPrefarmCount(item.id, 5)}
                        style={styles.stepBtn}
                      >
                        <Text style={styles.stepBtnText}>+5</Text>
                      </Pressable>
                    </View>
                  </View>
                </View>
              );
            })}
          </View>
        </ScrollView>
      )}

      <Modal
        visible={prefarmModal}
        animationType="slide"
        transparent
        onRequestClose={() => setPrefarmModal(false)}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Tambah Target Prefarm</Text>
              <Pressable onPress={() => setPrefarmModal(false)} hitSlop={8}>
                <X size={20} color="#94a3b8" />
              </Pressable>
            </View>

            <View style={styles.optionWrap}>
              {GAME_ORDER.map((gid) => {
                const g = GAMES[gid];
                const selected = pfGame === gid;
                return (
                  <Pressable
                    key={gid}
                    onPress={() => setPfGame(gid)}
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

            <TextInput
              value={pfChar}
              onChangeText={setPfChar}
              placeholder="Nama Karakter (mis. Mavuika / Castorice)"
              placeholderTextColor="#64748b"
              style={styles.input}
            />
            <TextInput
              value={pfMat}
              onChangeText={setPfMat}
              placeholder="Nama Material (mis. Boss Drop / Talent Book)"
              placeholderTextColor="#64748b"
              style={styles.input}
            />
            <TextInput
              value={pfTarget}
              onChangeText={setPfTarget}
              keyboardType="number-pad"
              placeholder="Target jumlah (mis. 46)"
              placeholderTextColor="#64748b"
              style={styles.input}
            />

            <Pressable onPress={handleSavePrefarm} style={styles.submitBtn}>
              <Text style={styles.submitBtnText}>Simpan Target Prefarm</Text>
            </Pressable>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  subTabs: {
    flexDirection: 'row',
    paddingHorizontal: 16,
    gap: 8,
    marginBottom: 8,
  },
  subTabBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 8,
    borderRadius: 10,
    backgroundColor: '#111622',
    borderWidth: 1,
    borderColor: '#1e293b',
  },
  subTabBtnActive: { backgroundColor: '#38bdf8', borderColor: '#38bdf8' },
  subTabText: { color: '#94a3b8', fontSize: 12, fontWeight: '700' },
  subTabTextActive: { color: '#090b10' },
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
  progressTrackSmall: {
    height: 6,
    borderRadius: 999,
    backgroundColor: '#1e293b',
    overflow: 'hidden',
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
  trackerCard: {
    backgroundColor: '#111622',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#1e293b',
    borderLeftWidth: 4,
    padding: 14,
    gap: 10,
  },
  cardTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: 10,
  },
  clearBtn: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#334155',
    backgroundColor: '#090b10',
  },
  clearBtnActive: {
    borderColor: '#34d399',
    backgroundColor: 'rgba(52, 211, 153, 0.16)',
  },
  clearBtnText: { color: '#94a3b8', fontSize: 11, fontWeight: '700' },
  clearBtnTextActive: { color: '#34d399' },
  stepperRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  counterText: {
    color: '#e2e8f0',
    fontSize: 13,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  stepperBtns: { flexDirection: 'row', gap: 6 },
  stepBtn: {
    minWidth: 32,
    height: 30,
    borderRadius: 8,
    backgroundColor: '#1e293b',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 8,
  },
  stepBtnText: { color: '#e2e8f0', fontSize: 12, fontWeight: '700' },
  prefarmHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  metaText: { color: '#94a3b8', fontSize: 13, fontWeight: '600' },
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
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.72)',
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
  },
  modalTitle: { color: '#f8fafc', fontSize: 17, fontWeight: '700' },
  optionWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  optionChip: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#334155',
    backgroundColor: '#090b10',
  },
  optionChipText: { color: '#94a3b8', fontSize: 12, fontWeight: '600' },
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
    marginTop: 4,
  },
  submitBtnText: { color: '#090b10', fontSize: 14, fontWeight: '700' },
});
