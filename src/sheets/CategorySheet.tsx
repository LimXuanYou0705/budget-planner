import React, { useState, useEffect } from 'react';
import { View, Pressable, TextInput } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { colors as C } from '../../theme';
import { styles } from '../theme/styles';
import { parseNonNeg, monthKey, monthLabel } from '../lib/format';
import { DEFAULT_CATEGORY_ICON } from '../lib/icons';
import { DEFAULT_CATEGORY_COLOR } from '../lib/colors';
import { ColorField, ColorPickerSheet } from '../components/ColorPickerSheet';
import { useStore, newId, newCategory } from '../../store';
import { Text, GButton } from '../components/primitives';
import { SheetShell, AmountField, MonthPickerSheet } from '../components/inputs';
import { IconField, IconPickerSheet } from '../components/IconPickerSheet';
import { useDialog } from '../components/Dialog';

function CategorySheet({ sheet, onClose }: { sheet: { open: boolean; editId?: string }; onClose: () => void }) {
  const { state, dispatch } = useStore();
  const dialog = useDialog();
  const editing = sheet.editId ? state.categories.find((c) => c.id === sheet.editId) : null;
  const [name, setName] = useState('');
  const [budget, setBudget] = useState('');
  const [icon, setIcon] = useState<string>(DEFAULT_CATEGORY_ICON);
  const [iconOpen, setIconOpen] = useState(false);
  const [color, setColor] = useState<string>(DEFAULT_CATEGORY_COLOR);
  const [colorOpen, setColorOpen] = useState(false);
  // When an existing budget changes, which month the new figure starts from.
  // Earlier months keep the old budget, so past "saved from budget" stays true.
  const [budgetFrom, setBudgetFrom] = useState(monthKey(Date.now()));
  const [fromOpen, setFromOpen] = useState(false);

  useEffect(() => {
    if (sheet.open) {
      setName(editing?.name ?? '');
      setBudget(editing ? String(editing.budget / 100) : '');
      setIcon(editing?.icon ?? DEFAULT_CATEGORY_ICON);
      setColor(editing?.color ?? DEFAULT_CATEGORY_COLOR);
      setBudgetFrom(monthKey(Date.now()));
    }
  }, [sheet.open]);

  const nameOk = name.trim().length > 0 && name.trim().length <= 40;
  const budgetSen = parseNonNeg(budget);
  const budgetChanged = !!editing && budgetSen !== editing.budget;
  const save = () => {
    if (!nameOk) return;
    if (editing) dispatch({ type: 'updateCategory', id: editing.id, patch: { name: name.trim(), budget: budgetSen, icon, color }, budgetFrom });
    else dispatch({ type: 'addCategory', category: newCategory({ id: newId(), name: name.trim(), budget: budgetSen, icon, color }) });
    onClose();
  };
  const remove = () => {
    if (!editing) return;
    dialog(
      'Delete category?',
      `"${editing.name}" will be removed. Its transactions are kept but become uncategorized.`,
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Delete', style: 'destructive', onPress: () => { dispatch({ type: 'deleteCategory', id: editing.id }); onClose(); } },
      ]
    );
  };

  return (
    <SheetShell visible={sheet.open} onClose={onClose}>
      <Text style={styles.sheetTitle}>{editing ? 'Edit category' : 'New category'}</Text>

      <Text style={styles.fieldLabel}>Name</Text>
      <TextInput value={name} onChangeText={setName} placeholder="e.g. Groceries" placeholderTextColor={C.faint} style={styles.field} maxLength={48} />
      {name.trim().length > 40 ? <Text style={styles.errText}>Keep the name under 40 characters.</Text> : null}

      <Text style={styles.fieldLabel}>Monthly budget</Text>
      <AmountField value={budget} onChangeText={setBudget} label="Monthly budget" />
      {budgetChanged ? (
        <>
          <Pressable onPress={() => setFromOpen(true)} style={[styles.field, { justifyContent: 'space-between', marginTop: 8 }]}>
            <Text style={{ color: C.muted, fontWeight: '700', fontSize: 13 }}>New budget applies from</Text>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
              <Text style={{ color: C.ink, fontWeight: '800', fontSize: 13.5 }}>{monthLabel(budgetFrom)}</Text>
              <Ionicons name="chevron-down" size={14} color={C.faint} />
            </View>
          </Pressable>
          <Text style={styles.fieldHint}>Months before this keep the old budget of RM{(editing!.budget / 100).toFixed(2)}.</Text>
          <MonthPickerSheet visible={fromOpen} month={budgetFrom} onClose={() => setFromOpen(false)} onPick={(m) => { setFromOpen(false); setBudgetFrom(m); }} />
        </>
      ) : null}

      <Text style={styles.fieldLabel}>Icon</Text>
      <IconField value={icon} color={color} onPress={() => setIconOpen(true)} />
      <IconPickerSheet visible={iconOpen} value={icon} color={color} onPick={setIcon} onClose={() => setIconOpen(false)} />

      <Text style={styles.fieldLabel}>Colour</Text>
      <ColorField value={color} onPress={() => setColorOpen(true)} />
      <ColorPickerSheet visible={colorOpen} value={color} icon={icon} name={name} onPick={setColor} onClose={() => setColorOpen(false)} />

      <View style={{ marginTop: 22 }}>
        <GButton label={editing ? 'Save changes' : 'Create category'} icon="checkmark" onPress={save} disabled={!nameOk} />
      </View>
      {editing ? (
        <Pressable onPress={remove} style={styles.deleteBtn}>
          <Ionicons name="trash-outline" size={18} color={C.danger} />
          <Text style={styles.deleteT}>Delete category</Text>
        </Pressable>
      ) : null}
    </SheetShell>
  );
}

export { CategorySheet };
