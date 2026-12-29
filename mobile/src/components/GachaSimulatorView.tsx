import React, { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { RotateCcw, Sparkles } from 'lucide-react-native';
import { GAME_ORDER, GAMES } from '../lib/games';
import { GameId } from '../types/event';

interface SimPullItem {
  id: string;
  rarity: 3 | 4 | 5;
  label: string;
  isFeatured?: boolean;
  pityAtPull: number;
}

const STANDARD_5_POOL: Record<GameId, string[]> = {
  genshin: ['Diluc', 'Jean', 'Mona', 'Qiqi', 'Keqing', 'Tighnari', 'Dehya'],
  hsr: ['Himeko', 'Welt', 'Bronya', 'Gepard', 'Clara', 'Yanqing', 'Bailu'],
  endfield: ['Standard 6★ Operator'],
  silver_palace: ['Standard 5★ Unit'],
};

function getFiveStarRate(pity: number): number {
  if (pity >= 90) return 1;
  if (pity >= 74) return Math.min(1, 0.006 + (pity - 73) * 0.06);
  return 0.006;
}

export function GachaSimulatorView() {
  const [gameId, setGameId] = useState<GameId>('genshin');
  const [pity5, setPity5] = useState(0);
  const [pity4, setPity4] = useState(0);
  const [guaranteed, setGuaranteed] = useState(false);
  const [totalPulls, setTotalPulls] = useState(0);
  const [total5Stars, setTotal5Stars] = useState(0);
  const [lastBatch, setLastBatch] = useState<SimPullItem[]>([]);

  const game = GAMES[gameId];

  const runPulls = (count: number) => {
    let curP5 = pity5;
    let curP4 = pity4;
    let curGuar = guaranteed;
    let added5 = 0;
    const results: SimPullItem[] = [];

    for (let i = 0; i < count; i++) {
      curP5 += 1;
      curP4 += 1;

      const roll = Math.random();
      const rate5 = getFiveStarRate(curP5);

      if (roll < rate5) {
        const wonFeatured = curGuar || Math.random() < 0.5;
        const pool = STANDARD_5_POOL[gameId];
        const label = wonFeatured
          ? `★5 Featured ${game.shortName}`
          : `★5 ${pool[Math.floor(Math.random() * pool.length)]} (Off-Banner)`;
        results.push({
          id: `${Date.now()}-${i}-${Math.random()}`,
          rarity: 5,
          label,
          isFeatured: wonFeatured,
          pityAtPull: curP5,
        });
        curGuar = !wonFeatured;
        curP5 = 0;
        curP4 = 0;
        added5 += 1;
      } else if (curP4 >= 10 || roll < rate5 + 0.051) {
        results.push({
          id: `${Date.now()}-${i}-${Math.random()}`,
          rarity: 4,
          label: `★4 Featured / Weapon`,
          pityAtPull: curP5,
        });
        curP4 = 0;
      } else {
        results.push({
          id: `${Date.now()}-${i}-${Math.random()}`,
          rarity: 3,
          label: `★3 Weapon`,
          pityAtPull: curP5,
        });
      }
    }

    setPity5(curP5);
    setPity4(curP4);
    setGuaranteed(curGuar);
    setTotalPulls((t) => t + count);
    setTotal5Stars((t) => t + added5);
    setLastBatch(results);
  };

  const resetSim = () => {
    setPity5(0);
    setPity4(0);
    setGuaranteed(false);
    setTotalPulls(0);
    setTotal5Stars(0);
    setLastBatch([]);
  };

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <View style={styles.gameRow}>
        {GAME_ORDER.map((gid) => {
          const g = GAMES[gid];
          const active = gameId === gid;
          return (
            <Pressable
              key={gid}
              onPress={() => setGameId(gid)}
              style={[
                styles.gameChip,
                active && {
                  borderColor: g.accentHex,
                  backgroundColor: g.accentBg,
                },
              ]}
            >
              <Text
                style={[
                  styles.gameChipText,
                  active && { color: g.accentHex, fontWeight: '700' },
                ]}
              >
                {g.shortName}
              </Text>
            </Pressable>
          );
        })}
      </View>

      <View style={[styles.statusCard, { borderLeftColor: game.accentHex }]}>
        <View style={styles.statRow}>
          <View style={styles.statBox}>
            <Text style={styles.statLabel}>Pity 5★</Text>
            <Text style={styles.statVal}>{pity5} / 90</Text>
          </View>
          <View style={styles.statBox}>
            <Text style={styles.statLabel}>Status</Text>
            <Text
              style={[
                styles.statVal,
                { color: guaranteed ? '#34d399' : '#fbbf24' },
              ]}
            >
              {guaranteed ? 'Rate-On' : '50/50'}
            </Text>
          </View>
          <View style={styles.statBox}>
            <Text style={styles.statLabel}>Total Pull</Text>
            <Text style={styles.statVal}>
              {totalPulls} ({total5Stars}★5)
            </Text>
          </View>
        </View>
        <Text style={styles.costText}>
          Total simulasi: {(totalPulls * game.pullCost).toLocaleString('id-ID')}{' '}
          {game.currencyName}
        </Text>
      </View>

      <View style={styles.btnRow}>
        <Pressable onPress={() => runPulls(1)} style={styles.pull1Btn}>
          <Text style={styles.pull1Text}>1x Pull</Text>
        </Pressable>
        <Pressable onPress={() => runPulls(10)} style={styles.pull10Btn}>
          <Sparkles size={16} color="#090b10" />
          <Text style={styles.pull10Text}>10x Pull</Text>
        </Pressable>
        <Pressable onPress={resetSim} style={styles.resetBtn}>
          <RotateCcw size={16} color="#94a3b8" />
        </Pressable>
      </View>

      {lastBatch.length > 0 ? (
        <View style={styles.resultsBox}>
          <Text style={styles.resultsTitle}>Hasil Pull Terakhir</Text>
          {lastBatch.map((item) => {
            const borderColor =
              item.rarity === 5
                ? '#fbbf24'
                : item.rarity === 4
                ? '#a855f7'
                : '#334155';
            const textColor =
              item.rarity === 5
                ? '#fde047'
                : item.rarity === 4
                ? '#d8b4fe'
                : '#94a3b8';

            return (
              <View
                key={item.id}
                style={[styles.resultRow, { borderLeftColor: borderColor }]}
              >
                <Text style={[styles.resultLabel, { color: textColor }]}>
                  {item.label}
                </Text>
                {item.rarity === 5 ? (
                  <Text style={styles.pityNote}>Pity {item.pityAtPull}</Text>
                ) : null}
              </View>
            );
          })}
        </View>
      ) : (
        <View style={styles.emptyBox}>
          <Text style={styles.emptyText}>
            Tekan 1x Pull atau 10x Pull untuk simulasi gacha dengan soft pity
            74+ dan sistem 50/50.
          </Text>
        </View>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { paddingHorizontal: 16, paddingBottom: 24, gap: 12 },
  gameRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  gameChip: {
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: '#1e293b',
    backgroundColor: '#111622',
  },
  gameChipText: { color: '#94a3b8', fontSize: 12, fontWeight: '600' },
  statusCard: {
    backgroundColor: '#111622',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#1e293b',
    borderLeftWidth: 4,
    padding: 14,
    gap: 10,
  },
  statRow: { flexDirection: 'row', gap: 8 },
  statBox: {
    flex: 1,
    backgroundColor: '#090b10',
    borderRadius: 10,
    padding: 8,
    borderWidth: 1,
    borderColor: '#1e293b',
    alignItems: 'center',
  },
  statLabel: { color: '#64748b', fontSize: 10, fontWeight: '600' },
  statVal: { color: '#f8fafc', fontSize: 14, fontWeight: '800', marginTop: 2 },
  costText: { color: '#94a3b8', fontSize: 12, textAlign: 'center' },
  btnRow: { flexDirection: 'row', gap: 8 },
  pull1Btn: {
    flex: 1,
    backgroundColor: '#1e293b',
    borderRadius: 12,
    paddingVertical: 12,
    alignItems: 'center',
  },
  pull1Text: { color: '#f8fafc', fontSize: 14, fontWeight: '700' },
  pull10Btn: {
    flex: 1.5,
    flexDirection: 'row',
    gap: 6,
    backgroundColor: '#fbbf24',
    borderRadius: 12,
    paddingVertical: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pull10Text: { color: '#090b10', fontSize: 14, fontWeight: '800' },
  resetBtn: {
    width: 46,
    borderRadius: 12,
    backgroundColor: '#111622',
    borderWidth: 1,
    borderColor: '#1e293b',
    alignItems: 'center',
    justifyContent: 'center',
  },
  resultsBox: { gap: 6 },
  resultsTitle: { color: '#f8fafc', fontSize: 14, fontWeight: '700' },
  resultRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: '#111622',
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#1e293b',
    borderLeftWidth: 4,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  resultLabel: { fontSize: 13, fontWeight: '700' },
  pityNote: {
    color: '#fbbf24',
    fontSize: 11,
    fontWeight: '700',
    backgroundColor: 'rgba(251, 191, 36, 0.14)',
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 6,
  },
  emptyBox: {
    padding: 24,
    backgroundColor: '#111622',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#1e293b',
  },
  emptyText: { color: '#94a3b8', fontSize: 13, textAlign: 'center', lineHeight: 19 },
});
