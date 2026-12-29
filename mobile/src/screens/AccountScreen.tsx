import React, { useEffect, useState } from 'react';
import {
  Alert,
  Linking,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  View,
} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  Bell,
  BellRing,
  Cloud,
  ExternalLink,
  HardDrive,
  LogIn,
  LogOut,
  RotateCcw,
  Smartphone,
} from 'lucide-react-native';
import { API_BASE_URL, isFirebaseConfigured } from '../lib/firebase';
import {
  cancelAllReminders,
  scheduleGameReminders,
  sendTestNotification,
} from '../lib/notifications';
import { GameEvent } from '../types/event';

const REMINDER_ENABLED_KEY = 'game-event-tracker-mobile-reminders-v1';

interface AccountScreenProps {
  syncMode: 'local' | 'cloud';
  userEmail: string | null;
  signingIn: boolean;
  authError: string | null;
  onSignIn: () => Promise<void>;
  onSignOut: () => Promise<void>;
  events: GameEvent[];
  onResetDemo: () => Promise<void>;
}

export function AccountScreen({
  syncMode,
  userEmail,
  signingIn,
  authError,
  onSignIn,
  onSignOut,
  events,
  onResetDemo,
}: AccountScreenProps) {
  const [remindersEnabled, setRemindersEnabled] = useState(false);
  const [reminderStatus, setReminderStatus] = useState<string>('');

  useEffect(() => {
    AsyncStorage.getItem(REMINDER_ENABLED_KEY)
      .then((val) => {
        if (val === 'true') setRemindersEnabled(true);
      })
      .catch(() => {});
  }, []);

  const handleToggleReminders = async (next: boolean) => {
    if (next) {
      const res = await scheduleGameReminders(events);
      if (!res.granted) {
        Alert.alert(
          'Izin Notifikasi Ditolak',
          'Aktifkan izin notifikasi untuk Game Events di Pengaturan Android terlebih dahulu.'
        );
        return;
      }
      setRemindersEnabled(true);
      setReminderStatus(
        `${res.scheduledCount} pengingat aktif (Daily 02:00 WIB + H-1 Event)`
      );
      await AsyncStorage.setItem(REMINDER_ENABLED_KEY, 'true');
    } else {
      await cancelAllReminders();
      setRemindersEnabled(false);
      setReminderStatus('Pengingat otomatis dimatikan.');
      await AsyncStorage.setItem(REMINDER_ENABLED_KEY, 'false');
    }
  };

  const handleTestNotification = async () => {
    const ok = await sendTestNotification();
    if (!ok) {
      Alert.alert(
        'Izin Notifikasi Ditolak',
        'Aktifkan izin notifikasi di Pengaturan Android agar pengingat dapat muncul.'
      );
      return;
    }
    setReminderStatus('Notifikasi tes dikirim! Akan muncul dalam 2 detik.');
  };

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
                ? 'Cloud Sync Aktif (Firestore)'
                : 'Mode Demo Lokal (Offline-First)'}
            </Text>
            <Text style={styles.cardDesc}>
              {syncMode === 'cloud'
                ? `Masuk sebagai ${userEmail}. Event auto-scraper, checklist, dan kode redeem sinkron real-time dengan web.`
                : isFirebaseConfigured
                ? 'Masuk dengan akun Google owner agar event auto-scraper & data web sinkron real-time ke HP.'
                : 'Firebase env belum diset; data tersimpan lokal di perangkat Android.'}
            </Text>
          </View>
        </View>

        {authError ? <Text style={styles.errorText}>{authError}</Text> : null}

        {isFirebaseConfigured ? (
          userEmail ? (
            <Pressable onPress={onSignOut} style={styles.dangerBtn}>
              <LogOut size={16} color="#fb7185" />
              <Text style={styles.dangerBtnText}>Keluar ({userEmail})</Text>
            </Pressable>
          ) : (
            <Pressable
              onPress={onSignIn}
              disabled={signingIn}
              style={styles.googleBtn}
            >
              <LogIn size={16} color="#090b10" />
              <Text style={styles.googleBtnText}>
                {signingIn
                  ? 'Membuka Login Google...'
                  : 'Masuk dengan Google (Cloud Sync)'}
              </Text>
            </Pressable>
          )
        ) : null}
      </View>

      <View style={styles.card}>
        <View style={styles.rowBetween}>
          <View style={styles.row}>
            <Bell size={22} color="#fbbf24" />
            <View style={styles.rowText}>
              <Text style={styles.cardTitle}>Pengingat Notifikasi Android</Text>
              <Text style={styles.cardDesc}>
                Otomatis ingatkan Daily Reset (02:00 WIB) & H-1 sebelum event
                prioritas berakhir.
              </Text>
            </View>
          </View>
          <Switch
            value={remindersEnabled}
            onValueChange={handleToggleReminders}
            trackColor={{ false: '#334155', true: '#38bdf8' }}
          />
        </View>

        {reminderStatus ? (
          <Text style={styles.statusText}>{reminderStatus}</Text>
        ) : null}

        <Pressable onPress={handleTestNotification} style={styles.testNotifBtn}>
          <BellRing size={15} color="#fbbf24" />
          <Text style={styles.testNotifText}>Tes Notifikasi Sekarang</Text>
        </Pressable>
      </View>

      <View style={styles.card}>
        <View style={styles.row}>
          <Smartphone size={22} color="#a855f7" />
          <View style={styles.rowText}>
            <Text style={styles.cardTitle}>Aplikasi Android Native (v1.3.0)</Text>
            <Text style={styles.cardDesc}>
              Signed Release APK • React Native (Expo SDK 58) • Zona waktu WIB
              (UTC+7) • {events.length} event tersimpan.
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
    gap: 10,
  },
  rowBetween: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  row: { flexDirection: 'row', alignItems: 'flex-start', gap: 12, flex: 1 },
  rowText: { flex: 1, gap: 4 },
  cardTitle: { color: '#f8fafc', fontSize: 15, fontWeight: '700' },
  cardDesc: { color: '#94a3b8', fontSize: 13, lineHeight: 19 },
  statusText: { color: '#34d399', fontSize: 12, fontWeight: '600' },
  errorText: { color: '#fb7185', fontSize: 12, fontWeight: '600' },
  googleBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 12,
    borderRadius: 11,
    backgroundColor: '#38bdf8',
  },
  googleBtnText: { color: '#090b10', fontSize: 13, fontWeight: '800' },
  testNotifBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 10,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: 'rgba(251, 191, 36, 0.35)',
    backgroundColor: 'rgba(251, 191, 36, 0.1)',
  },
  testNotifText: { color: '#fbbf24', fontSize: 13, fontWeight: '700' },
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
    paddingVertical: 12,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: 'rgba(244, 63, 94, 0.35)',
    backgroundColor: 'rgba(244, 63, 94, 0.1)',
  },
  dangerBtnText: { color: '#fb7185', fontSize: 13, fontWeight: '700' },
});
