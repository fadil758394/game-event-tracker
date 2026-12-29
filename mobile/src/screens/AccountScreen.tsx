import React from 'react';
import {
  Alert,
  Linking,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import {
  Cloud,
  ExternalLink,
  HardDrive,
  RotateCcw,
  Smartphone,
} from 'lucide-react-native';
import { API_BASE_URL, isFirebaseConfigured } from '../lib/firebase';

interface AccountScreenProps {
  syncMode: 'local' | 'cloud';
  eventCount: number;
  onResetDemo: () => Promise<void>;
}

export function AccountScreen({
  syncMode,
  eventCount,
  onResetDemo,
}: AccountScreenProps) {
  const handleReset = () => {
    Alert.alert(
      'Reset Data Demo Lokal?',
      'Data event lokal akan dikembalikan ke daftar demo awal.',
      [
        { text: 'Batal', style: 'cancel' },
        {
          text: 'Reset',
          style: 'destructive',
          onPress: () => {
            onResetDemo().catch(() => {});
          },
        },
      ]
    );
  };

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.content}
    >
      <View style={styles.card}>
        <View style={styles.row}>
          {syncMode === 'cloud' ? (
            <Cloud size={22} color="#34d399" />
          ) : (
            <HardDrive size={22} color="#38bdf8" />
          )}
          <View style={styles.rowText}>
            <Text style={styles.cardTitle}>
              {syncMode === 'cloud'
                ? 'Firebase Firestore Real-Time'
                : 'Mode Demo Lokal (Offline-First)'}
            </Text>
            <Text style={styles.cardDesc}>
              {syncMode === 'cloud'
                ? 'Terhubung langsung ke koleksi Firestore yang sama dengan versi web.'
                : isFirebaseConfigured
                ? 'Firebase terdeteksi, namun data memakai penyimpanan lokal Android sampai login owner diaktifkan.'
                : 'Semua perubahan event, checklist, dan kode redeem tersimpan lokal di perangkat Android (AsyncStorage).'}
            </Text>
          </View>
        </View>
      </View>

      <View style={styles.card}>
        <View style={styles.row}>
          <Smartphone size={22} color="#a855f7" />
          <View style={styles.rowText}>
            <Text style={styles.cardTitle}>Aplikasi Android Native (v1.1.0)</Text>
            <Text style={styles.cardDesc}>
              Dibangun 100% native dengan React Native (Expo SDK 58) • Zona waktu
              WIB (UTC+7) • {eventCount} event tersimpan.
            </Text>
          </View>
        </View>
      </View>

      <Pressable
        onPress={() => Linking.openURL(API_BASE_URL).catch(() => {})}
        style={styles.actionBtn}
      >
        <ExternalLink size={18} color="#38bdf8" />
        <Text style={styles.actionBtnText}>Buka Dashboard Web (Vercel)</Text>
      </Pressable>

      <Pressable onPress={handleReset} style={styles.dangerBtn}>
        <RotateCcw size={18} color="#fb7185" />
        <Text style={styles.dangerBtnText}>Reset Data Demo Lokal</Text>
      </Pressable>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  content: { padding: 16, gap: 12 },
  card: {
    backgroundColor: '#111622',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#1e293b',
    padding: 16,
  },
  row: { flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
  rowText: { flex: 1, gap: 4 },
  cardTitle: { color: '#f8fafc', fontSize: 15, fontWeight: '700' },
  cardDesc: { color: '#94a3b8', fontSize: 13, lineHeight: 19 },
  actionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 13,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: 'rgba(56, 189, 248, 0.35)',
    backgroundColor: 'rgba(56, 189, 248, 0.1)',
  },
  actionBtnText: { color: '#38bdf8', fontSize: 14, fontWeight: '700' },
  dangerBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 13,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: 'rgba(244, 63, 94, 0.35)',
    backgroundColor: 'rgba(244, 63, 94, 0.1)',
  },
  dangerBtnText: { color: '#fb7185', fontSize: 14, fontWeight: '700' },
});
