import React from 'react';
import { View, Pressable } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import Svg, { Circle } from 'react-native-svg';
import { colors as C, money } from '../../theme';
import { styles } from '../theme/styles';
import { Text, PressableScale } from './primitives';
import type { Goal } from '../../store';

function Donut({ data, size = 144, stroke = 22 }: { data: { color: string; amt: number }[]; size?: number; stroke?: number }) {
  const r = (size - stroke) / 2;
  const c = size / 2;
  const circ = 2 * Math.PI * r;
  const total = data.reduce((a, d) => a + d.amt, 0) || 1;
  let acc = 0;
  return (
    <Svg width={size} height={size}>
      <Circle cx={c} cy={c} r={r} stroke={C.line} strokeWidth={stroke} fill="none" />
      {data.map((d, i) => {
        const len = (d.amt / total) * circ;
        const node = (
          <Circle
            key={i}
            cx={c}
            cy={c}
            r={r}
            stroke={d.color}
            strokeWidth={stroke}
            fill="none"
            strokeDasharray={`${len} ${circ - len}`}
            strokeDashoffset={-acc}
            strokeLinecap="butt"
            rotation={-90}
            originX={c}
            originY={c}
          />
        );
        acc += len;
        return node;
      })}
    </Svg>
  );
}

function TrendsChart({ data, selected, onSelect }: { data: { key: number; label: string; total: number }[]; selected: number; onSelect: (k: number) => void }) {
  const H = 110;
  const max = Math.max(1, ...data.map((d) => d.total));
  return (
    <View style={{ flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', height: H + 24, marginTop: 4 }}>
      {data.map((d) => {
        const h = d.total > 0 ? Math.max(6, (d.total / max) * H) : 3;
        const on = d.key === selected;
        return (
          <Pressable key={d.key} onPress={() => onSelect(d.key)} style={{ flex: 1, alignItems: 'center' }}>
            <View style={{ width: 20, height: h, borderRadius: 7, backgroundColor: on ? C.primary : C.primarySoft }} />
            <Text style={{ fontSize: 10.5, fontWeight: '700', color: on ? C.primary : C.muted, marginTop: 7 }}>{d.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

// Total saved = money in goals + budget the categories kept. The bar shows the
// split; kept money is the grey segment at the end. Only the biggest few show
// in the legend — tap the card for the full breakdown.
const LEGEND_MAX = 4;

function SavingsTotalCard({ goals, inGoals, kept, thisMonth, onPress }: { goals: Goal[]; inGoals: number; kept: number; thisMonth: number; onPress: () => void }) {
  const total = inGoals + kept;
  const slices: { key: string; name: string; color: string; amount: number }[] = goals
    .filter((g) => g.saved > 0)
    .map((g) => ({ key: g.id, name: g.name, color: g.color, amount: g.saved }));
  if (kept > 0) slices.push({ key: 'kept', name: 'Kept in categories', color: C.faint, amount: kept });
  slices.sort((a, b) => b.amount - a.amount);
  const shown = slices.slice(0, LEGEND_MAX);
  const more = slices.length - shown.length;
  return (
    <PressableScale onPress={onPress} style={[styles.card, { marginBottom: 12 }]}>
      <View style={styles.savTotHead}>
        <Text style={styles.savTotLabel}>TOTAL SAVED</Text>
        {thisMonth > 0 ? <Text style={styles.savTotDelta} numberOfLines={1}>+RM{money(thisMonth)} this month</Text> : null}
      </View>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        <Text style={styles.savTotBig}>RM{money(total)}</Text>
        <Ionicons name="chevron-forward" size={18} color={C.faint} />
      </View>
      {kept > 0 ? (
        <Text style={{ color: C.muted, fontWeight: '600', fontSize: 12, marginTop: 2 }} numberOfLines={1}>RM{money(inGoals)} in goals · RM{money(kept)} kept in categories</Text>
      ) : null}
      {total > 0 ? (
        <>
          <View style={styles.savBar}>
            {slices.map((s) => (<View key={s.key} style={{ flex: s.amount, backgroundColor: s.color }} />))}
          </View>
          <View style={styles.savLegend}>
            {shown.map((s) => (
              <View key={s.key} style={styles.savLegendItem}>
                <View style={[styles.legendDot, { backgroundColor: s.color }]} />
                <Text style={styles.savLegendT} numberOfLines={1}>{s.name}</Text>
                <Text style={styles.savLegendAmt}>RM{money(s.amount)}</Text>
              </View>
            ))}
          </View>
          <Text style={styles.savMore}>{more > 0 ? `+${more} more · tap for details ›` : 'Tap for details ›'}</Text>
        </>
      ) : (
        <Text style={{ color: C.muted, fontWeight: '600', fontSize: 12.5, marginTop: 6 }}>Tap a goal below and add savings to start your total.</Text>
      )}
    </PressableScale>
  );
}

export { Donut, TrendsChart, SavingsTotalCard };
