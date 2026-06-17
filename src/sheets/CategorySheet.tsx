import React, { useState, useEffect } from 'react';
import { View, Pressable, TextInput, ScrollView } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { colors as C, tint, PALETTE, ICONS } from '../../theme';
import { styles } from '../theme/styles';
import { parseNonNeg } from '../lib/format';
import { useStore, newId } from '../../store';
import { Text, GButton } from '../components/primitives';
import { SheetShell, AmountField } from '../components/inputs';
import { useDialog } from '../components/Dialog';

function CategorySheet({ sheet, onClose }: { sheet: { open: boolean; editId?: string }; onClose: () => void }) {
  const { state, dispatch } = useStore();
  const dialog = useDialog();
  const editing = sheet.editId ? state.categories.find((c) => c.id === sheet.editId) : null;
  const [name, setName] = useState('');
  const [budget, setBudget] = useState('');
  const [icon, setIcon] = useState(ICONS[0]);
  const [color, setColor] = useState<string>(PALETTE[0]);

  useEffect(() => {
    if (sheet.open) {
      setName(editing?.name ?? '');
      setBudget(editing ? String(editing.budget / 100) : '');
      setIcon(editing?.icon ?? ICONS[0]);
      setColor(editing?.color ?? PALETTE[0]);
    }
  }, [sheet.open]);

  const nameOk = name.trim().length > 0 && name.trim().length <= 40;
  const save = () => {
    if (!nameOk) return;
    const b = parseNonNeg(budget);
    if (editing) dispatch({ type: 'updateCategory', id: editing.id, patch: { name: name.trim(), budget: b, icon, color } });
    else dispatch({ type: 'addCategory', category: { id: newId(), name: name.trim(), budget: b, icon, color } });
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
