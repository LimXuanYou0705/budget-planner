import React from 'react';
import { View, Pressable } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import type { ComponentProps } from 'react';
import { colors as C } from '../../theme';
import { styles } from '../theme/styles';
import { tick } from '../lib/format';
import { Text } from './primitives';

type IoniconName = ComponentProps<typeof Ionicons>['name'];

// A compact pill that names a filter and, when one is set, shows the chosen value
// tinted so the active state is obvious at a glance. Stays the same size however
// many categories exist — the choices live in a sheet, not on the page.
function FilterButton({ icon, label, value, onPress }: { icon: IoniconName; label: string; value?: string | null; onPress: () => void }) {
  const on = !!value;
  return (
    <Pressable onPress={() => { tick(); onPress(); }} style={[styles.filterBtn, on && styles.filterBtnOn]}>
      <Ionicons name={icon} size={14} color={on ? C.primary : C.muted} />
      <Text style={[styles.filterBtnT, on && { color: C.primary }]} numberOfLines={1}>{on ? value : label}</Text>
      <Ionicons name="chevron-down" size={12} color={on ? C.primary : C.faint} />
    </Pressable>
  );
}

// Row of filter buttons with an optional clear-all control on the right.
function FilterBar({ children, onClear, style }: { children: React.ReactNode; onClear?: (() => void) | null; style?: any }) {
  return (
    <View style={[styles.filterBar, style]}>
      {children}
      {onClear ? (
        <Pressable onPress={() => { tick(); onClear(); }} hitSlop={8} style={styles.filterClear}>
          <Ionicons name="close" size={15} color={C.inkSoft} />
        </Pressable>
      ) : null}
    </View>
  );
}

export { FilterButton, FilterBar };
