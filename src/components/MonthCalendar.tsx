import React from 'react';
import { View, Pressable } from 'react-native';
import { colors as C, tint } from '../../theme';
import { styles } from '../theme/styles';
import { tick } from '../lib/format';
import { usePrivacy } from '../lib/privacy';
import { Text } from './primitives';

// What Home already builds for its day-grouped list. Taking it as a prop rather
// than re-deriving it from the store is the point: the calendar and the list are
// two shapes of one array, so a filter applied above narrows both, and they can
// never quote different numbers for the same day.
export type DayGroup = { key: string; ts: number; items: { id: string }[]; income: number; expense: number };

const WD = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];

// A cell is about 46px wide on a small phone, so the full "RM1,234.00" has no
// chance. Ringgit only, thousands folded to k and millions to m.
//
// The m tier matters more than it looks: a single record may legitimately be up
// to RM100m (the MAX_RM ceiling the amount fields enforce), and without it a
// ten-million day rendered as "10000k" — six characters, wider than the cell it
// has to sit in. Every branch now comes back at five characters or fewer.
const short = (sen: number) => {
  const rm = Math.round(sen / 100);
  if (rm >= 1000000) return `${Math.round(rm / 1000000)}m`;
  if (rm >= 10000) return `${Math.round(rm / 1000)}k`;
  if (rm >= 1000) return `${(rm / 1000).toFixed(1)}k`;
  return String(rm);
};

function MonthCalendar({ month, days, onPickDay }: { month: number; days: DayGroup[]; onPickDay: (key: string) => void }) {
  const { hidden } = usePrivacy();
  const year = Math.floor(month / 12);
  const mIdx = ((month % 12) + 12) % 12;

  const byKey = new Map(days.map((d) => [d.key, d]));
  const daysInMonth = new Date(year, mIdx + 1, 0).getDate();
  const firstWd = new Date(year, mIdx, 1).getDay();
  // Floored at 1 so a month of income-only days can't divide by zero.
  const maxOut = Math.max(1, ...days.map((d) => d.expense));

  const now = new Date();
  const todayNum = now.getFullYear() === year && now.getMonth() === mIdx ? now.getDate() : -1;

  const cells: (number | null)[] = [];
  for (let i = 0; i < firstWd; i++) cells.push(null);
  for (let d = 1; d <= daysInMonth; d++) cells.push(d);

  // Darker = spent more, relative to the heaviest day of the month rather than
  // some fixed ringgit scale — the point is which days stand out from YOUR
  // month, and a fixed scale would render a frugal month uniformly blank.
  const shade = (expense: number) => {
    const a = Math.round(20 + 50 * Math.min(1, expense / maxOut));
    return tint(C.danger, a.toString(16).padStart(2, '0'));
  };

  return (
    <>
      <View style={{ flexDirection: 'row', marginTop: 2 }}>
        {WD.map((w, i) => (
          <Text key={i} style={{ flex: 1, textAlign: 'center', color: C.muted, fontWeight: '700', fontSize: 11, paddingBottom: 4 }}>{w}</Text>
        ))}
      </View>

      <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
        {cells.map((d, i) => {
          if (d == null) return <View key={`pad${i}`} style={{ width: '14.2857%', aspectRatio: 1 }} />;
          const g = byKey.get(`${year}-${mIdx}-${d}`);
          const isToday = d === todayNum;
          // Both the tint and the figure describe SPENDING, and fall back to
          // income only on a day that had none. Showing the net instead would
          // put a number on the cell that the shading doesn't explain.
          const bg = !g
            ? 'transparent'
            : g.expense > 0
              ? shade(g.expense)
              : g.income > 0
                ? tint(C.positive, '20')
                : tint(C.inkSoft, '16'); // transfers or savings only — activity, but neither in nor out
          const label = !g ? '' : g.expense > 0 ? `−${short(g.expense)}` : g.income > 0 ? `+${short(g.income)}` : '·';
          const labelColor = !g ? C.muted : g.expense > 0 ? C.danger : g.income > 0 ? C.positive : C.muted;
          return (
            <View key={d} style={{ width: '14.2857%', aspectRatio: 1, padding: 2 }}>
              <Pressable
                onPress={g ? () => { tick(); onPickDay(g.key); } : undefined}
                disabled={!g}
                style={{
                  flex: 1, borderRadius: 11, alignItems: 'center', justifyContent: 'center',
                  backgroundColor: bg,
                  borderWidth: isToday ? 1.5 : 0,
                  borderColor: C.primary,
                }}
              >
                <Text style={{ fontSize: 12.5, fontWeight: g ? '800' : '600', color: g ? C.ink : C.faint }}>{d}</Text>
                {g ? (
                  <Text style={{ fontSize: 8.5, lineHeight: 12, fontWeight: '800', color: labelColor }} numberOfLines={1}>
                    {hidden ? '••' : label}
                  </Text>
                ) : null}
              </Pressable>
            </View>
          );
        })}
      </View>

      <Text style={[styles.subHint, { marginTop: 10, marginBottom: 0 }]}>
        Shaded by what you spent. Tap a day to open it.
      </Text>
    </>
  );
}

export { MonthCalendar };
