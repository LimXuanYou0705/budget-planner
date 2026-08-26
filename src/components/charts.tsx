import React from 'react';
import { View, Pressable } from 'react-native';
import Svg, { Circle } from 'react-native-svg';
import { colors as C, money } from '../../theme';
import { styles } from '../theme/styles';
import { Text, Card } from './primitives';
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
// split; kept money is the grey segment at the end.
function SavingsTotalCard({ goals, inGoals, kept, thisMonth }: { goals: Goal[]; inGoals: number; kept: number; thisMonth: number }) {
  const funded = goals.filter((g) => g.saved > 0);
  const total = inGoals + kept;
  return (
    <Card style={{ marginBottom: 12 }}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' }}>
        <Text style={styles.savTotLabel}>TOTAL SAVED</Text>
        {thisMonth > 0 ? <Text style={styles.savTotDelta}>+RM{money(thisMonth)} this month</Text> : null}
      </View>
      <Text style={styles.savTotBig}>RM{money(total)}</Text>
      {kept > 0 ? (
        <Text style={{ color: C.muted, fontWeight: '600', fontSize: 12, marginTop: 2 }}>RM{money(inGoals)} in goals · RM{money(kept)} kept in categories</Text>
      ) : null}
      {total > 0 ? (
        <>
          <View style={styles.savBar}>
            {funded.map((g) => (<View key={g.id} style={{ flex: g.saved, backgroundColor: g.color }} />))}
            {kept > 0 ? <View style={{ flex: kept, backgroundColor: C.faint }} /> : null}
          </View>
          <View style={styles.savLegend}>
            {funded.map((g) => (
              <View key={g.id} style={styles.savLegendItem}>
                <View style={[styles.legendDot, { backgroundColor: g.color }]} />
                <Text style={styles.savLegendT} numberOfLines={1}>{g.name} <Text style={{ color: C.muted, fontWeight: '600' }}>RM{money(g.saved)}</Text></Text>
              </View>
            ))}
            {kept > 0 ? (
              <View style={styles.savLegendItem}>
                <View style={[styles.legendDot, { backgroundColor: C.faint }]} />
                <Text style={styles.savLegendT} numberOfLines={1}>Kept in categories <Text style={{ color: C.muted, fontWeight: '600' }}>RM{money(kept)}</Text></Text>
              </View>
            ) : null}
          </View>
        </>
      ) : (
        <Text style={{ color: C.muted, fontWeight: '600', fontSize: 12.5, marginTop: 6 }}>Tap a goal below and add savings to start your total.</Text>
      )}
    </Card>
  );
}

export { Donut, TrendsChart, SavingsTotalCard };
