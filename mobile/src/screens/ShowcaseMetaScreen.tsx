import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Award, Search, Shield, Users } from 'lucide-react-native';
import { API_BASE_URL } from '../lib/firebase';
import { GAME_ORDER, GAMES } from '../lib/games';
import { GameId } from '../types/event';

const UID_STORAGE_KEY = 'game-event-tracker-mobile-enka-uids-v1';

interface EnkaStat {
  label: string;
  value: string;
  isCrit?: boolean;
}

interface EnkaChar {
  id: string;
  name: string;
  element: string;
  rarity: number;
  level: number;
  rank: number;
  rankPrefix: 'C' | 'E';
  iconUrl?: string;
  stats: EnkaStat[];
  weapon?: {
    name: string;
    level: number;
    refinement: number;
    refinementPrefix: 'R' | 'S';
  } | null;
  totalCritValue: number;
}

interface EnkaResponse {
  player: {
    uid: string;
    nickname: string;
    level: number;
    signature?: string;
    abyssLabel?: string;
  };
  characters: EnkaChar[];
  warning?: string;
}

interface MetaEntry {
  gameId: GameId;
  tier: 'T0' | 'T0.5' | 'T1';
  name: string;
  role: string;
  team: string;
}

const META_GUIDES: MetaEntry[] = [
  {
    gameId: 'genshin',
    tier: 'T0',
    name: 'Mavuika / Neuvillette / Furina',
    role: 'Main DPS & Universal Buffer',
    team: 'Mavuika • Citlali • Xilonen • Bennett',
  },
  {
    gameId: 'genshin',
    tier: 'T0.5',
    name: 'Arlecchino / Kazuha / Xilonen',
    role: 'Pyro Carry & Res Shred',
    team: 'Neuvillette • Furina • Kazuha • Xilonen',
  },
  {
    gameId: 'hsr',
    tier: 'T0',
    name: 'The Herta / Castorice / Sunday / Robin',
    role: 'AoE Carry & Action Advance Support',
    team: 'The Herta • Jade/Serval • Robin • Lingsha',
  },
  {
    gameId: 'hsr',
    tier: 'T0.5',
    name: 'Acheron / Firefly / Aventurine',
    role: 'Hypercarry, Break & Sustain',
    team: 'Firefly • Fugue • Ruan Mei • Lingsha',
  },
  {
    gameId: 'endfield',
    tier: 'T0',
    name: 'Endministrator • Perlica • Chen Qianyu',
    role: 'Core Combo & Arts Synergy',
    team: 'Endministrator • Perlica • Chen Qianyu • Ember',
  },
  {
    gameId: 'silver_palace',
    tier: 'T0',
    name: 'Detective Core Squad',
    role: 'Main Carry & Breaker',
    team: 'Menyesuaikan rotasi banner rilis resmi Silver Palace',
  },
];

