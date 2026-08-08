import React, { useState, useMemo } from 'react';
import { View, Pressable, TextInput, FlatList, Platform, ScrollView } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { colors as C, money } from '../../theme';
import { styles } from '../theme/styles';
import { SHORT, tick } from '../lib/format';
import { useStore } from '../../store';
import type { Txn } from '../../store';
import { Card, EmptyState, TxnRow, Text } from '../components/primitives';
import { AccountChips } from '../components/AccountPicker';
import { useDialog } from '../components/Dialog';

function TransactionsScreen({ back, openTxn }: any) {
  const { state, dispatch } = useStore();
  const dialog = useDialog();
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<'all' | 'expense' | 'income' | 'transfer'>('all');
  // null = every account; 'none' = only untagged (the backfill worklist)
  const [acctFilter, setAcctFilter] = useState<string | null>(null);
  // bulk assign: a set of selected ids, or null when not in assign mode
  const [picked, setPicked] = useState<Set<string> | null>(null);
  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const nameOf = (id: string | null) => state.categories.find((c) => c.id === id)?.name ?? '';
    return state.transactions.filter((t) => {
      if (filter !== 'all' && t.type !== filter) return false;
      if (acctFilter === 'none' && t.accountId) return false;
      if (acctFilter && acctFilter !== 'none' && t.accountId !== acctFilter && t.toAccountId !== acctFilter) return false;
      if (!q) return true;
      return (t.note + ' ' + nameOf(t.categoryId)).toLowerCase().includes(q);
    });
  }, [state.transactions, state.categories, query, filter, acctFilter]);

  const untaggedCount = state.transactions.filter((t) => !t.accountId).length;
  const inAssign = picked !== null;
  const togglePick = (id: string) => {
    tick();
    setPicked((prev) => {
      const n = new Set(prev ?? []);
      if (n.has(id)) n.delete(id); else n.add(id);
      return n;
    });
  };
  const assignPicked = (accountId: string) => {
    if (!picked || picked.size === 0) return;
    for (const id of picked) dispatch({ type: 'updateTransaction', id, patch: { accountId } });
    setPicked(null);
  };
  const del = (t: Txn) =>
    dialog(
      'Delete transaction?',
      `${t.type === 'income' ? '+' : '-'}RM${money(t.amount)}${t.note ? ' · ' + t.note : ''}`,
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Delete', style: 'destructive', onPress: () => dispatch({ type: 'deleteTransaction', id: t.id }) },
      ]
    );
  // group the (filtered) records by day, newest first, with per-day income/expense totals
  const days = useMemo(() => {
    const sorted = [...filtered].sort((a, b) => b.date - a.date);
    const groups: { key: string; ts: number; items: Txn[]; income: number; expense: number }[] = [];
    const idx: Record<string, number> = {};
    for (const t of sorted) {
      const d = new Date(t.date);
      const key = `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
      if (idx[key] == null) { idx[key] = groups.length; groups.push({ key, ts: t.date, items: [], income: 0, expense: 0 }); }
      const g = groups[idx[key]];
      g.items.push(t);
      // transfers show in the list but stay out of the day's in/out totals
      if (t.type === 'income') g.income += t.amount;
      else if (t.type === 'expense') g.expense += t.amount;
    }
    return groups;
  }, [filtered]);
  const [collapsed, setCollapsed] = useState<Set<string>>(new Set());
  const toggleDay = (key: string) => { tick(); setCollapsed((prev) => { const n = new Set(prev); if (n.has(key)) n.delete(key); else n.add(key); return n; }); };
  const WD = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const dayLabel = (ts: number) => {
    const d = new Date(ts); const now = new Date();
    const same = (a: Date, b: Date) => a.getDate() === b.getDate() && a.getMonth() === b.getMonth() && a.getFullYear() === b.getFullYear();
    const yest = new Date(now); yest.setDate(now.getDate() - 1);
    if (same(d, now)) return 'Today';
    if (same(d, yest)) return 'Yesterday';
    return `${WD[d.getDay()]}, ${d.getDate()} ${SHORT[d.getMonth()]}`;
  };
  const allCollapsed = days.length > 0 && days.every((d) => collapsed.has(d.key));
  const toggleAll = () => setCollapsed(allCollapsed ? new Set<string>() : new Set(days.map((d) => d.key)));
  return (
    <View style={styles.flex}>
      <View style={styles.subHeader}>
        <Pressable onPress={back} hitSlop={12} style={styles.backBtn}>
          <Ionicons name="chevron-back" size={22} color={C.ink} />
        </Pressable>
        <Text style={styles.subTitle}>All transactions</Text>
        {days.length > 0 ? (
          <Pressable onPress={toggleAll} hitSlop={12} style={styles.backBtn}>
            <MaterialCommunityIcons name={allCollapsed ? 'arrow-expand-vertical' : 'arrow-collapse-vertical'} size={20} color={C.primary} />
          </Pressable>
        ) : (
          <View style={{ width: 36 }} />
        )}
      </View>
      {state.transactions.length === 0 ? (
        <Card style={{ marginHorizontal: 18, paddingVertical: 8 }}>
          <EmptyState icon="receipt-outline" title="No transactions yet" sub="Income and expenses you log will appear here. Tap ＋ to add one." />
        </Card>
      ) : (
        <>
          <View style={styles.searchRow}>
            <Ionicons name="search" size={18} color={C.muted} />
            <TextInput
              value={query}
              onChangeText={setQuery}
              placeholder="Search note or category"
              placeholderTextColor={C.faint}
              style={styles.searchInput}
            />
            {query.length > 0 ? (
              <Pressable onPress={() => setQuery('')} hitSlop={8}>
                <Ionicons name="close-circle" size={18} color={C.faint} />
              </Pressable>
            ) : null}
          </View>
          <View style={styles.filterRow}>
            {(['all', 'expense', 'income', 'transfer'] as const).map((f) => (
              <Pressable key={f} onPress={() => setFilter(f)} style={[styles.filterChip, filter === f && styles.filterChipOn]}>
                <Text style={[styles.filterChipT, filter === f && { color: C.primary }]}>
                  {f === 'all' ? 'All' : f === 'expense' ? 'Expenses' : f === 'income' ? 'Income' : 'Transfers'}
                </Text>
              </Pressable>
            ))}
          </View>

          {/* Accounts are user-defined and unbounded, so this row scrolls rather
              than sharing the fixed row above. The wrapper owns the margin and
              the content container the vertical padding: a horizontal ScrollView
              in a flex column has no height of its own, and the chips carry a
              downward shadow that gets clipped without that slack. */}
          {state.assetAccounts.length > 0 ? (
            <View style={{ marginBottom: 6 }}>
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={{ gap: 8, paddingHorizontal: 18, paddingVertical: 6, alignItems: 'center' }}
                keyboardShouldPersistTaps="handled"
              >
                <Pressable onPress={() => setAcctFilter(null)} style={[styles.filterChip, !acctFilter && styles.filterChipOn]}>
                  <Text style={[styles.filterChipT, !acctFilter && { color: C.primary }]}>All accounts</Text>
                </Pressable>
                {untaggedCount > 0 ? (
                  <Pressable onPress={() => setAcctFilter('none')} style={[styles.filterChip, acctFilter === 'none' && styles.filterChipOn]}>
                    <Text style={[styles.filterChipT, acctFilter === 'none' && { color: C.primary }]}>Unassigned · {untaggedCount}</Text>
                  </Pressable>
                ) : null}
                {state.assetAccounts.filter((a) => !a.archived).map((a) => (
                  <Pressable key={a.id} onPress={() => setAcctFilter(a.id)} style={[styles.filterChip, acctFilter === a.id && styles.filterChipOn]}>
                    <Text style={[styles.filterChipT, acctFilter === a.id && { color: C.primary }]}>{a.name}</Text>
                  </Pressable>
                ))}
              </ScrollView>
            </View>
          ) : null}

          {/* Bulk assign — the only practical way to backfill history. */}
          {state.assetAccounts.length > 0 && filtered.length > 0 ? (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 18, marginBottom: 10 }}>
              <Pressable onPress={() => { tick(); setPicked(inAssign ? null : new Set()); }}>
                <Text style={{ color: C.primary, fontWeight: '700', fontSize: 13 }}>
                  {inAssign ? 'Cancel' : 'Select & assign'}
                </Text>
              </Pressable>
              {inAssign ? (
                <>
                  <Pressable onPress={() => { tick(); setPicked(new Set(filtered.map((t) => t.id))); }}>
                    <Text style={{ color: C.primary, fontWeight: '700', fontSize: 13 }}>Select all {filtered.length}</Text>
                  </Pressable>
                  <View style={styles.flex} />
                  <Text style={{ color: C.muted, fontWeight: '700', fontSize: 12.5 }}>{picked?.size ?? 0} picked</Text>
                </>
              ) : null}
            </View>
          ) : null}

          {inAssign && (picked?.size ?? 0) > 0 ? (
            <View style={{ paddingHorizontal: 18, marginBottom: 10 }}>
              <Text style={[styles.fieldLabel, { marginTop: 0 }]}>Assign {picked?.size} to</Text>
              <AccountChips value={null} onChange={(id) => { if (id) assignPicked(id); }} />
            </View>
          ) : null}
          {filtered.length === 0 ? (
            <Text style={styles.subHint}>No matching transactions.</Text>
          ) : (
            <FlatList
              data={days}
              keyExtractor={(d) => d.key}
              contentContainerStyle={{ paddingHorizontal: 18, paddingBottom: 130 }}
              showsVerticalScrollIndicator={false}
              initialNumToRender={8}
              maxToRenderPerBatch={8}
              windowSize={11}
              removeClippedSubviews={Platform.OS === 'android'}
              keyboardShouldPersistTaps="handled"
              renderItem={({ item: g }) => {
                const open = !collapsed.has(g.key);
                const net = g.income - g.expense;
                const netColor = net > 0 ? C.positive : net < 0 ? C.inkSoft : C.muted;
                return (
                  <View style={{ marginBottom: 12 }}>
                    <Pressable onPress={() => toggleDay(g.key)} style={styles.dayHeader}>
                      <Ionicons name={open ? 'chevron-down' : 'chevron-forward'} size={15} color={C.muted} />
                      <Text style={styles.dayHeaderT}>{dayLabel(g.ts)}</Text>
                      <Text style={styles.dayCount}>{g.items.length}</Text>
                      <View style={styles.flex} />
                      <Text style={[styles.daySum, { color: netColor }]}>{net > 0 ? '+' : net < 0 ? '−' : ''}RM{money(Math.abs(net))}</Text>
                    </Pressable>
                    {open ? (
                      <Card>
                        {g.items.map((t, i) => {
                          const on = picked?.has(t.id) ?? false;
                          return (
                            <View key={t.id}>
                              {i > 0 ? <View style={styles.txnSep} /> : null}
                              <Pressable
                                onPress={() => (inAssign ? togglePick(t.id) : openTxn(t.id))}
                                onLongPress={() => (inAssign ? undefined : del(t))}
                                delayLongPress={280}
                                style={{ flexDirection: 'row', alignItems: 'center' }}
                              >
                                {inAssign ? (
                                  <Ionicons
                                    name={on ? 'checkbox' : 'square-outline'}
                                    size={20}
                                    color={on ? C.primary : C.faint}
                                    style={{ marginRight: 10 }}
                                  />
                                ) : null}
                                <View style={styles.flex}>
                                  <TxnRow t={t} categories={state.categories} accounts={state.assetAccounts} />
                                </View>
                              </Pressable>
                            </View>
                          );
                        })}
                      </Card>
                    ) : null}
                  </View>
                );
              }}
            />
          )}
        </>
      )}
    </View>
  );
}

export { TransactionsScreen };
