import React, { useState, useEffect } from 'react';
import { View, ScrollView, TextInput, Pressable } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { colors as C, money, tint, formatTyped } from '../../theme';
import { styles } from '../theme/styles';
import { evalExpr, exprHasOp, fmtExpr, applyKey, monthKey, tick } from '../lib/format';
import { useStore, newId, categoriesOf } from '../../store';
import { GButton, Text } from '../components/primitives';
import { DateField, CalcPad } from '../components/inputs';
import { AccountPill } from '../components/AccountPicker';
import { GoalPill } from '../components/GoalPicker';
import { TypePicker } from '../components/TypePicker';
import type { AddMode } from '../lib/txnType';
import { loadLastAccount, rememberLastAccount } from '../lib/lastAccount';

const MODES = ['expense', 'income', 'transfer', 'save', 'payout'] as const;

function AddScreen({ go, back, openCategory, openGoal }: any) {
  const { state, dispatch } = useStore();
  const [amount, setAmount] = useState('0');
  const [type, setType] = useState<AddMode>('expense');
  const [catId, setCatId] = useState<string | null>(null);
  const [goalId, setGoalId] = useState<string | null>(null);
  const [note, setNote] = useState('');
  const [date, setDate] = useState<number>(Date.now());
  const [accountId, setAccountId] = useState<string | null>(null);
  const [toAccountId, setToAccountId] = useState<string | null>(null);
  const parsedAmt = evalExpr(amount);
  const goal = goalId ? state.goals.find((g) => g.id === goalId) ?? null : null;
  const usesGoal = type === 'save' || type === 'payout';
  // A pay-out is an expense, so it picks from the expense list.
  const catKind: 'expense' | 'income' = type === 'income' ? 'income' : 'expense';
  const cats = categoriesOf(state, catKind, catId); // keep an archived pick visible
  // Switching between a spending type and income changes which list applies, so
  // the current pick is dropped — it belongs to the other list.
  const changeType = (t: AddMode) => {
    if ((t === 'income') !== (type === 'income')) setCatId(null);
    setType(t);
  };
  // a transfer needs two distinct accounts, or it moves nothing
  const transferOk = type !== 'transfer' || (!!accountId && !!toAccountId && accountId !== toAccountId);
  const canSave = parsedAmt != null && transferOk && (!usesGoal || !!goal);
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

  // Keep a goal selected without ever overriding your choice. This also picks up
  // a goal you just created from the picker's "Create a goal" link, since the
  // selection is still empty when you come back.
  useEffect(() => {
    if (goalId && state.goals.some((g) => g.id === goalId)) return;
    const fallback = state.goals.find((g) => g.id === state.sweepGoalId) ?? state.goals[0];
    setGoalId(fallback ? fallback.id : null);
  }, [state.goals]);

  const reset = () => {
    setAmount('0'); setNote(''); setCatId(null); setType('expense');
    setDate(Date.now()); setToAccountId(null);
  };

  const save = () => {
    if (!canSave) return;
    const amt = parsedAmt as number;
    const txnId = newId();
    // One id shared by both halves of a save or a pay-out — that link is what
    // keeps the transaction and the goal in step when either is later edited or
    // deleted. See saveToGoal / payFromGoal in store.tsx.
    const entry = (signedAmount: number) => ({
      id: newId(),
      goalId: (goal as { id: string }).id,
      amount: signedAmount,
      month: monthKey(date),
      date,
      note: note.trim() || (goal as { name: string }).name,
      source: 'manual' as const,
      txnId,
    });
    if (type === 'save' && goal) {
      dispatch({
        type: 'saveToGoal',
        // no category, and no account movement: the money is set aside but still
        // sitting where it was. accountId only records WHERE it is sitting.
        txn: { id: txnId, amount: amt, categoryId: null, type: 'save', note: note.trim() || goal.name, date, accountId, toAccountId: null, origin: null },
        entry: entry(amt),
      });
    } else if (type === 'payout' && goal) {
      dispatch({
        type: 'payFromGoal',
        txn: { id: txnId, amount: amt, categoryId: catId, type: 'expense', note: note.trim() || goal.name, date, accountId, toAccountId: null, origin: null },
        entry: entry(-amt),
      });
    } else {
      dispatch({
        type: 'addTransaction',
        txn: {
          id: txnId,
          amount: amt,
          // income now carries a category too, from its own list
          categoryId: type === 'transfer' ? null : catId,
          type: type as 'expense' | 'income' | 'transfer',
          note: note.trim(),
          date,
          accountId,
          toAccountId: type === 'transfer' ? toAccountId : null,
          origin: null, // you logged this one yourself
        },
      });
    }
    rememberLastAccount(accountId);
    reset();
    go('home');
  };

  return (
    <View style={styles.addPage}>
      {/* Same header as the other overlay screens. Its own horizontal padding is
          dropped because addPage already provides it. */}
      <View style={[styles.subHeader, { paddingHorizontal: 0, paddingTop: 2 }]}>
        <Pressable onPress={back} hitSlop={12} style={styles.backBtn}>
          <Ionicons name="chevron-back" size={22} color={C.ink} />
        </Pressable>
        <Text style={styles.subTitle}>Add transaction</Text>
        <View style={{ width: 36 }} />
      </View>

      <TypePicker value={type} options={MODES} onChange={changeType} />

      <View style={styles.amountWrap}>
        <Text style={styles.amountCur}>RM</Text>
        <Text style={styles.amountNum} numberOfLines={1} adjustsFontSizeToFit>{display}</Text>
      </View>
      {hasOp ? (
        <Text style={styles.amountSub}>{parsedAmt != null ? `= RM ${money(parsedAmt)}` : 'keep typing…'}</Text>
      ) : null}

      {/* Every branch below is the same ScrollView wrapper on purpose: the rows
          under it must sit at an identical height whichever type is picked, or
          switching type makes the whole form jump. */}
      {type === 'expense' || type === 'payout' || type === 'income' ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 9, paddingVertical: 6, paddingHorizontal: 2, alignItems: 'center' }} keyboardShouldPersistTaps="handled">
          {/* A pay-out is an expense that comes out of a fund, so it needs both:
              which fund it leaves, and what it was spent on. */}
          {type === 'payout' ? <GoalPill value={goalId} onChange={setGoalId} label="From fund" onCreate={openGoal} /> : null}
          {/* Income has its own list — Salary, Bonus, Refund — so picking one
              can't offer you "Groceries". */}
          {cats.map((c) => {
            const on = catId === c.id;
            return (
              <Pressable key={c.id} onPress={() => { tick(); setCatId(on ? null : c.id); }} style={[styles.chip, on && { borderColor: c.color, backgroundColor: tint(c.color, '1A') }]}>
                <MaterialCommunityIcons name={c.icon as any} size={16} color={on ? c.color : C.inkSoft} />
                <Text style={[styles.chipT, on && { color: c.color }]}>{c.name}</Text>
              </Pressable>
            );
          })}
          <Pressable onPress={() => openCategory(undefined, catKind)} style={styles.chipAdd}>
            <Ionicons name="add" size={16} color={C.primary} />
            <Text style={[styles.chipT, { color: C.primary }]}>New</Text>
          </Pressable>
        </ScrollView>
      ) : type === 'save' ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 9, paddingVertical: 6, paddingHorizontal: 2, alignItems: 'center' }} keyboardShouldPersistTaps="handled">
          <Text style={{ color: C.muted, fontWeight: '700', fontSize: 13 }}>Into</Text>
          <GoalPill value={goalId} onChange={setGoalId} label="Pick a goal" onCreate={openGoal} />
          {goal ? (
            <Text style={{ color: C.muted, fontWeight: '600', fontSize: 12 }}>Comes off what's left to spend</Text>
          ) : (
            <Text style={{ color: C.danger, fontWeight: '600', fontSize: 12 }}>Pick a goal to save into</Text>
          )}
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
      ) : null}

      {/* Date + account + note on one row — keeps the category chips above the
          fold. The account pill opens its list in a sheet, so it adds no height. */}
      <View style={styles.metaRow}>
        <DateField value={date} onChange={setDate} compact />
        {/* On a save this is only a note of WHERE the set-aside money sits — it
            moves no balance, because the money hasn't gone anywhere. */}
        <AccountPill value={accountId} onChange={setAccountId} label={type === 'income' ? 'Into' : type === 'save' ? 'Held in' : 'From'} />
        <View style={styles.metaNote}>
          <Ionicons name="create-outline" size={16} color={C.muted} />
          <TextInput value={note} onChangeText={setNote} placeholder="Note" placeholderTextColor={C.faint} style={styles.metaNoteInput} />
        </View>
      </View>

      <View style={{ flex: 1, minHeight: 8 }} />

      <CalcPad onKey={press} />

      <View style={{ marginTop: 10 }}>
        <GButton
          label={type === 'save' ? 'Set aside' : type === 'payout' ? 'Pay from fund' : 'Save transaction'}
          icon="checkmark"
          onPress={save}
          disabled={!canSave}
        />
      </View>
    </View>
  );
}

export { AddScreen };
