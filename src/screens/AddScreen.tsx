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
import { CategoryPill } from '../components/CategoryPicker';
import { TypePicker } from '../components/TypePicker';
import { peekLastPicked, loadLastPicked, rememberAccount, rememberGoal } from '../lib/lastPicked';
import { emptyFuelForm, fuelState, parseKm, parseLitres, fmtLitres, fmtKm } from '../lib/fuel';
import type { FuelForm } from '../lib/fuel';
import { FuelSheet } from '../sheets/FuelSheet';
import type { AddMode } from '../lib/txnType';

const MODES = ['expense', 'income', 'transfer', 'save', 'payout'] as const;

function AddScreen({ go, back, openCategory, openGoal, openVehicle, initialDate }: any) {
  const { state, dispatch } = useStore();
  const [amount, setAmount] = useState('0');
  const [type, setType] = useState<AddMode>('expense');
  const [catId, setCatId] = useState<string | null>(null);
  // seeded from the in-memory cache so the pills are right on the first frame;
  // the effect below covers the first open after an app launch
  const [goalId, setGoalId] = useState<string | null>(() => peekLastPicked()?.goalId ?? null);
  const [note, setNote] = useState('');
  // Defaults to the day the caller was viewing (if it passed one), else today.
  const [date, setDate] = useState<number>(initialDate ?? Date.now());
  const [accountId, setAccountId] = useState<string | null>(() => peekLastPicked()?.accountId ?? null);
  // The fuel block, drafted here and edited in its own sheet. Vehicle and price
  // come from what you last chose; the odometer never does.
  const [fuel, setFuel] = useState<FuelForm>(() => {
    const p = peekLastPicked();
    return emptyFuelForm(p?.vehicleId ?? null, p?.pricePerLitre ?? '');
  });
  const [fuelOpen, setFuelOpen] = useState(false);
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
  // Only an expense in a flagged category asks for a fill. A pay-out is an
  // expense too, so filling up out of a sinking fund is tracked like any other.
  const cat = catId ? state.categories.find((c) => c.id === catId) ?? null : null;
  const wantsFuel = (type === 'expense' || type === 'payout') && !!cat?.fuel;
  const fuelReady = fuelState(fuel);
  // a transfer needs two distinct accounts, or it moves nothing
  const transferOk = type !== 'transfer' || (!!accountId && !!toAccountId && accountId !== toAccountId);
  // A fill with nothing entered is just a petrol expense and saves fine. A
  // half-entered one claims a measurement the app cannot make, so it is refused.
  const canSave = parsedAmt != null && transferOk && (!usesGoal || !!goal) && !(wantsFuel && fuelReady === 'partial');
  const hasOp = exprHasOp(amount);
  const display = hasOp ? fmtExpr(amount) : formatTyped(amount);
  const press = (k: string) => setAmount((p) => applyKey(p, k));

  // Carry over whatever you picked last, saved or not — see lib/lastPicked.
  // Only if it still exists and hasn't been archived; otherwise the pill would
  // show a name you can no longer choose.
  useEffect(() => {
    loadLastPicked().then((p) => {
      if (p.accountId && state.assetAccounts.some((a) => a.id === p.accountId && !a.archived)) setAccountId(p.accountId);
      if (p.goalId && state.goals.some((g) => g.id === p.goalId && !g.archived)) setGoalId(p.goalId);
      setFuel((f) => ({
        ...f,
        vehicleId: p.vehicleId && state.vehicles.some((v) => v.id === p.vehicleId && !v.archived) ? p.vehicleId : f.vehicleId,
        price: f.price || (p.pricePerLitre ?? ''),
      }));
    });
  }, []);

  // Every pick is remembered at the moment it is made, not on save.
  const pickAccount = (id: string | null) => { setAccountId(id); rememberAccount(id); };
  const pickGoal = (id: string | null) => { setGoalId(id); rememberGoal(id); };

  const reset = () => {
    setAmount('0'); setNote(''); setCatId(null); setType('expense');
    setDate(Date.now()); setToAccountId(null);
    // The vehicle and the price survive, like the account — they are the parts
    // that repeat. The odometer and the litres are different every time.
    const p = peekLastPicked();
    setFuel(emptyFuelForm(p?.vehicleId ?? fuel.vehicleId, p?.pricePerLitre ?? fuel.price));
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
        txn: { id: txnId, amount: amt, categoryId: null, type: 'save', note: note.trim() || goal.name, date, accountId, toAccountId: null, fuel: null, origin: null },
        entry: entry(amt),
      });
    } else if (type === 'payout' && goal) {
      dispatch({
        type: 'payFromGoal',
        txn: {
          id: txnId, amount: amt, categoryId: catId, type: 'expense', note: note.trim() || goal.name,
          date, accountId, toAccountId: null,
          fuel: wantsFuel && fuelReady === 'ready'
            ? { vehicleId: fuel.vehicleId, odometer: parseKm(fuel.odometer), litres: parseLitres(fuel.litres), full: fuel.full }
            : null,
          origin: null,
        },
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
          // Only a complete reading is stored. A blank one would be an object
          // claiming to be a measurement while holding nothing.
          fuel: wantsFuel && fuelReady === 'ready'
            ? { vehicleId: fuel.vehicleId, odometer: parseKm(fuel.odometer), litres: parseLitres(fuel.litres), full: fuel.full }
            : null,
          origin: null, // you logged this one yourself
        },
      });
    }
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

      {/* One wrapper for every type, not a branch each: the rows under it must
          sit at an identical height whichever type is picked, or switching type
          makes the whole form jump. */}
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 9, paddingVertical: 6, paddingHorizontal: 2, alignItems: 'center' }} keyboardShouldPersistTaps="handled">
        {type === 'transfer' ? (
          <>
            <Text style={{ color: C.muted, fontWeight: '700', fontSize: 13 }}>To</Text>
            <AccountPill value={toAccountId} onChange={setToAccountId} label="Destination" />
            {toAccountId && toAccountId === accountId ? (
              <Text style={{ color: C.danger, fontWeight: '600', fontSize: 12 }}>Pick a different account</Text>
            ) : null}
          </>
        ) : (
          <>
            {/* A pay-out is an expense that comes out of a fund, so it needs
                both: which fund it leaves, and what it was spent on. */}
            {usesGoal ? (
              <>
                <Text style={{ color: C.muted, fontWeight: '700', fontSize: 13 }}>{type === 'save' ? 'Into' : 'From'}</Text>
                <GoalPill value={goalId} onChange={pickGoal} label={type === 'save' ? 'Pick a goal' : 'Pick a fund'} onCreate={openGoal} />
              </>
            ) : null}
            {/* Income picks from its own list, so it is never offered "Groceries" */}
            {type !== 'save' ? (
              <CategoryPill value={catId} onChange={setCatId} kind={catKind} onCreate={() => openCategory(undefined, catKind)} />
            ) : null}
            {/* Only when the category asks for it. It lives in this row because
                the row is horizontal — a pill appearing here costs no vertical
                space, so the pad below never moves. */}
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
            {usesGoal && !goal ? (
              <Text style={{ color: C.danger, fontWeight: '600', fontSize: 12 }}>
                {type === 'save' ? 'Pick a goal to save into' : 'Pick a fund to pay from'}
              </Text>
            ) : null}
          </>
        )}
      </ScrollView>

      {/* Date + account + note on one row — keeps the category chips above the
          fold. The account pill opens its list in a sheet, so it adds no height. */}
      <View style={styles.metaRow}>
        <DateField value={date} onChange={setDate} compact />
        {/* On a save this is only a note of WHERE the set-aside money sits — it
            moves no balance, because the money hasn't gone anywhere. */}
        <AccountPill value={accountId} onChange={pickAccount} label={type === 'income' ? 'Into' : type === 'save' ? 'Held in' : 'From'} />
        <View style={styles.metaNote}>
          <Ionicons name="create-outline" size={16} color={C.muted} />
          <TextInput value={note} onChangeText={setNote} placeholder="Note" placeholderTextColor={C.faint} style={styles.metaNoteInput} />
        </View>
      </View>

      <View style={{ flex: 1, minHeight: 8 }} />

      <CalcPad onKey={press} />

      <FuelSheet
        visible={fuelOpen}
        onClose={() => setFuelOpen(false)}
        form={fuel}
        onForm={setFuel}
        // Resolved, not raw. The pad lets you build "50+20", and parseFloat on
        // that reads 50 — so the price per litre would come out of the wrong
        // total. Opening the sheet folds the expression to its value.
        amount={parsedAmt != null ? String(parsedAmt / 100) : ''}
        onAmount={setAmount}
        onCreateVehicle={openVehicle}
      />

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
