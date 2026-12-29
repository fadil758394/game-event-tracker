import React, { useState } from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import {
  CalendarDays,
  CheckSquare,
  Gift,
  Newspaper,
  Settings,
  Shield,
  Sparkles,
  X,
} from 'lucide-react-native';
import { useAuth } from './src/hooks/useAuth';
import { useChecklist } from './src/hooks/useChecklist';
import { useLiveClock } from './src/hooks/useClock';
import { useEndgamePrefarm } from './src/hooks/useEndgamePrefarm';
import { useEvents } from './src/hooks/useEvents';
import { useGachaData } from './src/hooks/useGachaData';
import { useRedeemCodes } from './src/hooks/useRedeemCodes';
import { formatWibClock } from './src/lib/time';
import { AccountScreen } from './src/screens/AccountScreen';
import { ChecklistScreen } from './src/screens/ChecklistScreen';
import { EventsScreen } from './src/screens/EventsScreen';
import { FeedsScreen } from './src/screens/FeedsScreen';
import { GachaScreen } from './src/screens/GachaScreen';
import { RedeemScreen } from './src/screens/RedeemScreen';
import { ShowcaseMetaScreen } from './src/screens/ShowcaseMetaScreen';

type TabKey = 'events' | 'checklist' | 'gacha' | 'feeds' | 'redeem';

function MainApp() {
  const [activeTab, setActiveTab] = useState<TabKey>('events');
  const [accountOpen, setAccountOpen] = useState(false);
  const [showcaseOpen, setShowcaseOpen] = useState(false);
  const nowMs = useLiveClock(1000);

  const {
    user,
    signingIn,
    error: authError,
    canSyncCloud,
    signInWithGoogle,
    signOutUser,
  } = useAuth();

  const { events, syncMode, toggleCompleted, addQuickEvent, resetDemoData } =
    useEvents(canSyncCloud);
  const { checkedMap, toggleTask } = useChecklist(canSyncCloud);
  const {
    endgame,
    prefarm,
    stepEndgameStars,
    toggleEndgameFullClear,
    stepPrefarmCount,
    addPrefarmItem,
    deletePrefarmItem,
  } = useEndgamePrefarm();
  const { codes, toggleClaimed, addCode } = useRedeemCodes(canSyncCloud);
  const { plans, pulls, addPlan, deletePlan, addPull, deletePull } =
    useGachaData();

  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'bottom']}>
      <StatusBar style="light" />

      <View style={styles.header}>
        <View>
          <Text style={styles.appTitle}>Game Event Tracker</Text>
          <Text style={styles.clockText}>{formatWibClock(nowMs)}</Text>
        </View>
        <View style={styles.headerRight}>
          <Pressable
            onPress={() => setShowcaseOpen(true)}
            hitSlop={8}
            style={styles.showcaseBtn}
          >
            <Shield size={15} color="#a855f7" />
            <Text style={styles.showcaseBtnText}>Build</Text>
          </Pressable>
          <Pressable
            onPress={() => setAccountOpen(true)}
            hitSlop={8}
            style={[
              styles.settingsBtn,
              syncMode === 'cloud' && styles.settingsBtnCloud,
            ]}
          >
            <Settings
              size={17}
              color={syncMode === 'cloud' ? '#34d399' : '#cbd5e1'}
            />
          </Pressable>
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
            endgame={endgame}
            onStepEndgameStars={stepEndgameStars}
            onToggleEndgameFullClear={toggleEndgameFullClear}
            prefarm={prefarm}
            onStepPrefarmCount={stepPrefarmCount}
            onAddPrefarm={addPrefarmItem}
            onDeletePrefarm={deletePrefarmItem}
          />
        )}
        {activeTab === 'gacha' && (
          <GachaScreen
            plans={plans}
            pulls={pulls}
            events={events}
            nowMs={nowMs}
            onAddPlan={addPlan}
            onDeletePlan={deletePlan}
            onAddPull={addPull}
            onDeletePull={deletePull}
          />
        )}
        {activeTab === 'feeds' && <FeedsScreen />}
        {activeTab === 'redeem' && (
          <RedeemScreen
            codes={codes}
            onToggleClaimed={toggleClaimed}
            onAddCode={addCode}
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
          label="Gacha"
          active={activeTab === 'gacha'}
          onPress={() => setActiveTab('gacha')}
          icon={
            <Sparkles
              size={20}
              color={activeTab === 'gacha' ? '#38bdf8' : '#64748b'}
            />
          }
        />
        <TabButton
          label="Feeds"
          active={activeTab === 'feeds'}
          onPress={() => setActiveTab('feeds')}
          icon={
            <Newspaper
              size={20}
              color={activeTab === 'feeds' ? '#38bdf8' : '#64748b'}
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
      </View>

      <Modal
        visible={showcaseOpen}
        animationType="slide"
        onRequestClose={() => setShowcaseOpen(false)}
      >
        <SafeAreaView style={styles.safeArea} edges={['top', 'bottom']}>
          <View style={styles.modalHeader}>
            <Text style={styles.modalTitle}>Enka Showcase & Meta</Text>
            <Pressable
              onPress={() => setShowcaseOpen(false)}
              hitSlop={10}
              style={styles.settingsBtn}
            >
              <X size={18} color="#cbd5e1" />
            </Pressable>
          </View>
          <View style={styles.body}>
            <ShowcaseMetaScreen />
          </View>
        </SafeAreaView>
      </Modal>

      <Modal
        visible={accountOpen}
        animationType="slide"
        onRequestClose={() => setAccountOpen(false)}
      >
        <SafeAreaView style={styles.safeArea} edges={['top', 'bottom']}>
          <View style={styles.modalHeader}>
            <Text style={styles.modalTitle}>Akun & Pengaturan</Text>
            <Pressable
              onPress={() => setAccountOpen(false)}
              hitSlop={10}
              style={styles.settingsBtn}
            >
              <X size={18} color="#cbd5e1" />
            </Pressable>
          </View>
          <AccountScreen
            syncMode={syncMode}
            userEmail={user?.email ?? null}
            signingIn={signingIn}
            authError={authError}
            onSignIn={signInWithGoogle}
            onSignOut={signOutUser}
            events={events}
            onResetDemo={resetDemoData}
          />
        </SafeAreaView>
      </Modal>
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
  headerRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  showcaseBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 10,
    backgroundColor: 'rgba(168, 85, 247, 0.14)',
    borderWidth: 1,
    borderColor: 'rgba(168, 85, 247, 0.35)',
  },
  showcaseBtnText: {
    color: '#d8b4fe',
    fontSize: 12,
    fontWeight: '700',
  },
  settingsBtn: {
    padding: 7,
    borderRadius: 10,
    backgroundColor: '#111622',
    borderWidth: 1,
    borderColor: '#1e293b',
  },
  settingsBtnCloud: {
    borderColor: 'rgba(52, 211, 153, 0.45)',
    backgroundColor: 'rgba(52, 211, 153, 0.12)',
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
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#1e293b',
  },
  modalTitle: {
    color: '#f8fafc',
    fontSize: 18,
    fontWeight: '800',
  },
});
