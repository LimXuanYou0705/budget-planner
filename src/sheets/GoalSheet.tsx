import React, { useState, useEffect } from 'react';
import { View, Pressable, TextInput, ScrollView, Switch } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { LinearGradient } from 'expo-linear-gradient';
import { colors as C, gradient as G, tint, PALETTE, ICONS } from '../../theme';
import { styles } from '../theme/styles';
import { parseNonNeg } from '../lib/format';
import { useStore, newId, recordsInGoal } from '../../store';
import { Text, GButton } from '../components/primitives';
import { SheetShell, AmountField } from '../components/inputs';
import { useDialog } from '../components/Dialog';

function GoalSheet({ sheet, onClose }: { sheet: { open: boolean; editId?: string }; onClose: () => void }) {
  const { state, dispatch } = useStore();
  const dialog = useDialog();
  const editing = sheet.editId ? state.goals.find((g) => g.id === sheet.editId) : null;
  const [name, setName] = useState('');
  const [target, setTarget] = useState('');
  const [saved, setSaved] = useState('');
  const [monthly, setMonthly] = useState('');
  const [icon, setIcon] = useState('piggy-bank');
  const [color, setColor] = useState<string>(PALETTE[5]);
  const [kind, setKind] = useState<'savings' | 'sinking'>('savings');
  const [excluded, setExcluded] = useState(false);
  const [note, setNote] = useState('');

  useEffect(() => {
    if (sheet.open) {
      setName(editing?.name ?? '');
      setTarget(editing ? String(editing.target / 100) : '');
      setSaved(editing ? String(editing.saved / 100) : '');
      setMonthly(editing && editing.monthlyTarget ? String(editing.monthlyTarget / 100) : '');
      setIcon(editing?.icon ?? 'piggy-bank');
      setColor(editing?.color ?? PALETTE[5]);
      setKind(editing?.kind ?? 'savings');
      setExcluded(editing?.excluded ?? false);
      setNote(editing?.note ?? '');
    }
  }, [sheet.open]);

  const nameOk = name.trim().length > 0 && name.trim().length <= 40;
  const targetSen = parseNonNeg(target); // 0 = open-ended goal (no fixed target)
  const save = () => {
    if (!nameOk) return;
    const savedSen = parseNonNeg(saved);
    const monthlySen = parseNonNeg(monthly) || 0;
    if (editing) dispatch({ type: 'updateGoal', id: editing.id, patch: { name: name.trim(), note: note.trim(), target: targetSen, monthlyTarget: monthlySen, saved: savedSen, icon, color, kind, excluded } });
    else dispatch({ type: 'addGoal', goal: { id: newId(), name: name.trim(), note: note.trim(), target: targetSen, monthlyTarget: monthlySen, saved: savedSen, icon, color, kind, archived: false, excluded } });
    onClose();
  };
  const used = editing ? recordsInGoal(state, editing.id) : 0;

  // Savings records behind this goal make it undeletable: their transactions are
  // paired to them, and removing the goal would strand every one. Archiving hides
  // it from the pickers while its balance stays counted — the money is still yours.
  const archive = () => {
    if (!editing) return;
    dialog(
      'Archive goal?',
      `"${editing.name}" stops being offered when you set money aside or pay a fund out. Its ${used} record${used === 1 ? '' : 's'} and its balance stay exactly as they are, and you can restore it any time from Profile.`,
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Archive', style: 'destructive', onPress: () => { dispatch({ type: 'updateGoal', id: editing.id, patch: { archived: true } }); onClose(); } },
      ],
    );
  };

  const remove = () => {
    if (!editing) return;
    dialog('Delete goal?', `"${editing.name}" will be removed. Nothing has been saved into it, so nothing else changes.`, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: () => { dispatch({ type: 'deleteGoal', id: editing.id }); onClose(); } },
    ]);
  };

  const restore = () => {
    if (!editing) return;
    dispatch({ type: 'updateGoal', id: editing.id, patch: { archived: false } });
    onClose();
  };


  return (
    <SheetShell visible={sheet.open} onClose={onClose}>
      <Text style={styles.sheetTitle}>{editing ? 'Edit goal' : 'New goal'}</Text>

      <View style={[styles.seg, { marginTop: 16 }]}>
        {([['savings', 'Savings'], ['sinking', 'Sinking fund']] as const).map(([k, label]) => (
          <Pressable key={k} style={styles.segItem} onPress={() => setKind(k)}>
            {kind === k ? (
              <LinearGradient colors={G.primary} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={styles.segActive}>
                <Text style={styles.segActiveT}>{label}</Text>
              </LinearGradient>
            ) : (
              <View style={styles.segIdle}><Text style={styles.segIdleT}>{label}</Text></View>
            )}
          </Pressable>
        ))}
      </View>

      {/* The two behave identically in the maths — what differs is what the
          balance MEANS, so spell it out rather than leaving it to the label. */}
      <View style={{ backgroundColor: C.bg, borderRadius: 14, borderWidth: 1, borderColor: C.line, padding: 14, marginTop: 12 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 6 }}>
          <Ionicons name={kind === 'savings' ? 'trending-up' : 'calendar-outline'} size={15} color={kind === 'savings' ? C.positive : C.primary} />
          <Text style={{ fontWeight: '800', fontSize: 13, color: C.ink }}>
            {kind === 'savings' ? 'Money you intend to keep' : 'Money already promised to a bill'}
          </Text>
        </View>
        <Text style={{ color: C.muted, fontWeight: '600', fontSize: 12.5, lineHeight: 18 }}>
          {kind === 'savings'
            ? 'Builds up over time and stays yours — an emergency fund, a house deposit, general savings. The balance is wealth.'
            : 'Set aside monthly for a known future cost — road tax, insurance, Raya, servicing. You spend it when the bill lands, then start again. The balance is committed, not spare.'}
        </Text>
      </View>

      <Text style={styles.fieldLabel}>Name</Text>
      <TextInput value={name} onChangeText={setName} placeholder={kind === 'savings' ? 'e.g. Emergency Fund' : 'e.g. Road tax'} placeholderTextColor={C.faint} style={styles.field} maxLength={48} />
      {name.trim().length > 40 ? <Text style={styles.errText}>Keep the name under 40 characters.</Text> : null}

      <Text style={styles.fieldLabel}>Note · optional</Text>
      <TextInput
        value={note}
        onChangeText={setNote}
        placeholder={kind === 'savings' ? 'e.g. 3 months of expenses' : 'e.g. Renews every January'}
        placeholderTextColor={C.faint}
        style={styles.field}
        maxLength={80}
      />

      <Text style={styles.fieldLabel}>Target · optional</Text>
      <AmountField value={target} onChangeText={setTarget} label="Target amount" />

      <Text style={styles.fieldLabel}>Monthly goal · how much to save each month</Text>
      <AmountField value={monthly} onChangeText={setMonthly} label="Monthly goal" />

      <Text style={styles.fieldLabel}>Saved so far</Text>
      <AmountField value={saved} onChangeText={setSaved} label="Saved so far" />

      <Text style={styles.fieldLabel}>Icon</Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingVertical: 2 }} keyboardShouldPersistTaps="handled">
        {ICONS.map((ic) => (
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

      {/* Money you're saving into but can't get at — EPF, a locked deposit. It
          keeps its balance and its history; it just stops being part of the
          figure you reconcile against your accounts, which should only ever be
          money you could really move. */}
      <View style={[styles.histRow, { marginTop: 20, alignItems: 'flex-start' }]}>
        <View style={[styles.rowIc, { backgroundColor: tint(excluded ? C.warn : C.positive, '18'), marginRight: 0 }]}>
          <Ionicons name={excluded ? 'lock-closed-outline' : 'wallet-outline'} size={18} color={excluded ? C.warn : C.positive} />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={styles.histMonth}>Counts as available</Text>
          <Text style={[styles.histSub, { lineHeight: 16 }]}>
            {excluded
              ? "Tracked and totalled, but left out of computed assets — you can't spend it yet."
              : 'Part of what the app says you hold. Turn off for money you can’t reach, like EPF.'}
          </Text>
        </View>
        <Switch
          value={!excluded}
          onValueChange={(v) => setExcluded(!v)}
          trackColor={{ true: C.primary, false: C.line }}
          thumbColor="#fff"
        />
      </View>

      <View style={{ marginTop: 22 }}>
        <GButton label={editing ? 'Save goal' : 'Create goal'} icon="checkmark" onPress={save} disabled={!nameOk} />
      </View>
      {/* Archived, in use, or clean — three different things you can do here, and
          only one of them is ever the right one. */}
      {editing && editing.archived ? (
        <Pressable onPress={restore} style={styles.deleteBtn}>
          <Ionicons name="refresh-outline" size={18} color={C.primary} />
          <Text style={[styles.deleteT, { color: C.primary }]}>Restore goal</Text>
        </Pressable>
      ) : editing && used > 0 ? (
        <>
          <Pressable onPress={archive} style={styles.deleteBtn}>
            <Ionicons name="archive-outline" size={18} color={C.warn} />
            <Text style={[styles.deleteT, { color: C.warn }]}>Archive goal</Text>
          </Pressable>
          <Text style={{ color: C.faint, fontWeight: '600', fontSize: 11.5, textAlign: 'center', marginTop: 2, lineHeight: 17 }}>
            {used} saving record{used === 1 ? '' : 's'} sit{used === 1 ? 's' : ''} behind this goal. Deleting it would strand the transactions paired to them.
          </Text>
        </>
      ) : editing ? (
        <Pressable onPress={remove} style={styles.deleteBtn}>
          <Ionicons name="trash-outline" size={18} color={C.danger} />
          <Text style={styles.deleteT}>Delete goal</Text>
        </Pressable>
      ) : null}
    </SheetShell>
  );
}

export { GoalSheet };
