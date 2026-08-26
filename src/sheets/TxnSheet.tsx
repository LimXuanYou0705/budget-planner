import React, { useState, useEffect } from 'react';
import { View, Pressable, TextInput } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { LinearGradient } from 'expo-linear-gradient';
import { colors as C, gradient as G, money } from '../../theme';
import { styles } from '../theme/styles';
import { parseMoney } from '../lib/format';
import { useStore } from '../../store';
import { Text, GButton } from '../components/primitives';
import { SheetShell, AmountField, DateField } from '../components/inputs';
import { CategoryPicker } from '../components/CategoryPicker';
import { useDialog } from '../components/Dialog';

function TxnSheet({ txnId, onClose }: { txnId: string | null; onClose: () => void }) {
  const { state, dispatch } = useStore();
  const dialog = useDialog();
  const txn = txnId ? state.transactions.find((t) => t.id === txnId) : null;
  const [amount, setAmount] = useState('');
  const [type, setType] = useState<'expense' | 'income'>('expense');
  const [catId, setCatId] = useState<string | null>(null);
  const [note, setNote] = useState('');
  const [date, setDate] = useState<number>(Date.now());

  useEffect(() => {
    if (txn) {
      setAmount(String(txn.amount / 100));
      setType(txn.type);
      setCatId(txn.categoryId);
      setNote(txn.note);
      setDate(txn.date);
    }
  }, [txnId]);

  const amt = parseMoney(amount);
  const save = () => {
    if (amt == null || !txn) return;
    dispatch({
      type: 'updateTransaction',
      id: txn.id,
      patch: { amount: amt, type, categoryId: type === 'expense' ? catId : null, note: note.trim(), date },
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
        {(['expense', 'income'] as const).map((tp) => (
          <Pressable key={tp} style={styles.segItem} onPress={() => setType(tp)}>
            {type === tp ? (
              <LinearGradient colors={tp === 'income' ? G.positive : G.primary} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={styles.segActive}>
                <Text style={styles.segActiveT}>{tp === 'income' ? 'Income' : 'Expense'}</Text>
              </LinearGradient>
            ) : (
              <View style={styles.segIdle}><Text style={styles.segIdleT}>{tp === 'income' ? 'Income' : 'Expense'}</Text></View>
            )}
          </Pressable>
        ))}
      </View>

      <Text style={styles.fieldLabel}>Amount</Text>
      <AmountField value={amount} onChangeText={setAmount} label="Amount" />
      {amount.length > 0 && amt == null ? <Text style={styles.errText}>Enter an amount greater than 0.</Text> : null}

      {type === 'expense' ? <CategoryPicker value={catId} onChange={setCatId} /> : null}

      <Text style={styles.fieldLabel}>Note</Text>
      <TextInput value={note} onChangeText={setNote} placeholder="Optional" placeholderTextColor={C.faint} style={styles.field} maxLength={80} />

      <Text style={styles.fieldLabel}>Date</Text>
      <DateField value={date} onChange={setDate} />

      <View style={{ marginTop: 22 }}>
        <GButton label="Save changes" icon="checkmark" onPress={save} disabled={amt == null} />
      </View>
      <Pressable onPress={del} style={styles.deleteBtn}>
        <Ionicons name="trash-outline" size={18} color={C.danger} />
        <Text style={styles.deleteT}>Delete transaction</Text>
      </Pressable>
    </SheetShell>
  );
}

export { TxnSheet };
