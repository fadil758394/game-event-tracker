import React, { useState } from 'react';
import {
  FlatList,
  Linking,
  Modal,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import * as Clipboard from 'expo-clipboard';
import {
  Check,
  CheckCircle2,
  Circle,
  Copy,
  ExternalLink,
  Plus,
  X,
} from 'lucide-react-native';
import { GAME_ORDER, GAMES } from '../lib/games';
import { formatWibDateTime } from '../lib/time';
import { GameId, RedeemCode } from '../types/event';

interface RedeemScreenProps {
  codes: RedeemCode[];
  onToggleClaimed: (codeId: string) => void;
  onAddCode: (gameId: GameId, code: string, rewards: string) => void;
}

export function RedeemScreen({
  codes,
  onToggleClaimed,
  onAddCode,
}: RedeemScreenProps) {
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [modalOpen, setModalOpen] = useState<boolean>(false);
  const [formGame, setFormGame] = useState<GameId>('genshin');
  const [formCode, setFormCode] = useState<string>('');
  const [formRewards, setFormRewards] = useState<string>('');

  const handleCopy = async (item: RedeemCode) => {
    await Clipboard.setStringAsync(item.code);
    setCopiedId(item.id);
    setTimeout(() => {
      setCopiedId((curr) => (curr === item.id ? null : curr));
    }, 1800);
  };

  const handleOpenRedeem = (item: RedeemCode) => {
    const base = GAMES[item.gameId].redeemUrlBase;
    const url = base.endsWith('=') ? `${base}${encodeURIComponent(item.code)}` : base;
    Linking.openURL(url).catch(() => {});
  };

  const handleCreate = () => {
    if (!formCode.trim()) return;
    onAddCode(formGame, formCode.trim(), formRewards.trim());
    setFormCode('');
    setFormRewards('');
    setModalOpen(false);
  };

  return (
    <View style={styles.container}>
      <View style={styles.topBar}>
        <Text style={styles.countText}>
          {codes.filter((c) => !c.claimed).length} kode belum diklaim
        </Text>
        <Pressable onPress={() => setModalOpen(true)} style={styles.addBtn}>
          <Plus size={16} color="#090b10" />
          <Text style={styles.addBtnText}>Tambah Kode</Text>
        </Pressable>
      </View>

      <FlatList
        data={codes}
        keyExtractor={(item) => item.id}
        contentContainerStyle={styles.listContent}
        renderItem={({ item }) => {
          const game = GAMES[item.gameId];
          const isCopied = copiedId === item.id;
          return (
            <View
              style={[
                styles.card,
                { borderLeftColor: game.accentHex },
                item.claimed && styles.cardClaimed,
              ]}
            >
              <View style={styles.cardHeader}>
                <Text style={[styles.gameTag, { color: game.accentHex }]}>
                  {game.name}
                </Text>
                <Pressable
                  onPress={() => onToggleClaimed(item.id)}
                  style={styles.claimToggle}
                >
                  {item.claimed ? (
                    <CheckCircle2 size={18} color="#34d399" />
                  ) : (
                    <Circle size={18} color="#64748b" />
                  )}
                  <Text
                    style={[
                      styles.claimText,
                      item.claimed && { color: '#34d399' },
                    ]}
                  >
                    {item.claimed ? 'Diklaim' : 'Tandai Klaim'}
                  </Text>
                </Pressable>
              </View>

              <Text style={styles.codeText} selectable>
                {item.code}
              </Text>
              <Text style={styles.rewardText}>{item.rewards}</Text>

              {item.expiresAt ? (
                <Text style={styles.expiryText}>
                  Berakhir: {formatWibDateTime(item.expiresAt)}
                </Text>
              ) : null}

              <View style={styles.actions}>
                <Pressable
                  onPress={() => handleCopy(item)}
                  style={styles.copyBtn}
                >
                  {isCopied ? (
                    <Check size={15} color="#34d399" />
                  ) : (
                    <Copy size={15} color="#e2e8f0" />
                  )}
                  <Text
                    style={[
                      styles.copyBtnText,
                      isCopied && { color: '#34d399' },
                    ]}
                  >
                    {isCopied ? 'Tersalin!' : 'Salin Kode'}
                  </Text>
                </Pressable>

                <Pressable
                  onPress={() => handleOpenRedeem(item)}
                  style={styles.linkBtn}
                >
                  <ExternalLink size={15} color="#38bdf8" />
                  <Text style={styles.linkBtnText}>Buka Redeem</Text>
                </Pressable>
              </View>
            </View>
          );
        }}
        ListEmptyComponent={
          <View style={styles.emptyBox}>
            <Text style={styles.emptyText}>Belum ada kode redeem.</Text>
          </View>
        }
      />

      <Modal
        visible={modalOpen}
        animationType="slide"
        transparent
        onRequestClose={() => setModalOpen(false)}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Tambah Kode Redeem</Text>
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

            <Text style={styles.inputLabel}>Kode Redeem</Text>
            <TextInput
              value={formCode}
              onChangeText={setFormCode}
              autoCapitalize="characters"
              placeholder="Contoh: GENSHINGIFT"
              placeholderTextColor="#64748b"
              style={styles.input}
            />

            <Text style={styles.inputLabel}>Hadiah</Text>
            <TextInput
              value={formRewards}
              onChangeText={setFormRewards}
              placeholder="Contoh: 60 Primogems, 5 Adventurer's Exp"
              placeholderTextColor="#64748b"
              style={styles.input}
            />

            <Pressable onPress={handleCreate} style={styles.submitBtn}>
              <Text style={styles.submitBtnText}>Simpan Kode</Text>
            </Pressable>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  topBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 16,
    marginBottom: 12,
  },
  countText: { color: '#94a3b8', fontSize: 13, fontWeight: '600' },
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
    gap: 6,
  },
  cardClaimed: { opacity: 0.55 },
  cardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  gameTag: { fontSize: 11, fontWeight: '700', textTransform: 'uppercase' },
  claimToggle: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  claimText: { color: '#94a3b8', fontSize: 12, fontWeight: '600' },
  codeText: {
    color: '#f8fafc',
    fontSize: 19,
    fontWeight: '800',
    letterSpacing: 1,
  },
  rewardText: { color: '#cbd5e1', fontSize: 13 },
  expiryText: { color: '#94a3b8', fontSize: 11 },
  actions: { flexDirection: 'row', gap: 10, marginTop: 6 },
  copyBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 9,
    borderRadius: 10,
    backgroundColor: '#1e293b',
  },
  copyBtnText: { color: '#e2e8f0', fontSize: 13, fontWeight: '600' },
  linkBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 9,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: 'rgba(56, 189, 248, 0.35)',
    backgroundColor: 'rgba(56, 189, 248, 0.1)',
  },
  linkBtnText: { color: '#38bdf8', fontSize: 13, fontWeight: '600' },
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
    marginTop: 6,
  },
  submitBtnText: { color: '#090b10', fontSize: 14, fontWeight: '700' },
});
