import React, { useState, useEffect } from 'react';
import { View, Pressable, TextInput } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { colors as C } from '../../theme';
import { styles } from '../theme/styles';
import { useStore, newId, fillCountFor } from '../../store';
import { Text, GButton } from '../components/primitives';
import { SheetShell } from '../components/inputs';
import { useDialog } from '../components/Dialog';

type VehicleSheetState = { open: boolean; editId?: string };

// Create or edit something you put fuel in. The plate leads because that is what
// is printed on the receipt and what you would say out loud; the brand and model
// are there so a list of three cars is readable.
function VehicleSheet({ sheet, onClose }: { sheet: VehicleSheetState; onClose: () => void }) {
  const { state, dispatch } = useStore();
  const dialog = useDialog();
  const editing = sheet.editId ? state.vehicles.find((v) => v.id === sheet.editId) : null;
  const [plate, setPlate] = useState('');
  const [brand, setBrand] = useState('');
  const [model, setModel] = useState('');
  const [note, setNote] = useState('');

  useEffect(() => {
    if (sheet.open) {
      setPlate(editing?.plate ?? '');
      setBrand(editing?.brand ?? '');
      setModel(editing?.model ?? '');
      setNote(editing?.note ?? '');
    }
  }, [sheet.open]);

  // Fills already recorded against it. Above zero, deleting would strip the
  // attribution off real measurements, so it is archived instead — the same rule
  // an asset account follows.
  const used = editing ? fillCountFor(state, editing.id) : 0;
  const plateOk = plate.trim().length > 0 && plate.trim().length <= 20;

  const save = () => {
    if (!plateOk) return;
    const patch = { plate: plate.trim().toUpperCase(), brand: brand.trim(), model: model.trim(), note: note.trim() };
    if (editing) dispatch({ type: 'updateVehicle', id: editing.id, patch });
    else dispatch({ type: 'addVehicle', vehicle: { id: newId(), ...patch, archived: false, createdAt: Date.now() } });
    onClose();
  };

  const archive = () => {
    if (!editing) return;
    dialog(
      'Archive vehicle?',
      `"${editing.plate}" stops being offered on new fills. Its ${used} fill${used === 1 ? '' : 's'} stay exactly as they are, and you can restore it any time.`,
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Archive', style: 'destructive', onPress: () => { dispatch({ type: 'updateVehicle', id: editing.id, patch: { archived: true } }); onClose(); } },
      ],
    );
  };

  const remove = () => {
    if (!editing) return;
    dialog('Delete vehicle?', `"${editing.plate}" will be removed. Nothing has been recorded against it, so nothing else changes.`, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: () => { dispatch({ type: 'deleteVehicle', id: editing.id }); onClose(); } },
    ]);
  };

  const restore = () => {
    if (!editing) return;
    dispatch({ type: 'updateVehicle', id: editing.id, patch: { archived: false } });
    onClose();
  };

  return (
    <SheetShell visible={sheet.open} onClose={onClose}>
      <Text style={styles.sheetTitle}>{editing ? 'Edit vehicle' : 'New vehicle'}</Text>
      <Text style={styles.sheetSub}>Fuel you log gets attributed to one of these, so its economy can be worked out.</Text>

      <Text style={styles.fieldLabel}>Number plate</Text>
      <TextInput
        value={plate}
        onChangeText={(t) => setPlate(t.toUpperCase())}
        placeholder="e.g. WXY 1234"
        placeholderTextColor={C.faint}
        style={styles.field}
        maxLength={24}
        autoCapitalize="characters"
        autoCorrect={false}
      />
      {plate.trim().length > 20 ? <Text style={styles.errText}>Keep the plate under 20 characters.</Text> : null}

      {/* Side by side: nobody thinks of the make without the model. */}
      <View style={{ flexDirection: 'row', gap: 10 }}>
        <View style={{ flex: 1 }}>
          <Text style={styles.fieldLabel}>Brand</Text>
          <TextInput value={brand} onChangeText={setBrand} placeholder="e.g. Perodua" placeholderTextColor={C.faint} style={styles.field} maxLength={40} />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={styles.fieldLabel}>Model</Text>
          <TextInput value={model} onChangeText={setModel} placeholder="e.g. Myvi" placeholderTextColor={C.faint} style={styles.field} maxLength={40} />
        </View>
      </View>

      <Text style={styles.fieldLabel}>Note · optional</Text>
      <TextInput
        value={note}
        onChangeText={setNote}
        placeholder="e.g. year, engine, who drives it"
        placeholderTextColor={C.faint}
        style={styles.field}
        maxLength={120}
      />

      {editing?.archived ? (
        <View style={{ backgroundColor: C.bg, borderRadius: 14, padding: 14, marginTop: 18 }}>
          <Text style={{ color: C.muted, fontWeight: '600', fontSize: 12.5 }}>
            This vehicle is archived — its fills still count, it just isn't offered on new ones.
          </Text>
        </View>
      ) : null}

      <View style={{ marginTop: 22 }}>
        <GButton label={editing ? 'Save changes' : 'Add vehicle'} icon="checkmark" onPress={save} disabled={!plateOk} />
      </View>

      {/* Archived, in use, or clean — three different things you can do here, and
          only one of them is ever the right one. */}
      {editing?.archived ? (
        <Pressable onPress={restore} style={styles.deleteBtn}>
          <Ionicons name="refresh-outline" size={18} color={C.primary} />
          <Text style={[styles.deleteT, { color: C.primary }]}>Restore vehicle</Text>
        </Pressable>
      ) : editing && used > 0 ? (
        <>
          <Pressable onPress={archive} style={styles.deleteBtn}>
            <Ionicons name="archive-outline" size={18} color={C.warn} />
            <Text style={[styles.deleteT, { color: C.warn }]}>Archive vehicle</Text>
          </Pressable>
          <Text style={{ color: C.faint, fontWeight: '600', fontSize: 11.5, textAlign: 'center', marginTop: 2, lineHeight: 17 }}>
            {used} fill{used === 1 ? '' : 's'} recorded against it. Those readings are real measurements, so it can't be deleted.
          </Text>
        </>
      ) : editing ? (
        <Pressable onPress={remove} style={styles.deleteBtn}>
          <Ionicons name="trash-outline" size={18} color={C.danger} />
          <Text style={styles.deleteT}>Delete vehicle</Text>
        </Pressable>
      ) : null}
    </SheetShell>
  );
}

export { VehicleSheet };
export type { VehicleSheetState };
