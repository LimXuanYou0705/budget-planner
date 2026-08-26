import React from 'react';
import { View, Pressable } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { colors as C } from '../../theme';
import { styles } from '../theme/styles';
import { tick } from '../lib/format';
import { usePersistedState } from '../lib/usePersistedState';
import { Text } from './primitives';

type Props = {
  title: string;
  // unique per section; the open/closed state is remembered under it
  storageKey: string;
  count?: number;
  action?: string;
  onAction?: () => void;
  onLayout?: (y: number) => void;
  children: React.ReactNode;
};

// A page section whose title row folds its content away. Same chevron idiom
// as the day groups on the Transactions screen; the state is remembered.
function CollapsibleSection({ title, storageKey, count, action, onAction, onLayout, children }: Props) {
  const [open, setOpen] = usePersistedState<boolean>(`section.${storageKey}`, true);
  return (
    <View onLayout={onLayout ? (e) => onLayout(e.nativeEvent.layout.y) : undefined}>
      <View style={styles.section}>
        <Pressable onPress={() => { tick(); setOpen((v) => !v); }} hitSlop={8} style={styles.sectionToggle}>
          <Ionicons name={open ? 'chevron-down' : 'chevron-forward'} size={16} color={C.muted} />
          <Text style={styles.sectionT}>{title}</Text>
          {count != null ? <Text style={styles.sectionCount}>{count}</Text> : null}
        </Pressable>
        {action && onAction ? (
          <Pressable onPress={onAction} hitSlop={10}>
            <Text style={styles.sectionA}>{action}</Text>
          </Pressable>
        ) : null}
      </View>
      {open ? children : null}
    </View>
  );
}

export { CollapsibleSection };
