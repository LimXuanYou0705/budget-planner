import React, { useMemo } from 'react';
import { View } from 'react-native';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { colors as C, money, tint } from '../../theme';
import { styles } from '../theme/styles';
import { monthLabel, SHORT } from '../lib/format';
import { budgetSavingsThrough } from '../lib/budgetSavings';
import { useStore } from '../../store';
import { Card, Text } from './primitives';

// Per-category "saved from budgets" for the months finished before `month`.
// Sits under the category list on the Budget screen.
function CategorySavingsCard({ month }: { month: number }) {
  const { state } = useStore();
  const data = useMemo(() => budgetSavingsThrough(state, month - 1), [state.categories, state.transactions, state.incomeHistory, month]);

  if (data.rows.length === 0) {
    return (
      <Card style={{ marginTop: 4, marginBottom: 12 }}>
        <Text style={styles.savTotLabel}>SAVED FROM BUDGETS</Text>
        <Text style={{ color: C.muted, fontWeight: '600', fontSize: 12.5, marginTop: 6, lineHeight: 18 }}>
          Once a month finishes, whatever each budget didn't spend shows up here — category by category.
        </Text>
      </Card>
    );
  }

  const span = data.fromMonth != null && data.fromMonth !== data.throughMonth
    ? `${SHORT[data.fromMonth % 12]} – ${monthLabel(data.throughMonth)}`
    : monthLabel(data.throughMonth);
  const over = data.total < 0;

  return (
    <Card style={{ marginTop: 4, marginBottom: 12 }}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' }}>
        <Text style={styles.savTotLabel}>SAVED FROM BUDGETS</Text>
        <Text style={[styles.savTotDelta, { color: C.muted }]} numberOfLines={1}>{span}</Text>
      </View>
      <Text style={[styles.savTotBig, over && { color: C.danger }]}>{over ? '−' : ''}RM{money(Math.abs(data.total))}</Text>
      <Text style={{ color: C.muted, fontWeight: '600', fontSize: 12, marginTop: 2, lineHeight: 17 }}>
        Budget left unspent in finished months{over ? ' — on balance you ran over' : ''}.
        {state.sweepEnabled ? ' Already part of your Savings goal via the month-end sweep — this shows where it came from.' : ''}
      </Text>

      <View style={{ marginTop: 12 }}>
        {data.rows.map((r, i) => {
          const neg = r.saved < 0;
          return (
            <View key={r.category.id} style={[styles.catSaveRow, i > 0 && { borderTopWidth: 1, borderTopColor: C.line }]}>
              <View style={[styles.rowIc, { backgroundColor: tint(r.category.color, '22') }]}>
                <MaterialCommunityIcons name={r.category.icon as any} size={18} color={r.category.color} />
              </View>
              <View style={styles.rowBody}>
                <Text style={styles.rowName} numberOfLines={1}>{r.category.name}</Text>
                <Text style={styles.recSub}>{r.months} month{r.months === 1 ? '' : 's'} counted · now RM{money(r.category.budget)}/month</Text>
              </View>
              <Text style={[styles.catSaveAmt, { color: neg ? C.danger : r.saved > 0 ? C.positive : C.muted }]}>
                {neg ? '−' : r.saved > 0 ? '+' : ''}RM{money(Math.abs(r.saved))}
              </Text>
            </View>
          );
        })}
      </View>
    </Card>
  );
}

export { CategorySavingsCard };
