import React, { useState } from 'react';
import { View, Pressable, ScrollView } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { colors as C, tint } from '../../theme';
import { styles } from '../theme/styles';
import { tick } from '../lib/format';
import { useStore } from '../../store';
import type { AssetAccount, AssetCategory } from '../../store';
import { Text } from './primitives';
import { SheetShell } from './inputs';

// The account an amount moved through. Everything here treats "no account" as a
// first-class choice — tagging is optional and an untagged transaction still
// counts toward every total.

type Picked = { account: AssetAccount | null; category: AssetCategory | null };

function usePicked(accountId: string | null): Picked {
  const { state } = useStore();
  const account = accountId ? state.assetAccounts.find((a) => a.id === accountId) ?? null : null;
  const category = account ? state.assetCategories.find((c) => c.id === account.categoryId) ?? null : null;
  return { account, category };
}

// The list body, shared by the pill's sheet and anywhere else that needs it.
function AccountList({ value, onPick }: { value: string | null; onPick: (id: string | null) => void }) {
  const { state } = useStore();
  const live = state.assetAccounts.filter((a) => !a.archived);

  return (
    <>
      <Pressable onPress={() => { tick(); onPick(null); }} style={[styles.histRow, { marginBottom: 8 }, value === null && { borderColor: C.primary, backgroundColor: tint(C.primary, '12') }]}>
        <View style={[styles.rowIc, { backgroundColor: tint(C.muted, '22'), marginRight: 0 }]}>
          <Ionicons name="help-circle-outline" size={18} color={C.muted} />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={styles.histMonth}>Unassigned</Text>
          <Text style={styles.histSub}>Still counted — just not tied to an account</Text>
        </View>
        {value === null ? <Ionicons name="checkmark-circle" size={20} color={C.primary} /> : null}
      </Pressable>

      {state.assetCategories.map((cat) => {
        const accs = live.filter((a) => a.categoryId === cat.id);
        if (accs.length === 0) return null;
        return (
          <View key={cat.id} style={{ marginTop: 6 }}>
            <Text style={styles.fieldLabel}>{cat.name}</Text>
            {accs.map((a) => {
              const on = value === a.id;
              return (
                <Pressable
                  key={a.id}
                  onPress={() => { tick(); onPick(a.id); }}
                  style={[styles.histRow, { marginBottom: 8 }, on && { borderColor: cat.color, backgroundColor: tint(cat.color, '12') }]}
                >
                  <View style={[styles.rowIc, { backgroundColor: tint(cat.color, '22'), marginRight: 0 }]}>
                    <MaterialCommunityIcons name={cat.icon as any} size={18} color={cat.color} />
                  </View>
                  <Text style={[styles.histMonth, { flex: 1 }]} numberOfLines={1}>{a.name}</Text>
                  {on ? <Ionicons name="checkmark-circle" size={20} color={cat.color} /> : null}
                </Pressable>
              );
            })}
          </View>
        );
      })}

      {live.length === 0 ? (
        <Text style={{ color: C.muted, fontWeight: '600', fontSize: 13, marginTop: 14 }}>
          No accounts yet — add them under Assets to start tracking where your money sits.
        </Text>
      ) : null}
    </>
  );
}

// Compact pill for the Add screen, where vertical space is fixed and the
// calculator pad is pinned to the bottom. Opens the list in a sheet so it costs
// no height of its own.
function AccountPill({ value, onChange, label = 'Account' }: { value: string | null; onChange: (id: string | null) => void; label?: string }) {
  const [open, setOpen] = useState(false);
  const { account, category } = usePicked(value);

  return (
    <>
      <Pressable
        onPress={() => setOpen(true)}
        style={{
          flexDirection: 'row', alignItems: 'center', gap: 6, maxWidth: 124,
          backgroundColor: C.card, borderWidth: 1, borderColor: account ? tint(category?.color ?? C.primary, '55') : C.line,
          borderRadius: 14, paddingHorizontal: 12, paddingVertical: 11,
        }}
      >
        <MaterialCommunityIcons
          name={(category?.icon ?? 'wallet-outline') as any}
          size={15}
          color={account ? category?.color ?? C.primary : C.muted}
        />
        <Text style={{ color: account ? C.ink : C.faint, fontWeight: '700', fontSize: 13.5, flexShrink: 1 }} numberOfLines={1}>
          {account?.name ?? label}
        </Text>
      </Pressable>

      <SheetShell visible={open} onClose={() => setOpen(false)}>
        <Text style={styles.sheetTitle}>{label}</Text>
        <Text style={styles.sheetSub}>Where the money moved through. Optional.</Text>
        <View style={{ marginTop: 14 }}>
          <AccountList value={value} onPick={(id) => { onChange(id); setOpen(false); }} />
        </View>
      </SheetShell>
    </>
  );
}

// Horizontal chip row for the sheets, which scroll freely.
function AccountChips({ value, onChange }: { value: string | null; onChange: (id: string | null) => void }) {
  const { state } = useStore();
  const live = state.assetAccounts.filter((a) => !a.archived || a.id === value);
  const catOf = (a: AssetAccount) => state.assetCategories.find((c) => c.id === a.categoryId);

  if (state.assetAccounts.length === 0) {
    return (
      <Text style={{ color: C.muted, fontWeight: '600', fontSize: 13, paddingVertical: 4 }}>
        No accounts yet — add them under Assets.
      </Text>
    );
  }

  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 9, paddingVertical: 2 }} keyboardShouldPersistTaps="handled">
      <Pressable
        onPress={() => { tick(); onChange(null); }}
        style={[styles.chip, value === null && { borderColor: C.muted, backgroundColor: tint(C.muted, '1A') }]}
      >
        <Ionicons name="help-circle-outline" size={16} color={value === null ? C.inkSoft : C.muted} />
        <Text style={[styles.chipT, value === null && { color: C.inkSoft }]}>Unassigned</Text>
      </Pressable>
      {live.map((a) => {
        const cat = catOf(a);
        const on = value === a.id;
        const color = cat?.color ?? C.primary;
        return (
          <Pressable
            key={a.id}
            onPress={() => { tick(); onChange(a.id); }}
            style={[styles.chip, on && { borderColor: color, backgroundColor: tint(color, '1A') }]}
          >
            <MaterialCommunityIcons name={(cat?.icon ?? 'wallet') as any} size={16} color={on ? color : C.inkSoft} />
            <Text style={[styles.chipT, on && { color }]}>{a.name}</Text>
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

export { AccountPill, AccountChips, AccountList };
