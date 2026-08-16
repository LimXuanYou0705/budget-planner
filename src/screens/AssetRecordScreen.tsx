import React, { useState, useEffect, useMemo } from 'react';
import { View, ScrollView, Pressable, TextInput } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { colors as C, money, tint } from '../../theme';
import { styles } from '../theme/styles';
import { parseNonNeg, tick, monthKey } from '../lib/format';
import { useKeepScroll } from '../lib/keepScroll';
import { useStore, newId, sortedAssetRecords, latestAssetRecord, goalsSavedTotal, totalLeftToSpend } from '../../store';
import type { AssetAccount } from '../../store';
import { Text, Card, GButton, PressableScale, EmptyState } from '../components/primitives';
import { AmountField, DateField } from '../components/inputs';
import { useDialog } from '../components/Dialog';

const noonToday = () => { const n = new Date(); return new Date(n.getFullYear(), n.getMonth(), n.getDate(), 12, 0, 0, 0).getTime(); };
const endOfToday = () => { const n = new Date(); return new Date(n.getFullYear(), n.getMonth(), n.getDate(), 23, 59, 59, 999).getTime(); };

// Create or edit one dated snapshot of what you own. This is a full screen rather
// than a sheet because a dozen accounts, each opening the calculator pad, is far
// too cramped inside a bottom sheet.
function AssetRecordScreen({ go, recordId, openAccount }: any) {
  // Editing an account from inside the form unmounts this screen; coming back
  // should land on the row you were filling in, not the top of the form.
  const keep = useKeepScroll(`assetRecord:${recordId ?? 'new'}`);
  const { state, dispatch } = useStore();
  const dialog = useDialog();
  const editing = recordId ? state.assetRecords.find((r) => r.id === recordId) : null;

  const [name, setName] = useState('');
  const [date, setDate] = useState<number>(Date.now());
  // amounts are RM strings while editing (the house convention), keyed by account id
  const [amounts, setAmounts] = useState<Record<string, string>>({});
  // which accounts this record covers. Absence is meaningful — an account that
  // didn't exist yet must not show up as RM 0 in an old record.
  const [included, setIncluded] = useState<string[]>([]);
  const [prefilledFrom, setPrefilledFrom] = useState<string | null>(null);
  const [showOthers, setShowOthers] = useState(false);

  useEffect(() => {
    if (editing) {
      setName(editing.name);
      setDate(editing.date);
      setIncluded(editing.balances.map((b) => b.accountId));
      const seed: Record<string, string> = {};
      for (const b of editing.balances) seed[b.accountId] = String(b.amount / 100);
      setAmounts(seed);
      setPrefilledFrom(null);
    } else {
      const live = state.assetAccounts.filter((a) => !a.archived);
      const prev = latestAssetRecord(state);
      const seed: Record<string, string> = {};
      if (prev) for (const b of prev.balances) seed[b.accountId] = String(b.amount / 100);
      setName('');
      // noon, like a calendar pick — a record's date is a day marker, and
      // balances count flows from the day AFTER it
      setDate(noonToday());
      setIncluded(live.map((a) => a.id));
      setAmounts(seed);
      setPrefilledFrom(prev ? prev.name : null);
    }
  }, [recordId]);

  const accountById = useMemo(() => new Map(state.assetAccounts.map((a) => [a.id, a])), [state.assetAccounts]);
  const includedSet = useMemo(() => new Set(included), [included]);

  const total = included.reduce((a, id) => a + parseNonNeg(amounts[id] ?? ''), 0);
  const nameOk = name.trim().length > 0 && name.trim().length <= 40;

  const setAmt = (id: string, v: string) => setAmounts((p) => ({ ...p, [id]: v }));
  const addAccount = (id: string) => { tick(); setIncluded((p) => (p.includes(id) ? p : [...p, id])); };
  const dropAccount = (id: string) => { tick(); setIncluded((p) => p.filter((x) => x !== id)); };

  // The record this one can copy its figures from: the most recent one on or
  // before the chosen date, so backdating pulls the right numbers.
  const copySource = sortedAssetRecords(state).find((r) => r.id !== recordId && r.date <= date) ?? null;
  const copyFrom = () => {
    if (!copySource) return;
    tick();
    const seed: Record<string, string> = { ...amounts };
    for (const b of copySource.balances) seed[b.accountId] = String(b.amount / 100);
    setAmounts(seed);
    setIncluded((p) => [...new Set([...p, ...copySource.balances.map((b) => b.accountId)])]);
    setPrefilledFrom(copySource.name);
  };

  const save = () => {
    if (!nameOk || included.length === 0) return;
    const balances = included.map((id) => ({ accountId: id, amount: parseNonNeg(amounts[id] ?? '') }));
    // Never let a record sit in the future — it would anchor every account's
    // balance ahead of today and swallow transactions that come after it. The
    // picker already prevents this; this guards the screen being left open past
    // midnight, or a clock that moved while it was open.
    const safeDate = Math.min(date, endOfToday());
    // Freeze what the app believes right now, for the month this record is dated
    // in — both figures move over time and can't be recomputed for a past date.
    const computedSaved = goalsSavedTotal(state);
    // every month's leftover, not just this record's month — it must match the
    // headline the reconciliation compares against
    const computedLeft = totalLeftToSpend(state);
    if (editing) {
      // createdAt is never re-stamped — it is the tiebreak between two records
      // that share a date, so editing must not reshuffle the history.
      dispatch({ type: 'updateAssetRecord', id: editing.id, patch: { name: name.trim(), date: safeDate, balances, computedSaved, computedLeft } });
    } else {
      dispatch({
        type: 'addAssetRecord',
        record: { id: newId(), name: name.trim(), date: safeDate, createdAt: Date.now(), computedSaved, computedLeft, balances },
      });
    }
    go('assets');
  };

  const remove = () => {
    if (!editing) return;
    dialog('Delete record?', `"${editing.name}" will be removed from your history.`, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: () => { dispatch({ type: 'deleteAssetRecord', id: editing.id }); go('assets'); } },
    ]);
  };

  // One editable line per account in this record, grouped under its category.
  const renderLine = (acc: AssetAccount) => (
    <View key={acc.id} style={{ marginBottom: 10 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 6 }}>
        <Text style={[styles.rowName, { flex: 1 }]} numberOfLines={1}>
          {acc.name}
          {acc.archived ? <Text style={styles.recSub}>  archived</Text> : null}
        </Text>
        <Pressable onPress={() => dropAccount(acc.id)} hitSlop={10}>
          <Ionicons name="close-circle" size={18} color={C.faint} />
        </Pressable>
      </View>
      <AmountField value={amounts[acc.id] ?? ''} onChangeText={(v) => setAmt(acc.id, v)} label={acc.name} />
    </View>
  );

  const groups = state.assetCategories
    .map((cat) => ({ cat, accs: state.assetAccounts.filter((a) => a.categoryId === cat.id && includedSet.has(a.id)) }))
    .filter((g) => g.accs.length > 0);
  // Balances kept from an account that was later deleted. Never dropped, or the
  // record's total would silently change.
  const orphans = included.filter((id) => !accountById.has(id));
  const others = state.assetAccounts.filter((a) => !includedSet.has(a.id) && !a.archived);
  const othersArchived = state.assetAccounts.filter((a) => !includedSet.has(a.id) && a.archived);

  return (
    <View style={styles.flex}>
      <View style={styles.subHeader}>
        <Pressable onPress={() => go('assets')} hitSlop={12} style={styles.backBtn}>
          <Ionicons name="chevron-back" size={22} color={C.ink} />
        </Pressable>
        <Text style={styles.subTitle}>{editing ? 'Edit record' : 'New record'}</Text>
        {editing ? (
          <Pressable onPress={remove} hitSlop={12} style={styles.backBtn}>
            <Ionicons name="trash-outline" size={20} color={C.danger} />
          </Pressable>
        ) : (
          <View style={{ width: 36 }} />
        )}
      </View>

      <ScrollView {...keep.bind} style={styles.flex} contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
        {/* Details sit on a card so the inputs (which use the page background
            colour) actually read as inputs rather than blending in. */}
        <Card style={{ marginTop: 6 }}>
          <Text style={[styles.fieldLabel, { marginTop: 0 }]}>Name</Text>
          <TextInput value={name} onChangeText={setName} placeholder="e.g. End of June" placeholderTextColor={C.faint} style={styles.field} maxLength={48} />
          {name.trim().length > 40 ? <Text style={styles.errText}>Keep the name under 40 characters.</Text> : null}

          <Text style={styles.fieldLabel}>As of</Text>
          <DateField value={date} onChange={setDate} />

          {prefilledFrom ? (
            <Text style={{ color: C.muted, fontWeight: '600', fontSize: 12, marginTop: 12 }}>Prefilled from “{prefilledFrom}” — update what changed.</Text>
          ) : null}
          {/* Offered when the date points at a different record than the one already
              copied in, so backdating can pull the right figures without silently
              overwriting anything the user has typed. */}
          {copySource && copySource.name !== prefilledFrom ? (
            <Pressable onPress={copyFrom} style={{ alignSelf: 'flex-start', marginTop: 10 }}>
              <Text style={{ color: C.primary, fontWeight: '700', fontSize: 13 }}>Copy amounts from “{copySource.name}”</Text>
            </Pressable>
          ) : null}
        </Card>

        {state.assetAccounts.length === 0 ? (
          <Card style={{ paddingVertical: 8, marginTop: 18 }}>
            <EmptyState
              icon="briefcase-outline"
              title="No accounts yet"
              sub="Add the places you keep money first — Maybank, Touch 'n Go, cash — then record their balances here."
            />
          </Card>
        ) : null}

        {/* One card per category, with its running total in the header — mirrors
            the Computed tab, and gives the amount fields a surface to sit on so
            they don't disappear into the page background. */}
        {groups.map(({ cat, accs }) => {
          const catTotal = accs.reduce((a, x) => a + parseNonNeg(amounts[x.id] ?? ''), 0);
          return (
            <Card key={cat.id} style={{ marginTop: 16 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                <View style={[styles.rowIc, { backgroundColor: tint(cat.color, '22'), marginRight: 0 }]}>
                  <MaterialCommunityIcons name={cat.icon as any} size={18} color={cat.color} />
                </View>
                <Text style={[styles.cardTitle, { flex: 1, marginBottom: 0 }]} numberOfLines={1}>{cat.name}</Text>
                <Text style={styles.histAmt}>RM{money(catTotal)}</Text>
              </View>
              <View style={{ marginTop: 14 }}>{accs.map(renderLine)}</View>
            </Card>
          );
        })}

        {orphans.length > 0 ? (
          <Card style={{ marginTop: 16 }}>
            <Text style={[styles.cardTitle, { marginBottom: 14 }]}>Removed accounts</Text>
            {orphans.map((id) => (
              <View key={id} style={{ marginBottom: 10 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 6 }}>
                  <Text style={[styles.rowName, { flex: 1, color: C.muted }]}>(removed account)</Text>
                  <Pressable onPress={() => dropAccount(id)} hitSlop={10}>
                    <Ionicons name="close-circle" size={18} color={C.faint} />
                  </Pressable>
                </View>
                <AmountField value={amounts[id] ?? ''} onChangeText={(v) => setAmt(id, v)} label="Removed account" />
              </View>
            ))}
          </Card>
        ) : null}

        {others.length + othersArchived.length > 0 ? (
          <Pressable onPress={() => { tick(); setShowOthers((v) => !v); }} style={[styles.dayHeader, { marginTop: 12 }]}>
            <Ionicons name={showOthers ? 'chevron-down' : 'chevron-forward'} size={15} color={C.muted} />
            <Text style={styles.dayHeaderT}>Not in this record</Text>
            <Text style={styles.dayCount}>{others.length + othersArchived.length}</Text>
          </Pressable>
        ) : null}
        {showOthers
          ? [...others, ...othersArchived].map((a) => (
              <PressableScale key={a.id} onPress={() => addAccount(a.id)} style={[styles.row, { marginBottom: 8 }]}>
                <View style={styles.rowL}>
                  <Ionicons name="add-circle-outline" size={20} color={C.primary} style={{ marginRight: 10 }} />
                  <Text style={styles.rowName}>
                    {a.name}
                    {a.archived ? <Text style={styles.recSub}>  archived</Text> : null}
                  </Text>
                </View>
              </PressableScale>
            ))
          : null}

        <Card style={{ marginTop: 22 }}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
            <Text style={styles.savTotLabel}>TOTAL</Text>
            <Text style={styles.savTotBig}>RM{money(total)}</Text>
          </View>
          <Text style={{ color: C.muted, fontWeight: '600', fontSize: 12, marginTop: 2 }}>
            across {included.length} account{included.length === 1 ? '' : 's'}
          </Text>
        </Card>

        <View style={{ marginTop: 16 }}>
          <GButton label={editing ? 'Save changes' : 'Save record'} icon="checkmark" onPress={save} disabled={!nameOk || included.length === 0} />
        </View>
        {state.assetAccounts.length > 0 ? (
          <Pressable onPress={() => openAccount()} style={{ alignSelf: 'center', marginTop: 14 }}>
            <Text style={{ color: C.primary, fontWeight: '700', fontSize: 13.5 }}>+ Add another account</Text>
          </Pressable>
        ) : null}
      </ScrollView>
    </View>
  );
}

export { AssetRecordScreen };
