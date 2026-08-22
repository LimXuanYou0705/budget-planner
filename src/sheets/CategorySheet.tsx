import React, { useState, useEffect } from 'react';
import { View, Pressable, TextInput, ScrollView, Switch } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { colors as C, tint, PALETTE, ICONS } from '../../theme';
import { styles } from '../theme/styles';
import { parseNonNeg } from '../lib/format';
import { useStore, newId, txnsInCategory } from '../../store';
import { Text, GButton } from '../components/primitives';
import { SheetShell, AmountField } from '../components/inputs';
import { useDialog } from '../components/Dialog';

function CategorySheet({ sheet, onClose }: { sheet: { open: boolean; editId?: string; kind?: 'expense' | 'income' }; onClose: () => void }) {
  const { state, dispatch } = useStore();
  const dialog = useDialog();
  const editing = sheet.editId ? state.categories.find((c) => c.id === sheet.editId) : null;
  // Which list this belongs to. Fixed once created: moving a category between
  // lists would silently re-classify every transaction already filed under it.
  const kind: 'expense' | 'income' = editing ? editing.kind : sheet.kind ?? 'expense';
  const isIncome = kind === 'income';
  const [name, setName] = useState('');
  const [budget, setBudget] = useState('');
  const [icon, setIcon] = useState(ICONS[0]);
  const [color, setColor] = useState<string>(PALETTE[0]);
  const [fuel, setFuel] = useState(false);

  useEffect(() => {
    if (sheet.open) {
      setName(editing?.name ?? '');
      setBudget(editing ? String(editing.budget / 100) : '');
      setIcon(editing?.icon ?? ICONS[0]);
      setColor(editing?.color ?? PALETTE[0]);
      setFuel(editing?.fuel ?? false);
    }
  }, [sheet.open]);

  // Transactions already filed under this category. Above zero, deleting it
  // would rewrite what those records say, so we archive instead — the same rule
  // an asset account follows.
  const usedIn = editing ? txnsInCategory(state, editing.id) : 0;
  const nameOk = name.trim().length > 0 && name.trim().length <= 40;
  const save = () => {
    if (!nameOk) return;
    const b = parseNonNeg(budget);
    if (editing) dispatch({ type: 'updateCategory', id: editing.id, patch: { name: name.trim(), budget: b, icon, color, fuel } });
    else dispatch({ type: 'addCategory', category: { id: newId(), name: name.trim(), budget: b, icon, color, kind, archived: false, fuel } });
    onClose();
  };
  const archive = () => {
    if (!editing) return;
    dialog(
      'Archive category?',
      `"${editing.name}" stays on the ${usedIn} record${usedIn === 1 ? '' : 's'} already filed under it, but won't be offered on new ones. You can restore it any time from Profile.`,
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Archive', style: 'destructive', onPress: () => { dispatch({ type: 'updateCategory', id: editing.id, patch: { archived: true } }); onClose(); } },
      ]
    );
  };

  const remove = () => {
    if (!editing) return;
    dialog('Delete category?', `"${editing.name}" will be removed. No transaction uses it, so nothing else changes.`, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: () => { dispatch({ type: 'deleteCategory', id: editing.id }); onClose(); } },
    ]);
  };

  const restore = () => {
    if (!editing) return;
    dispatch({ type: 'updateCategory', id: editing.id, patch: { archived: false } });
    onClose();
  };

  return (
    <SheetShell visible={sheet.open} onClose={onClose}>
      <Text style={styles.sheetTitle}>
        {editing ? 'Edit category' : isIncome ? 'New income category' : 'New category'}
      </Text>
      <Text style={styles.sheetSub}>
        {isIncome ? 'Labels where money came from — a salary, a bonus, a refund.' : 'A kind of spending you want to budget for.'}
      </Text>

      <Text style={styles.fieldLabel}>Name</Text>
      <TextInput value={name} onChangeText={setName} placeholder={isIncome ? 'e.g. Salary' : 'e.g. Groceries'} placeholderTextColor={C.faint} style={styles.field} maxLength={48} />
      {name.trim().length > 40 ? <Text style={styles.errText}>Keep the name under 40 characters.</Text> : null}

      {/* A monthly budget only means something for spending. */}
      {isIncome ? null : (
        <>
          <Text style={styles.fieldLabel}>Monthly budget</Text>
          <AmountField value={budget} onChangeText={setBudget} label="Monthly budget" />
        </>
      )}

      <Text style={styles.fieldLabel}>Icon</Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingVertical: 2 }} keyboardShouldPersistTaps="handled">
        {ICONS.map((ic) => (
          <Pressable key={ic} onPress={() => setIcon(ic)} style={[styles.iconPick, icon === ic && { borderColor: color, backgroundColor: tint(color, '1A') }]}>
            <MaterialCommunityIcons name={ic as any} size={24} color={icon === ic ? color : C.inkSoft} />
          </Pressable>
        ))}
      </ScrollView>

      <Text style={styles.fieldLabel}>Color</Text>
      <View style={styles.swatchRow}>
        {PALETTE.map((p) => (
          <Pressable key={p} onPress={() => setColor(p)} style={[styles.swatch, { backgroundColor: p }, color === p && styles.swatchOn]} />
        ))}
      </View>

      {/* Spending only. Income never buys fuel, and offering the switch there
          would imply a reading the app could never take. */}
      {!isIncome ? (
        <View style={[styles.histRow, { marginTop: 20, alignItems: 'flex-start' }]}>
          <View style={[styles.rowIc, { backgroundColor: tint(fuel ? C.primary : C.muted, '18'), marginRight: 0 }]}>
            <MaterialCommunityIcons name={fuel ? 'gas-station' : 'gas-station-outline'} size={18} color={fuel ? C.primary : C.muted} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.histMonth}>Track fuel economy</Text>
            <Text style={[styles.histSub, { lineHeight: 16 }]}>
              {fuel
                ? 'Spending here also asks for the odometer and the litres, so km/L can be worked out.'
                : 'Turn on for the category you fill up under — Petrol, Diesel.'}
            </Text>
          </View>
          <Switch
            value={fuel}
            onValueChange={setFuel}
            trackColor={{ true: C.primary, false: C.line }}
            thumbColor="#fff"
          />
        </View>
      ) : null}

      <View style={{ marginTop: 22 }}>
        <GButton label={editing ? 'Save changes' : 'Create category'} icon="checkmark" onPress={save} disabled={!nameOk} />
      </View>
      {/* Archived, in use, or unused — three different things you can do, and
          only one of them is ever the right one. */}
      {editing && editing.archived ? (
        <Pressable onPress={restore} style={styles.deleteBtn}>
          <Ionicons name="refresh-outline" size={18} color={C.primary} />
          <Text style={[styles.deleteT, { color: C.primary }]}>Restore category</Text>
        </Pressable>
      ) : editing && usedIn > 0 ? (
        <>
          <Pressable onPress={archive} style={styles.deleteBtn}>
            <Ionicons name="archive-outline" size={18} color={C.warn} />
            <Text style={[styles.deleteT, { color: C.warn }]}>Archive category</Text>
          </Pressable>
          <Text style={{ color: C.faint, fontWeight: '600', fontSize: 11.5, textAlign: 'center', marginTop: 2, lineHeight: 17 }}>
            {usedIn} record{usedIn === 1 ? '' : 's'} use this, so it can't be deleted without changing what they say.
          </Text>
        </>
      ) : editing ? (
        <Pressable onPress={remove} style={styles.deleteBtn}>
          <Ionicons name="trash-outline" size={18} color={C.danger} />
          <Text style={styles.deleteT}>Delete category</Text>
        </Pressable>
      ) : null}
    </SheetShell>
  );
}

export { CategorySheet };
