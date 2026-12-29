import { Platform } from 'react-native';
import * as Notifications from 'expo-notifications';
import { GAMES } from './games';
import { DAY_MS } from './time';
import { GameEvent } from '../types/event';

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowAlert: true,
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: true,
    shouldSetBadge: false,
  }),
});

export async function ensureNotificationChannel(): Promise<void> {
  if (Platform.OS !== 'android') return;
  await Notifications.setNotificationChannelAsync('game-events-reminders', {
    name: 'Pengingat Event & Reset',
    importance: Notifications.AndroidImportance.HIGH,
    vibrationPattern: [0, 200, 150, 200],
    lightColor: '#38bdf8',
  });
}

export async function requestNotificationPermission(): Promise<boolean> {
  await ensureNotificationChannel();
  const { status: existingStatus } = await Notifications.getPermissionsAsync();
  if (existingStatus === 'granted') return true;

  const { status } = await Notifications.requestPermissionsAsync();
  return status === 'granted';
}

export async function sendTestNotification(): Promise<boolean> {
  const granted = await requestNotificationPermission();
  if (!granted) return false;

  await Notifications.scheduleNotificationAsync({
    content: {
      title: 'Game Event Tracker Aktif!',
      body: 'Notifikasi pengingat event & daily reset WIB siap bekerja di HP-mu.',
      sound: true,
    },
    trigger: {
      type: Notifications.SchedulableTriggerInputTypes.TIME_INTERVAL,
      seconds: 2,
      channelId: 'game-events-reminders',
    },
  });

  return true;
}

export async function scheduleGameReminders(
  events: GameEvent[]
): Promise<{ granted: boolean; scheduledCount: number }> {
  const granted = await requestNotificationPermission();
  if (!granted) return { granted: false, scheduledCount: 0 };

  await Notifications.cancelAllScheduledNotificationsAsync();

  let count = 0;

  // 1. Pengingat harian 1 jam sebelum reset 03:00 WIB (pukul 02:00)
  await Notifications.scheduleNotificationAsync({
    content: {
      title: '1 Jam Menuju Daily Reset (03:00 WIB)',
      body: 'Cek Daily Commissions, Resin, Trailblaze Power, dan Sanity sebelum reset!',
      sound: true,
    },
    trigger: {
      type: Notifications.SchedulableTriggerInputTypes.DAILY,
      hour: 2,
      minute: 0,
      channelId: 'game-events-reminders',
    },
  });
  count += 1;

  // 2. Pengingat H-1 (24 jam sebelum berakhir) untuk event aktif yang belum selesai
  const now = Date.now();
  const upcomingTargets = events
    .filter((ev) => !ev.completed && !ev.isHidden && ev.endTime > now + 3600_000)
    .sort((a, b) => a.endTime - b.endTime)
    .slice(0, 12);

  for (const ev of upcomingTargets) {
    const remindAtMs = ev.endTime - DAY_MS;
    if (remindAtMs <= now + 60_000) continue;

    const game = GAMES[ev.gameId];
    await Notifications.scheduleNotificationAsync({
      content: {
        title: `[${game.shortName}] Event Berakhir Besok!`,
        body: `${ev.title} berakhir dalam 24 jam. Jangan sampai terlewat!`,
        sound: true,
      },
      trigger: {
        type: Notifications.SchedulableTriggerInputTypes.DATE,
        date: new Date(remindAtMs),
        channelId: 'game-events-reminders',
      },
    });
    count += 1;
  }

  return { granted: true, scheduledCount: count };
}

export async function cancelAllReminders(): Promise<void> {
  await Notifications.cancelAllScheduledNotificationsAsync();
}
