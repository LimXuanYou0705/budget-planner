import React, { useState, useEffect } from 'react';
import { View, Pressable, TextInput, ScrollView } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { colors as C, tint, PALETTE, ASSET_ICONS } from '../../theme';
import { styles } from '../theme/styles';
import { useStore, newId } from '../../store';
import { Text, GButton } from '../components/primitives';
import { SheetShell } from '../components/inputs';
import { useDialog } from '../components/Dialog';

function AssetCategorySheet({ sheet, onClose }: { sheet: { open: boolean; editId?: string }; onClose: () => void }) {
  const { state, dispatch } = useStore();
  const dialog = useDialog();
  const editing = sheet.editId ? state.assetCategories.find((c) => c.id === sheet.editId) : null;
  const [name, setName] = useState('');
  const [icon, setIcon] = useState(ASSET_ICONS[0]);
  const [color, setColor] = useState<string>(PALETTE[0]);

  useEffect(() => {
    if (sheet.open) {
      setName(editing?.name ?? '');
      setIcon(editing?.icon ?? ASSET_ICONS[0]);
      setColor(editing?.color ?? PALETTE[0]);
    }
  }, [sheet.open]);

  const nameOk = name.trim().length > 0 && name.trim().length <= 40;
  const save = () => {
    if (!nameOk) return;
    if (editing) dispatch({ type: 'updateAssetCategory', id: editing.id, patch: { name: name.trim(), icon, color } });
    else dispatch({ type: 'addAssetCategory', category: { id: newId(), name: name.trim(), icon, color } });
    onClose();
  };
  // A category is only removable once it holds no accounts (archived ones count).
  // Deleting it while accounts remain would strip their balances out of past
  // records and quietly rewrite history.
  const remove = () => {
    if (!editing) return;
    const held = state.assetAccounts.filter((a) => a.categoryId === editing.id);
    if (held.length > 0) {
      dialog(
        'Category not empty',
        `"${editing.name}" still holds ${held.length} account${held.length === 1 ? '' : 's'}. Remove or move them first — deleting the category now would drop their balances from your past records.`,
      );
      return;
    }
    dialog('Delete category?', `"${editing.name}" will be removed.`, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: () => { dispatch({ type: 'deleteAssetCategory', id: editing.id }); onClose(); } },
    ]);
  };

  return (
    <SheetShell visible={sheet.open} onClose={onClose}>
      <Text style={styles.sheetTitle}>{editing ? 'Edit category' : 'New asset category'}</Text>
      <Text style={styles.sheetSub}>A grouping for the places you keep money — Bank, E-wallet, Cash, Investment.</Text>

      <Text style={styles.fieldLabel}>Name</Text>
      <TextInput value={name} onChangeText={setName} placeholder="e.g. Bank" placeholderTextColor={C.faint} style={styles.field} maxLength={48} />
      {name.trim().length > 40 ? <Text style={styles.errText}>Keep the name under 40 characters.</Text> : null}

      <Text style={styles.fieldLabel}>Icon</Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingVertical: 2 }} keyboardShouldPersistTaps="handled">
        {ASSET_ICONS.map((ic) => (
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

export { AssetCategorySheet };
