import React, { useState, useEffect } from 'react';
import { View, Pressable, TextInput } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import Ionicons from '@expo/vector-icons/Ionicons';
import { colors as C, gradient as G, money, tint } from '../../theme';
import { styles } from '../theme/styles';
import { parseNonNeg, tick } from '../lib/format';
import { CURRENCIES, symbolOf } from '../lib/currency';
import { useStore, newId, positionsIn, riskExposure } from '../../store';
import type { RiskCurrency } from '../../store';
import { Text, GButton } from '../components/primitives';
import { SheetShell, AmountField } from '../components/inputs';
import { useDialog } from '../components/Dialog';

type RiskAccountSheetState = { open: boolean; editId?: string };

// Create or edit a trading account. Deliberately three fields and nothing else:
// this is a note to yourself about where your margin is backed, not a ledger —
// the balance is typed in and corrected by hand as the account moves.
function RiskAccountSheet({
  sheet,
  onClose,
  onSaved,
}: {
  sheet: RiskAccountSheetState;
  onClose: () => void;
  // Handed the id after a save, so creating an account can drop you straight
  // into it instead of back onto the picker you came from.
  onSaved?: (id: string) => void;
}) {
  const { state, dispatch } = useStore();
  const dialog = useDialog();
  const editing = sheet.editId ? state.riskAccounts.find((a) => a.id === sheet.editId) : null;
  const [name, setName] = useState('');
  const [note, setNote] = useState('');
  const [balance, setBalance] = useState('');
  const [currency, setCurrency] = useState<RiskCurrency>('MYR');
  const cur = symbolOf(currency);

  useEffect(() => {
    if (sheet.open) {
      setName(editing?.name ?? '');
      setNote(editing?.note ?? '');
      setBalance(editing && editing.balance ? String(editing.balance / 100) : '');
      setCurrency(editing?.currency ?? 'MYR');
    }
  }, [sheet.open]);

  const nameOk = name.trim().length > 0 && name.trim().length <= 40;
  const open = editing ? positionsIn(state, editing.id).length : 0;
  const exposure = editing ? riskExposure(state, editing.id) : null;
  // Cutting the balance below what is already committed is a legitimate edit —
  // that is exactly the situation the warning exists for — so it is flagged
  // here rather than blocked.
  const wouldBeOver = editing != null && exposure != null && exposure.used > parseNonNeg(balance);

  const save = () => {
    if (!nameOk) return;
    const sen = parseNonNeg(balance);
    if (editing) {
      dispatch({ type: 'updateRiskAccount', id: editing.id, patch: { name: name.trim(), note: note.trim(), balance: sen, currency } });
      onSaved?.(editing.id);
    } else {
      const id = newId();
      dispatch({
        type: 'addRiskAccount',
        account: { id, name: name.trim(), note: note.trim(), balance: sen, currency, createdAt: Date.now() },
      });
      onSaved?.(id);
    }
    onClose();
  };

  // Unlike a budget account, there is nothing here worth archiving: a closed
  // trading account has no history other people's records depend on. It goes,
  // and its positions go with it.
  const remove = () => {
    if (!editing) return;
    dialog(
      'Delete this account?',
      open > 0
        ? `"${editing.name}" and its ${open} position${open === 1 ? '' : 's'} will be removed. Nothing outside the risk calculator changes.`
        : `"${editing.name}" will be removed. Nothing outside the risk calculator changes.`,
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Delete', style: 'destructive', onPress: () => { dispatch({ type: 'deleteRiskAccount', id: editing.id }); onClose(); } },
      ],
    );
  };

  return (
    <SheetShell visible={sheet.open} onClose={onClose}>
      <Text style={styles.sheetTitle}>{editing ? 'Edit account' : 'New trading account'}</Text>
      <Text style={styles.sheetSub}>
        Kept apart from your budget. Nothing here counts as money you can spend.
      </Text>

      <Text style={styles.fieldLabel}>Name</Text>
      <TextInput
        value={name}
        onChangeText={setName}
        placeholder="e.g. CFD account"
        placeholderTextColor={C.faint}
        style={styles.field}
        maxLength={48}
      />
      {name.trim().length > 40 ? <Text style={styles.errText}>Keep the name under 40 characters.</Text> : null}

      <Text style={styles.fieldLabel}>Note · optional</Text>
      <TextInput
        value={note}
        onChangeText={setNote}
        placeholder="e.g. broker, leverage, what it's for"
        placeholderTextColor={C.faint}
        style={styles.field}
        maxLength={120}
      />

      {/* Two options, so a segmented control rather than a sheet to open. It
          changes what every figure in this account is labelled — nothing is
          converted, because nothing here is ever compared against money outside
          the account. */}
      <Text style={styles.fieldLabel}>Currency</Text>
      <View style={styles.seg}>
        {CURRENCIES.map((c) => {
          const on = currency === c.key;
          return (
            <Pressable key={c.key} style={styles.segItem} onPress={() => { tick(); setCurrency(c.key); }}>
              {on ? (
                <LinearGradient colors={G.primary} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={styles.segActive}>
                  <Text style={styles.segActiveT}>{c.symbol} {c.label}</Text>
                </LinearGradient>
              ) : (
                <View style={styles.segIdle}><Text style={styles.segIdleT}>{c.symbol} {c.label}</Text></View>
              )}
            </Pressable>
          );
        })}
      </View>
      {editing && editing.currency !== currency ? (
        <Text style={{ color: C.warn, fontWeight: '700', fontSize: 12, marginTop: 8, marginLeft: 4, lineHeight: 17 }}>
          The figures already in this account keep their numbers — only the symbol changes. Retype them if they were in {symbolOf(editing.currency)}.
        </Text>
      ) : null}

      <Text style={styles.fieldLabel}>Balance · the equity behind your positions</Text>
      <AmountField value={balance} onChangeText={setBalance} label="Account balance" cur={cur} />

      {wouldBeOver ? (
        <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 8, backgroundColor: tint(C.danger, '18'), borderRadius: 14, padding: 13, marginTop: 14 }}>
          <Ionicons name="alert-circle" size={16} color={C.danger} style={{ marginTop: 1 }} />
          <Text style={{ flex: 1, color: C.inkSoft, fontWeight: '600', fontSize: 12.5, lineHeight: 18 }}>
            Your {open} open position{open === 1 ? '' : 's'} tie{open === 1 ? 's' : ''} up {cur}{money(exposure!.used)} — more
            than this balance. Saving leaves the account over-committed.
          </Text>
        </View>
      ) : null}

      <View style={{ marginTop: 22 }}>
        <GButton label={editing ? 'Save changes' : 'Create account'} icon="checkmark" onPress={save} disabled={!nameOk} />
      </View>

      {editing ? (
        <Pressable onPress={remove} style={styles.deleteBtn}>
          <Ionicons name="trash-outline" size={18} color={C.danger} />
          <Text style={styles.deleteT}>Delete account</Text>
        </Pressable>
      ) : null}
    </SheetShell>
  );
}

export { RiskAccountSheet };
export type { RiskAccountSheetState };
