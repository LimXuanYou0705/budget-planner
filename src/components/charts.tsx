import React, { useState } from 'react';
import { View, Pressable } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import Svg, { Circle } from 'react-native-svg';
import { colors as C, money, tint } from '../../theme';
import { styles } from '../theme/styles';
import { Text, Card } from './primitives';
import { useAmount } from '../lib/privacy';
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

// Short money for an axis tick: RM1.2k rather than RM1,234.00, which would be
// wider than the plot it labels.
const axisLabel = (sen: number) => {
  const rm = sen / 100;
  const a = Math.abs(rm);
  const n = a >= 1000 ? `${(a / 1000).toFixed(a >= 10000 ? 0 : 1)}k` : String(Math.round(a));
  return `${rm < 0 ? '−' : ''}RM${n}`;
};

// Where the bars and gridlines land, in pixels, for a set of values plotted in a
// box `H` tall.
//
// Zero is forced inside the range so the baseline means the same thing whether
// or not this particular series happens to go negative — otherwise an all-loss
// stretch would draw its smallest loss sitting on the floor, which reads as
// break-even. `span` is floored at 1 so a set of all-zero months can't divide by
// zero, and every bar keeps 2px so an empty month is still visible as an empty
// month rather than nothing at all.
export function barScale(values: number[], H: number) {
  const hi = Math.max(0, ...values);
  const lo = Math.min(0, ...values);
  const span = Math.max(1, hi - lo);
  return {
    hi,
    lo,
    span,
    zero: (hi / span) * H, // px from the top down to the zero line
    px: (v: number) => Math.max(2, (Math.abs(v) / span) * H),
    ticks: [hi, hi - span / 2, lo],
  };
}

// A month-by-month bar chart with a value axis. Handles negatives, because a Net
// month can legitimately be below zero — bars then hang beneath the zero line
// rather than being clamped flat, which would hide the very months worth seeing.
//
// Tap a bar to move the whole page to that month; hold one to read its exact
// value without moving anything.
function TrendsChart({ data, selected, onSelect, colorFor }: { data: { key: number; label: string; total: number }[]; selected: number; onSelect: (k: number) => void; colorFor: (v: number) => string }) {
  const H = 124;
  const AXIS = 48;
  const [held, setHeld] = useState<number | null>(null);
  const { zero, px, ticks, lo } = barScale(data.map((d) => d.total), H);
  const heldItem = held != null ? data.find((d) => d.key === held) ?? null : null;

  return (
    <View style={{ marginTop: 4 }}>
      {/* Held value goes here rather than in a bubble over the bar: a bubble on
          the first or last column would be clipped by the card. */}
      <View style={{ height: 20, justifyContent: 'center' }}>
        {heldItem ? (
          <Text style={{ fontSize: 12.5, fontWeight: '800', color: colorFor(heldItem.total), textAlign: 'right' }}>
            {heldItem.label} · {heldItem.total < 0 ? '−' : ''}RM{money(Math.abs(heldItem.total))}
          </Text>
        ) : (
          <Text style={{ fontSize: 11, fontWeight: '600', color: C.faint, textAlign: 'right' }}>Tap a bar to jump · hold to read</Text>
        )}
      </View>

      <View style={{ flexDirection: 'row' }}>
        <View style={{ width: AXIS, height: H + 12, marginTop: -6, justifyContent: 'space-between' }}>
          {ticks.map((t, i) => (
            <Text key={i} style={{ fontSize: 9.5, fontWeight: '700', color: C.faint, textAlign: 'right', paddingRight: 6 }} numberOfLines={1}>
              {axisLabel(t)}
            </Text>
          ))}
        </View>

        <View style={{ flex: 1, height: H }}>
          {ticks.map((_, i) => (
            <View key={i} style={{ position: 'absolute', left: 0, right: 0, top: (i * H) / 2, height: 1, backgroundColor: C.line }} />
          ))}
          {/* the zero line only needs calling out when bars cross it */}
          {lo < 0 ? <View style={{ position: 'absolute', left: 0, right: 0, top: zero, height: 1.5, backgroundColor: C.muted }} /> : null}

          <View style={{ flexDirection: 'row', height: H }}>
            {data.map((d) => {
              const on = d.key === selected;
              const color = colorFor(d.total);
              const h = px(d.total);
              return (
                <Pressable
                  key={d.key}
                  onPress={() => onSelect(d.key)}
                  onLongPress={() => setHeld(d.key)}
                  onPressOut={() => setHeld(null)}
                  delayLongPress={180}
                  style={{ flex: 1, height: H }}
                >
                  <View
                    style={{
                      position: 'absolute',
                      alignSelf: 'center',
                      width: 20,
                      borderRadius: 6,
                      height: h,
                      backgroundColor: on || held === d.key ? color : tint(color, '4D'),
                      ...(d.total < 0 ? { top: zero } : { top: zero - h }),
                    }}
                  />
                </Pressable>
              );
            })}
          </View>
        </View>
      </View>

      <View style={{ flexDirection: 'row', marginLeft: AXIS, marginTop: 7 }}>
        {data.map((d) => {
          const on = d.key === selected;
          return (
            <Text key={d.key} style={{ flex: 1, fontSize: 10.5, fontWeight: '700', textAlign: 'center', color: on ? C.primary : C.muted }}>
              {d.label}
            </Text>
          );
        })}
      </View>
    </View>
  );
}

