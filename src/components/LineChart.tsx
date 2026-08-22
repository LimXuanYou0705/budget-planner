import React, { useId, useState } from 'react';
import { View } from 'react-native';
import Svg, { Path, Circle, Defs, LinearGradient as SvgGradient, Stop } from 'react-native-svg';
// Aliased above: InsightsScreen already imports expo-linear-gradient's
// LinearGradient, and two components with the same name in one tree is a trap
// worth closing here rather than at every call site.
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import { colors as C, money } from '../../theme';
import { usePrivacy } from '../lib/privacy';
import { Text } from './primitives';
import { fitScale, axisLabel } from './charts';

// `values` is aligned to the shared `labels` array; null is a gap, which is how
// a sparse series (a handful of recorded snapshots against a dense computed
// line) rides on the same x-axis as a dense one.
export type LineSeries = {
  key: string;
  name: string;
  color: string;
  values: (number | null)[];
  line?: boolean;  // default true; false draws points only
  dots?: boolean;  // mark each point — worth it for a sparse series, noise for a dense one
  fill?: boolean;  // gradient area beneath
};

const AXIS = 48;

function LineChart({
  series,
  labels,
  height = 140,
  caption,
  format,
}: {
  series: LineSeries[];
  labels: string[];
  height?: number;
  caption?: string;
  // How an axis tick and a readout are written. Defaults to money, because most
  // callers plot money — but a chart of km/L would otherwise label its axis
  // "RM13.5", which is not a unit of anything.
  format?: (v: number) => string;
}) {
  const { hidden } = usePrivacy();
  const [W, setW] = useState(0);
  const [hover, setHover] = useState<number | null>(null);
  // Defs ids are global to the SVG surface, so two charts sharing a hardcoded
  // one would cross-fill. useId is per instance; the colons it contains are
  // stripped because url(#…) does not tolerate them everywhere.
  const uid = useId().replace(/[^a-zA-Z0-9]/g, '');

  const n = labels.length;
  const flat: number[] = [];
  for (const s of series) for (const v of s.values) if (v != null) flat.push(v);
  // A path needs two points to be a line, and the x-step divides by n − 1 —
  // which is a division by zero, and NaN in the path data, at n = 1.
  const plottable = n >= 2 && flat.length >= 2;

  const sc = fitScale(flat, height);
  const X = (i: number) => (n > 1 ? (i / (n - 1)) * W : W / 2);

  const linePath = (vals: (number | null)[]) => {
    let d = '';
    let pen = false;
    for (let i = 0; i < vals.length; i++) {
      const v = vals[i];
      if (v == null) { pen = false; continue; }
      d += `${pen ? 'L' : 'M'}${X(i).toFixed(1)} ${sc.y(v).toFixed(1)} `;
      pen = true;
    }
    return d.trim();
  };

  // Only meaningful for a series with no gaps — the filled one always is, since
  // a reconstructed total has a value at every point.
  const areaPath = (vals: (number | null)[]) => {
    const pts: { v: number; i: number }[] = [];
    vals.forEach((v, i) => { if (v != null) pts.push({ v, i }); });
    if (pts.length < 2) return '';
    let d = `M${X(pts[0].i).toFixed(1)} ${height}`;
    for (const p of pts) d += ` L${X(p.i).toFixed(1)} ${sc.y(p.v).toFixed(1)}`;
    d += ` L${X(pts[pts.length - 1].i).toFixed(1)} ${height} Z`;
    return d;
  };

  // One responder over the whole plot rather than a target per point: at a
  // dozen-plus points each is a few pixels wide, too small to hit. This gives a
  // drag-scrub instead.
  //
  // activeOffsetX so a vertical drift scrolls the page instead of scrubbing —
  // the chart sits inside the Insights ScrollView. runOnJS because every
  // callback here does nothing but set React state.
  const pick = (x: number) => {
    if (!plottable || W <= 0) return;
    const i = Math.round((x / W) * (n - 1));
    setHover(Math.max(0, Math.min(n - 1, i)));
  };
  // Pan alone, deliberately. Racing it against a LongPress gave the long press
  // the first 180ms and then handed over mid-drag, and the losing gesture's
  // onFinalize cleared the readout the winner had just set.
  const gesture = Gesture.Pan()
    .activeOffsetX([-10, 10])
    .runOnJS(true)
    .onStart((e) => pick(e.x))
    .onUpdate((e) => pick(e.x))
    .onFinalize(() => setHover(null));

  // At most five x labels. Thirty-one dates across a phone is a grey smear, and
  // the ends are the two that carry the most meaning.
  const shownLabels = new Set<number>();
  if (n <= 5) { for (let i = 0; i < n; i++) shownLabels.add(i); }
  else { for (let i = 0; i < 5; i++) shownLabels.add(Math.round((i * (n - 1)) / 4)); }

  if (!plottable) {
    return (
      <View style={{ height: height + 40, alignItems: 'center', justifyContent: 'center' }}>
        <Text style={{ color: C.muted, fontWeight: '600', fontSize: 12.5, textAlign: 'center' }}>
          Not enough in this period to draw a line yet.
        </Text>
      </View>
    );
  }

  return (
    <View>
      {/* Fixed height so the plot doesn't jump when the readout appears, and
          above the plot rather than in a bubble — a bubble over the first or
          last point gets clipped by the card. */}
      <View style={{ height: 20, justifyContent: 'center' }}>
        {hover != null ? (
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-end', gap: 10 }}>
            <Text style={{ fontSize: 11.5, fontWeight: '700', color: C.muted }}>{labels[hover]}</Text>
            {series.map((s) => {
              const v = s.values[hover];
              if (v == null) return null;
              return (
                <Text key={s.key} style={{ fontSize: 12.5, fontWeight: '800', color: s.color }}>
                  {hidden ? '••••' : (format ? format(v) : `${v < 0 ? '−' : ''}RM${money(Math.abs(v))}`)}
                </Text>
              );
            })}
          </View>
        ) : (
          <Text style={{ fontSize: 11, fontWeight: '600', color: C.faint, textAlign: 'right' }}>
            {caption ?? 'Drag across to read'}
          </Text>
        )}
      </View>

      <View style={{ flexDirection: 'row' }}>
        <View style={{ width: AXIS, height, justifyContent: 'space-between', marginTop: -5 }}>
          {sc.ticks.map((t, i) => (
            <Text key={i} style={{ fontSize: 9.5, fontWeight: '700', color: C.faint, textAlign: 'right', paddingRight: 6 }} numberOfLines={1}>
              {hidden ? '••' : (format ? format(t) : axisLabel(t))}
            </Text>
          ))}
        </View>

        <GestureDetector gesture={gesture}>
          <View style={{ flex: 1, height }} onLayout={(e) => setW(e.nativeEvent.layout.width)}>
            {sc.ticks.map((_, i) => (
              <View key={i} style={{ position: 'absolute', left: 0, right: 0, top: (i * height) / 2, height: 1, backgroundColor: C.line }} />
            ))}
            {/* Only drawn when the data actually reaches zero — a baseline on a
                chart whose values never go near it is a line that means nothing. */}
            {sc.zero != null ? (
              <View style={{ position: 'absolute', left: 0, right: 0, top: sc.zero, height: 1.5, backgroundColor: C.muted }} />
            ) : null}

            {W > 0 ? (
              <Svg width={W} height={height}>
                <Defs>
                  {series.map((s, si) => (
                    <SvgGradient key={s.key} id={`g${uid}${si}`} x1="0" y1="0" x2="0" y2="1">
                      <Stop offset="0" stopColor={s.color} stopOpacity={0.28} />
                      <Stop offset="1" stopColor={s.color} stopOpacity={0} />
                    </SvgGradient>
                  ))}
                </Defs>
                {series.map((s, si) => (s.fill ? (
                  <Path key={`a${s.key}`} d={areaPath(s.values)} fill={`url(#g${uid}${si})`} />
                ) : null))}
                {series.map((s) => (s.line === false ? null : (
                  <Path
                    key={`l${s.key}`}
                    d={linePath(s.values)}
                    stroke={s.color}
                    strokeWidth={2.2}
                    strokeLinejoin="round"
                    strokeLinecap="round"
                    fill="none"
                  />
                )))}
                {series.map((s) => (s.dots ? s.values.map((v, i) => (v == null ? null : (
                  <Circle key={`${s.key}${i}`} cx={X(i)} cy={sc.y(v)} r={4} fill={s.color} stroke={C.card} strokeWidth={1.5} />
                ))) : null))}
                {/* the scrub marker */}
                {hover != null ? series.map((s) => {
                  const v = s.values[hover];
                  if (v == null) return null;
                  return <Circle key={`h${s.key}`} cx={X(hover)} cy={sc.y(v)} r={4.5} fill={s.color} stroke={C.card} strokeWidth={2} />;
                }) : null}
              </Svg>
            ) : null}

            {hover != null && W > 0 ? (
              <View style={{ position: 'absolute', top: 0, bottom: 0, left: X(hover), width: 1, backgroundColor: C.faint }} />
            ) : null}
          </View>
        </GestureDetector>
      </View>

      <View style={{ height: 16, marginLeft: AXIS, marginTop: 6 }}>
        {W > 0 ? labels.map((l, i) => (shownLabels.has(i) ? (
          <Text
            key={i}
            style={{ position: 'absolute', left: X(i) - 24, width: 48, textAlign: 'center', fontSize: 10, fontWeight: '700', color: C.muted }}
            numberOfLines={1}
          >
            {l}
          </Text>
        ) : null)) : null}
      </View>

      {series.length > 1 ? (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', columnGap: 14, rowGap: 4, marginTop: 8 }}>
          {series.map((s) => (
            <View key={s.key} style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
              <View style={{ width: 9, height: 9, borderRadius: 3, backgroundColor: s.color }} />
              <Text style={{ fontSize: 11.5, fontWeight: '700', color: C.inkSoft }}>{s.name}</Text>
            </View>
          ))}
        </View>
      ) : null}
    </View>
  );
}

export { LineChart };
