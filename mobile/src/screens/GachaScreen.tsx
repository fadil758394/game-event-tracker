import React, { useMemo, useState } from 'react';
import {
  FlatList,
  Modal,
  Pressable,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Dices, History, Plus, Sparkles, Trash2, X } from 'lucide-react-native';
import { GachaSimulatorView } from '../components/GachaSimulatorView';
import { AddGachaPlanInput, AddPullInput } from '../hooks/useGachaData';
import { calculateGachaProjection } from '../lib/gacha';
import { GAME_ORDER, GAMES } from '../lib/games';
import { formatWibShortDate } from '../lib/time';
import {
  GachaPlan,
  GameEvent,
  GameId,
  PullRecord,
  PullResult,
} from '../types/event';

interface GachaScreenProps {
  plans: GachaPlan[];
  pulls: PullRecord[];
  events: GameEvent[];
  nowMs: number;
  onAddPlan: (input: AddGachaPlanInput) => void;
  onDeletePlan: (planId: string) => void;
  onAddPull: (input: AddPullInput) => void;
  onDeletePull: (pullId: string) => void;
}

const RESULT_LABELS: Record<PullResult, { label: string; color: string }> = {
  won_5050: { label: 'Menang 50/50', color: '#34d399' },
  lost_5050: { label: 'Kalah 50/50', color: '#fb7185' },
  guaranteed: { label: 'Guaranteed', color: '#38bdf8' },
};

