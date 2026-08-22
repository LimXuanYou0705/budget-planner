import React, { useState, useEffect } from 'react';
import { View, Pressable, TextInput, ScrollView } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { colors as C, money, tint } from '../../theme';
import { styles } from '../theme/styles';
import { parseMoney, tick } from '../lib/format';
import { useStore, newId } from '../../store';
import type { AddMode } from '../lib/txnType';
import { Text, GButton } from '../components/primitives';
import { SheetShell, AmountField, DateField } from '../components/inputs';
import { AccountPill } from '../components/AccountPicker';
import { GoalPill } from '../components/GoalPicker';
import { CategoryPill } from '../components/CategoryPicker';
import { TypePicker } from '../components/TypePicker';
import { emptyFuelForm, fuelState, parseKm, parseLitres, fmtLitres, fmtKm } from '../lib/fuel';
import type { FuelForm } from '../lib/fuel';
import { FuelSheet } from './FuelSheet';
import { useDialog } from '../components/Dialog';

// The same five as the Add screen. 'payout' is stored as an ordinary expense
// linked to a goal, so it is a mode here rather than a stored type.
const TXN_TYPES = ['expense', 'income', 'transfer', 'save', 'payout'] as const;

function TxnSheet({ txnId, onClose, openGoal, openCategory, openVehicle }: { txnId: string | null; onClose: () => void; openGoal: () => void; openCategory: () => void; openVehicle?: () => void }) {
  const { state, dispatch } = useStore();
  const dialog = useDialog();
  const txn = txnId ? state.transactions.find((t) => t.id === txnId) : null;
  // the savings record this row is half of, if any
  const linked = txnId ? state.savings.find((e) => e.txnId === txnId) ?? null : null;
  const linkedGoal = linked ? state.goals.find((g) => g.id === linked.goalId) ?? null : null;
  const [amount, setAmount] = useState('');
  const [type, setType] = useState<AddMode>('expense');
  const [catId, setCatId] = useState<string | null>(null);
  const [goalId, setGoalId] = useState<string | null>(null);
  const [note, setNote] = useState('');
  const [date, setDate] = useState<number>(Date.now());
  const [accountId, setAccountId] = useState<string | null>(null);
  const [toAccountId, setToAccountId] = useState<string | null>(null);
  // Editable here too. The petrol page tells you to check an odometer it thinks
  // is wrong, so there has to be somewhere to correct it — otherwise the only
  // fix is deleting the record and re-entering it.
  const [fuel, setFuel] = useState<FuelForm>(() => emptyFuelForm(null, ''));
  const [fuelOpen, setFuelOpen] = useState(false);

  useEffect(() => {
    if (txn) {
      setAmount(String(txn.amount / 100));
      // An expense that belongs to a goal is a pay-out — the store has no
      // separate type for it, so it is recognised by the link.
      setType(txn.type === 'expense' && linked ? 'payout' : txn.type);
      setCatId(txn.categoryId);
      setGoalId(linked ? linked.goalId : null);
      setNote(txn.note);
      setDate(txn.date);
      setAccountId(txn.accountId ?? null); // ?? null — transactions saved before tagging existed
      setToAccountId(txn.toAccountId ?? null);
      setFuel(
        txn.fuel
          ? {
              vehicleId: txn.fuel.vehicleId,
              odometer: String(txn.fuel.odometer),
              litres: fmtLitres(txn.fuel.litres),
              // shown to 3 places for the same reason the form computes it that
              // way: RM78.93 over 38.5 L is 2.050, and 2.05 would not reproduce it
              price: txn.fuel.litres > 0 ? String(Number((txn.amount / 100 / txn.fuel.litres).toFixed(3))) : '',
              full: txn.fuel.full,
              order: ['price', 'litres', 'cost'],
            }
          : emptyFuelForm(null, '')
      );
    }
  }, [txnId]);

  const amt = parseMoney(amount);
  const usesGoal = type === 'save' || type === 'payout';
  // a pay-out is an expense, so it picks from the expense list
  const catKind: 'expense' | 'income' = type === 'income' ? 'income' : 'expense';
  // the current pick belongs to one list; switching lists drops it
  const changeType = (t: typeof type) => {
    if ((t === 'income') !== (type === 'income')) setCatId(null);
    setType(t);
  };
  const goal = goalId ? state.goals.find((g) => g.id === goalId) ?? null : null;
  const cat = catId ? state.categories.find((c) => c.id === catId) ?? null : null;
  const wantsFuel = (type === 'expense' || type === 'payout') && !!cat?.fuel;
  const fuelReady = fuelState(fuel);
  const transferOk = type !== 'transfer' || (!!accountId && !!toAccountId && accountId !== toAccountId);
  const canSave = amt != null && transferOk && (!usesGoal || !!goal) && !(wantsFuel && fuelReady === 'partial');
  const save = () => {
    if (!canSave || !txn) return;
    dispatch({
      type: 'updateTransaction',
      id: txn.id,
      patch: {
        amount: amt as number,
        // a pay-out IS an expense; only the goal link tells the two apart
        type: type === 'payout' ? 'expense' : type,
        categoryId: type === 'transfer' || type === 'save' ? null : catId,
        note: note.trim(),
        date,
        accountId,
        toAccountId: type === 'transfer' ? toAccountId : null,
        // Cleared when the type or the category stops asking for a reading, so a
        // measurement can never outlive the thing that gave it meaning.
        fuel: wantsFuel && fuelReady === 'ready'
          ? { vehicleId: fuel.vehicleId, odometer: parseKm(fuel.odometer), litres: parseLitres(fuel.litres), full: fuel.full }
          : null,
      },
      // Always sent, so switching away from save/pay-out unpairs the row and
      // switching to one pairs it — including moving it to a different goal.
      link: { goalId: usesGoal ? goalId : null, entryId: newId() },
    });
    onClose();
  };
  const del = () => {
    if (!txn) return;
    const amountText = `${type === 'income' ? '+' : '-'}RM${money(amt ?? txn.amount)}`;
    // deleting half of a pairing takes the other half with it — see deleteTransaction
    const body = linkedGoal
      ? `${amountText}. This is part of “${linkedGoal.name}”, so the goal will be put back where it was.`
      : amountText;
    dialog('Delete transaction?', body, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: () => { dispatch({ type: 'deleteTransaction', id: txn.id }); onClose(); } },
    ]);
  };

  return (
    <SheetShell visible={!!txnId} onClose={onClose}>
      <Text style={styles.sheetTitle}>Edit transaction</Text>
      {linkedGoal ? (
        <Text style={styles.sheetSub}>
          {linked && linked.amount >= 0 ? 'Set aside in' : 'Paid from'} {linkedGoal.name} — edit the amount and the goal follows.
        </Text>
      ) : null}

      <View style={{ marginTop: 10 }}>
        <TypePicker value={type} options={TXN_TYPES} onChange={changeType} />
      </View>
      {/* Switching to a type that can't belong to a goal breaks the pairing —
          say so before it happens rather than after. */}
      {linked && !usesGoal ? (
        <Text style={[styles.errText, { color: C.warn }]}>
          This is part of “{linkedGoal?.name ?? 'a goal'}”. Saving now will take it out of that goal.
        </Text>
      ) : null}

      {usesGoal ? (
        <>
          <Text style={styles.fieldLabel}>{type === 'save' ? 'Saved into' : 'Paid from'}</Text>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
            <GoalPill value={goalId} onChange={setGoalId} label={type === 'save' ? 'Pick a goal' : 'Pick a fund'} onCreate={openGoal} />
            {!goal ? <Text style={{ color: C.danger, fontWeight: '600', fontSize: 12 }}>Pick one to continue</Text> : null}
            {goal && linkedGoal && goal.id !== linkedGoal.id ? (
              <Text style={{ color: C.warn, fontWeight: '600', fontSize: 12 }}>Moves out of {linkedGoal.name}</Text>
            ) : null}
          </View>
        </>
      ) : null}

      <Text style={styles.fieldLabel}>Amount</Text>
      <AmountField value={amount} onChangeText={setAmount} label="Amount" />
      {amount.length > 0 && amt == null ? <Text style={styles.errText}>Enter an amount greater than 0.</Text> : null}

      {type !== 'transfer' && type !== 'save' ? (
        <>
          <Text style={styles.fieldLabel}>Category</Text>
          {/* In a row so it hugs its label. A direct child of the sheet's column
              stretches to the full width, and CategoryPill's maxWidth then makes
              it a constant 168px box whatever the name inside it. */}
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
            <CategoryPill value={catId} onChange={setCatId} kind={catKind} onCreate={openCategory} />
            {wantsFuel ? (
              <Pressable
                onPress={() => { tick(); setFuelOpen(true); }}
                style={[styles.pickerPill, fuelReady === 'ready'
                  ? { borderColor: tint(C.primary, '66') }
                  : { borderColor: tint(C.warn, '77'), backgroundColor: tint(C.warn, '14') }]}
              >
                <MaterialCommunityIcons name="gas-station" size={15} color={fuelReady === 'ready' ? C.primary : C.warn} />
                <Text style={[styles.chipT, fuelReady !== 'ready' && { color: C.warn }]} numberOfLines={1}>
                  {fuelReady === 'ready'
                    ? `${fmtLitres(parseLitres(fuel.litres))} L · ${fmtKm(parseKm(fuel.odometer))}`
                    : fuelReady === 'partial' ? 'Finish fuel details' : 'Fuel details'}
                </Text>
                <Ionicons name="chevron-forward" size={12} color={C.faint} />
              </Pressable>
            ) : null}
          </View>
        </>
      ) : null}

      <Text style={styles.fieldLabel}>
        {type === 'income' ? 'Received into' : type === 'transfer' ? 'From' : type === 'save' ? 'Held in' : 'Paid from'}
      </Text>
      <View style={{ flexDirection: 'row' }}>
        <AccountPill value={accountId} onChange={setAccountId} label="Pick an account" />
      </View>
      {type === 'save' ? (
        <Text style={{ color: C.muted, fontWeight: '600', fontSize: 12, marginTop: 6 }}>
          Where the set-aside money is sitting. Its balance doesn't change — the money hasn't gone anywhere.
        </Text>
      ) : null}

      {type === 'transfer' ? (
        <>
          <Text style={styles.fieldLabel}>To</Text>
          <View style={{ flexDirection: 'row' }}>
            <AccountPill value={toAccountId} onChange={setToAccountId} label="Destination" />
          </View>
          {!transferOk ? <Text style={styles.errText}>Pick two different accounts for a transfer.</Text> : null}
        </>
      ) : null}

      <Text style={styles.fieldLabel}>Note</Text>
      <TextInput value={note} onChangeText={setNote} placeholder="Optional" placeholderTextColor={C.faint} style={styles.field} maxLength={80} />

      <Text style={styles.fieldLabel}>Date</Text>
      <DateField value={date} onChange={setDate} />

      <FuelSheet
        visible={fuelOpen}
        onClose={() => setFuelOpen(false)}
        form={fuel}
        onForm={setFuel}
        amount={amount}
        onAmount={setAmount}
        onCreateVehicle={openVehicle}
      />

      <View style={{ marginTop: 22 }}>
        <GButton label="Save changes" icon="checkmark" onPress={save} disabled={!canSave} />
      </View>
      <Pressable onPress={del} style={styles.deleteBtn}>
        <Ionicons name="trash-outline" size={18} color={C.danger} />
        <Text style={styles.deleteT}>Delete transaction</Text>
      </Pressable>
    </SheetShell>
  );
}

export { TxnSheet };
