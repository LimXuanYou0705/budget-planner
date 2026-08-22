import React, { useState, useEffect } from 'react';
import { View, Pressable, Keyboard, ScrollView, TextInput } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { colors as C, money, tint } from '../../theme';
import { styles } from '../theme/styles';
import { MONTHS, monthKey, tick, fmtDate } from '../lib/format';
import { useStore, newId, savedInMonth, savingRecords, monthEndTs } from '../../store';
import { Text, GButton, Bar, TxnRow } from '../components/primitives';
import { SheetShell, AmountField, DateField, MonthBar } from '../components/inputs';
import { AccountChips } from '../components/AccountPicker';
import { TypePicker } from '../components/TypePicker';
import { typeColor } from '../lib/txnType';
import type { AddMode } from '../lib/txnType';
import { useDialog } from '../components/Dialog';

// the two directions money moves through a goal, in the Add screen's own words
const MODES = ['save', 'payout'] as const;

function ContributeSheet({ goalId, month: monthProp, onClose, openEdit, openTxn }: { goalId: string | null; month: number; onClose: () => void; openEdit: (id: string) => void; openTxn: (id: string) => void }) {
  const { state, dispatch } = useStore();
  const dialog = useDialog();
  const goal = state.goals.find((g) => g.id === goalId);
  // The sheet browses months on its own, starting from whichever month the
  // Budget page was showing. Everything below follows it: the progress card, the
  // records list, and the date a new entry defaults to.
  const [month, setMonth] = useState(monthProp);
  useEffect(() => { setMonth(monthProp); }, [monthProp, goalId]);
  const [mode, setMode] = useState<AddMode>('save');
  const [amt, setAmt] = useState('');
  const [payAmt, setPayAmt] = useState('');
  const [catId, setCatId] = useState<string | null>(null);
  const [accountId, setAccountId] = useState<string | null>(null);
  const [addDate, setAddDate] = useState<number>(Date.now());
  const [addNote, setAddNote] = useState('');
  const [payDate, setPayDate] = useState<number>(Date.now());
  const [payNote, setPayNote] = useState('');
  // Default both dates into the month you're looking at, so contributing while
  // reviewing an earlier month books it there rather than to today.
  const defaultDate = () => (month === monthKey(Date.now()) ? Date.now() : monthEndTs(month));
  useEffect(() => {
    if (goalId) {
      setAmt(''); setPayAmt(''); setCatId(null); setAccountId(null);
      setAddDate(defaultDate()); setAddNote('');
      setPayDate(defaultDate()); setPayNote(''); setMode('save');
    }
  }, [goalId, month]);
  const num = (s: string) => Math.round((parseFloat((s || '').replace(/,/g, '')) || 0) * 100);
  const amtSen = num(amt);
  const paySen = num(payAmt);
  const mLabel = `${MONTHS[((month % 12) + 12) % 12]} ${Math.floor(month / 12)}`;
  const thisMo = goal ? savedInMonth(state, goal.id, month) : 0;
  const entries = goal ? savingRecords(state, goal.id, month) : [];
  const remaining = goal && goal.monthlyTarget > 0 ? Math.max(0, goal.monthlyTarget - thisMo) : 0;
  // Setting money aside writes both halves: a 'save' transaction, so it shows up
  // in your records like everything else, and the contribution that actually
  // takes it out of what's left to spend. Same route as the Add screen.
  const add = () => {
    if (!goal || amtSen <= 0) return;
    const txnId = newId();
    dispatch({
      type: 'saveToGoal',
      txn: { id: txnId, amount: amtSen, categoryId: null, type: 'save', note: addNote.trim() || goal.name, date: addDate, accountId: null, toAccountId: null, fuel: null, origin: null },
      entry: {
        id: newId(), goalId: goal.id, amount: amtSen,
        // the date decides the month, so backdating credits the month it belongs to
        month: monthKey(addDate), date: addDate,
        note: addNote.trim(), source: 'manual', txnId,
      },
    });
    setAmt(''); setAddNote('');
    Keyboard.dismiss();
  };
  // Both halves go together, which is worth saying out loud before it happens.
  const removeEntry = (e: typeof entries[number]) => {
    const inward = e.amount >= 0;
    const label = inward ? 'Remove this contribution?' : 'Remove this pay-out?';
    const amount = `RM${money(Math.abs(e.amount))}`;
    const body = !e.txnId
      ? `${amount} on ${fmtDate(e.date)}.`
      : inward
        ? `${amount} comes back out of ${goal?.name ?? 'the goal'}, and the record of setting it aside is deleted too.`
        : `${amount} goes back into ${goal?.name ?? 'the goal'}, and the expense it paid for is deleted too.`;
    dialog(label, body, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Remove', style: 'destructive', onPress: () => dispatch({ type: 'deleteSaving', id: e.id }) },
    ]);
  };
  // Spend what this fund was for. Logs a normal expense AND takes the same
  // amount back out of the goal, so the money leaves your total exactly once.
  // Only the amount you enter is deducted — the goal itself stays put.
  const payOut = () => {
    if (!goal || paySen <= 0) return;
    // one id shared by both halves — that link is what keeps them in step when
    // either one is later edited or deleted
    const txnId = newId();
    dispatch({
      type: 'payFromGoal',
      txn: { id: txnId, amount: paySen, categoryId: catId, type: 'expense', note: payNote.trim() || goal.name, date: payDate, accountId, toAccountId: null, fuel: null, origin: null },
      // booked in the month the payment is dated, so backdating offsets that
      // month's left-to-spend rather than this one's
      entry: {
        id: newId(), goalId: goal.id, amount: -paySen,
        month: monthKey(payDate), date: payDate,
        note: payNote.trim() || goal.name, source: 'payout', txnId: txnId,
      },
    });
    setPayAmt('');
    Keyboard.dismiss();
    onClose();
  };
  return (
    <SheetShell visible={!!goalId} onClose={onClose}>
      {goal ? (
        <>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
            <View style={[styles.goalIc, { backgroundColor: tint(goal.color, '22'), marginBottom: 0 }]}>
              <MaterialCommunityIcons name={goal.icon as any} size={22} color={goal.color} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.sheetTitle}>{goal.name}</Text>
              {/* no numberOfLines — this is the one place with room for all of it */}
              {goal.note ? <Text style={[styles.sheetSub, { marginTop: 2 }]}>{goal.note}</Text> : null}
              <Text style={styles.sheetSub}>RM{money(goal.saved)} saved in total{goal.kind === 'sinking' ? ' · sinking fund' : ''}</Text>
            </View>
          </View>

          {/* Browse the goal's months the same way Home does — arrows, or tap
              the month to jump. The whole sheet follows it. */}
          <View style={{ marginTop: 14, marginBottom: -8 }}>
            <MonthBar month={month} setMonth={setMonth} />
          </View>

          <View style={{ backgroundColor: C.bg, borderRadius: 16, padding: 16 }}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
              {/* the month is on the bar directly above, so it isn't repeated here */}
              <Text style={{ fontWeight: '700', color: C.inkSoft, fontSize: 13 }}>Saved this month</Text>
              <Text style={{ fontWeight: '800', color: C.ink, fontSize: 14 }}>
                RM{money(thisMo)}{goal.monthlyTarget > 0 ? ` / ${money(goal.monthlyTarget)}` : ''}
              </Text>
            </View>
            {goal.monthlyTarget > 0 ? (
              <View style={{ marginTop: 10 }}>
                <Bar pct={(thisMo / goal.monthlyTarget) * 100} color={goal.color} />
                <Text style={{ color: C.muted, fontSize: 12, fontWeight: '600', marginTop: 6 }}>
                  {remaining > 0 ? `RM${money(remaining)} to reach this month's goal` : "This month's goal reached!"}
                </Text>
              </View>
            ) : null}
          </View>

          {/* The same control, colours and wording as the Add screen — these are
              the same two records, just reached from a different place. */}
          <View style={{ marginTop: 10 }}>
            <TypePicker value={mode} options={MODES} onChange={setMode} />
          </View>

          {mode === 'save' ? (
            <>
              <Text style={styles.fieldLabel}>Amount to set aside</Text>
              <AmountField value={amt} onChangeText={setAmt} label="Add savings" />
              {remaining > 0 ? (
                <Pressable onPress={() => setAmt(String(remaining / 100))} style={{ alignSelf: 'flex-start', marginTop: 8 }}>
                  <Text style={{ color: C.primary, fontWeight: '700', fontSize: 13 }}>Fill RM{money(remaining)} to hit this month's goal</Text>
                </Pressable>
              ) : null}

              <Text style={styles.fieldLabel}>Note</Text>
              <TextInput
                value={addNote}
                onChangeText={setAddNote}
                placeholder="Optional"
                placeholderTextColor={C.faint}
                style={styles.field}
                maxLength={80}
              />

              <Text style={styles.fieldLabel}>Date</Text>
              <DateField value={addDate} onChange={setAddDate} />

              <View style={{ marginTop: 16 }}>
                <GButton label="Add to savings" icon="add" onPress={add} disabled={amtSen <= 0} />
              </View>
            </>
          ) : (
            <>
              <Text style={{ color: C.muted, fontWeight: '600', fontSize: 12.5, lineHeight: 18, marginTop: 14 }}>
                Spending this fund on what it was for. It logs the expense and takes the same amount out of “{goal.name}” — only what you enter, the fund stays.
              </Text>

              <Text style={styles.fieldLabel}>Amount to pay</Text>
              <AmountField value={payAmt} onChangeText={setPayAmt} label="Amount to pay" />
              {goal.saved > 0 ? (
                <Pressable onPress={() => setPayAmt(String(goal.saved / 100))} style={{ alignSelf: 'flex-start', marginTop: 8 }}>
                  <Text style={{ color: C.primary, fontWeight: '700', fontSize: 13 }}>Pay the full RM{money(goal.saved)}</Text>
                </Pressable>
              ) : null}
              {paySen > goal.saved ? (
                <Text style={[styles.errText, { color: C.warn }]}>
                  That's RM{money(paySen - goal.saved)} more than this fund holds — it will go negative.
                </Text>
              ) : null}

              <Text style={styles.fieldLabel}>Category · optional</Text>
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

              <Text style={styles.fieldLabel}>Paid from</Text>
              <AccountChips value={accountId} onChange={setAccountId} />

              <Text style={styles.fieldLabel}>Note</Text>
              <TextInput
                value={payNote}
                onChangeText={setPayNote}
                placeholder={goal.name}
                placeholderTextColor={C.faint}
                style={styles.field}
                maxLength={80}
              />

              <Text style={styles.fieldLabel}>Date</Text>
              <DateField value={payDate} onChange={setPayDate} />

              <View style={{ marginTop: 18 }}>
                <GButton label={paySen > 0 ? `Pay RM${money(paySen)}` : 'Pay out'} icon="arrow-forward" onPress={payOut} disabled={paySen <= 0} />
              </View>
              <Text style={{ color: C.faint, fontWeight: '600', fontSize: 11.5, marginTop: 10, lineHeight: 17 }}>
                Your left-to-spend doesn't change — this money was set aside in an earlier month, so it isn't charged to this one again.
              </Text>
            </>
          )}

          {/* Every movement in and out of this goal, from one place: what you
              added, what you paid out, and what the month-end sweep put in. */}
          {entries.length > 0 ? (
            <>
              <Text style={styles.fieldLabel}>{mLabel}</Text>
              {entries.map((e) => {
                const inward = e.amount >= 0;
                // blue in, orange out — the same two colours the toggle above uses
                const color = typeColor(inward ? 'save' : 'payout');
                // The transaction behind this record. Where there is one, the row
                // is rendered by TxnRow — the same component Home uses — so the
                // category, note and account read identically wherever you meet
                // it. A swept leftover has no transaction, so it keeps a plain row.
                const txn = e.txnId ? state.transactions.find((t) => t.id === e.txnId) ?? null : null;
                const open = txn ? () => { tick(); onClose(); openTxn(txn.id); } : undefined;
                return (
                  <View key={e.id} style={[styles.histRow, { marginBottom: 8, paddingVertical: 2, paddingRight: 8 }]}>
                    <Pressable onPress={open} disabled={!open} style={{ flex: 1 }}>
                      {txn ? (
                        // goalOf is deliberately not passed: naming the goal on
                        // every row inside that goal's own sheet is noise
                        <TxnRow t={txn} categories={state.categories} accounts={state.assetAccounts} />
                      ) : (
                        <View style={styles.txnRow}>
                          <View style={[styles.txnIc, { backgroundColor: tint(color, '22') }]}>
                            <MaterialCommunityIcons name={inward ? 'arrow-down' : 'arrow-up'} size={18} color={color} />
                          </View>
                          <View style={styles.flex}>
                            <Text style={styles.txnName}>{e.source === 'sweep' ? 'Swept in' : inward ? 'Added to savings' : 'Paid out'}</Text>
                            <Text style={styles.txnDate} numberOfLines={1}>{e.note ? `${e.note} · ${fmtDate(e.date)}` : fmtDate(e.date)}</Text>
                          </View>
                          <Text style={[styles.txnAmt, { color }]}>
                            {inward ? '+' : '−'}RM{money(Math.abs(e.amount))}
                          </Text>
                        </View>
                      )}
                    </Pressable>
                    <Pressable onPress={() => removeEntry(e)} hitSlop={8} style={styles.histIconBtn}>
                      <Ionicons name="trash-outline" size={15} color={C.danger} />
                    </Pressable>
                  </View>
                );
              })}
            </>
          ) : null}

          <Pressable onPress={() => openEdit(goal.id)} style={{ alignSelf: 'center', marginTop: 16 }}>
            <Text style={{ color: C.primary, fontWeight: '700', fontSize: 13.5 }}>Edit goal settings</Text>
          </Pressable>
        </>
      ) : null}
    </SheetShell>
  );
}

export { ContributeSheet };
