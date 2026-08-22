import React, { useState, useEffect } from 'react';
import { View, Pressable, TextInput } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { colors as C, money } from '../../theme';
import { styles } from '../theme/styles';
import { parseNonNeg, MAX_RM } from '../lib/format';
import { parseCount, fmtCount as num } from '../lib/risk';
import { symbolOf } from '../lib/currency';
import { useStore, newId, riskExposure, positionMargin } from '../../store';
import { Text, GButton } from '../components/primitives';
import { SheetShell, AmountField } from '../components/inputs';
import { useDialog } from '../components/Dialog';

type RiskPositionSheetState = { open: boolean; editId?: string; accountId?: string };

// The contract size most of the instruments use. Sits on the form rather than in
// the store so it only ever fills a blank field — an existing position keeps
// whatever it was saved with, even if this default later changes.
const DEFAULT_MULTIPLIER = '30';

function RiskPositionSheet({ sheet, onClose }: { sheet: RiskPositionSheetState; onClose: () => void }) {
  const { state, dispatch } = useStore();
  const dialog = useDialog();
  const editing = sheet.editId ? state.riskPositions.find((p) => p.id === sheet.editId) : null;
  const accountId = editing?.accountId ?? sheet.accountId ?? null;
  // The price and the margin belong to the account, so they are labelled in its
  // currency rather than the app's.
  const cur = symbolOf(accountId ? state.riskAccounts.find((a) => a.id === accountId)?.currency : undefined);

  const [name, setName] = useState('');
  const [price, setPrice] = useState('');
  const [multiplier, setMultiplier] = useState(DEFAULT_MULTIPLIER);
  const [quantity, setQuantity] = useState('1');
  const [note, setNote] = useState('');

  useEffect(() => {
    if (sheet.open) {
      setName((editing?.name ?? '').toUpperCase());
      setPrice(editing && editing.price ? String(editing.price / 100) : '');
      setMultiplier(editing ? num(editing.multiplier) : DEFAULT_MULTIPLIER);
      setQuantity(editing ? num(editing.quantity) : '1');
      setNote(editing?.note ?? '');
    }
  }, [sheet.open]);

  const nameOk = name.trim().length > 0 && name.trim().length <= 40;
  const priceSen = parseNonNeg(price);
  const mult = parseCount(multiplier);
  const qty = parseCount(quantity);
  // The same arithmetic positionMargin() does, on values that aren't saved yet.
  const margin = Math.round(priceSen * mult * qty);
  const tooBig = margin > MAX_RM * 100;
  const canSave = accountId != null && nameOk && priceSen > 0 && mult > 0 && qty > 0 && !tooBig;

  // What saving this would do to the account. The margin already booked has to
  // exclude the row being edited, or raising a position's quantity would read as
  // if you were opening a second one on top of it.
  const exposure = accountId ? riskExposure(state, accountId) : null;
  const others = exposure ? exposure.used - (editing ? positionMargin(editing) : 0) : 0;
  const after = others + margin;
  const afterPct = exposure && exposure.balance > 0 ? (after / exposure.balance) * 100 : 0;
  const wouldBeOver = exposure != null && after > exposure.balance;

  // Stored upper-cased, not just displayed that way, so the name the register
  // shows is the name that is actually saved.
  const finalName = name.trim().toUpperCase();

  const save = () => {
    if (!canSave || !accountId) return;
    if (editing) {
      dispatch({
        type: 'updateRiskPosition',
        id: editing.id,
        patch: { name: finalName, price: priceSen, multiplier: mult, quantity: qty, note: note.trim() },
      });
    } else {
      dispatch({
        type: 'addRiskPosition',
        position: {
          id: newId(),
          accountId,
          name: finalName,
          price: priceSen,
          multiplier: mult,
          quantity: qty,
          note: note.trim(),
          createdAt: Date.now(),
        },
      });
    }
    onClose();
  };

  const remove = () => {
    if (!editing) return;
    dialog('Delete this position?', `"${editing.name}" will be removed and its margin freed up.`, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: () => { dispatch({ type: 'deleteRiskPosition', id: editing.id }); onClose(); } },
    ]);
  };

  return (
    <SheetShell visible={sheet.open} onClose={onClose}>
      <Text style={styles.sheetTitle}>{editing ? 'Edit position' : 'New position'}</Text>
      <Text style={styles.sheetSub}>Price × multiplier × quantity is the margin this ties up.</Text>

      <Text style={styles.fieldLabel}>Name</Text>
      {/* Upper-cased here rather than left to autoCapitalize, which is only a
          hint to the keyboard: a pasted ticker, or one typed with the shift key
          off on some keyboards, would come through in whatever case it arrived. */}
      <TextInput
        value={name}
        onChangeText={(t) => setName(t.toUpperCase())}
        placeholder="e.g. XAUUSD"
        placeholderTextColor={C.faint}
        style={styles.field}
        maxLength={48}
        autoCapitalize="characters"
        autoCorrect={false}
      />
      {name.trim().length > 40 ? <Text style={styles.errText}>Keep the name under 40 characters.</Text> : null}

      <Text style={styles.fieldLabel}>Price</Text>
      <AmountField value={price} onChangeText={setPrice} label="Price" cur={cur} />

      {/* Side by side: they are two halves of one calculation, and splitting
          them over two rows made the form read as four unrelated numbers. */}
      <View style={{ flexDirection: 'row', gap: 10 }}>
        <View style={{ flex: 1 }}>
          <Text style={styles.fieldLabel}>Multiplier</Text>
          <TextInput
            value={multiplier}
            onChangeText={setMultiplier}
            placeholder={DEFAULT_MULTIPLIER}
            placeholderTextColor={C.faint}
            style={styles.field}
            keyboardType="decimal-pad"
            maxLength={10}
          />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={styles.fieldLabel}>Quantity</Text>
          <TextInput
            value={quantity}
            onChangeText={setQuantity}
            placeholder="1"
            placeholderTextColor={C.faint}
            style={styles.field}
            keyboardType="decimal-pad"
            maxLength={10}
          />
          {/* Under the field rather than in the label: at half width the two
              together wrap onto a second line on a narrow screen. */}
          <Text style={{ fontSize: 11.5, fontWeight: '600', color: C.muted, marginTop: 6, marginLeft: 4 }}>
            1 = 0.01 lot
          </Text>
        </View>
      </View>
      {multiplier.trim() !== '' && mult === 0 ? <Text style={styles.errText}>The multiplier has to be above zero.</Text> : null}
      {quantity.trim() !== '' && qty === 0 ? <Text style={styles.errText}>The quantity has to be above zero.</Text> : null}

      <Text style={styles.fieldLabel}>Note · optional</Text>
      <TextInput
        value={note}
        onChangeText={setNote}
        placeholder="e.g. entry reason, stop level"
        placeholderTextColor={C.faint}
        style={styles.field}
        maxLength={120}
      />

      {/* The whole point of the form: the number you would otherwise be working
          out on paper, updating as you type. */}
      <View style={{ backgroundColor: C.bg, borderRadius: 16, borderWidth: 1, borderColor: C.line, padding: 15, marginTop: 20 }}>
        <Text style={styles.savTotLabel}>MARGIN</Text>
        <Text style={[styles.savTotBig, tooBig && { color: C.danger }]}>
          {tooBig ? 'Too large' : `${cur}${money(margin)}`}
        </Text>
        <Text style={{ color: C.muted, fontWeight: '600', fontSize: 12.5, marginTop: 2 }}>
          {cur}{money(priceSen)} × {mult > 0 ? num(mult) : '—'} × {qty > 0 ? num(qty) : '—'}
        </Text>
        {tooBig ? (
          <Text style={[styles.errText, { marginLeft: 0 }]}>That works out to more than {cur}{money(MAX_RM * 100)}. Check the multiplier and quantity.</Text>
        ) : exposure && exposure.balance > 0 ? (
          <Text style={{ color: wouldBeOver ? C.danger : C.muted, fontWeight: '700', fontSize: 12.5, marginTop: 8 }}>
            {wouldBeOver
              ? `Takes this account to ${Math.round(afterPct)}% of its balance — over-committed.`
              : `Takes this account to ${Math.round(afterPct)}% of its balance.`}
          </Text>
        ) : null}
      </View>

      <View style={{ marginTop: 20 }}>
        <GButton label={editing ? 'Save changes' : 'Add position'} icon="checkmark" onPress={save} disabled={!canSave} />
      </View>

      {editing ? (
        <Pressable onPress={remove} style={styles.deleteBtn}>
          <Ionicons name="trash-outline" size={18} color={C.danger} />
          <Text style={styles.deleteT}>Delete position</Text>
        </Pressable>
      ) : null}
    </SheetShell>
  );
}

export { RiskPositionSheet };
export type { RiskPositionSheetState };
