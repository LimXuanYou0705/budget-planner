import React, { useState } from 'react';
import { View, ScrollView, TextInput, Pressable } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { LinearGradient } from 'expo-linear-gradient';
import { colors as C, gradient as G, money, tint, formatTyped } from '../../theme';
import { styles } from '../theme/styles';
import { evalExpr, exprHasOp, fmtExpr, applyKey, tick } from '../lib/format';
import { useStore, newId } from '../../store';
import { GButton, Text } from '../components/primitives';
import { DateField, CalcPad } from '../components/inputs';

function AddScreen({ go, openCategory, initialDate }: any) {
  const { state, dispatch } = useStore();
  const [amount, setAmount] = useState('0');
  const [type, setType] = useState<'expense' | 'income'>('expense');
  const [catId, setCatId] = useState<string | null>(null);
  const [note, setNote] = useState('');
  // Defaults to the day you were viewing on Home (if opened from there), else today.
  const [date, setDate] = useState<number>(initialDate ?? Date.now());
  const parsedAmt = evalExpr(amount);
  const canSave = parsedAmt != null;
  const hasOp = exprHasOp(amount);
  const display = hasOp ? fmtExpr(amount) : formatTyped(amount);
  const press = (k: string) => setAmount((p) => applyKey(p, k));

  const save = () => {
    if (!canSave) return;
    dispatch({
      type: 'addTransaction',
      txn: { id: newId(), amount: parsedAmt as number, categoryId: type === 'expense' ? catId : null, type, note: note.trim(), date },
    });
    setAmount('0'); setNote(''); setCatId(null); setType('expense'); setDate(Date.now());
    go('home');
  };

  return (
    <View style={styles.addPage}>
      <Text style={styles.pageTitle}>Add transaction</Text>

      <View style={styles.seg}>
        {(['expense', 'income'] as const).map((t) => (
          <Pressable key={t} style={styles.segItem} onPress={() => { tick(); setType(t); }}>
            {type === t ? (
              <LinearGradient colors={t === 'income' ? G.positive : G.primary} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={styles.segActive}>
                <Text style={styles.segActiveT}>{t === 'income' ? 'Income' : 'Expense'}</Text>
              </LinearGradient>
            ) : (
              <View style={styles.segIdle}><Text style={styles.segIdleT}>{t === 'income' ? 'Income' : 'Expense'}</Text></View>
            )}
          </Pressable>
        ))}
      </View>

      <View style={styles.amountWrap}>
        <Text style={styles.amountCur}>RM</Text>
        <Text style={styles.amountNum} numberOfLines={1} adjustsFontSizeToFit>{display}</Text>
      </View>
      {hasOp ? (
        <Text style={styles.amountSub}>{parsedAmt != null ? `= RM ${money(parsedAmt)}` : 'keep typing…'}</Text>
      ) : null}

      {type === 'expense' ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 9, paddingVertical: 6, paddingHorizontal: 2 }} keyboardShouldPersistTaps="handled">
          {state.categories.map((c) => {
            const on = catId === c.id;
            return (
              <Pressable key={c.id} onPress={() => { tick(); setCatId(on ? null : c.id); }} style={[styles.chip, on && { borderColor: c.color, backgroundColor: tint(c.color, '1A') }]}>
                <MaterialCommunityIcons name={c.icon as any} size={16} color={on ? c.color : C.inkSoft} />
                <Text style={[styles.chipT, on && { color: c.color }]}>{c.name}</Text>
              </Pressable>
            );
          })}
          <Pressable onPress={() => openCategory()} style={styles.chipAdd}>
            <Ionicons name="add" size={16} color={C.primary} />
            <Text style={[styles.chipT, { color: C.primary }]}>New</Text>
          </Pressable>
        </ScrollView>
      ) : (
        // income has no category — identical ScrollView wrapper + chip as expense, so the row below sits at the exact same height
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 9, paddingVertical: 6, paddingHorizontal: 2 }} keyboardShouldPersistTaps="handled">
          <View style={[styles.chip, { borderColor: tint(C.positive, '40'), backgroundColor: C.positiveSoft }]}>
            <Ionicons name="trending-up" size={16} color={C.positive} />
            <Text style={[styles.chipT, { color: C.positive }]}>Counts as extra income</Text>
          </View>
        </ScrollView>
      )}

      {/* Date + note on one row — keeps the category chips above the fold. */}
      <View style={styles.metaRow}>
        <DateField value={date} onChange={setDate} compact />
        <View style={styles.metaNote}>
          <Ionicons name="create-outline" size={16} color={C.muted} />
          <TextInput value={note} onChangeText={setNote} placeholder="Note (optional)" placeholderTextColor={C.faint} style={styles.metaNoteInput} />
        </View>
      </View>

      <View style={{ flex: 1, minHeight: 8 }} />

      <CalcPad onKey={press} />

      <View style={{ marginTop: 10 }}>
        <GButton label="Save transaction" icon="checkmark" onPress={save} disabled={!canSave} />
      </View>
    </View>
  );
}

export { AddScreen };