export function GachaScreen({
  plans,
  pulls,
  events,
  nowMs,
  onAddPlan,
  onDeletePlan,
  onAddPull,
  onDeletePull,
}: GachaScreenProps) {
  const [subTab, setSubTab] = useState<'planner' | 'history' | 'simulator'>(
    'planner'
  );
  const [planModal, setPlanModal] = useState(false);
  const [pullModal, setPullModal] = useState(false);

  // Plan form state
  const [planGame, setPlanGame] = useState<GameId>('genshin');
  const [planTarget, setPlanTarget] = useState('');
  const [planDays, setPlanDays] = useState('21');
  const [planCurrency, setPlanCurrency] = useState('6400');
  const [planPulls, setPlanPulls] = useState('10');
  const [planPity, setPlanPity] = useState('0');
  const [planTargetPulls, setPlanTargetPulls] = useState('160');
  const [planGuaranteed, setPlanGuaranteed] = useState(false);
  const [planMonthly, setPlanMonthly] = useState(true);

  // Pull form state
  const [pullGame, setPullGame] = useState<GameId>('genshin');
  const [pullName, setPullName] = useState('');
  const [pullPity, setPullPity] = useState('75');
  const [pullResult, setPullResult] = useState<PullResult>('won_5050');

  const pullStats = useMemo(() => {
    if (pulls.length === 0) {
      return { avgPity: 0, winRate: 0, total: 0 };
    }
    const avgPity = Math.round(
      pulls.reduce((acc, p) => acc + p.pity, 0) / pulls.length
    );
    const fiftyFifty = pulls.filter((p) => p.result !== 'guaranteed');
    const wins = fiftyFifty.filter((p) => p.result === 'won_5050').length;
    const winRate =
      fiftyFifty.length > 0 ? Math.round((wins / fiftyFifty.length) * 100) : 0;
    return { avgPity, winRate, total: pulls.length };
  }, [pulls]);

  const handleSavePlan = () => {
    if (!planTarget.trim()) return;
    onAddPlan({
      gameId: planGame,
      targetName: planTarget.trim(),
      daysUntilBanner: parseInt(planDays, 10) || 21,
      currentCurrency: parseInt(planCurrency, 10) || 0,
      currentPulls: parseInt(planPulls, 10) || 0,
      pityCount: parseInt(planPity, 10) || 0,
      guaranteed: planGuaranteed,
      monthlyPass: planMonthly,
      targetPulls: parseInt(planTargetPulls, 10) || (planGuaranteed ? 90 : 160),
    });
    setPlanTarget('');
    setPlanModal(false);
  };

  const handleSavePull = () => {
    if (!pullName.trim()) return;
    onAddPull({
      gameId: pullGame,
      itemName: pullName.trim(),
      pity: parseInt(pullPity, 10) || 75,
      result: pullResult,
    });
    setPullName('');
    setPullPity('75');
    setPullModal(false);
  };

  return (
    <View style={styles.container}>
      <View style={styles.subTabs}>
        <Pressable
          onPress={() => setSubTab('planner')}
          style={[
            styles.subTabBtn,
            subTab === 'planner' && styles.subTabBtnActive,
          ]}
        >
          <Sparkles
            size={15}
            color={subTab === 'planner' ? '#090b10' : '#94a3b8'}
          />
          <Text
            style={[
              styles.subTabText,
              subTab === 'planner' && styles.subTabTextActive,
            ]}
          >
            Gacha Planner
          </Text>
        </Pressable>

        <Pressable
          onPress={() => setSubTab('history')}
          style={[
            styles.subTabBtn,
            subTab === 'history' && styles.subTabBtnActive,
          ]}
        >
          <History
            size={15}
            color={subTab === 'history' ? '#090b10' : '#94a3b8'}
          />
          <Text
            style={[
              styles.subTabText,
              subTab === 'history' && styles.subTabTextActive,
            ]}
          >
            History
          </Text>
        </Pressable>

        <Pressable
          onPress={() => setSubTab('simulator')}
          style={[
            styles.subTabBtn,
            subTab === 'simulator' && styles.subTabBtnActive,
          ]}
        >
          <Dices
            size={15}
            color={subTab === 'simulator' ? '#090b10' : '#94a3b8'}
          />
          <Text
            style={[
              styles.subTabText,
              subTab === 'simulator' && styles.subTabTextActive,
            ]}
          >
            Simulator
          </Text>
        </Pressable>
      </View>

      {subTab === 'simulator' ? (
        <GachaSimulatorView />
      ) : subTab === 'planner' ? (
        <>
          <View style={styles.actionBar}>
            <Text style={styles.metaText}>{plans.length} target banner</Text>
            <Pressable
              onPress={() => setPlanModal(true)}
              style={styles.addBtn}
            >
              <Plus size={15} color="#090b10" />
              <Text style={styles.addBtnText}>Tambah Target</Text>
            </Pressable>
          </View>

          <FlatList
            data={plans}
            keyExtractor={(item) => item.id}
            contentContainerStyle={styles.listContent}
            renderItem={({ item }) => {
              const game = GAMES[item.gameId];
              const proj = calculateGachaProjection(item, nowMs, events);
              const isSafe = proj.pullsDelta >= 0;

              return (
                <View
                  style={[styles.card, { borderLeftColor: game.accentHex }]}
                >
                  <View style={styles.cardHeader}>
                    <View style={styles.headerLeft}>
                      <Text style={[styles.gameTag, { color: game.accentHex }]}>
                        {game.name}
                      </Text>
                      <Text style={styles.cardTitle}>{item.targetName}</Text>
                    </View>
                    <Pressable
                      onPress={() => onDeletePlan(item.id)}
                      hitSlop={10}
                    >
                      <Trash2 size={16} color="#64748b" />
                    </Pressable>
                  </View>

                  <View style={styles.statGrid}>
                    <View style={styles.statBox}>
                      <Text style={styles.statLabel}>Tabungan</Text>
                      <Text style={styles.statValue}>
                        {proj.currentTotalPulls} pull
                      </Text>
                    </View>
                    <View style={styles.statBox}>
                      <Text style={styles.statLabel}>Proyeksi +{proj.daysRemaining}h</Text>
                      <Text style={styles.statValue}>
                        +{proj.projectedAdditionalPulls} pull
                      </Text>
                    </View>
                    <View style={styles.statBox}>
                      <Text style={styles.statLabel}>Efektif (+Pity)</Text>
                      <Text style={[styles.statValue, { color: '#38bdf8' }]}>
                        {proj.effectivePityPulls}/{item.targetPulls}
                      </Text>
                    </View>
                  </View>

                  <View style={styles.progressTrack}>
                    <View
                      style={[
                        styles.progressFill,
                        {
                          width: `${proj.progressPercent}%`,
                          backgroundColor: isSafe ? '#34d399' : '#fbbf24',
                        },
                      ]}
                    />
                  </View>

                  <View style={styles.cardFooter}>
                    <Text style={styles.footerInfo}>
                      Pity {item.pityCount} •{' '}
                      {item.guaranteed ? 'Guaranteed' : '50/50'} •{' '}
                      {item.monthlyPass ? game.monthlyPassName : 'F2P'}
                    </Text>
                    <Text
                      style={[
                        styles.deltaText,
                        { color: isSafe ? '#34d399' : '#fb7185' },
                      ]}
                    >
                      {isSafe
                        ? `Aman (+${proj.pullsDelta})`
                        : `Kurang ${Math.abs(proj.pullsDelta)}`}
                    </Text>
                  </View>
                </View>
              );
            }}
          />
        </>
      ) : (
        <>
          <View style={styles.summaryRow}>
            <View style={styles.summaryCard}>
              <Text style={styles.summaryLabel}>Total 5★</Text>
              <Text style={styles.summaryVal}>{pullStats.total}</Text>
            </View>
            <View style={styles.summaryCard}>
              <Text style={styles.summaryLabel}>Avg Pity</Text>
              <Text style={styles.summaryVal}>{pullStats.avgPity}</Text>
            </View>
            <View style={styles.summaryCard}>
              <Text style={styles.summaryLabel}>50/50 Win</Text>
              <Text style={[styles.summaryVal, { color: '#34d399' }]}>
                {pullStats.winRate}%
              </Text>
            </View>
          </View>

          <View style={styles.actionBar}>
            <Text style={styles.metaText}>Riwayat 5★ Terbaru</Text>
            <Pressable
              onPress={() => setPullModal(true)}
              style={styles.addBtn}
            >
              <Plus size={15} color="#090b10" />
              <Text style={styles.addBtnText}>Catat Pull</Text>
            </Pressable>
          </View>

          <FlatList
            data={pulls}
            keyExtractor={(item) => item.id}
            contentContainerStyle={styles.listContent}
            renderItem={({ item }) => {
              const game = GAMES[item.gameId];
              const resMeta = RESULT_LABELS[item.result];
              return (
                <View
                  style={[styles.card, { borderLeftColor: game.accentHex }]}
                >
                  <View style={styles.cardHeader}>
                    <View style={styles.headerLeft}>
                      <Text style={[styles.gameTag, { color: game.accentHex }]}>
                        {game.shortName} • {formatWibShortDate(item.pulledAt)}
                      </Text>
                      <Text style={styles.cardTitle}>{item.itemName}</Text>
                    </View>
                    <Pressable
                      onPress={() => onDeletePull(item.id)}
                      hitSlop={10}
                    >
                      <Trash2 size={16} color="#64748b" />
                    </Pressable>
                  </View>
                  <View style={styles.cardFooter}>
                    <Text style={styles.pityBadge}>Pity {item.pity}</Text>
                    <Text
                      style={[styles.resultBadge, { color: resMeta.color }]}
                    >
                      {resMeta.label}
                    </Text>
                  </View>
                </View>
              );
            }}
          />
        </>
      )}

      {/* Modal Tambah Plan */}
      <Modal
        visible={planModal}
        animationType="slide"
        transparent
        onRequestClose={() => setPlanModal(false)}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Tambah Target Gacha</Text>
              <Pressable onPress={() => setPlanModal(false)} hitSlop={8}>
                <X size={20} color="#94a3b8" />
              </Pressable>
            </View>

            <View style={styles.optionWrap}>
              {GAME_ORDER.map((gid) => {
                const g = GAMES[gid];
                const selected = planGame === gid;
                return (
                  <Pressable
                    key={gid}
                    onPress={() => setPlanGame(gid)}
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
              value={planTarget}
              onChangeText={setPlanTarget}
              placeholder="Nama Karakter / Banner Target"
              placeholderTextColor="#64748b"
              style={styles.input}
            />

            <View style={styles.rowInputs}>
              <TextInput
                value={planCurrency}
                onChangeText={setPlanCurrency}
                keyboardType="number-pad"
                placeholder={GAMES[planGame].currencyName}
                placeholderTextColor="#64748b"
                style={[styles.input, styles.halfInput]}
              />
              <TextInput
                value={planPulls}
                onChangeText={setPlanPulls}
                keyboardType="number-pad"
                placeholder="Tiket / Pull"
                placeholderTextColor="#64748b"
                style={[styles.input, styles.halfInput]}
              />
            </View>

            <View style={styles.rowInputs}>
              <TextInput
                value={planPity}
                onChangeText={setPlanPity}
                keyboardType="number-pad"
                placeholder="Pity saat ini"
                placeholderTextColor="#64748b"
                style={[styles.input, styles.halfInput]}
              />
              <TextInput
                value={planDays}
                onChangeText={setPlanDays}
                keyboardType="number-pad"
                placeholder="Hari menuju banner"
                placeholderTextColor="#64748b"
                style={[styles.input, styles.halfInput]}
              />
            </View>

            <TextInput
              value={planTargetPulls}
              onChangeText={setPlanTargetPulls}
              keyboardType="number-pad"
              placeholder="Target total pull (mis. 90 atau 160)"
              placeholderTextColor="#64748b"
              style={styles.input}
            />

            <View style={styles.switchRow}>
              <Text style={styles.switchLabel}>Status Guaranteed (Rate-On)</Text>
              <Switch
                value={planGuaranteed}
                onValueChange={setPlanGuaranteed}
                trackColor={{ false: '#334155', true: '#38bdf8' }}
              />
            </View>

            <View style={styles.switchRow}>
              <Text style={styles.switchLabel}>
                Aktif {GAMES[planGame].monthlyPassName}
              </Text>
              <Switch
                value={planMonthly}
                onValueChange={setPlanMonthly}
                trackColor={{ false: '#334155', true: '#34d399' }}
              />
            </View>

            <Pressable onPress={handleSavePlan} style={styles.submitBtn}>
              <Text style={styles.submitBtnText}>Simpan Target</Text>
            </Pressable>
          </View>
        </View>
      </Modal>

      {/* Modal Catat Pull */}
      <Modal
        visible={pullModal}
        animationType="slide"
        transparent
        onRequestClose={() => setPullModal(false)}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Catat Pull 5★</Text>
              <Pressable onPress={() => setPullModal(false)} hitSlop={8}>
                <X size={20} color="#94a3b8" />
              </Pressable>
            </View>

            <View style={styles.optionWrap}>
              {GAME_ORDER.map((gid) => {
                const g = GAMES[gid];
                const selected = pullGame === gid;
                return (
                  <Pressable
                    key={gid}
                    onPress={() => setPullGame(gid)}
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
              value={pullName}
              onChangeText={setPullName}
              placeholder="Nama Karakter / Senjata 5★"
              placeholderTextColor="#64748b"
              style={styles.input}
            />

            <TextInput
              value={pullPity}
              onChangeText={setPullPity}
              keyboardType="number-pad"
              placeholder="Pity (1 - 90)"
              placeholderTextColor="#64748b"
              style={styles.input}
            />

            <View style={styles.optionWrap}>
              {(['won_5050', 'lost_5050', 'guaranteed'] as PullResult[]).map(
                (res) => {
                  const selected = pullResult === res;
                  const meta = RESULT_LABELS[res];
                  return (
                    <Pressable
                      key={res}
                      onPress={() => setPullResult(res)}
                      style={[
                        styles.optionChip,
                        selected && {
                          borderColor: meta.color,
                          backgroundColor: `${meta.color}22`,
                        },
                      ]}
                    >
                      <Text
                        style={[
                          styles.optionChipText,
                          selected && { color: meta.color },
                        ]}
                      >
                        {meta.label}
                      </Text>
                    </Pressable>
                  );
                }
              )}
            </View>

            <Pressable onPress={handleSavePull} style={styles.submitBtn}>
              <Text style={styles.submitBtnText}>Simpan Riwayat</Text>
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
    marginBottom: 12,
  },
  subTabBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 9,
    borderRadius: 10,
    backgroundColor: '#111622',
    borderWidth: 1,
    borderColor: '#1e293b',
  },
  subTabBtnActive: { backgroundColor: '#38bdf8', borderColor: '#38bdf8' },
  subTabText: { color: '#94a3b8', fontSize: 13, fontWeight: '700' },
  subTabTextActive: { color: '#090b10' },
  summaryRow: {
    flexDirection: 'row',
    paddingHorizontal: 16,
    gap: 8,
    marginBottom: 12,
  },
  summaryCard: {
    flex: 1,
    backgroundColor: '#111622',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#1e293b',
    padding: 12,
    alignItems: 'center',
    gap: 2,
  },
  summaryLabel: { color: '#94a3b8', fontSize: 11, fontWeight: '600' },
  summaryVal: { color: '#f8fafc', fontSize: 18, fontWeight: '800' },
  actionBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 16,
    marginBottom: 10,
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
  listContent: { paddingHorizontal: 16, paddingBottom: 24, gap: 12 },
  card: {
    backgroundColor: '#111622',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#1e293b',
    borderLeftWidth: 4,
    padding: 14,
    gap: 10,
  },
  cardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
  },
  headerLeft: { flex: 1, gap: 2 },
  gameTag: { fontSize: 11, fontWeight: '700', textTransform: 'uppercase' },
  cardTitle: { color: '#f8fafc', fontSize: 15, fontWeight: '700' },
  statGrid: { flexDirection: 'row', gap: 8 },
  statBox: {
    flex: 1,
    backgroundColor: '#090b10',
    borderRadius: 10,
    padding: 8,
    borderWidth: 1,
    borderColor: '#1e293b',
  },
  statLabel: { color: '#64748b', fontSize: 10, fontWeight: '600' },
  statValue: { color: '#f8fafc', fontSize: 13, fontWeight: '700', marginTop: 2 },
  progressTrack: {
    height: 6,
    borderRadius: 999,
    backgroundColor: '#1e293b',
    overflow: 'hidden',
  },
  progressFill: { height: '100%', borderRadius: 999 },
  cardFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  footerInfo: { color: '#94a3b8', fontSize: 11 },
  deltaText: { fontSize: 12, fontWeight: '700' },
  pityBadge: {
    color: '#e2e8f0',
    fontSize: 12,
    fontWeight: '700',
    backgroundColor: '#1e293b',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
  },
  resultBadge: { fontSize: 12, fontWeight: '700' },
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
  rowInputs: { flexDirection: 'row', gap: 10 },
  halfInput: { flex: 1 },
  switchRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  switchLabel: { color: '#cbd5e1', fontSize: 13, fontWeight: '600' },
  submitBtn: {
    backgroundColor: '#38bdf8',
    borderRadius: 12,
    paddingVertical: 13,
    alignItems: 'center',
    marginTop: 4,
  },
  submitBtnText: { color: '#090b10', fontSize: 14, fontWeight: '700' },
});
