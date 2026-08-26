import React, { useMemo } from 'react';
import { View } from 'react-native';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { colors as C, money, tint } from '../../theme';
import { styles } from '../theme/styles';
import { monthKey, monthLabel, SHORT } from '../lib/format';
import { keptSeries, keptBefore, keptTotalBefore } from '../lib/kept';
import { useStore, goalsTotal, savedInMonth } from '../../store';
import { Text } from '../components/primitives';
import { SheetShell } from '../components/inputs';

type Props = { visible: boolean; month: number; onClose: () => void };

const MONTHS_BACK = 6;

// Everything behind the "Total saved" figure: where the money sits (goals vs
// budget kept by categories) and how it built up month by month.
function SavingsDetailSheet({ visible, month, onClose }: Props) {
  const { state } = useStore();
  const cur = monthKey(Date.now());

  const data = useMemo(() => {
    const series = keptSeries(state, cur - 1);
    const inGoals = goalsTotal(state);
    const kept = keptTotalBefore(series, cur);
    const keptRows = state.categories
      .map((c) => ({ category: c, kept: keptBefore(series, c.id, cur) }))
      .filter((r) => r.kept > 0)
      .sort((a, b) => b.kept - a.kept);
    // last months, newest first: what you added, what month-end swept, how kept moved
    const months = [];
    for (let i = 0; i < MONTHS_BACK; i++) {
      const m = cur - i;
      let own = 0;
      let swept = 0;
      for (const e of state.savings) if (e.month === m) { if (e.source === 'sweep') swept += e.amount; else own += e.amount; }
      const keptChange = m <= cur - 1 ? (series.totals.get(m) ?? 0) - (series.totals.get(m - 1) ?? 0) : null;
      if (own === 0 && swept === 0 && !keptChange) continue;
      months.push({ m, own, swept, keptChange });
    }
    return { inGoals, kept, total: inGoals + kept, keptRows, months };
  }, [state.goals, state.savings, state.categories, state.transactions, state.incomeHistory, cur]);

  const goals = [...state.goals].sort((a, b) => b.saved - a.saved);

  return (
    <SheetShell visible={visible} onClose={onClose}>
      <Text style={styles.sheetTitle}>Total saved</Text>
      <Text style={[styles.savTotBig, { marginTop: 6 }]}>RM{money(data.total)}</Text>
      <View style={styles.detailSplit}>
        <View style={styles.flex}>
          <Text style={styles.detailSplitL}>In goals</Text>
          <Text style={styles.detailSplitV}>RM{money(data.inGoals)}</Text>
        </View>
        <View style={styles.flex}>
          <Text style={styles.detailSplitL}>Kept in categories</Text>
          <Text style={[styles.detailSplitV, data.kept > 0 && { color: C.positive }]}>RM{money(data.kept)}</Text>
        </View>
      </View>

      {goals.length > 0 ? (
        <>
          <Text style={styles.fieldLabel}>Goals</Text>
          <View style={styles.detailList}>
            {goals.map((g, i) => {
              const thisMo = savedInMonth(state, g.id, month);
              return (
                <View key={g.id} style={[styles.catSaveRow, i > 0 && { borderTopWidth: 1, borderTopColor: C.line }]}>
                  <View style={[styles.rowIc, { backgroundColor: tint(g.color, '22') }]}>
                    <MaterialCommunityIcons name={g.icon as any} size={18} color={g.color} />
                  </View>
                  <View style={styles.rowBody}>
                    <Text style={styles.rowName} numberOfLines={1}>{g.name}</Text>
                    <Text style={styles.recSub}>
                      {g.kind === 'sinking' ? 'Sinking fund' : 'Savings'}
                      {thisMo > 0 ? ` · +RM${money(thisMo)} in ${SHORT[month % 12]}` : ''}
                      {g.target > 0 ? ` · ${Math.min(100, Math.round((g.saved / g.target) * 100))}% of RM${money(g.target)}` : ''}
                    </Text>
                  </View>
                  <Text style={styles.catSaveAmt}>RM{money(g.saved)}</Text>
                </View>
              );
            })}
          </View>
        </>
      ) : null}

      {data.keptRows.length > 0 ? (
        <>
          <Text style={styles.fieldLabel}>Kept in categories</Text>
          <Text style={styles.fieldHint}>Budget these categories didn't spend in finished months. Still yours to spend on them.</Text>
          <View style={[styles.detailList, { marginTop: 8 }]}>
            {data.keptRows.map((r, i) => (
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
        </>
      ) : null}

      {data.months.length > 0 ? (
        <>
          <Text style={styles.fieldLabel}>Month by month</Text>
          <View style={styles.detailList}>
            <View style={[styles.monthRow, { paddingBottom: 6 }]}>
              <Text style={[styles.monthRowL, styles.monthRowHead]}>Month</Text>
              <Text style={[styles.monthRowV, styles.monthRowHead]}>You added</Text>
              <Text style={[styles.monthRowV, styles.monthRowHead]}>Month-end</Text>
              <Text style={[styles.monthRowV, styles.monthRowHead]}>Kept</Text>
            </View>
            {data.months.map((r) => (
              <View key={r.m} style={[styles.monthRow, { borderTopWidth: 1, borderTopColor: C.line }]}>
                <Text style={styles.monthRowL} numberOfLines={1}>{monthLabel(r.m)}</Text>
                <Text style={styles.monthRowV}>{r.own > 0 ? `+${money(r.own)}` : '–'}</Text>
                <Text style={styles.monthRowV}>{r.swept > 0 ? `+${money(r.swept)}` : r.m === cur ? 'pending' : '–'}</Text>
                <Text style={[styles.monthRowV, r.keptChange != null && r.keptChange < 0 && { color: C.danger }, r.keptChange != null && r.keptChange > 0 && { color: C.positive }]}>
                  {r.keptChange == null ? 'pending' : r.keptChange === 0 ? '–' : `${r.keptChange > 0 ? '+' : '−'}${money(Math.abs(r.keptChange))}`}
                </Text>
              </View>
            ))}
          </View>
          <Text style={styles.fieldHint}>
            "You added" is what you put into goals yourself. "Month-end" is the income no budget claimed, moved to Savings automatically. "Kept" is how much the categories' unspent budget grew or shrank.
          </Text>
        </>
      ) : null}
    </SheetShell>
  );
}

export { SavingsDetailSheet };