export function ShowcaseMetaScreen() {
  const [subTab, setSubTab] = useState<'enka' | 'meta'>('enka');
  const [enkaGame, setEnkaGame] = useState<'genshin' | 'hsr'>('genshin');
  const [uids, setUids] = useState<{ genshin: string; hsr: string }>({
    genshin: '',
    hsr: '',
  });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [data, setData] = useState<EnkaResponse | null>(null);

  const [metaGame, setMetaGame] = useState<GameId | 'all'>('all');

  useEffect(() => {
    AsyncStorage.getItem(UID_STORAGE_KEY)
      .then((raw) => {
        if (raw) {
          const parsed = JSON.parse(raw);
          if (parsed && typeof parsed === 'object') {
            setUids({
              genshin: String(parsed.genshin || ''),
              hsr: String(parsed.hsr || ''),
            });
          }
        }
      })
      .catch(() => {});
  }, []);

  const currentUid = uids[enkaGame];

  const handleUidChange = (text: string) => {
    const clean = text.replace(/[^0-9]/g, '');
    const next = { ...uids, [enkaGame]: clean };
    setUids(next);
    AsyncStorage.setItem(UID_STORAGE_KEY, JSON.stringify(next)).catch(() => {});
  };

  const fetchEnka = async () => {
    if (currentUid.length < 9) {
      setError('Masukkan 9–10 digit UID terlebih dahulu.');
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(
        `${API_BASE_URL}/api/enka-showcase?game=${enkaGame}&uid=${currentUid}`
      );
      const json = await res.json();
      if (!res.ok) {
        throw new Error(json.error || `HTTP ${res.status}`);
      }
      setData(json as EnkaResponse);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Gagal memuat Enka Showcase.'
      );
      setData(null);
    } finally {
      setLoading(false);
    }
  };

  const filteredMeta =
    metaGame === 'all'
      ? META_GUIDES
      : META_GUIDES.filter((m) => m.gameId === metaGame);

  return (
    <View style={styles.container}>
      <View style={styles.subTabs}>
        <Pressable
          onPress={() => setSubTab('enka')}
          style={[
            styles.subTabBtn,
            subTab === 'enka' && styles.subTabBtnActive,
          ]}
        >
          <Shield
            size={15}
            color={subTab === 'enka' ? '#090b10' : '#94a3b8'}
          />
          <Text
            style={[
              styles.subTabText,
              subTab === 'enka' && styles.subTabTextActive,
            ]}
          >
            Enka Showcase
          </Text>
        </Pressable>

        <Pressable
          onPress={() => setSubTab('meta')}
          style={[
            styles.subTabBtn,
            subTab === 'meta' && styles.subTabBtnActive,
          ]}
        >
          <Award size={15} color={subTab === 'meta' ? '#090b10' : '#94a3b8'} />
          <Text
            style={[
              styles.subTabText,
              subTab === 'meta' && styles.subTabTextActive,
            ]}
          >
            Meta Guides
          </Text>
        </Pressable>
      </View>

      {subTab === 'enka' ? (
        <ScrollView contentContainerStyle={styles.content}>
          <View style={styles.gameSwitch}>
            {(['genshin', 'hsr'] as const).map((gid) => {
              const g = GAMES[gid];
              const active = enkaGame === gid;
              return (
                <Pressable
                  key={gid}
                  onPress={() => {
                    setEnkaGame(gid);
                    setData(null);
                    setError(null);
                  }}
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
                    {g.name}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          <View style={styles.searchRow}>
            <TextInput
              value={currentUid}
              onChangeText={handleUidChange}
              keyboardType="number-pad"
              placeholder={`Masukkan UID ${GAMES[enkaGame].shortName} (9-10 digit)`}
              placeholderTextColor="#64748b"
              style={styles.input}
            />
            <Pressable onPress={fetchEnka} style={styles.searchBtn}>
              <Search size={16} color="#090b10" />
              <Text style={styles.searchBtnText}>Cek</Text>
            </Pressable>
          </View>

          {loading ? (
            <View style={styles.centerBox}>
              <ActivityIndicator size="large" color="#38bdf8" />
              <Text style={styles.hintText}>Mengambil build dari Enka.Network...</Text>
            </View>
          ) : error ? (
            <Text style={styles.errorText}>{error}</Text>
          ) : data ? (
            <View style={styles.resultList}>
              <View style={styles.profileCard}>
                <Text style={styles.nick}>{data.player.nickname}</Text>
                <Text style={styles.uidMeta}>
                  UID {data.player.uid} • Lv. {data.player.level}
                  {data.player.abyssLabel ? ` • ${data.player.abyssLabel}` : ''}
                </Text>
                {data.player.signature ? (
                  <Text style={styles.sig}>{data.player.signature}</Text>
                ) : null}
              </View>

              {data.characters.map((ch) => (
                <View
                  key={ch.id}
                  style={[
                    styles.charCard,
                    { borderLeftColor: GAMES[enkaGame].accentHex },
                  ]}
                >
                  <View style={styles.charHeader}>
                    {ch.iconUrl ? (
                      <Image
                        source={{ uri: ch.iconUrl }}
                        style={styles.avatar}
                      />
                    ) : null}
                    <View style={{ flex: 1 }}>
                      <Text style={styles.charName}>
                        {ch.name} ({ch.rankPrefix}
                        {ch.rank})
                      </Text>
                      <Text style={styles.charMeta}>
                        Lv. {ch.level} • {ch.element}
                        {ch.weapon
                          ? ` • ${ch.weapon.name} (${ch.weapon.refinementPrefix}${ch.weapon.refinement})`
                          : ''}
                      </Text>
                    </View>
                    <View style={styles.cvBadge}>
                      <Text style={styles.cvText}>
                        CV {ch.totalCritValue.toFixed(1)}
                      </Text>
                    </View>
                  </View>

                  <View style={styles.statGrid}>
                    {ch.stats.slice(0, 6).map((st) => (
                      <View key={st.label} style={styles.statChip}>
                        <Text style={styles.statLabel}>{st.label}</Text>
                        <Text
                          style={[
                            styles.statVal,
                            st.isCrit && { color: '#fbbf24' },
                          ]}
                        >
                          {st.value}
                        </Text>
                      </View>
                    ))}
                  </View>
                </View>
              ))}
            </View>
          ) : (
            <View style={styles.centerBox}>
              <Text style={styles.hintText}>
                Masukkan UID Genshin Impact atau Honkai: Star Rail untuk melihat
                build karakter & Crit Value langsung dari Enka.Network.
              </Text>
            </View>
          )}
        </ScrollView>
      ) : (
        <ScrollView contentContainerStyle={styles.content}>
          <View style={styles.gameSwitch}>
            <Pressable
              onPress={() => setMetaGame('all')}
              style={[
                styles.gameChip,
                metaGame === 'all' && styles.gameChipActive,
              ]}
            >
              <Text
                style={[
                  styles.gameChipText,
                  metaGame === 'all' && { color: '#38bdf8', fontWeight: '700' },
                ]}
              >
                Semua
              </Text>
            </Pressable>
            {GAME_ORDER.map((gid) => {
              const g = GAMES[gid];
              const active = metaGame === gid;
              return (
                <Pressable
                  key={gid}
                  onPress={() => setMetaGame(gid)}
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

          {filteredMeta.map((item, idx) => {
            const g = GAMES[item.gameId];
            return (
              <View
                key={`${item.gameId}-${idx}`}
                style={[styles.charCard, { borderLeftColor: g.accentHex }]}
              >
                <View style={styles.metaTop}>
                  <Text style={[styles.gameTag, { color: g.accentHex }]}>
                    {g.name}
                  </Text>
                  <View style={styles.tierBadge}>
                    <Text style={styles.tierText}>{item.tier}</Text>
                  </View>
                </View>
                <Text style={styles.charName}>{item.name}</Text>
                <Text style={styles.charMeta}>{item.role}</Text>
                <View style={styles.teamRow}>
                  <Users size={13} color="#38bdf8" />
                  <Text style={styles.teamText}>{item.team}</Text>
                </View>
              </View>
            );
          })}
        </ScrollView>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  subTabs: {
    flexDirection: 'row',
    paddingHorizontal: 16,
    gap: 8,
    marginBottom: 10,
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
  content: { paddingHorizontal: 16, paddingBottom: 28, gap: 12 },
  gameSwitch: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  gameChip: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: '#1e293b',
    backgroundColor: '#111622',
  },
  gameChipActive: {
    borderColor: '#38bdf8',
    backgroundColor: 'rgba(56, 189, 248, 0.16)',
  },
  gameChipText: { color: '#94a3b8', fontSize: 12, fontWeight: '600' },
  searchRow: { flexDirection: 'row', gap: 8 },
  input: {
    flex: 1,
    backgroundColor: '#111622',
    borderWidth: 1,
    borderColor: '#334155',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    color: '#f8fafc',
    fontSize: 14,
  },
  searchBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 16,
    borderRadius: 10,
    backgroundColor: '#38bdf8',
    justifyContent: 'center',
  },
  searchBtnText: { color: '#090b10', fontSize: 13, fontWeight: '700' },
  centerBox: { padding: 24, alignItems: 'center', gap: 10 },
  hintText: {
    color: '#94a3b8',
    fontSize: 13,
    textAlign: 'center',
    lineHeight: 19,
  },
  errorText: { color: '#fb7185', fontSize: 13, fontWeight: '600' },
  resultList: { gap: 10 },
  profileCard: {
    backgroundColor: '#111622',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#1e293b',
    padding: 14,
    gap: 3,
  },
  nick: { color: '#f8fafc', fontSize: 17, fontWeight: '800' },
  uidMeta: { color: '#38bdf8', fontSize: 12, fontWeight: '600' },
  sig: { color: '#94a3b8', fontSize: 12, marginTop: 2 },
  charCard: {
    backgroundColor: '#111622',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#1e293b',
    borderLeftWidth: 4,
    padding: 14,
    gap: 8,
  },
  charHeader: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  avatar: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: '#090b10',
  },
  charName: { color: '#f8fafc', fontSize: 15, fontWeight: '700' },
  charMeta: { color: '#94a3b8', fontSize: 12 },
  cvBadge: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
    backgroundColor: 'rgba(251, 191, 36, 0.14)',
    borderWidth: 1,
    borderColor: 'rgba(251, 191, 36, 0.35)',
  },
  cvText: { color: '#fbbf24', fontSize: 11, fontWeight: '800' },
  statGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  statChip: {
    backgroundColor: '#090b10',
    borderWidth: 1,
    borderColor: '#1e293b',
    borderRadius: 8,
    paddingHorizontal: 8,
    paddingVertical: 5,
    minWidth: '30%',
  },
  statLabel: { color: '#64748b', fontSize: 10, fontWeight: '600' },
  statVal: { color: '#e2e8f0', fontSize: 12, fontWeight: '700' },
  metaTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  gameTag: { fontSize: 11, fontWeight: '700', textTransform: 'uppercase' },
  tierBadge: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 6,
    backgroundColor: 'rgba(251, 191, 36, 0.16)',
  },
  tierText: { color: '#fbbf24', fontSize: 11, fontWeight: '800' },
  teamRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 2 },
  teamText: { color: '#cbd5e1', fontSize: 12, flex: 1 },
});
