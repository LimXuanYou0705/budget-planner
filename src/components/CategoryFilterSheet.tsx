import React, { useMemo } from 'react';
import { View } from 'react-native';
import { colors as C } from '../../theme';
import { styles } from '../theme/styles';
import { tick } from '../lib/format';
import { categoriesByRecency } from '../lib/categoryOrder';
import { useStore } from '../../store';
import { Text } from './primitives';
import { SheetShell } from './inputs';
import { CategoryTile } from './CategoryPicker';

// null = everything, 'uncat' = expenses with no category, else a category id
type CategoryFilter = string | 'uncat' | null;

type Props = {
  visible: boolean;
  value: CategoryFilter;
  onChange: (v: CategoryFilter) => void;
  onClose: () => void;
  // only offer categories in this set (e.g. ones with spend in the month being viewed)
  onlyIds?: Set<string>;
  showUncategorized?: boolean;
};

// Filter version of the category grid: adds an "All" tile and never creates.
// Used by the filter buttons on Insights and All transactions.
function CategoryFilterSheet({ visible, value, onChange, onClose, onlyIds, showUncategorized }: Props) {
  const { state } = useStore();
  const cats = useMemo(
    () => categoriesByRecency(state.categories, state.transactions).filter((c) => !onlyIds || onlyIds.has(c.id)),
    [state.categories, state.transactions, onlyIds],
  );
  const pick = (v: CategoryFilter) => { tick(); onChange(v); onClose(); };
  return (
    <SheetShell visible={visible} onClose={onClose}>
      <Text style={styles.sheetTitle}>Filter by category</Text>
      <Text style={styles.sheetSub}>{cats.length === 0 ? 'No categories to filter by yet.' : 'Your most recent choices come first.'}</Text>
      <View style={[styles.pickerGrid, { marginTop: 16 }]}>
        <CategoryTile icon="view-grid-outline" color={C.primary} name="All" on={value === null} onPress={() => pick(null)} />
        {cats.map((c) => (
          <CategoryTile key={c.id} icon={c.icon} color={c.color} name={c.name} on={value === c.id} onPress={() => pick(c.id)} />
        ))}
        {showUncategorized ? (
          <CategoryTile icon="shape-outline" color={C.muted} name="Uncategorized" on={value === 'uncat'} onPress={() => pick('uncat')} />
        ) : null}
      </View>
    </SheetShell>
  );
}

// Label for the filter button: the category's name, or null when nothing is set.
function categoryFilterLabel(value: CategoryFilter, categories: { id: string; name: string }[]): string | null {
  if (value === null) return null;
  if (value === 'uncat') return 'Uncategorized';
  return categories.find((c) => c.id === value)?.name ?? null;
}

export { CategoryFilterSheet, categoryFilterLabel };
export type { CategoryFilter };
