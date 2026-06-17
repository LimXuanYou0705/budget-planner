import React, { useState, useEffect } from 'react';
import { View, Pressable } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { LinearGradient } from 'expo-linear-gradient';
import { colors as C, gradient as G, money, tint } from '../../theme';
import { styles } from '../theme/styles';
import { MONTHS, monthKey } from '../lib/format';
import { useStore } from '../../store';
import { calcSalary } from '../../salary';
import { Text, GButton } from '../components/primitives';
import { SheetShell, MonthPickerSheet, AmountField } from '../components/inputs';
import { useDialog } from '../components/Dialog';

function IncomeHistorySheet({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const { state, dispatch } = useStore();
  const dialog = useDialog();
  const [editMonth, setEditMonth] = useState<number | null>(null); // original month being edited; null = new
  const [month, setMonth] = useState(monthKey(Date.now()));        // effective-from month for the form
  const [mode, setMode] = useState<'net' | 'gross'>('net');
  const [val, setVal] = useState('');
  const [tax, setTax] = useState('');
  const [pickOpen, setPickOpen] = useState(false);

  const resetForm = () => { setEditMonth(null); setMonth(monthKey(Date.now())); setMode('net'); setVal(''); setTax(''); };
  useEffect(() => { if (visible) resetForm(); }, [visible]);

  const num = (s: string) => Math.round((parseFloat((s || '').replace(/,/g, '')) || 0) * 100);
  const bd = calcSalary(num(val), num(tax));
  const net = mode === 'gross' ? bd.net : num(val);
  const gross = mode === 'gross' ? bd.gross : 0;
  const canSave = net > 0;

  const entries = [...state.incomeHistory].sort((a, b) => b.month - a.month); // newest first
  const mLabel = (m: number) => `${MONTHS[((m % 12) + 12) % 12]} ${Math.floor(m / 12)}`;

  const loadEntry = (e: { month: number; income: number; grossSalary: number }) => {
    setEditMonth(e.month);
    setMonth(e.month);
    if (e.grossSalary > 0) { setMode('gross'); setVal(String(e.grossSalary / 100)); }
    else { setMode('net'); setVal(String(e.income / 100)); }
    setTax('');
  };

  const save = () => {
    if (!canSave) return;
    if (editMonth != null) dispatch({ type: 'updateIncomeEntry', oldMonth: editMonth, month, income: net, grossSalary: gross });
    else dispatch({ type: 'setSalary', month, gross, net });
    resetForm();
  };

  const removeEntry = (m: number) =>
    dialog('Delete this income change?', `${mLabel(m)} will be removed. Months that relied on it fall back to the previous change.`, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: () => { if (editMonth === m) resetForm(); dispatch({ type: 'deleteIncomeEntry', month: m }); } },
    ]);

  return (
    <SheetShell visible={visible} onClose={onClose}>
      <Text style={styles.sheetTitle}>Income history</Text>
      <Text style={styles.sheetSub}>Each change applies from its month onward. Earlier months keep what they had.</Text>

      {entries.length > 0 ? (
        <View style={{ marginTop: 14, gap: 8 }}>
          {entries.map((e) => {
            const on = editMonth === e.month;
            return (
              <View key={e.month} style={[styles.histRow, on && { borderColor: C.primary, backgroundColor: tint(C.primary, '12') }]}>
                <Pressable onPress={() => loadEntry(e)} style={{ flex: 1 }}>
                  <Text style={styles.histMonth}>{mLabel(e.month)}</Text>
                  <Text style={styles.histSub}>{e.grossSalary > 0 ? `from RM${money(e.grossSalary)} gross` : 'take-home'}</Text>
                </Pressable>
                <Text style={styles.histAmt}>RM{money(e.income)}</Text>
                <Pressable onPress={() => loadEntry(e)} hitSlop={8} style={styles.histIconBtn}>
                  <Ionicons name="pencil" size={15} color={C.primary} />
                </Pressable>
                <Pressable onPress={() => removeEntry(e.month)} hitSlop={8} style={styles.histIconBtn}>
                  <Ionicons name="trash-outline" size={15} color={C.danger} />
                </Pressable>
              </View>
            );
          })}
        </View>
      ) : (
        <Text style={{ color: C.muted, fontWeight: '600', fontSize: 13, marginTop: 14 }}>No income changes recorded yet.</Text>
      )}

      <View style={{ height: 1, backgroundColor: C.line, marginVertical: 18 }} />

      <Text style={{ fontSize: 14.5, fontWeight: '800', color: C.ink }}>{editMonth != null ? `Editing ${mLabel(editMonth)}` : 'Add a change'}</Text>

      <Text style={styles.fieldLabel}>Effective from</Text>
      <Pressable onPress={() => setPickOpen(true)} style={[styles.field, { justifyContent: 'space-between' }]}>
        <Text style={{ color: C.ink, fontWeight: '700' }}>{mLabel(month)}</Text>
        <Ionicons name="calendar-outline" size={16} color={C.primary} />
      </Pressable>

      <View style={[styles.seg, { marginTop: 14 }]}>
        {([['net', 'Take-home'], ['gross', 'Full salary']] as const).map(([m, label]) => (
          <Pressable key={m} style={styles.segItem} onPress={() => setMode(m)}>
            {mode === m ? (
              <LinearGradient colors={G.primary} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={styles.segActive}>
                <Text style={styles.segActiveT}>{label}</Text>
              </LinearGradient>
            ) : (
              <View style={styles.segIdle}><Text style={styles.segIdleT}>{label}</Text></View>
            )}
          </Pressable>
        ))}
      </View>

      <Text style={styles.fieldLabel}>{mode === 'gross' ? 'Full (gross) salary' : 'Monthly take-home'}</Text>
      <AmountField value={val} onChangeText={setVal} label="Amount" />

      {mode === 'gross' ? (
        <>
          <Text style={styles.fieldLabel}>Income tax / PCB · optional</Text>
          <AmountField value={tax} onChangeText={setTax} label="Income tax / PCB" />
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 12 }}>
            <Text style={{ fontSize: 14, fontWeight: '800', color: C.ink }}>Net each month</Text>
            <Text style={{ fontSize: 16, fontWeight: '800', color: C.positive }}>RM{money(bd.net)}</Text>
          </View>
        </>
      ) : null}

      <View style={{ marginTop: 18 }}>
        <GButton label={editMonth != null ? 'Update change' : 'Add change'} icon="checkmark" onPress={save} disabled={!canSave} />
      </View>
      {editMonth != null ? (
        <Pressable onPress={resetForm} style={{ alignSelf: 'center', marginTop: 12 }}>
          <Text style={{ color: C.primary, fontWeight: '700', fontSize: 13.5 }}>+ Add a new change instead</Text>
        </Pressable>
      ) : null}

      <MonthPickerSheet visible={pickOpen} month={month} onClose={() => setPickOpen(false)} onPick={(m) => { setPickOpen(false); setMonth(m); }} />
    </SheetShell>
  );
}

export { IncomeHistorySheet };
