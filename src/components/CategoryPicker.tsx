import React, { useState, useMemo, useEffect } from 'react';
import { View, Pressable, TextInput } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { colors as C, tint } from '../../theme';
import { styles } from '../theme/styles';
import { tick } from '../lib/format';
import { categoriesByRecency } from '../lib/categoryOrder';
import { useStore } from '../../store';
import { Text } from './primitives';
import { SheetShell } from './inputs';

// One square tile in a category grid: icon on a tinted pad, name beneath.
function CategoryTile({ icon, color, name, on, dashed, onPress }: { icon: string; color: string; name: string; on: boolean; dashed?: boolean; onPress: () => void }) {
  return (
    <Pressable
      onPress={onPress}
      style={[styles.catTile, on && { borderColor: color, backgroundColor: tint(color, '1A') }, dashed && { borderStyle: 'dashed', borderColor: tint(color, '66') }]}
    >
      <View style={[styles.catTileIc, { backgroundColor: tint(color, '22') }]}>
        <MaterialCommunityIcons name={icon as any} size={22} color={color} />
      </View>
      <Text style={[styles.catTileT, on && { color }]} numberOfLines={2}>{name}</Text>
    </Pressable>
  );
}

type Props = {
  value: string | null;
  onChange: (id: string | null) => void;
  // opens the "new category" sheet; the picker closes itself first
  onCreate?: () => void;
};

// One button showing the chosen category. Tapping it opens a vertical grid of
// every category, most recently used first, plus "No category" and "New".
// Shared by the Add screen, the Edit transaction sheet and the Recurring sheet.
// Below this many categories the grid is scannable at a glance; above it a search box helps.
const SEARCH_FROM = 8;

function CategoryPicker({ value, onChange, onCreate }: Props) {
  const { state } = useStore();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  useEffect(() => { if (open) setQuery(''); }, [open]);
  const ordered = useMemo(
    () => categoriesByRecency(state.categories, state.transactions),
    [state.categories, state.transactions],
  );
  const q = query.trim().toLowerCase();
  const shown = q ? ordered.filter((c) => c.name.toLowerCase().includes(q)) : ordered;
  const current = value ? state.categories.find((c) => c.id === value) ?? null : null;
  const color = current?.color ?? C.muted;

  const pick = (id: string | null) => { tick(); onChange(id); setOpen(false); };

  return (
    <>
      <Pressable onPress={() => setOpen(true)} style={[styles.catPickBtn, { borderColor: current ? tint(color, '66') : C.line }]}>
        <View style={[styles.pickerSwatchIc, { backgroundColor: tint(color, '22') }]}>
          <MaterialCommunityIcons name={(current?.icon ?? 'shape-outline') as any} size={20} color={color} />
        </View>
        <View style={styles.flex}>
          <Text style={styles.catPickLabel}>Category</Text>
          <Text style={[styles.catPickName, !current && { color: C.muted }]} numberOfLines={1}>
            {current ? current.name : state.categories.length ? 'No category' : 'Create your first category'}
          </Text>
        </View>
        <Ionicons name="chevron-down" size={16} color={C.faint} />
      </Pressable>

      <SheetShell visible={open} onClose={() => setOpen(false)}>
        <Text style={styles.sheetTitle}>Pick a category</Text>
        <Text style={styles.sheetSub}>Your most recent choices come first.</Text>

        {ordered.length >= SEARCH_FROM ? (
          <View style={[styles.field, { marginTop: 14, gap: 8 }]}>
            <Ionicons name="search" size={16} color={C.muted} />
            <TextInput value={query} onChangeText={setQuery} placeholder="Search categories" placeholderTextColor={C.faint} style={styles.fieldInline} autoCorrect={false} />
            {query ? (
              <Pressable onPress={() => setQuery('')} hitSlop={8}>
                <Ionicons name="close-circle" size={16} color={C.faint} />
              </Pressable>
            ) : null}
          </View>
        ) : null}

        <View style={[styles.pickerGrid, { marginTop: 16 }]}>
          {shown.map((c) => (
            <CategoryTile key={c.id} icon={c.icon} color={c.color} name={c.name} on={c.id === value} onPress={() => pick(c.id)} />
          ))}
          {q && shown.length === 0 ? <Text style={[styles.subHint, { width: '100%' }]}>No category matches "{query}".</Text> : null}
          {!q ? <CategoryTile icon="shape-outline" color={C.muted} name="No category" on={value === null} onPress={() => pick(null)} /> : null}
          {onCreate && !q ? (
            <CategoryTile icon="plus" color={C.primary} name="New category" on={false} dashed onPress={() => { setOpen(false); onCreate(); }} />
          ) : null}
        </View>
      </SheetShell>
    </>
  );
}

export { CategoryPicker, CategoryTile };
