import React, { useState, useEffect } from 'react';
import { View, Pressable } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { colors as C, gradient as G, money } from '../../theme';
import { styles } from '../theme/styles';
import { monthKey } from '../lib/format';
import { useStore } from '../../store';
import { calcSalary } from '../../salary';
import { Text, GButton } from '../components/primitives';
import { SheetShell, AmountField } from '../components/inputs';

function IncomeSheet({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const { state, dispatch } = useStore();
  const [mode, setMode] = useState<'net' | 'gross'>('net');
  const [val, setVal] = useState('');   // net (net mode) or gross (gross mode)
  const [tax, setTax] = useState('');   // optional monthly PCB

  useEffect(() => {
    if (visible) {
      const isGross = state.grossSalary > 0;
      setMode(isGross ? 'gross' : 'net');
      setVal(isGross ? String(state.grossSalary / 100) : state.income ? String(state.income / 100) : '');
      setTax('');
    }
  }, [visible]);

  const num = (s: string) => Math.round((parseFloat(s.replace(/,/g, '')) || 0) * 100); // → sen
  const bd = calcSalary(num(val), num(tax));

  const save = () => {
    if (mode === 'gross') dispatch({ type: 'setSalary', month: monthKey(Date.now()), gross: bd.gross, net: bd.net });
    else dispatch({ type: 'setSalary', month: monthKey(Date.now()), gross: 0, net: num(val) });
    onClose();
  };

  const Line = ({ label, sub, amount }: { label: string; sub?: string; amount: string }) => (
    <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 11 }}>
      <Text style={{ fontSize: 13.5, color: C.inkSoft, fontWeight: '600' }}>
        {label}{sub ? <Text style={{ color: C.faint }}>  {sub}</Text> : null}
      </Text>
      <Text style={{ fontSize: 14, color: C.ink, fontWeight: '700' }}>{amount}</Text>
    </View>
  );

  return (
    <SheetShell visible={visible} onClose={onClose}>
      <Text style={styles.sheetTitle}>Monthly income</Text>
      <Text style={styles.sheetSub}>
        {mode === 'gross'
          ? 'Enter your full salary — EPF, SOCSO & EIS come off automatically.'
          : 'Your take-home pay each month.'}
      </Text>

      <View style={[styles.seg, { marginTop: 16 }]}>
        {([['net', 'Take-home'], ['gross', 'Full salary']] as const).map(([m, label]) => (
          <Pressable key={m} style={styles.segItem} onPress={() => setMode(m)}>
            {mode === m ? (
              <LinearGradient colors={G.primary} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={styles.segActive}>
                <Text style={styles.segActiveT}>{label}</Text>
              </LinearGradient>
            ) : (
              <View style={styles.segIdle}>
                <Text style={styles.segIdleT}>{label}</Text>
              </View>
            )}
          </Pressable>
        ))}
      </View>

      <AmountField big value={val} onChangeText={setVal} label="Monthly income" />
      <Text style={{ textAlign: 'center', color: C.muted, fontSize: 12.5, fontWeight: '600', marginTop: 4 }}>
        {mode === 'gross' ? 'Full (gross) monthly salary' : 'Monthly take-home pay'}
      </Text>

      {mode === 'gross' ? (
        <>
          <AmountField value={tax} onChangeText={setTax} label="Income tax / PCB" suffix="tax / PCB · optional" />

          <View style={{ backgroundColor: C.bg, borderRadius: 16, padding: 16, marginTop: 16 }}>
            <Line label="EPF" sub="11%" amount={`– RM${money(bd.epf)}`} />
            <Line label="SOCSO" sub="0.5%" amount={`– RM${money(bd.socso)}`} />
            <Line label="EIS" sub="0.2%" amount={`– RM${money(bd.eis)}`} />
            {bd.tax > 0 ? <Line label="Income tax (PCB)" amount={`– RM${money(bd.tax)}`} /> : null}
            <View style={{ height: 1, backgroundColor: C.line, marginTop: 3, marginBottom: 13 }} />
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
              <Text style={{ fontSize: 15, fontWeight: '800', color: C.ink }}>Net take-home</Text>
              <Text style={{ fontSize: 19, fontWeight: '800', color: C.primary }}>RM{money(bd.net)}</Text>
            </View>
          </View>
          <Text style={{ color: C.faint, fontSize: 11.5, fontWeight: '600', marginTop: 10, lineHeight: 17 }}>
            For employees under 60. EPF/SOCSO/EIS match your payslip within a couple of ringgit. Income tax (PCB) depends on your reliefs — add it from your payslip if you have any.
          </Text>
        </>
      ) : null}

      <View style={{ marginTop: 20 }}>
        <GButton
          label={mode === 'gross' ? `Save · net RM${money(bd.net)}` : 'Save income'}
          icon="checkmark"
          onPress={save}
          disabled={num(val) <= 0}
        />
      </View>
    </SheetShell>
  );
}

export { IncomeSheet };
