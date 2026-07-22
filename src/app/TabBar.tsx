import React from 'react';
import { View, Pressable } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { LinearGradient } from 'expo-linear-gradient';
import { colors as C, gradient as G, shadow } from '../../theme';
import { styles } from '../theme/styles';
import { tick } from '../lib/format';
import type { IconName } from '../lib/format';
import { PressableScale, Text } from '../components/primitives';

function TabBar({ tab, setTab, openAdd }: { tab: string; setTab: (t: string) => void; openAdd: (date?: number) => void }) {
  const Tab = ({ name, icon, iconOn, label }: { name: string; icon: IconName; iconOn: IconName; label: string }) => {
    const on = tab === name;
    return (
      <Pressable style={styles.tab} onPress={() => { tick(); setTab(name); }}>
        <View style={[styles.tabIcon, on && { backgroundColor: C.primarySoft }]}>
          <Ionicons name={on ? iconOn : icon} size={22} color={on ? C.primary : C.faint} />
        </View>
        <Text style={[styles.tabT, { color: on ? C.primary : C.faint }]}>{label}</Text>
      </Pressable>
    );
  };
  return (
    <View style={styles.tabbar}>
      <Tab name="home" icon="home-outline" iconOn="home" label="Home" />
      <Tab name="budget" icon="wallet-outline" iconOn="wallet" label="Budget" />
      <PressableScale onPress={() => openAdd()}>
        <LinearGradient colors={G.primary} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={[styles.fab, shadow.md]}>
          <Ionicons name="add" size={28} color="#fff" />
        </LinearGradient>
      </PressableScale>
      <Tab name="insights" icon="stats-chart-outline" iconOn="stats-chart" label="Insights" />
      <Tab name="profile" icon="person-outline" iconOn="person" label="Profile" />
    </View>
  );
}

export { TabBar };
