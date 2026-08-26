import React, { useState, useEffect } from 'react';
import { View, Pressable, TextInput } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { LinearGradient } from 'expo-linear-gradient';
import { colors as C, gradient as G } from '../../theme';
import { styles } from '../theme/styles';
import { parseNonNeg } from '../lib/format';
import { DEFAULT_GOAL_ICON } from '../lib/icons';
import { DEFAULT_GOAL_COLOR } from '../lib/colors';
import { ColorField, ColorPickerSheet } from '../components/ColorPickerSheet';
import { useStore, newId } from '../../store';
import { Text, GButton } from '../components/primitives';
import { SheetShell, AmountField } from '../components/inputs';
import { IconField, IconPickerSheet } from '../components/IconPickerSheet';
import { useDialog } from '../components/Dialog';

function GoalSheet({ sheet, onClose }: { sheet: { open: boolean; editId?: string }; onClose: () => void }) {
  const { state, dispatch } = useStore();
  const dialog = useDialog();
  const editing = sheet.editId ? state.goals.find((g) => g.id === sheet.editId) : null;
  const [name, setName] = useState('');
  const [target, setTarget] = useState('');
  const [saved, setSaved] = useState('');
  const [monthly, setMonthly] = useState('');
  const [icon, setIcon] = useState<string>(DEFAULT_GOAL_ICON);
  const [iconOpen, setIconOpen] = useState(false);
  const [color, setColor] = useState<string>(DEFAULT_GOAL_COLOR);
  const [colorOpen, setColorOpen] = useState(false);
  const [kind, setKind] = useState<'savings' | 'sinking'>('savings');

  useEffect(() => {
    if (sheet.open) {
      setName(editing?.name ?? '');
      setTarget(editing ? String(editing.target / 100) : '');
      setSaved(editing ? String(editing.saved / 100) : '');
      setMonthly(editing && editing.monthlyTarget ? String(editing.monthlyTarget / 100) : '');
      setIcon(editing?.icon ?? DEFAULT_GOAL_ICON);
      setColor(editing?.color ?? DEFAULT_GOAL_COLOR);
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

      <Text style={styles.fieldLabel}>Name</Text>
      <TextInput value={name} onChangeText={setName} placeholder="e.g. Emergency Fund" placeholderTextColor={C.faint} style={styles.field} maxLength={48} />
      {name.trim().length > 40 ? <Text style={styles.errText}>Keep the name under 40 characters.</Text> : null}

      <Text style={styles.fieldLabel}>Target · optional</Text>
      <AmountField value={target} onChangeText={setTarget} label="Target amount" />

      <Text style={styles.fieldLabel}>Monthly goal · how much to save each month</Text>
      <AmountField value={monthly} onChangeText={setMonthly} label="Monthly goal" />

      <Text style={styles.fieldLabel}>Saved so far</Text>
      <AmountField value={saved} onChangeText={setSaved} label="Saved so far" />

      <Text style={styles.fieldLabel}>Icon</Text>
      <IconField value={icon} color={color} onPress={() => setIconOpen(true)} />
      <IconPickerSheet visible={iconOpen} value={icon} color={color} onPick={setIcon} onClose={() => setIconOpen(false)} />

      <Text style={styles.fieldLabel}>Colour</Text>
      <ColorField value={color} onPress={() => setColorOpen(true)} />
      <ColorPickerSheet visible={colorOpen} value={color} icon={icon} name={name} onPick={setColor} onClose={() => setColorOpen(false)} />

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
