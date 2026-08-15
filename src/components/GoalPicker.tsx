import React, { useState } from 'react';
import { View, Pressable } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { colors as C, money, tint } from '../../theme';
import { styles } from '../theme/styles';
import { tick } from '../lib/format';
import { useStore, liveGoals } from '../../store';
import { Text } from './primitives';
import { SheetShell } from './inputs';

// Which goal money is going into, or coming back out of. Same shape as
// AccountPill: a compact pill that opens the list in a sheet, so it costs no
// vertical space on the Add screen, where the keypad is pinned to the bottom.
// `noneLabel` turns "no goal" into a real option — the sweep target uses it,
// where null means "create a Savings goal on the next sweep" rather than
// "unset". Left out, the pill demands a choice.
function GoalPill({ value, onChange, label = 'Goal', onCreate, noneLabel, noneSub }: { value: string | null; onChange: (id: string | null) => void; label?: string; onCreate?: () => void; noneLabel?: string; noneSub?: string }) {
  const { state } = useStore();
  const [open, setOpen] = useState(false);
  const goal = value ? state.goals.find((g) => g.id === value) ?? null : null;
  // savings first, then the funds already promised to a bill. Archived ones are
  // left out unless this record already points at one.
  const live = liveGoals(state, value);
  const groups = [
    ['Savings', live.filter((g) => g.kind !== 'sinking')],
    ['Sinking funds', live.filter((g) => g.kind === 'sinking')],
  ] as const;

  return (
    <>
      {/* pickerPill, like AccountPill and the category chips beside it — see the
          note on that style for why the heights have to agree exactly */}
      <Pressable
        onPress={() => setOpen(true)}
        style={[styles.pickerPill, { maxWidth: 168 }, goal && { borderColor: tint(goal.color, '55') }]}
      >
        <MaterialCommunityIcons name={(goal?.icon ?? 'piggy-bank-outline') as any} size={16} color={goal?.color ?? C.muted} />
        <Text style={[styles.chipT, { flexShrink: 1 }, !goal && !noneLabel && { color: C.faint }]} numberOfLines={1}>
          {goal?.name ?? noneLabel ?? label}
        </Text>
        <Ionicons name="chevron-down" size={12} color={C.faint} />
      </Pressable>

      <SheetShell visible={open} onClose={() => setOpen(false)}>
        <Text style={styles.sheetTitle}>{label}</Text>
        <Text style={styles.sheetSub}>Where the money is set aside.</Text>

        <View style={{ marginTop: 14 }}>
          {noneLabel ? (
            <Pressable
              onPress={() => { tick(); onChange(null); setOpen(false); }}
              style={[styles.histRow, { marginBottom: 8 }, value === null && { borderColor: C.primary, backgroundColor: tint(C.primary, '12') }]}
            >
              <View style={[styles.rowIc, { backgroundColor: tint(C.primary, '18'), marginRight: 0 }]}>
                <Ionicons name="add-circle-outline" size={18} color={C.primary} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.histMonth}>{noneLabel}</Text>
                {noneSub ? <Text style={styles.histSub}>{noneSub}</Text> : null}
              </View>
              {value === null ? <Ionicons name="checkmark-circle" size={20} color={C.primary} /> : null}
            </Pressable>
          ) : null}

          {groups.map(([title, list]) =>
            list.length === 0 ? null : (
              <View key={title}>
                <Text style={styles.fieldLabel}>{title}</Text>
                {list.map((g) => {
                  const on = value === g.id;
                  return (
                    <Pressable
                      key={g.id}
                      onPress={() => { tick(); onChange(g.id); setOpen(false); }}
                      style={[styles.histRow, { marginBottom: 8 }, on && { borderColor: g.color, backgroundColor: tint(g.color, '12') }]}
                    >
                      <View style={[styles.rowIc, { backgroundColor: tint(g.color, '22'), marginRight: 0 }]}>
                        <MaterialCommunityIcons name={g.icon as any} size={18} color={g.color} />
                      </View>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.histMonth} numberOfLines={1}>{g.name}</Text>
                        {g.note ? <Text style={styles.histSub} numberOfLines={1}>{g.note}</Text> : null}
                        <Text style={[styles.histSub, g.saved < 0 && { color: C.danger }]}>
                          {g.saved < 0 ? '−' : ''}RM{money(Math.abs(g.saved))} saved
                        </Text>
                      </View>
                      {on ? <Ionicons name="checkmark-circle" size={20} color={g.color} /> : null}
                    </Pressable>
                  );
                })}
              </View>
            ),
          )}

          {state.goals.length === 0 ? (
            <Text style={{ color: C.muted, fontWeight: '600', fontSize: 13, marginBottom: 12 }}>
              No goals yet — create one and it will be picked automatically.
            </Text>
          ) : null}

          {onCreate ? (
            <Pressable onPress={() => { tick(); setOpen(false); onCreate(); }} style={[styles.histRow, { marginTop: 4, borderStyle: 'dashed' }]}>
              <View style={[styles.rowIc, { backgroundColor: tint(C.primary, '18'), marginRight: 0 }]}>
                <Ionicons name="add" size={18} color={C.primary} />
              </View>
              <Text style={[styles.histMonth, { flex: 1, color: C.primary }]}>Create a goal</Text>
            </Pressable>
          ) : null}
        </View>
      </SheetShell>
    </>
  );
}

export { GoalPill };
