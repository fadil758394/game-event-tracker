import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import {
  CalendarDays,
  CheckSquare,
  Gift,
  Settings,
} from 'lucide-react-native';
import { useChecklist } from './src/hooks/useChecklist';
import { useLiveClock } from './src/hooks/useClock';
import { useEvents } from './src/hooks/useEvents';
import { useRedeemCodes } from './src/hooks/useRedeemCodes';
import { formatWibClock } from './src/lib/time';
import { AccountScreen } from './src/screens/AccountScreen';
import { ChecklistScreen } from './src/screens/ChecklistScreen';
import { EventsScreen } from './src/screens/EventsScreen';
import { RedeemScreen } from './src/screens/RedeemScreen';

type TabKey = 'events' | 'checklist' | 'redeem' | 'account';

function MainApp() {
  const [activeTab, setActiveTab] = useState<TabKey>('events');
  const nowMs = useLiveClock(1000);

  const { events, syncMode, toggleCompleted, addQuickEvent, resetDemoData } =
    useEvents();
  const { checkedMap, toggleTask } = useChecklist();
  const { codes, toggleClaimed, addCode } = useRedeemCodes();

  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'bottom']}>
      <StatusBar style="light" />

      <View style={styles.header}>
        <View>
          <Text style={styles.appTitle}>Game Event Tracker</Text>
          <Text style={styles.clockText}>{formatWibClock(nowMs)}</Text>
        </View>
        <View
          style={[
            styles.modeBadge,
            syncMode === 'cloud' && styles.modeBadgeCloud,
          ]}
        >
          <Text
            style={[
              styles.modeBadgeText,
              syncMode === 'cloud' && styles.modeBadgeTextCloud,
            ]}
          >
            {syncMode === 'cloud' ? 'Cloud Sync' : 'Lokal'}
          </Text>
        </View>
      </View>

      <View style={styles.body}>
        {activeTab === 'events' && (
          <EventsScreen
            events={events}
            nowMs={nowMs}
            onToggleCompleted={toggleCompleted}
            onAddEvent={addQuickEvent}
          />
        )}
        {activeTab === 'checklist' && (
          <ChecklistScreen
            checkedMap={checkedMap}
            nowMs={nowMs}
            onToggleTask={toggleTask}
          />
        )}
        {activeTab === 'redeem' && (
          <RedeemScreen
            codes={codes}
            onToggleClaimed={toggleClaimed}
            onAddCode={addCode}
          />
        )}
        {activeTab === 'account' && (
          <AccountScreen
            syncMode={syncMode}
            eventCount={events.length}
            onResetDemo={resetDemoData}
          />
        )}
      </View>

      <View style={styles.tabBar}>
        <TabButton
          label="Events"
          active={activeTab === 'events'}
          onPress={() => setActiveTab('events')}
          icon={
            <CalendarDays
              size={20}
              color={activeTab === 'events' ? '#38bdf8' : '#64748b'}
            />
          }
        />
        <TabButton
          label="Checklist"
          active={activeTab === 'checklist'}
          onPress={() => setActiveTab('checklist')}
          icon={
            <CheckSquare
              size={20}
              color={activeTab === 'checklist' ? '#38bdf8' : '#64748b'}
            />
          }
        />
        <TabButton
          label="Redeem"
          active={activeTab === 'redeem'}
          onPress={() => setActiveTab('redeem')}
          icon={
            <Gift
              size={20}
              color={activeTab === 'redeem' ? '#38bdf8' : '#64748b'}
            />
          }
        />
        <TabButton
          label="Akun"
          active={activeTab === 'account'}
          onPress={() => setActiveTab('account')}
          icon={
            <Settings
              size={20}
              color={activeTab === 'account' ? '#38bdf8' : '#64748b'}
            />
          }
        />
      </View>
    </SafeAreaView>
  );
}

function TabButton({
  label,
  active,
  onPress,
  icon,
}: {
  label: string;
  active: boolean;
  onPress: () => void;
  icon: React.ReactNode;
}) {
  return (
    <Pressable onPress={onPress} style={styles.tabBtn}>
      {icon}
      <Text style={[styles.tabLabel, active && styles.tabLabelActive]}>
        {label}
      </Text>
    </Pressable>
  );
}

export default function App() {
  return (
    <SafeAreaProvider>
      <MainApp />
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: '#090b10',
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingTop: 8,
    paddingBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#1e293b',
  },
  appTitle: {
    color: '#f8fafc',
    fontSize: 19,
    fontWeight: '800',
    letterSpacing: -0.3,
  },
  clockText: {
    color: '#94a3b8',
    fontSize: 12,
    marginTop: 2,
    fontVariant: ['tabular-nums'],
  },
  modeBadge: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
    backgroundColor: 'rgba(56, 189, 248, 0.14)',
    borderWidth: 1,
    borderColor: 'rgba(56, 189, 248, 0.35)',
  },
  modeBadgeCloud: {
    backgroundColor: 'rgba(52, 211, 153, 0.14)',
    borderColor: 'rgba(52, 211, 153, 0.35)',
  },
  modeBadgeText: {
    color: '#38bdf8',
    fontSize: 11,
    fontWeight: '700',
  },
  modeBadgeTextCloud: {
    color: '#34d399',
  },
  body: {
    flex: 1,
    paddingTop: 12,
  },
  tabBar: {
    flexDirection: 'row',
    backgroundColor: '#0d111a',
    borderTopWidth: 1,
    borderTopColor: '#1e293b',
    paddingTop: 8,
    paddingBottom: 6,
  },
  tabBtn: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
  },
  tabLabel: {
    color: '#64748b',
    fontSize: 11,
    fontWeight: '600',
  },
  tabLabelActive: {
    color: '#38bdf8',
    fontWeight: '700',
  },
});
