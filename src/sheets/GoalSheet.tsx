import React, { useState, useEffect } from 'react';
import { View, Pressable, TextInput, ScrollView } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { LinearGradient } from 'expo-linear-gradient';
import { colors as C, gradient as G, tint, PALETTE, ICONS } from '../../theme';
import { styles } from '../theme/styles';
import { parseNonNeg } from '../lib/format';
import { useStore, newId } from '../../store';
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

  useEffect(() => {
    if (sheet.open) {
      setName(editing?.name ?? '');
      setTarget(editing ? String(editing.target / 100) : '');
      setSaved(editing ? String(editing.saved / 100) : '');
      setMonthly(editing && editing.monthlyTarget ? String(editing.monthlyTarget / 100) : '');
      setIcon(editing?.icon ?? 'piggy-bank');
      setColor(editing?.color ?? PALETTE[5]);
      setKind(editing?.kind ?? 'savings');
    }
  }, [sheet.open]);

  const nameOk = name.trim().length > 0 && name.trim().length <= 40;
  const targetSen = parseNonNeg(target); // 0 = open-ended goal (no fixed target)
  const save = () => {
    if (!nameOk) return;
    const savedSen = parseNonNeg(saved);
    const monthlySen = parseNonNeg(monthly) || 0;
    if (editing) dispatch({ type: 'updateGoal', id: editing.id, patch: { name: name.trim(), target: targetSen, monthlyTarget: monthlySen, saved: savedSen, icon, color, kind } });
    else dispatch({ type: 'addGoal', goal: { id: newId(), name: name.trim(), target: targetSen, monthlyTarget: monthlySen, saved: savedSen, icon, color, kind } });
    onClose();
  };
  const remove = () => {
    if (!editing) return;
    dialog('Delete goal?', `"${editing.name}" will be removed.`, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: () => { dispatch({ type: 'deleteGoal', id: editing.id }); onClose(); } },
    ]);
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

      <View style={{ marginTop: 22 }}>
        <GButton label={editing ? 'Save goal' : 'Create goal'} icon="checkmark" onPress={save} disabled={!nameOk} />
      </View>
      {editing ? (
        <Pressable onPress={remove} style={styles.deleteBtn}>
          <Ionicons name="trash-outline" size={18} color={C.danger} />
          <Text style={styles.deleteT}>Delete goal</Text>
        </Pressable>
      ) : null}
    </SheetShell>
  );
}

export { GoalSheet };
