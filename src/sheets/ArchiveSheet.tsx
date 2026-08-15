import React from 'react';
import { View, Pressable } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { colors as C, money, tint } from '../../theme';
import { styles } from '../theme/styles';
import { tick } from '../lib/format';
import { useStore, archivedCategories, archivedAccounts, archivedGoals } from '../../store';
import { Text } from '../components/primitives';
import { SheetShell } from '../components/inputs';

// Everything retired but still referenced by your history: categories and asset
// accounts that couldn't be deleted without changing what past records say.
//
// Restore only. Deleting stays in each item's own editor, where the "is anything
// still using this?" guard already lives — offering it here would mean
// duplicating that check in a second place and getting it wrong eventually.
function ArchiveSheet({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const { state, dispatch } = useStore();
  const cats = archivedCategories(state);
  const accounts = archivedAccounts(state);
  const goals = archivedGoals(state);
  const empty = cats.length === 0 && accounts.length === 0 && goals.length === 0;

  const Row = ({ icon, color, name, sub, onRestore }: { icon: string; color: string; name: string; sub: string; onRestore: () => void }) => (
    <View style={[styles.histRow, { marginBottom: 8 }]}>
      <View style={[styles.rowIc, { backgroundColor: tint(color, '22'), marginRight: 0 }]}>
        <MaterialCommunityIcons name={icon as any} size={18} color={color} />
      </View>
      <View style={{ flex: 1 }}>
        <Text style={styles.histMonth} numberOfLines={1}>{name}</Text>
        <Text style={styles.histSub}>{sub}</Text>
      </View>
      <Pressable onPress={() => { tick(); onRestore(); }} hitSlop={8} style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
        <Ionicons name="refresh-outline" size={15} color={C.primary} />
        <Text style={{ color: C.primary, fontWeight: '700', fontSize: 13 }}>Restore</Text>
      </Pressable>
    </View>
  );

  return (
    <SheetShell visible={visible} onClose={onClose}>
      <Text style={styles.sheetTitle}>Archived</Text>
      <Text style={styles.sheetSub}>
        Hidden from the pickers, but still named on the records that already use them. Restore one and it comes straight back.
      </Text>

      {empty ? (
        <Text style={{ color: C.muted, fontWeight: '600', fontSize: 13, marginTop: 20, lineHeight: 19 }}>
          Nothing archived. When you retire a category or an account that your records already use, it lands here instead of being deleted.
        </Text>
      ) : null}

      {cats.length > 0 ? (
        <>
          <Text style={styles.fieldLabel}>Categories</Text>
          {cats.map((c) => (
            <Row
              key={c.id}
              icon={c.icon}
              color={c.color}
              name={c.name}
              sub={c.kind === 'income' ? 'Income category' : 'Spending category'}
              onRestore={() => dispatch({ type: 'updateCategory', id: c.id, patch: { archived: false } })}
            />
          ))}
        </>
      ) : null}

      {goals.length > 0 ? (
        <>
          <Text style={styles.fieldLabel}>Goals</Text>
          {goals.map((g) => (
            <Row
              key={g.id}
              icon={g.icon}
              color={g.color}
              name={g.name}
              // the balance is still counted; only the pickers stopped offering it
              sub={g.note || `${g.kind === 'sinking' ? 'Sinking fund' : 'Savings'} · RM${money(g.saved)} still held`}
              onRestore={() => dispatch({ type: 'updateGoal', id: g.id, patch: { archived: false } })}
            />
          ))}
        </>
      ) : null}

      {accounts.length > 0 ? (
        <>
          <Text style={styles.fieldLabel}>Accounts</Text>
          {accounts.map((a) => {
            const cat = state.assetCategories.find((x) => x.id === a.categoryId);
            return (
              <Row
                key={a.id}
                icon={cat?.icon ?? 'wallet'}
                color={cat?.color ?? C.primary}
                name={a.name}
                sub={cat?.name ?? 'Account'}
                onRestore={() => dispatch({ type: 'updateAssetAccount', id: a.id, patch: { archived: false } })}
              />
            );
          })}
        </>
      ) : null}
    </SheetShell>
  );
}

export { ArchiveSheet };
