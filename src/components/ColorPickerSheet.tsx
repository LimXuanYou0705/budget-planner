import React from 'react';
import { View, Pressable } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { colors as C, tint } from '../../theme';
import { styles } from '../theme/styles';
import { tick } from '../lib/format';
import { COLOR_GROUPS } from '../lib/colors';
import { Text } from './primitives';
import { SheetShell } from './inputs';

type Props = {
  visible: boolean;
  value: string;
  // the icon it will be paired with, for the live preview at the top
  icon: string;
  name?: string;
  onPick: (color: string) => void;
  onClose: () => void;
};

// Curated colour grid grouped by hue, with a preview of the finished chip so you
// see the icon + colour together before committing.
function ColorPickerSheet({ visible, value, icon, name, onPick, onClose }: Props) {
  return (
    <SheetShell visible={visible} onClose={onClose}>
      <Text style={styles.sheetTitle}>Choose a colour</Text>

      <View style={styles.colorPreview}>
        <View style={[styles.catIc, { backgroundColor: tint(value, '22'), marginRight: 0 }]}>
          <MaterialCommunityIcons name={icon as any} size={22} color={value} />
        </View>
        <Text style={[styles.colorPreviewT, { color: value }]} numberOfLines={1}>{name?.trim() || 'Preview'}</Text>
      </View>

      {COLOR_GROUPS.map((g) => (
        <View key={g.title}>
          <Text style={styles.pickerGroupTitle}>{g.title}</Text>
          <View style={styles.swatchRow}>
            {g.colors.map((c) => {
              const on = c.toLowerCase() === value.toLowerCase();
              return (
                <Pressable key={c} onPress={() => { tick(); onPick(c); onClose(); }} style={[styles.swatchLg, { backgroundColor: c }, on && styles.swatchOn]}>
                  {on ? <Ionicons name="checkmark" size={18} color="#fff" /> : null}
                </Pressable>
              );
            })}
          </View>
        </View>
      ))}
    </SheetShell>
  );
}

// The button that opens the picker: a swatch plus the label, styled like IconField.
function ColorField({ value, onPress }: { value: string; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} style={[styles.field, { justifyContent: 'space-between' }]}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <View style={[styles.pickerSwatchIc, { backgroundColor: value }]} />
        <Text style={{ color: C.ink, fontWeight: '700', fontSize: 15 }}>Change colour</Text>
      </View>
      <Ionicons name="chevron-forward" size={16} color={C.faint} />
    </Pressable>
  );
}

export { ColorPickerSheet, ColorField };
