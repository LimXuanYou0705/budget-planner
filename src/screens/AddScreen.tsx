import React, { useState, useEffect } from 'react';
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
import { AccountPill } from '../components/AccountPicker';
import { loadLastAccount, rememberLastAccount } from '../lib/lastAccount';

function AddScreen({ go, openCategory }: any) {
  const { state, dispatch } = useStore();
  const [amount, setAmount] = useState('0');
  const [type, setType] = useState<'expense' | 'income' | 'transfer'>('expense');
  const [catId, setCatId] = useState<string | null>(null);
  const [note, setNote] = useState('');
  const [date, setDate] = useState<number>(Date.now());
  const [accountId, setAccountId] = useState<string | null>(null);
  const [toAccountId, setToAccountId] = useState<string | null>(null);
  const parsedAmt = evalExpr(amount);
  // a transfer needs two distinct accounts, or it moves nothing
  const transferOk = type !== 'transfer' || (!!accountId && !!toAccountId && accountId !== toAccountId);
  const canSave = parsedAmt != null && transferOk;
  const hasOp = exprHasOp(amount);
  const display = hasOp ? fmtExpr(amount) : formatTyped(amount);
  const press = (k: string) => setAmount((p) => applyKey(p, k));

  // Preselect whatever account you used last, so tagging is normally zero taps.
  // Only if it still exists — a deleted account falls back to unassigned.
  useEffect(() => {
    loadLastAccount().then((id) => {
      if (id && state.assetAccounts.some((a) => a.id === id && !a.archived)) setAccountId(id);
    });
  }, []);

  const save = () => {
    if (!canSave) return;
    dispatch({
      type: 'addTransaction',
      txn: {
        id: newId(),
        amount: parsedAmt as number,
        categoryId: type === 'expense' ? catId : null,
        type,
        note: note.trim(),
        date,
        accountId,
        toAccountId: type === 'transfer' ? toAccountId : null,
      },
    });
    rememberLastAccount(accountId);
    setAmount('0'); setNote(''); setCatId(null); setType('expense'); setDate(Date.now()); setToAccountId(null);
    go('home');
  };

  return (
    <View style={styles.addPage}>
      <Text style={styles.pageTitle}>Add transaction</Text>

      <View style={styles.seg}>
        {([['expense', 'Expense'], ['income', 'Income'], ['transfer', 'Transfer']] as const).map(([t, label]) => (
          <Pressable key={t} style={styles.segItem} onPress={() => { tick(); setType(t); }}>
            {type === t ? (
              <LinearGradient colors={t === 'income' ? G.positive : t === 'transfer' ? G.ink : G.primary} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={styles.segActive}>
                <Text style={styles.segActiveT}>{label}</Text>
              </LinearGradient>
            ) : (
              <View style={styles.segIdle}><Text style={styles.segIdleT}>{label}</Text></View>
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
      ) : type === 'transfer' ? (
        // a transfer has no category, so this row carries the destination instead —
        // same ScrollView wrapper, so the row below stays at the same height
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 9, paddingVertical: 6, paddingHorizontal: 2, alignItems: 'center' }} keyboardShouldPersistTaps="handled">
          <Text style={{ color: C.muted, fontWeight: '700', fontSize: 13 }}>To</Text>
          <AccountPill value={toAccountId} onChange={setToAccountId} label="Destination" />
          {toAccountId && toAccountId === accountId ? (
            <Text style={{ color: C.danger, fontWeight: '600', fontSize: 12 }}>Pick a different account</Text>
          ) : null}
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

      {/* Date + account + note on one row — keeps the category chips above the
          fold. The account pill opens its list in a sheet, so it adds no height. */}
      <View style={styles.metaRow}>
        <DateField value={date} onChange={setDate} compact />
        <AccountPill value={accountId} onChange={setAccountId} label={type === 'income' ? 'Into' : 'From'} />
        <View style={styles.metaNote}>
          <Ionicons name="create-outline" size={16} color={C.muted} />
          <TextInput value={note} onChangeText={setNote} placeholder="Note" placeholderTextColor={C.faint} style={styles.metaNoteInput} />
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