function SavingsTotalCard({ goals, total, thisMonth, keepTotal, committedTotal, excludedTotal }: { goals: Goal[]; total: number; thisMonth: number; keepTotal?: number; committedTotal?: number; excludedTotal?: number }) {
  // amt() is money(), or dots when amounts are hidden — see lib/privacy. The bar
  // and its colours stay: proportions give nothing away on their own.
  const amt = useAmount();
  const funded = goals.filter((g) => g.saved > 0);
  return (
    <Card style={{ marginBottom: 12 }}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' }}>
        <Text style={styles.savTotLabel}>TOTAL SAVED</Text>
        {thisMonth > 0 ? <Text style={styles.savTotDelta}>+RM{amt(thisMonth)} this month</Text> : null}
      </View>
      <Text style={styles.savTotBig}>RM{amt(total)}</Text>
      {/* The headline lumps everything together, so break out what's actually
          free, what's already promised to a bill, and what you can't reach. The
          three don't overlap, so they add back up to the figure above.
          Wraps rather than overflowing — two long figures side by side would run
          off the card, and these are the numbers most worth reading. */}
      {committedTotal || excludedTotal ? (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', columnGap: 16, rowGap: 2, marginTop: 6 }}>
          <Text style={{ fontSize: 12.5, fontWeight: '700', color: C.positive }}>RM{amt(keepTotal ?? 0)} to keep</Text>
          {committedTotal ? <Text style={{ fontSize: 12.5, fontWeight: '700', color: C.muted }}>RM{amt(committedTotal)} committed</Text> : null}
          {excludedTotal ? (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
              <Ionicons name="lock-closed" size={11} color={C.warn} />
              <Text style={{ fontSize: 12.5, fontWeight: '700', color: C.warn }}>RM{amt(excludedTotal)} locked</Text>
            </View>
          ) : null}
        </View>
      ) : null}

      {/* Spells out the consequence in words. The figure above and the one on the
          computed-assets card differ by exactly this, and a reader who hasn't
          been told that will read it as the app contradicting itself. */}
      {/* Keep this sentence short. Roughly 41 characters fit per line here, so
          anything past ~82 spills onto a third line that holds two words — which
          looks like a box with an empty line in it rather than wrapped text.
          The rest of the explanation lives on the LOCKED group heading below, so
          it doesn't need repeating.
          includeFontPadding: false drops the space Android reserves above the
          ascender and below the descender, which the background would otherwise
          show as a rim of dead pixels. The flex sits on a wrapper View, never on
          the Text: a Text that is itself a flex child is sized through Yoga's
          grow/shrink pass and mis-measures when it contains nested Text. */}
      {excludedTotal ? (
        <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 8, backgroundColor: tint(C.warn, '14'), borderRadius: 12, paddingVertical: 9, paddingHorizontal: 10, marginTop: 10 }}>
          <Ionicons name="information-circle-outline" size={15} color={C.warn} style={{ marginTop: 1 }} />
          <View style={{ flex: 1 }}>
            <Text style={{ fontSize: 12, fontWeight: '600', color: C.inkSoft, includeFontPadding: false }}>
              Only <Text style={{ fontWeight: '800', color: C.ink }}>RM{amt(total - excludedTotal)}</Text> counts toward what you hold — the rest is locked.
            </Text>
          </View>
        </View>
      ) : null}
      {total > 0 ? (
        <>
          <View style={styles.savBar}>
            {funded.map((g) => (<View key={g.id} style={{ flex: g.saved, backgroundColor: g.color }} />))}
          </View>
          <View style={styles.savLegend}>
            {funded.map((g) => (
              <View key={g.id} style={styles.savLegendItem}>
                {/* marginRight: 0 — the row's own gap already spaces the dot, and
                    legendDot's built-in margin was doubling it */}
                <View style={[styles.legendDot, { backgroundColor: g.color, marginRight: 0 }]} />
                {/* No numberOfLines and no shrink: the name and the figure are
                    the point of the legend, so a long one wraps within the item
                    rather than being cut off with an ellipsis. */}
                <Text style={[styles.savLegendT, { flexShrink: 1 }]}>
                  {g.name} <Text style={{ color: C.muted, fontWeight: '600' }}>RM{amt(g.saved)}</Text>
                </Text>
              </View>
            ))}
          </View>
        </>
      ) : (
        <Text style={{ color: C.muted, fontWeight: '600', fontSize: 12.5, marginTop: 6 }}>Tap a goal below and add savings to start your total.</Text>
      )}
    </Card>
  );
}

export { Donut, TrendsChart, SavingsTotalCard };
