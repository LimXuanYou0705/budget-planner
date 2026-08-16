import React, { useState, useMemo } from 'react';
import { View, Pressable, TextInput, FlatList, Platform, ScrollView } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { colors as C, money } from '../../theme';
import { styles } from '../theme/styles';
import { SHORT, tick } from '../lib/format';
import { useKeepScroll } from '../lib/keepScroll';
import { useStore, goalByTxn } from '../../store';
import type { Txn } from '../../store';
import { Card, EmptyState, TxnRow, Text } from '../components/primitives';
import { AccountChips } from '../components/AccountPicker';
import { TypeFilter, AccountFilter, matchesType, matchesAccount } from '../components/TxnFilters';
import type { TxnFilter, AcctFilter } from '../components/TxnFilters';
import { useDialog } from '../components/Dialog';

function TransactionsScreen({ back, openTxn, initialAccount }: any) {
  // Unmounted the moment you back out, so its position has to be remembered
  // somewhere that outlives it.
  const keep = useKeepScroll('transactions');
  const { state, dispatch } = useStore();
  const dialog = useDialog();
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<TxnFilter>('all');
  // Seeded from whoever opened the screen — e.g. tapping an account in Assets.
  const [acctFilter, setAcctFilter] = useState<AcctFilter>(initialAccount ?? null);
  // bulk assign: a set of selected ids, or null when not in assign mode
  const [picked, setPicked] = useState<Set<string> | null>(null);
  // Three lists, not one. Each chip row counts against everything in scope with
  // the OTHER row applied, so its number answers "what do I get if I tap this?"
  // rather than collapsing to zero the moment anything is picked.
  const searched = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return state.transactions;
    const nameOf = (id: string | null) => state.categories.find((c) => c.id === id)?.name ?? '';
    return state.transactions.filter((t) => (t.note + ' ' + nameOf(t.categoryId)).toLowerCase().includes(q));
  }, [state.transactions, state.categories, query]);
  const typePool = useMemo(() => searched.filter((t) => matchesAccount(t, acctFilter)), [searched, acctFilter]);
  const acctPool = useMemo(() => searched.filter((t) => matchesType(t, filter)), [searched, filter]);
  const filtered = useMemo(() => typePool.filter((t) => matchesType(t, filter)), [typePool, filter]);

  // txnId -> the goal it belongs to, so a 'save' or a fund payment can say
  // which one on its row. Built once for the list, not per row.
  const goalOf = useMemo(() => goalByTxn(state), [state.savings, state.goals]);
  const inAssign = picked !== null;
  const togglePick = (id: string) => {
    tick();
    setPicked((prev) => {
      const n = new Set(prev ?? []);
      if (n.has(id)) n.delete(id); else n.add(id);
      return n;
    });
  };
  // The same rule the Add form enforces: a transfer needs two different accounts.
  // Assigning "from" to a transfer that already moves money INTO that account
  // would leave it sending money to itself — which the form refuses to let you
  // create, so bulk assign must refuse to create it too.
  const blocked = (t: Txn, accountId: string) => t.type === 'transfer' && t.toAccountId === accountId;
  const assignPicked = (accountId: string) => {
    if (!picked || picked.size === 0) return;
    const chosen = state.transactions.filter((t) => picked.has(t.id));
    const ok = chosen.filter((t) => !blocked(t, accountId));
    const bad = chosen.length - ok.length;
    const name = state.assetAccounts.find((a) => a.id === accountId)?.name ?? 'that account';
    const apply = () => {
      for (const t of ok) dispatch({ type: 'updateTransaction', id: t.id, patch: { accountId } });
      setPicked(null);
    };
    if (ok.length === 0) {
      dialog('Can’t assign these', `Every transfer you picked already moves money into ${name}, and a transfer can't have the same account on both sides.`);
      return;
    }
    if (bad > 0) {
      dialog(
        'Some can’t be assigned',
        `${bad} transfer${bad === 1 ? '' : 's'} already move money into ${name}, and a transfer can't have the same account on both sides.`,
        [
          { text: 'Cancel', style: 'cancel' },
          { text: `Assign the other ${ok.length}`, onPress: apply },
        ],
      );
      return;
    }
    apply();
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
          <TypeFilter value={filter} onChange={setFilter} pool={typePool} />
          <AccountFilter value={acctFilter} onChange={setAcctFilter} pool={acctPool} />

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
              // keep supplies ref/onScroll/onContentSizeChange AND
              // initialNumToRender: a virtualised list has to render enough rows
              // for the saved offset to exist before it can scroll back to it.
              {...keep.bind}
              initialNumToRender={keep.initialNumToRender}
              data={days}
              keyExtractor={(d) => d.key}
              contentContainerStyle={{ paddingHorizontal: 18, paddingBottom: 130 }}
              showsVerticalScrollIndicator={false}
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
                                  <TxnRow t={t} categories={state.categories} accounts={state.assetAccounts} goalOf={goalOf} />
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
