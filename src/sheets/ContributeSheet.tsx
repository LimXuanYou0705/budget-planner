import React, { useState, useEffect } from 'react';
import { View, Pressable, Keyboard } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { colors as C, money, tint } from '../../theme';
import { styles } from '../theme/styles';
import { MONTHS } from '../lib/format';
import { useStore, newId, savedInMonth } from '../../store';
import { Text, GButton, Bar } from '../components/primitives';
import { SheetShell, AmountField } from '../components/inputs';

function ContributeSheet({ goalId, month, onClose, openEdit }: { goalId: string | null; month: number; onClose: () => void; openEdit: (id: string) => void }) {
  const { state, dispatch } = useStore();
  const goal = state.goals.find((g) => g.id === goalId);
  const [amt, setAmt] = useState('');
  useEffect(() => { if (goalId) setAmt(''); }, [goalId]);
  const num = (s: string) => Math.round((parseFloat((s || '').replace(/,/g, '')) || 0) * 100);
  const amtSen = num(amt);
  const mLabel = `${MONTHS[((month % 12) + 12) % 12]} ${Math.floor(month / 12)}`;
  const thisMo = goal ? savedInMonth(state, goal.id, month) : 0;
  const entries = goal ? state.savings.filter((e) => e.goalId === goal.id && e.month === month) : [];
  const remaining = goal && goal.monthlyTarget > 0 ? Math.max(0, goal.monthlyTarget - thisMo) : 0;
  const add = () => {
    if (!goal || amtSen <= 0) return;
    dispatch({ type: 'addSaving', entry: { id: newId(), goalId: goal.id, amount: amtSen, month } });
    setAmt('');
    Keyboard.dismiss();
  };
  return (
    <SheetShell visible={!!goalId} onClose={onClose}>
      {goal ? (
        <>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
            <View style={[styles.goalIc, { backgroundColor: tint(goal.color, '22'), marginBottom: 0 }]}>
              <MaterialCommunityIcons name={goal.icon as any} size={22} color={goal.color} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.sheetTitle}>{goal.name}</Text>
              <Text style={styles.sheetSub}>RM{money(goal.saved)} saved in total{goal.kind === 'sinking' ? ' · sinking fund' : ''}</Text>
            </View>
          </View>

          <View style={{ backgroundColor: C.bg, borderRadius: 16, padding: 16, marginTop: 16 }}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
              <Text style={{ fontWeight: '700', color: C.inkSoft, fontSize: 13 }}>{mLabel}</Text>
              <Text style={{ fontWeight: '800', color: C.ink, fontSize: 14 }}>
                RM{money(thisMo)}{goal.monthlyTarget > 0 ? ` / ${money(goal.monthlyTarget)}` : ''}
              </Text>
            </View>
            {goal.monthlyTarget > 0 ? (
              <View style={{ marginTop: 10 }}>
                <Bar pct={(thisMo / goal.monthlyTarget) * 100} color={goal.color} />
                <Text style={{ color: C.muted, fontSize: 12, fontWeight: '600', marginTop: 6 }}>
                  {remaining > 0 ? `RM${money(remaining)} to reach this month's goal` : "This month's goal reached!"}
                </Text>
              </View>
            ) : null}
          </View>

          <Text style={styles.fieldLabel}>Add savings for {mLabel}</Text>
          <AmountField value={amt} onChangeText={setAmt} label="Add savings" />
          {remaining > 0 ? (
            <Pressable onPress={() => setAmt(String(remaining / 100))} style={{ alignSelf: 'flex-start', marginTop: 8 }}>
              <Text style={{ color: C.primary, fontWeight: '700', fontSize: 13 }}>Fill RM{money(remaining)} to hit this month's goal</Text>
            </Pressable>
          ) : null}

          <View style={{ marginTop: 16 }}>
            <GButton label="Add to savings" icon="add" onPress={add} disabled={amtSen <= 0} />
          </View>

          {entries.length > 0 ? (
            <>
              <Text style={styles.fieldLabel}>This month's contributions</Text>
              {entries.map((e) => (
                <View key={e.id} style={[styles.histRow, { marginBottom: 8 }]}>
                  <Text style={{ flex: 1, color: C.ink, fontWeight: '700' }}>RM{money(e.amount)}</Text>
                  <Pressable onPress={() => dispatch({ type: 'deleteSaving', id: e.id })} hitSlop={8} style={styles.histIconBtn}>
                    <Ionicons name="trash-outline" size={15} color={C.danger} />
                  </Pressable>
                </View>
              ))}
            </>
          ) : null}

          <Pressable onPress={() => openEdit(goal.id)} style={{ alignSelf: 'center', marginTop: 16 }}>
            <Text style={{ color: C.primary, fontWeight: '700', fontSize: 13.5 }}>Edit goal settings</Text>
          </Pressable>
        </>
      ) : null}
    </SheetShell>
  );
}

export { ContributeSheet };
