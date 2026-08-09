import React from 'react';
import { View, Pressable, ScrollView } from 'react-native';
import { colors as C } from '../../theme';
import { styles } from '../theme/styles';
import { tick } from '../lib/format';
import { useStore } from '../../store';
import type { Txn } from '../../store';
import { Text } from './primitives';

// The two ways of narrowing a list of records — by what kind of movement it is,
// and by which account it went through. Shared by Home, the full list and
// Insights so the wording, order and matching rules can't drift apart between
// three copies.

export type TxnFilter = 'all' | Txn['type'];
// null = every account; 'none' = only untagged, which is the backfill worklist
export type AcctFilter = string | null;

const TYPES: readonly [TxnFilter, string][] = [
  ['all', 'All'],
  ['expense', 'Expenses'],
  ['income', 'Income'],
  ['transfer', 'Transfers'],
  ['save', 'Saved'],
];

export const matchesType = (t: Txn, f: TxnFilter) => f === 'all' || t.type === f;

// A transfer counts for BOTH accounts it touches, so filtering by one still
// shows the row that moved money out of it and the row that moved money in.
export const matchesAccount = (t: Txn, f: AcctFilter) => {
  if (!f) return true;
  if (f === 'none') return !t.accountId;
  return t.accountId === f || t.toAccountId === f;
};

// Both rows scroll: five type chips don't fit at phone width and accounts are
// unbounded, so a fixed row would leave the ones past the edge unreachable. The
// wrapper owns the margin and the content container the vertical padding — a
// horizontal ScrollView in a flex column has no height of its own, and the chips
// carry a downward shadow that gets clipped without that slack.
function Row({ children, pad }: { children: React.ReactNode; pad: number }) {
  return (
    <View style={{ marginBottom: 2 }}>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={{ gap: 8, paddingHorizontal: pad, paddingVertical: 6, alignItems: 'center' }}
        keyboardShouldPersistTaps="handled"
      >
        {children}
      </ScrollView>
    </View>
  );
}

// Every chip carries how many records it would show. The count is worked out
// with the OTHER filter applied but not this one, so it answers "what do I get
// if I tap this?" rather than collapsing to zero the moment anything is picked.
// A count of zero dims the chip instead of hiding it — a row that changes length
// as you tap through it is much harder to use.
const Chip = ({ on, label, n, onPress }: { on: boolean; label: string; n: number; onPress: () => void }) => (
  <Pressable onPress={() => { tick(); onPress(); }} style={[styles.filterChip, on && styles.filterChipOn, n === 0 && !on && { opacity: 0.45 }]}>
    <Text style={[styles.filterChipT, on && { color: C.primary }]}>{label} · {n}</Text>
  </Pressable>
);

// `pool` is everything in scope with the OTHER filter already applied — see the
// note on Chip. `pad` is the row's own horizontal padding: 18 when it sits
// directly on a screen, 0 inside something that already provides it.
function TypeFilter({ value, onChange, pool, pad = 18 }: { value: TxnFilter; onChange: (f: TxnFilter) => void; pool: Txn[]; pad?: number }) {
  const n = (f: TxnFilter) => pool.reduce((a, t) => a + (matchesType(t, f) ? 1 : 0), 0);
  return (
    <Row pad={pad}>
      {TYPES.map(([f, label]) => (
        <Chip key={f} on={value === f} label={label} n={n(f)} onPress={() => onChange(f)} />
      ))}
    </Row>
  );
}

// Renders nothing when there are no accounts to choose between — an empty filter
// row is just a strip of dead space.
function AccountFilter({ value, onChange, pool, pad = 18 }: { value: AcctFilter; onChange: (f: AcctFilter) => void; pool: Txn[]; pad?: number }) {
  const { state } = useStore();
  const live = state.assetAccounts.filter((a) => !a.archived || a.id === value);
  const n = (f: AcctFilter) => pool.reduce((a, t) => a + (matchesAccount(t, f) ? 1 : 0), 0);
  const untagged = n('none');
  if (state.assetAccounts.length === 0) return null;
  return (
    <Row pad={pad}>
      <Chip on={!value} label="All accounts" n={pool.length} onPress={() => onChange(null)} />
      {/* only worth offering while there is a backlog to clear */}
      {untagged > 0 || value === 'none' ? <Chip on={value === 'none'} label="Unassigned" n={untagged} onPress={() => onChange('none')} /> : null}
      {live.map((a) => (
        <Chip key={a.id} on={value === a.id} label={a.name} n={n(a.id)} onPress={() => onChange(a.id)} />
      ))}
    </Row>
  );
}

export { TypeFilter, AccountFilter };
