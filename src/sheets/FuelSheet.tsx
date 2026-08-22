import React from 'react';
import { View, TextInput, Switch } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { colors as C, tint } from '../../theme';
import { styles } from '../theme/styles';
import { tick } from '../lib/format';
import { editFuel, fuelState, parseKm, parseLitres, fmtKm } from '../lib/fuel';
import type { FuelForm, FuelField } from '../lib/fuel';
import { rememberPrice, rememberVehicle } from '../lib/lastPicked';
import { Text, GButton } from '../components/primitives';
import { SheetShell } from '../components/inputs';
import { VehicleChips } from '../components/VehiclePicker';

// One field of the fuel block: a bordered box with a unit on the end, following
// RecurringSheet's `View style={field}` + `TextInput style={fieldInline}` shape
// so the suffix sits inside the box rather than under it.
function NumRow({
  label,
  value,
  onChangeText,
  placeholder,
  prefix,
  suffix,
  derived,
}: {
  label: string;
  value: string;
  onChangeText: (s: string) => void;
  placeholder: string;
  prefix?: string;
  suffix?: string;
  derived: boolean;
}) {
  return (
    <View style={{ flex: 1 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5, marginTop: 16, marginBottom: 8 }}>
        <Text style={[styles.fieldLabel, { marginTop: 0, marginBottom: 0 }]}>{label}</Text>
        {/* Says which of the three the app is filling in, so a figure that
            changes while you type somewhere else is explained rather than
            surprising. */}
        {derived ? (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 3 }}>
            <Ionicons name="sparkles" size={10} color={C.primary} />
            <Text style={{ fontSize: 10.5, fontWeight: '800', color: C.primary }}>worked out</Text>
          </View>
        ) : null}
      </View>
      <View style={[styles.field, derived && { borderColor: tint(C.primary, '66') }]}>
        {prefix ? <Text style={{ color: C.muted, fontWeight: '700', marginRight: 6 }}>{prefix}</Text> : null}
        <TextInput
          value={value}
          onChangeText={onChangeText}
          placeholder={placeholder}
          placeholderTextColor={C.faint}
          style={styles.fieldInline}
          keyboardType="decimal-pad"
          maxLength={12}
        />
        {suffix ? <Text style={{ color: C.muted, fontWeight: '700', marginLeft: 6 }}>{suffix}</Text> : null}
      </View>
    </View>
  );
}

