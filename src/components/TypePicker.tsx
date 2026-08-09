import React from 'react';
import { View, Pressable } from 'react-native';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { colors as C } from '../../theme';
import { styles } from '../theme/styles';
import { tick } from '../lib/format';
import { TYPE_META, typeColor } from '../lib/txnType';
import type { AddMode } from '../lib/txnType';
import { Text } from './primitives';

// Five choices don't fit a text segmented control: at phone width "Transfer"
// alone eats a whole segment. Icons carry the meaning and the label shrinks to a
// caption underneath, which keeps all five on one row, readable, and only a few
// pixels taller than the three-way control it replaces.
function TypePicker<T extends AddMode>({ value, options, onChange }: { value: T; options: readonly T[]; onChange: (t: T) => void }) {
  return (
    <View style={styles.seg}>
      {options.map((t) => {
        const meta = TYPE_META[t];
        const on = value === t;
        return (
          <Pressable key={t} style={styles.segItem} onPress={() => { tick(); onChange(t); }}>
            <View style={[styles.typeTile, on && { backgroundColor: typeColor(t) }]}>
              <MaterialCommunityIcons name={meta.icon as any} size={16} color={on ? '#fff' : C.muted} />
              <Text style={[styles.typeTileT, { color: on ? '#fff' : C.muted }]} numberOfLines={1}>{meta.label}</Text>
            </View>
          </Pressable>
        );
      })}
    </View>
  );
}

export { TypePicker };
