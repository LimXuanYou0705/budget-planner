import React, { useState, useEffect } from 'react';
import { View, Pressable, TextInput, ScrollView } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { LinearGradient } from 'expo-linear-gradient';
import { colors as C, gradient as G, money, tint } from '../../theme';
import { styles } from '../theme/styles';
import { parseMoney, tick } from '../lib/format';
import { useStore } from '../../store';
import { Text, GButton } from '../components/primitives';
import { SheetShell, AmountField, DateField } from '../components/inputs';
import { AccountChips } from '../components/AccountPicker';
import { useDialog } from '../components/Dialog';

function TxnSheet({ txnId, onClose }: { txnId: string | null; onClose: () => void }) {
  const { state, dispatch } = useStore();
  const dialog = useDialog();
  const txn = txnId ? state.transactions.find((t) => t.id === txnId) : null;
  const [amount, setAmount] = useState('');
  const [type, setType] = useState<'expense' | 'income' | 'transfer'>('expense');
  const [catId, setCatId] = useState<string | null>(null);
  const [note, setNote] = useState('');
  const [date, setDate] = useState<number>(Date.now());
  const [accountId, setAccountId] = useState<string | null>(null);
  const [toAccountId, setToAccountId] = useState<string | null>(null);

  useEffect(() => {
    if (txn) {
      setAmount(String(txn.amount / 100));
      setType(txn.type);
      setCatId(txn.categoryId);
      setNote(txn.note);
      setDate(txn.date);
      setAccountId(txn.accountId ?? null); // ?? null — transactions saved before tagging existed
      setToAccountId(txn.toAccountId ?? null);
    }
  }, [txnId]);

  const amt = parseMoney(amount);
  const transferOk = type !== 'transfer' || (!!accountId && !!toAccountId && accountId !== toAccountId);
  const save = () => {
    if (amt == null || !txn || !transferOk) return;
    dispatch({
      type: 'updateTransaction',
      id: txn.id,
      patch: {
        amount: amt,
        type,
        categoryId: type === 'expense' ? catId : null,
        note: note.trim(),
        date,
        accountId,
        toAccountId: type === 'transfer' ? toAccountId : null,
      },
    });
    onClose();
  };
  const del = () => {
    if (!txn) return;
    dialog('Delete transaction?', `${type === 'income' ? '+' : '-'}RM${money(amt ?? txn.amount)}`, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: () => { dispatch({ type: 'deleteTransaction', id: txn.id }); onClose(); } },
    ]);
  };

  return (
    <SheetShell visible={!!txnId} onClose={onClose}>
      <Text style={styles.sheetTitle}>Edit transaction</Text>

      <View style={[styles.seg, { marginTop: 16 }]}>
        {([['expense', 'Expense'], ['income', 'Income'], ['transfer', 'Transfer']] as const).map(([tp, label]) => (
          <Pressable key={tp} style={styles.segItem} onPress={() => setType(tp)}>
            {type === tp ? (
              <LinearGradient colors={tp === 'income' ? G.positive : tp === 'transfer' ? G.ink : G.primary} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={styles.segActive}>
                <Text style={styles.segActiveT}>{label}</Text>
              </LinearGradient>
            ) : (
              <View style={styles.segIdle}><Text style={styles.segIdleT}>{label}</Text></View>
            )}
          </Pressable>
        ))}
      </View>

      <Text style={styles.fieldLabel}>Amount</Text>
      <AmountField value={amount} onChangeText={setAmount} label="Amount" />
      {amount.length > 0 && amt == null ? <Text style={styles.errText}>Enter an amount greater than 0.</Text> : null}

      {type === 'expense' ? (
        <>
          <Text style={styles.fieldLabel}>Category</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 9, paddingVertical: 2 }} keyboardShouldPersistTaps="handled">
            {state.categories.map((c) => {
              const on = catId === c.id;
              return (
                <Pressable key={c.id} onPress={() => { tick(); setCatId(on ? null : c.id); }} style={[styles.chip, on && { borderColor: c.color, backgroundColor: tint(c.color, '1A') }]}>
                  <MaterialCommunityIcons name={c.icon as any} size={16} color={on ? c.color : C.inkSoft} />
                  <Text style={[styles.chipT, on && { color: c.color }]}>{c.name}</Text>
                </Pressable>
              );
            })}
            {state.categories.length === 0 ? (
              <Text style={{ color: C.muted, fontWeight: '600', fontSize: 13, alignSelf: 'center' }}>No categories yet</Text>
            ) : null}
          </ScrollView>
        </>
      ) : null}

      <Text style={styles.fieldLabel}>{type === 'income' ? 'Received into' : type === 'transfer' ? 'From' : 'Paid from'}</Text>
      <AccountChips value={accountId} onChange={setAccountId} />

      {type === 'transfer' ? (
        <>
          <Text style={styles.fieldLabel}>To</Text>
          <AccountChips value={toAccountId} onChange={setToAccountId} />
          {!transferOk ? <Text style={styles.errText}>Pick two different accounts for a transfer.</Text> : null}
        </>
      ) : null}

      <Text style={styles.fieldLabel}>Note</Text>
      <TextInput value={note} onChangeText={setNote} placeholder="Optional" placeholderTextColor={C.faint} style={styles.field} maxLength={80} />

      <Text style={styles.fieldLabel}>Date</Text>
      <DateField value={date} onChange={setDate} />

      <View style={{ marginTop: 22 }}>
        <GButton label="Save changes" icon="checkmark" onPress={save} disabled={amt == null || !transferOk} />
      </View>
      <Pressable onPress={del} style={styles.deleteBtn}>
        <Ionicons name="trash-outline" size={18} color={C.danger} />
        <Text style={styles.deleteT}>Delete transaction</Text>
      </Pressable>
    </SheetShell>
  );
}

export { TxnSheet };
