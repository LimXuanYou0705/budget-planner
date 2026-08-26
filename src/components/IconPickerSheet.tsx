import React, { useState, useEffect, useMemo } from 'react';
import { View, Pressable, TextInput } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { colors as C, tint } from '../../theme';
import { styles } from '../theme/styles';
import { tick } from '../lib/format';
import { searchIcons } from '../lib/icons';
import type { MciName } from '../lib/icons';
import { Text } from './primitives';
import { SheetShell } from './inputs';

type Props = {
  visible: boolean;
  value: string;
  color: string;
  onPick: (icon: MciName) => void;
  onClose: () => void;
};

// Grouped, searchable icon grid in a bottom sheet. The chosen colour tints the
// selection so you see the icon exactly as it will appear on its category.
function IconPickerSheet({ visible, value, color, onPick, onClose }: Props) {
  const [query, setQuery] = useState('');
  useEffect(() => { if (visible) setQuery(''); }, [visible]);
  const groups = useMemo(() => searchIcons(query), [query]);

  return (
    <SheetShell visible={visible} onClose={onClose}>
      <Text style={styles.sheetTitle}>Choose an icon</Text>

      <View style={[styles.field, { marginTop: 14, gap: 8 }]}>
        <Ionicons name="search" size={16} color={C.muted} />
        <TextInput
          value={query}
          onChangeText={setQuery}
          placeholder="Search icons"
          placeholderTextColor={C.faint}
          style={styles.fieldInline}
          autoCorrect={false}
        />
        {query ? (
          <Pressable onPress={() => setQuery('')} hitSlop={8}>
            <Ionicons name="close-circle" size={16} color={C.faint} />
          </Pressable>
        ) : null}
      </View>

      {groups.length === 0 ? (
        <Text style={styles.subHint}>No icons match "{query}".</Text>
      ) : (
        groups.map((g) => (
          <View key={g.title}>
            <Text style={styles.pickerGroupTitle}>{g.title}</Text>
            <View style={styles.pickerGrid}>
              {g.icons.map((ic) => {
                const on = ic === value;
                return (
                  <Pressable
                    key={ic}
                    onPress={() => { tick(); onPick(ic); onClose(); }}
                    style={[styles.iconPick, on && { borderColor: color, backgroundColor: tint(color, '1A') }]}
                  >
                    <MaterialCommunityIcons name={ic} size={24} color={on ? color : C.inkSoft} />
                  </Pressable>
                );
              })}
            </View>
          </View>
        ))
      )}
    </SheetShell>
  );
}

// The button that opens the picker: shows the current icon in its colour.
function IconField({ value, color, onPress }: { value: string; color: string; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} style={[styles.field, { justifyContent: 'space-between' }]}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <View style={[styles.pickerSwatchIc, { backgroundColor: tint(color, '22') }]}>
          <MaterialCommunityIcons name={value as MciName} size={22} color={color} />
        </View>
        <Text style={{ color: C.ink, fontWeight: '700', fontSize: 15 }}>Change icon</Text>
      </View>
      <Ionicons name="chevron-forward" size={16} color={C.faint} />
    </Pressable>
  );
}

export { IconPickerSheet, IconField };
