import React, { useMemo } from 'react';
import { View } from 'react-native';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { colors as C, money, tint } from '../../theme';
import { styles } from '../theme/styles';
import { monthLabel } from '../lib/format';
import { keptSeries, keptBefore, keptTotalBefore } from '../lib/kept';
import { useStore } from '../../store';
import { Card, Text } from './primitives';

// "Kept in categories": what each category carried into `month` from budget it
// didn't spend in earlier months. Sits under the category list on Budget, and
// always adds up to the "kept" figure on Home's Total saved.
function CategorySavingsCard({ month }: { month: number }) {
  const { state } = useStore();
  const rows = useMemo(() => {
    const series = keptSeries(state, month - 1);
    return {
      total: keptTotalBefore(series, month),
      items: state.categories
        .map((c) => ({ category: c, kept: keptBefore(series, c.id, month) }))
        .filter((r) => r.kept > 0)
        .sort((a, b) => b.kept - a.kept),
    };
  }, [state.categories, state.transactions, state.incomeHistory, month]);

  if (rows.items.length === 0) {
    return (
      <Card style={{ marginTop: 4, marginBottom: 12 }}>
        <Text style={styles.savTotLabel}>KEPT IN CATEGORIES</Text>
        <Text style={{ color: C.muted, fontWeight: '600', fontSize: 12.5, marginTop: 6, lineHeight: 18 }}>
          When a month finishes, each category keeps the budget it didn't spend — ready for a bigger buy later. It shows up here.
        </Text>
      </Card>
    );
  }

  return (
    <Card style={{ marginTop: 4, marginBottom: 12 }}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' }}>
        <Text style={styles.savTotLabel}>KEPT IN CATEGORIES</Text>
        <Text style={[styles.savTotDelta, { color: C.muted }]}>going into {monthLabel(month)}</Text>
      </View>
      <Text style={styles.savTotBig}>RM{money(rows.total)}</Text>
      <Text style={{ color: C.muted, fontWeight: '600', fontSize: 12, marginTop: 2, lineHeight: 17 }}>
        Unspent budget from earlier months, still yours to spend on each category. Counted in Total saved.
      </Text>

      <View style={{ marginTop: 12 }}>
        {rows.items.map((r, i) => (
          <View key={r.category.id} style={[styles.catSaveRow, i > 0 && { borderTopWidth: 1, borderTopColor: C.line }]}>
            <View style={[styles.rowIc, { backgroundColor: tint(r.category.color, '22') }]}>
              <MaterialCommunityIcons name={r.category.icon as any} size={18} color={r.category.color} />
            </View>
            <View style={styles.rowBody}>
              <Text style={styles.rowName} numberOfLines={1}>{r.category.name}</Text>
              <Text style={styles.recSub}>RM{money(r.category.budget)}/month now</Text>
            </View>
            <Text style={[styles.catSaveAmt, { color: C.positive }]}>RM{money(r.kept)}</Text>
          </View>
        ))}
      </View>
    </Card>
  );
}

export { CategorySavingsCard };
