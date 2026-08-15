import React, { useState } from 'react';
import { View, Pressable } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { colors as C, money, tint } from '../../theme';
import { styles } from '../theme/styles';
import { tick } from '../lib/format';
import { useStore, categoriesOf } from '../../store';
import { Text } from './primitives';
import { SheetShell } from './inputs';

// What a transaction is for. A pill that opens the list in a sheet, like the
// account and goal pickers — a chip row worked while there were six categories
// and stopped working somewhere past a dozen, where the one you wanted was
// always off the right-hand edge.
//
// `kind` decides which list is offered: income has its own.
function CategoryPill({ value, onChange, kind, onCreate, label = 'Category' }: { value: string | null; onChange: (id: string | null) => void; kind: 'expense' | 'income'; onCreate?: () => void; label?: string }) {
  const { state } = useStore();
  const [open, setOpen] = useState(false);
  // an archived category stays visible while it is the one selected, so opening
  // an old record can't silently clear it
  const list = categoriesOf(state, kind, value);
  const cat = value ? state.categories.find((c) => c.id === value) ?? null : null;
  const spentIn = (id: string) =>
    state.transactions.reduce((a, t) => a + (t.categoryId === id && (t.type === 'expense' || t.type === 'income') ? t.amount : 0), 0);

  return (
    <>
      <Pressable
        onPress={() => setOpen(true)}
        style={[styles.pickerPill, { maxWidth: 168 }, cat && { borderColor: tint(cat.color, '55') }]}
      >
        <MaterialCommunityIcons name={(cat?.icon ?? 'shape-outline') as any} size={16} color={cat?.color ?? C.muted} />
        <Text style={[styles.chipT, { flexShrink: 1 }, !cat && { color: C.faint }]} numberOfLines={1}>
          {cat?.name ?? label}
        </Text>
        <Ionicons name="chevron-down" size={12} color={C.faint} />
      </Pressable>

      <SheetShell visible={open} onClose={() => setOpen(false)}>
        <Text style={styles.sheetTitle}>{label}</Text>
        <Text style={styles.sheetSub}>
          {kind === 'income' ? 'Where this money came from.' : 'What this was spent on. Optional.'}
        </Text>

        <View style={{ marginTop: 14 }}>
          {/* Leaving it out is a real choice, not an omission — an uncategorised
              expense still counts toward every total. */}
          <Pressable
            onPress={() => { tick(); onChange(null); setOpen(false); }}
            style={[styles.histRow, { marginBottom: 8 }, value === null && { borderColor: C.primary, backgroundColor: tint(C.primary, '12') }]}
          >
            <View style={[styles.rowIc, { backgroundColor: tint(C.muted, '22'), marginRight: 0 }]}>
              <MaterialCommunityIcons name="shape-outline" size={18} color={C.muted} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.histMonth}>Uncategorized</Text>
              <Text style={styles.histSub}>Still counted — just not filed anywhere</Text>
            </View>
            {value === null ? <Ionicons name="checkmark-circle" size={20} color={C.primary} /> : null}
          </Pressable>

          {list.map((c) => {
            const on = value === c.id;
            return (
              <Pressable
                key={c.id}
                onPress={() => { tick(); onChange(c.id); setOpen(false); }}
                style={[styles.histRow, { marginBottom: 8 }, on && { borderColor: c.color, backgroundColor: tint(c.color, '12') }]}
              >
                <View style={[styles.rowIc, { backgroundColor: tint(c.color, '22'), marginRight: 0 }]}>
                  <MaterialCommunityIcons name={c.icon as any} size={18} color={c.color} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.histMonth} numberOfLines={1}>{c.name}</Text>
                  <Text style={styles.histSub}>
                    {kind === 'expense' && c.budget > 0 ? `RM${money(c.budget)} a month` : `RM${money(spentIn(c.id))} so far`}
                  </Text>
                </View>
                {on ? <Ionicons name="checkmark-circle" size={20} color={c.color} /> : null}
              </Pressable>
            );
          })}

          {onCreate ? (
            <Pressable onPress={() => { tick(); setOpen(false); onCreate(); }} style={[styles.histRow, { marginTop: 4, borderStyle: 'dashed' }]}>
              <View style={[styles.rowIc, { backgroundColor: tint(C.primary, '18'), marginRight: 0 }]}>
                <Ionicons name="add" size={18} color={C.primary} />
              </View>
              <Text style={[styles.histMonth, { flex: 1, color: C.primary }]}>
                New {kind === 'income' ? 'income ' : ''}category
              </Text>
            </Pressable>
          ) : null}
        </View>
      </SheetShell>
    </>
  );
}

export { CategoryPill };
