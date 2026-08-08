import React, { useState, useEffect } from 'react';
import { View, Pressable, TextInput, ScrollView } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { LinearGradient } from 'expo-linear-gradient';
import { colors as C, gradient as G, money, tint } from '../../theme';
import { styles } from '../theme/styles';
import { parseMoney, tick } from '../lib/format';
import { useStore, newId } from '../../store';
import { calcSalary } from '../../salary';
import { Text, GButton } from '../components/primitives';
import { SheetShell, AmountField } from '../components/inputs';
import { AccountChips } from '../components/AccountPicker';
import { useDialog } from '../components/Dialog';

function RecurringSheet({ sheet, onClose }: { sheet: { open: boolean; editId?: string }; onClose: () => void }) {
  const { state, dispatch } = useStore();
  const dialog = useDialog();
  const editing = sheet.editId ? state.recurring.find((r) => r.id === sheet.editId) : null;
  const [name, setName] = useState('');
  const [amount, setAmount] = useState('');
  const [type, setType] = useState<'expense' | 'income'>('expense');
  const [catId, setCatId] = useState<string | null>(null);
  const [accountId, setAccountId] = useState<string | null>(null);
  const [day, setDay] = useState('1');
  const [salMode, setSalMode] = useState<'net' | 'gross'>('net');
  const [tax, setTax] = useState('');

  useEffect(() => {
    if (sheet.open) {
      setName(editing?.name ?? '');
      setAmount(editing ? String(editing.amount / 100) : '');
      setType(editing?.type ?? 'expense');
      setCatId(editing?.categoryId ?? null);
      setAccountId(editing?.accountId ?? null);
      setDay(editing ? String(editing.dayOfMonth) : '1');
      setSalMode('net');
      setTax('');
    }
  }, [sheet.open]);

  const nameOk = name.trim().length > 0 && name.trim().length <= 40;
  const num = (s: string) => Math.round((parseFloat((s || '').replace(/,/g, '')) || 0) * 100);
  const isGrossIncome = type === 'income' && salMode === 'gross';
  const bd = calcSalary(num(amount), num(tax));
  const amtSen = isGrossIncome ? (num(amount) > 0 ? bd.net : null) : parseMoney(amount);
  const dayNum = Math.min(28, Math.max(1, Math.round(parseFloat(day) || 1)));
  const save = () => {
    if (!nameOk || amtSen == null) return;
    const patch = { name: name.trim(), amount: amtSen, type, categoryId: type === 'expense' ? catId : null, accountId, dayOfMonth: dayNum };
    if (editing) dispatch({ type: 'updateRecurring', id: editing.id, patch });
    else dispatch({ type: 'addRecurring', rule: { id: newId(), ...patch, lastPostedMonth: null } });
    onClose();
  };
  const remove = () => {
    if (!editing) return;
    dialog('Delete recurring?', `"${editing.name}" will stop auto-posting. Past transactions are kept.`, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: () => { dispatch({ type: 'deleteRecurring', id: editing.id }); onClose(); } },
    ]);
  };

  return (
    <SheetShell visible={sheet.open} onClose={onClose}>
      <Text style={styles.sheetTitle}>{editing ? 'Edit recurring' : 'New recurring'}</Text>
      <Text style={styles.sheetSub}>Auto-added on its day each month.</Text>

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

      {type === 'income' ? (
        <View style={[styles.seg, { marginTop: 10 }]}>
          {([['net', 'Take-home'], ['gross', 'Full salary']] as const).map(([m, label]) => (
            <Pressable key={m} style={styles.segItem} onPress={() => setSalMode(m)}>
              {salMode === m ? (
                <LinearGradient colors={G.positive} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={styles.segActive}>
                  <Text style={styles.segActiveT}>{label}</Text>
                </LinearGradient>
              ) : (
                <View style={styles.segIdle}><Text style={styles.segIdleT}>{label}</Text></View>
              )}
            </Pressable>
          ))}
        </View>
      ) : null}

      <Text style={styles.fieldLabel}>Name</Text>
      <TextInput value={name} onChangeText={setName} placeholder="e.g. Rent" placeholderTextColor={C.faint} style={styles.field} maxLength={48} />

      <Text style={styles.fieldLabel}>{isGrossIncome ? 'Full (gross) salary' : 'Amount'}</Text>
      <AmountField value={amount} onChangeText={setAmount} label="Amount" />

      {isGrossIncome ? (
        <>
          <Text style={styles.fieldLabel}>Income tax / PCB · optional</Text>
          <AmountField value={tax} onChangeText={setTax} label="Income tax / PCB" />
          <View style={{ backgroundColor: C.bg, borderRadius: 14, padding: 14, marginTop: 12 }}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
              <Text style={{ color: C.inkSoft, fontWeight: '600', fontSize: 13 }}>EPF · SOCSO · EIS{bd.tax > 0 ? ' · tax' : ''}</Text>
              <Text style={{ color: C.ink, fontWeight: '700', fontSize: 13 }}>– RM{money(bd.epf + bd.socso + bd.eis + bd.tax)}</Text>
            </View>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 8 }}>
              <Text style={{ fontSize: 14, fontWeight: '800', color: C.ink }}>Net each month</Text>
              <Text style={{ fontSize: 17, fontWeight: '800', color: C.positive }}>RM{money(bd.net)}</Text>
            </View>
          </View>
        </>
      ) : null}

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

      <Text style={styles.fieldLabel}>{type === 'income' ? 'Received into' : 'Paid from'}</Text>
      <AccountChips value={accountId} onChange={setAccountId} />

      <Text style={styles.fieldLabel}>Day of month (1–28)</Text>
      <View style={styles.field}>
        <TextInput value={day} onChangeText={setDay} keyboardType="numeric" placeholder="1" placeholderTextColor={C.faint} style={styles.fieldInline} maxLength={2} />
      </View>

      <View style={{ marginTop: 22 }}>
        <GButton label={editing ? 'Save recurring' : 'Create recurring'} icon="checkmark" onPress={save} disabled={!nameOk || amtSen == null} />
      </View>
      {editing ? (
        <Pressable onPress={remove} style={styles.deleteBtn}>
          <Ionicons name="trash-outline" size={18} color={C.danger} />
          <Text style={styles.deleteT}>Delete recurring</Text>
        </Pressable>
      ) : null}
    </SheetShell>
  );
}

export { RecurringSheet };
