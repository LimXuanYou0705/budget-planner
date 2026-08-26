import React, { useMemo } from 'react';
import { View, Pressable } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { colors as C, money, tint } from '../../theme';
import { styles } from '../theme/styles';
import { monthKey, monthLabel, tick } from '../lib/format';
import { budgetSavingsThrough } from '../lib/budgetSavings';
import { useStore, budgetAt } from '../../store';
import { Text, Bar, TxnRow, PressableScale } from '../components/primitives';
import { SheetShell } from '../components/inputs';

type Props = {
  categoryId: string | null;
  month: number;
  onClose: () => void;
  onEdit: (id: string) => void;
  onOpenTxn: (id: string) => void;
};

// Everything about one category for the month being viewed: spend vs budget,
// what it has saved from unspent budget so far, its budget history, and the
// month's transactions. Editing is a button here, not the default tap.
function CategoryDetailSheet({ categoryId, month, onClose, onEdit, onOpenTxn }: Props) {
  const { state } = useStore();
  const cat = categoryId ? state.categories.find((c) => c.id === categoryId) ?? null : null;

  const txns = useMemo(
    () => (cat ? state.transactions.filter((t) => t.categoryId === cat.id && t.type === 'expense' && monthKey(t.date) === month).sort((a, b) => b.date - a.date) : []),
    [state.transactions, cat?.id, month],
  );
  const saving = useMemo(
    () => (cat ? budgetSavingsThrough(state, month - 1).rows.find((r) => r.category.id === cat.id) ?? null : null),
    [state.categories, state.transactions, state.incomeHistory, cat?.id, month],
  );
  if (!cat) return <SheetShell visible={false} onClose={onClose} />;

  const budget = budgetAt(cat, month);
  const spent = txns.reduce((a, t) => a + t.amount, 0);
  const over = budget > 0 && spent > budget;
  const pct = budget > 0 ? (spent / budget) * 100 : spent > 0 ? 100 : 0;
  const history = [...cat.budgetHistory].reverse(); // newest first

  return (
    <SheetShell visible={!!categoryId} onClose={onClose}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <View style={[styles.catIc, { backgroundColor: tint(cat.color, '22'), marginRight: 0 }]}>
          <MaterialCommunityIcons name={cat.icon as any} size={22} color={cat.color} />
        </View>
        <View style={styles.flex}>
          <Text style={styles.sheetTitle} numberOfLines={1}>{cat.name}</Text>
          <Text style={styles.sheetSub}>{monthLabel(month)}</Text>
        </View>
        <PressableScale onPress={() => { onClose(); onEdit(cat.id); }} style={styles.pill}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
            <Ionicons name="pencil" size={13} color={C.primary} />
            <Text style={styles.pillT}>Edit</Text>
          </View>
        </PressableScale>
      </View>

      {/* this month */}
      <View style={styles.detailBlock}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-end' }}>
          <Text style={styles.detailLabel}>Spent this month</Text>
          <Text style={styles.detailAmt}>
            RM{money(spent)}{budget > 0 ? <Text style={styles.catAmtSub}> / {money(budget)}</Text> : null}
          </Text>
        </View>
        <View style={{ marginTop: 10 }}>
          <Bar pct={pct} color={over ? C.danger : budget === 0 && spent > 0 ? C.warn : cat.color} />
        </View>
        <Text style={[styles.catFoot, over && { color: C.danger }]}>
          {budget === 0 ? 'No budget set for this month' : over ? `Over by RM${money(spent - budget)}` : `RM${money(budget - spent)} left`}
        </Text>
      </View>

      {/* saved from budget, up to last month */}
      {saving ? (
        <View style={styles.detailBlock}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-end' }}>
            <Text style={styles.detailLabel}>Saved from this budget</Text>
            <Text style={[styles.detailAmt, { color: saving.saved < 0 ? C.danger : saving.saved > 0 ? C.positive : C.muted }]}>
              {saving.saved < 0 ? '−' : saving.saved > 0 ? '+' : ''}RM{money(Math.abs(saving.saved))}
            </Text>
          </View>
          <Text style={styles.catFoot}>Unspent budget over {saving.months} finished month{saving.months === 1 ? '' : 's'}</Text>
        </View>
      ) : null}

      {/* budget history */}
      <Text style={styles.fieldLabel}>Budget history</Text>
      <View style={{ gap: 6 }}>
        {history.map((e, i) => (
          <View key={e.month} style={styles.histRow}>
            <Ionicons name={i === 0 ? 'radio-button-on' : 'ellipse-outline'} size={14} color={i === 0 ? cat.color : C.faint} />
            <Text style={[styles.histSub, { flex: 1, marginTop: 0 }]}>{i === 0 ? 'Since' : 'From'} {monthLabel(e.month)}</Text>
            <Text style={styles.histAmt}>{e.budget > 0 ? `RM${money(e.budget)}` : 'No budget'}</Text>
          </View>
        ))}
      </View>

      {/* transactions */}
      <Text style={styles.fieldLabel}>Transactions · {txns.length}</Text>
      {txns.length === 0 ? (
        <Text style={{ color: C.muted, fontWeight: '600', fontSize: 13 }}>Nothing spent here in {monthLabel(month)}.</Text>
      ) : (
        <View style={{ backgroundColor: C.bg, borderRadius: 16, paddingHorizontal: 12 }}>
          {txns.map((t, i) => (
            <View key={t.id}>
              {i > 0 ? <View style={styles.txnSep} /> : null}
              <Pressable onPress={() => { tick(); onClose(); onOpenTxn(t.id); }}>
                <TxnRow t={t} categories={state.categories} />
              </Pressable>
            </View>
          ))}
        </View>
      )}
    </SheetShell>
  );
}

export { CategoryDetailSheet };
