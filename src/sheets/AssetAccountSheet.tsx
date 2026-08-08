import React, { useState, useEffect } from 'react';
import { View, Pressable, TextInput, ScrollView } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { colors as C, tint } from '../../theme';
import { styles } from '../theme/styles';
import { tick } from '../lib/format';
import { useStore, newId } from '../../store';
import { Text, GButton } from '../components/primitives';
import { SheetShell } from '../components/inputs';
import { useDialog } from '../components/Dialog';

type AccountSheetState = { open: boolean; editId?: string; categoryId?: string };

function AssetAccountSheet({ sheet, onClose }: { sheet: AccountSheetState; onClose: () => void }) {
  const { state, dispatch } = useStore();
  const dialog = useDialog();
  const editing = sheet.editId ? state.assetAccounts.find((a) => a.id === sheet.editId) : null;
  const [name, setName] = useState('');
  const [catId, setCatId] = useState<string | null>(null);

  useEffect(() => {
    if (sheet.open) {
      setName(editing?.name ?? '');
      setCatId(editing?.categoryId ?? sheet.categoryId ?? state.assetCategories[0]?.id ?? null);
    }
  }, [sheet.open]);

  // How many records already hold a balance for this account. Anything above zero
  // means deleting it would rewrite past totals, so we archive instead.
  const usedIn = editing ? state.assetRecords.filter((r) => r.balances.some((b) => b.accountId === editing.id)).length : 0;

  const nameOk = name.trim().length > 0 && name.trim().length <= 40;
  const canSave = nameOk && !!catId;

  const save = () => {
    if (!canSave || !catId) return;
    if (editing) dispatch({ type: 'updateAssetAccount', id: editing.id, patch: { name: name.trim(), categoryId: catId } });
    else dispatch({ type: 'addAssetAccount', account: { id: newId(), categoryId: catId, name: name.trim(), archived: false } });
    onClose();
  };

  const archive = () => {
    if (!editing) return;
    dialog(
      'Archive account?',
      `"${editing.name}" stays in the ${usedIn} record${usedIn === 1 ? '' : 's'} that already include it, but won't appear in new ones. You can restore it any time.`,
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Archive', style: 'destructive', onPress: () => { dispatch({ type: 'updateAssetAccount', id: editing.id, patch: { archived: true } }); onClose(); } },
      ],
    );
  };

  const remove = () => {
    if (!editing) return;
    dialog('Delete account?', `"${editing.name}" will be removed. No record uses it, so nothing else changes.`, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: () => { dispatch({ type: 'deleteAssetAccount', id: editing.id }); onClose(); } },
    ]);
  };

  const restore = () => {
    if (!editing) return;
    dispatch({ type: 'updateAssetAccount', id: editing.id, patch: { archived: false } });
    onClose();
  };

  return (
    <SheetShell visible={sheet.open} onClose={onClose}>
      <Text style={styles.sheetTitle}>{editing ? 'Edit account' : 'New account'}</Text>
      <Text style={styles.sheetSub}>A single place your money sits. You enter its balance each time you record.</Text>

      <Text style={styles.fieldLabel}>Name</Text>
      <TextInput value={name} onChangeText={setName} placeholder="e.g. Maybank" placeholderTextColor={C.faint} style={styles.field} maxLength={48} />
      {name.trim().length > 40 ? <Text style={styles.errText}>Keep the name under 40 characters.</Text> : null}

      <Text style={styles.fieldLabel}>Category</Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 9, paddingVertical: 2 }} keyboardShouldPersistTaps="handled">
        {state.assetCategories.map((c) => {
          const on = catId === c.id;
          return (
            <Pressable key={c.id} onPress={() => { tick(); setCatId(c.id); }} style={[styles.chip, on && { borderColor: c.color, backgroundColor: tint(c.color, '1A') }]}>
              <MaterialCommunityIcons name={c.icon as any} size={16} color={on ? c.color : C.inkSoft} />
              <Text style={[styles.chipT, on && { color: c.color }]}>{c.name}</Text>
            </Pressable>
          );
        })}
        {state.assetCategories.length === 0 ? (
          <Text style={{ color: C.muted, fontWeight: '600', fontSize: 13, alignSelf: 'center' }}>Create a category first</Text>
        ) : null}
      </ScrollView>

      {editing?.archived ? (
        <View style={{ backgroundColor: C.bg, borderRadius: 14, padding: 14, marginTop: 18 }}>
          <Text style={{ color: C.muted, fontWeight: '600', fontSize: 12.5 }}>
            This account is archived — it stays in past records but is hidden when you create a new one.
          </Text>
        </View>
      ) : null}

      <View style={{ marginTop: 22 }}>
        <GButton label={editing ? 'Save changes' : 'Create account'} icon="checkmark" onPress={save} disabled={!canSave} />
      </View>

      {editing?.archived ? (
        <Pressable onPress={restore} style={styles.deleteBtn}>
          <Ionicons name="refresh" size={18} color={C.primary} />
          <Text style={[styles.deleteT, { color: C.primary }]}>Restore account</Text>
        </Pressable>
      ) : editing ? (
        <Pressable onPress={usedIn > 0 ? archive : remove} style={styles.deleteBtn}>
          <Ionicons name={usedIn > 0 ? 'archive-outline' : 'trash-outline'} size={18} color={C.danger} />
          <Text style={styles.deleteT}>{usedIn > 0 ? 'Archive account' : 'Delete account'}</Text>
        </Pressable>
      ) : null}
    </SheetShell>
  );
}

export { AssetAccountSheet };
export type { AccountSheetState };