// The fuel block, in a sheet rather than on the Add screen — that screen is a
// fixed-height column with the calculator pad pinned to the bottom, and five
// controls will not fit without pushing the pad off or making the form jump
// whenever the category changes.
//
// Putting them together here also means the total cost sits beside the litres
// and the price, which is what makes "any two fill in the third" readable.
function FuelSheet({
  visible,
  onClose,
  form,
  onForm,
  amount,
  onAmount,
  onCreateVehicle,
}: {
  visible: boolean;
  onClose: () => void;
  form: FuelForm;
  onForm: (f: FuelForm) => void;
  // The transaction's own amount, in ringgit as typed. Bound both ways: this is
  // the same money, not a copy of it.
  amount: string;
  onAmount: (s: string) => void;
  onCreateVehicle?: () => void;
}) {
  // Every edit runs the whole triple through editFuel, which moves the field you
  // touched to the front and recomputes whichever fell to the back.
  const edit = (field: FuelField, value: string) => {
    const next = editFuel({ cost: amount, litres: form.litres, price: form.price, order: form.order }, field, value);
    onForm({ ...form, litres: next.litres, price: next.price, order: next.order });
    if (next.cost !== amount) onAmount(next.cost);
    // remembered as you type, not on save — see lib/lastPicked
    if (next.price !== form.price || field === 'price') rememberPrice(next.price);
  };

  const derived = form.order.length === 3 ? form.order[2] : null;
  const state = fuelState(form);
  const km = parseKm(form.odometer);
  const litres = parseLitres(form.litres);

  return (
    <SheetShell visible={visible} onClose={onClose}>
      <Text style={styles.sheetTitle}>Fuel details</Text>
      <Text style={styles.sheetSub}>The odometer and the litres are what make km/L knowable — the cost alone cannot.</Text>

      {/* Chips rather than a pill that opens a list: this sheet is itself opened
          from a sheet when you edit a transaction, and a third stacked modal is
          a stack too deep to trust on Android. */}
      <Text style={styles.fieldLabel}>Vehicle</Text>
      <VehicleChips
        value={form.vehicleId}
        onChange={(id) => { onForm({ ...form, vehicleId: id }); rememberVehicle(id); }}
        onCreate={onCreateVehicle}
      />

      <NumRow
        label="Odometer"
        value={form.odometer}
        onChangeText={(v) => onForm({ ...form, odometer: v })}
        placeholder="45120"
        suffix="km"
        derived={false}
      />

      {/* The three that solve for each other, together. */}
      <View style={{ flexDirection: 'row', gap: 10 }}>
        <NumRow
          label="Gas"
          value={form.litres}
          onChangeText={(v) => edit('litres', v)}
          placeholder="38.5"
          suffix="L"
          derived={derived === 'litres'}
        />
        <NumRow
          label="Price/L"
          value={form.price}
          onChangeText={(v) => edit('price', v)}
          placeholder="2.05"
          prefix="RM"
          derived={derived === 'price'}
        />
      </View>

      <NumRow
        label="Total cost"
        value={amount}
        onChangeText={(v) => edit('cost', v)}
        placeholder="0"
        prefix="RM"
        derived={derived === 'cost'}
      />
      <Text style={{ fontSize: 11.5, fontWeight: '600', color: C.muted, marginTop: 6, marginLeft: 4, lineHeight: 17 }}>
        Fill in any two and the third follows. This is the transaction's own amount, so it changes on the Add screen too.
      </Text>

      {/* The toggle that decides whether this fill measures anything. */}
      <View style={[styles.histRow, { marginTop: 20, alignItems: 'flex-start' }]}>
        <View style={[styles.rowIc, { backgroundColor: tint(form.full ? C.positive : C.warn, '18'), marginRight: 0 }]}>
          <MaterialCommunityIcons name={form.full ? 'gauge-full' : 'gauge-low'} size={18} color={form.full ? C.positive : C.warn} />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={styles.histMonth}>Filled to full</Text>
          <Text style={[styles.histSub, { lineHeight: 16 }]}>
            {form.full
              ? 'Economy is measured between two full tanks, so this one closes a reading.'
              : "A part-fill leaves an unknown amount in the tank. Its litres and cost count toward the next full one instead."}
          </Text>
        </View>
        <Switch
          value={form.full}
          onValueChange={(v) => { tick(); onForm({ ...form, full: v }); }}
          trackColor={{ true: C.primary, false: C.line }}
          thumbColor="#fff"
        />
      </View>

      {/* Half-entered is the one state that must not be saved: it claims a
          measurement the app cannot make. Empty is fine — that is just a petrol
          expense — and complete is the point. */}
      {state === 'partial' ? (
        <Text style={[styles.errText, { marginLeft: 4 }]}>
          {km === 0 ? 'Add the odometer reading, or clear the litres.' : 'Add the litres, or clear the odometer.'}
        </Text>
      ) : state === 'ready' ? (
        <Text style={{ fontSize: 12, fontWeight: '700', color: C.positive, marginTop: 10, marginLeft: 4 }}>
          {litres} L at {fmtKm(km)} km{form.full ? '' : ' · part-fill'}
        </Text>
      ) : null}

      <View style={{ marginTop: 20 }}>
        <GButton label="Done" icon="checkmark" onPress={onClose} disabled={state === 'partial'} />
      </View>
    </SheetShell>
  );
}

export { FuelSheet };
