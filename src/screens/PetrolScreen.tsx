import React, { useState, useMemo } from 'react';
import { View, ScrollView, Pressable } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { LinearGradient } from 'expo-linear-gradient';
import { colors as C, gradient as G, shadow, tint } from '../../theme';
import { styles } from '../theme/styles';
import { monthKey, SHORT, tick } from '../lib/format';
import { boundsFor, endOfDay, monthStart } from '../lib/period';
import type { RangeKey } from '../lib/period';
import { fmtEconomy, fmtPer100, fmtPerKm, fmtLitres, fmtKm } from '../lib/fuel';
import { useKeepScroll } from '../lib/keepScroll';
import { useAmount } from '../lib/privacy';
import { useStore, fuelLegs, fuelSummary, fillsForVehicle, liveVehicles } from '../../store';
import type { FuelLeg } from '../../store';
import { Card, EmptyState, Text, PressableScale } from '../components/primitives';
import { PeriodPicker } from '../components/PeriodPicker';
import { LineChart } from '../components/LineChart';
import type { LineSeries } from '../components/LineChart';

const dateLabel = (ts: number) => { const d = new Date(ts); return `${d.getDate()} ${SHORT[d.getMonth()]} ${d.getFullYear()}`; };
const shortDate = (ts: number) => { const d = new Date(ts); return `${d.getDate()} ${SHORT[d.getMonth()]}`; };

// Fuel economy over time. Same shape as Insights on purpose — period control at
// the top, a hero, charts, then the records — because it answers the same kind of
// question about a different quantity.
function PetrolScreen({ back, month, setMonth, openTxn, openVehicle }: any) {
  const { state } = useStore();
  const amt = useAmount();
  const keep = useKeepScroll('petrol');

  const vehicles = liveVehicles(state);
  // What you picked, falling through to the first car. Seeding this once meant
  // that adding your first vehicle from the empty state left the selection on
  // null, and the page then showed only unattributed fills.
  const [picked, setPicked] = useState<string | null>(null);
  // Fills with no vehicle are still real spending, so they stay reachable rather
  // than being silently unviewable.
  const loose = useMemo(() => fillsForVehicle(state, null).length, [state.transactions]);
  const vehicleId = picked ?? vehicles[0]?.id ?? null;
  const [range, setRange] = useState<RangeKey>('last12');
  const [customFrom, setCustomFrom] = useState<number>(() => monthStart(monthKey(Date.now())));
  const [customTo, setCustomTo] = useState<number>(() => Date.now());

  // Every fill ever, so a leg can reach back before the period — see below.
  const all = useMemo(() => fuelLegs(state, vehicleId), [state.transactions, vehicleId]);
  const fills = useMemo(() => fillsForVehicle(state, vehicleId), [state.transactions, vehicleId]);

  const earliest = useMemo(
    () => (fills.length ? monthKey(fills[0].date) : monthKey(Date.now())),
    [fills],
  );
  const { fromTs, toTs } = boundsFor(range, month, earliest, customFrom, customTo);
  const chartTo = Math.min(toTs, endOfDay(Date.now()));

  // A leg belongs to the period of the fill that CLOSES it. The distance it
  // measures may reach back before the period started — that is unavoidable,
  // since a reading spans two fills, and it is said on the card rather than
  // quietly trimmed.
  const legs = useMemo(() => all.legs.filter((l) => l.at >= fromTs && l.at <= chartTo), [all.legs, fromTs, chartTo]);
  const summary = useMemo(() => fuelSummary(legs), [legs]);
  const inPeriod = useMemo(() => fills.filter((f) => f.date >= fromTs && f.date <= chartTo), [fills, fromTs, chartTo]);

  const economy: LineSeries[] = [{
    key: 'kmPerL',
    name: 'km/L',
    color: C.positive,
    values: legs.map((l) => Math.round((l.distance / l.litres) * 100)),
    fill: true,
  }];
  // Sen per litre, as an integer so the chart's axis formatter (which speaks sen)
  // reads it correctly.
  const priceSeries: LineSeries[] = [{
    key: 'price',
    name: 'Price/L',
    color: C.warn,
    values: inPeriod.map((f) => (f.litres > 0 ? Math.round(f.amount / f.litres) : null)),
    fill: true,
  }];

  const legByTxn = useMemo(() => {
    const m = new Map<string, FuelLeg>();
    for (const l of all.legs) m.set(l.txnId, l);
    return m;
  }, [all.legs]);

  // Nothing set up at all is a different problem from nothing recorded yet, and
  // both are different from "not enough to measure". Each gets its own answer.
  if (state.vehicles.length === 0) {
    return (
      <Shell back={back}>
        <View style={{ paddingHorizontal: 18 }}>
        <Card style={{ paddingVertical: 8, marginTop: 16 }}>
          <EmptyState
            icon="car-outline"
            title="No vehicles yet"
            sub="Add the car you fill up, then turn on fuel tracking for your Petrol category — the odometer and litres you enter are what make km/L knowable."
            cta="Add a vehicle"
            onPress={openVehicle}
          />
        </Card>
        </View>
      </Shell>
    );
  }

  return (
    <Shell back={back}>
      <ScrollView {...keep.bind} style={styles.flex} contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        <PeriodPicker
          range={range}
          onRange={setRange}
          month={month}
          setMonth={setMonth}
          earliest={earliest}
          customFrom={customFrom}
          customTo={customTo}
          onCustomFrom={setCustomFrom}
          onCustomTo={setCustomTo}
        />

        {/* Only worth a row when there is a choice to make. */}
        {vehicles.length > 1 || loose > 0 ? (
          <View style={{ marginBottom: 8 }}>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingVertical: 6, alignItems: 'center' }}>
              {vehicles.map((v) => (
                <Pressable
                  key={v.id}
                  onPress={() => { tick(); setPicked(v.id); }}
                  style={[styles.filterChip, vehicleId === v.id && styles.filterChipOn]}
                >
                  <Text style={[styles.filterChipT, vehicleId === v.id && { color: C.primary }]}>{v.plate}</Text>
                </Pressable>
              ))}
              {loose > 0 ? (
                <Pressable
                  onPress={() => { tick(); setPicked(null); }}
                  style={[styles.filterChip, vehicleId === null && styles.filterChipOn]}
                >
                  <Text style={[styles.filterChipT, vehicleId === null && { color: C.primary }]}>Not attributed · {loose}</Text>
                </Pressable>
              ) : null}
            </ScrollView>
          </View>
        ) : null}

        <LinearGradient colors={G.primary} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={[styles.stat, shadow.md]}>
          <Text style={styles.statLabel}>
            Fuel economy · {summary.legs} reading{summary.legs === 1 ? '' : 's'}
          </Text>
          <Text style={styles.statBig}>
            {fmtEconomy(summary.kmPerL)} <Text style={styles.heroCur}>km/L</Text>
          </Text>
          <Text style={styles.statSub}>
            {summary.kmPerL == null
              ? 'Two full tanks are needed before this can be measured'
              : `${fmtPer100(summary.lPer100km)} L/100km · RM${fmtPerKm(summary.senPerKm)}/km`}
          </Text>
          {summary.legs > 0 ? (
            <View style={{ marginTop: 14, paddingTop: 12, borderTopWidth: 1, borderTopColor: 'rgba(255,255,255,0.2)' }}>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', columnGap: 18, rowGap: 6 }}>
                <Stat label="Best" value={`${fmtEconomy(summary.best)} km/L`} />
                <Stat label="Worst" value={`${fmtEconomy(summary.worst)} km/L`} />
                <Stat label="Distance" value={`${fmtKm(summary.distance)} km`} />
                <Stat label="Fuel" value={`${fmtLitres(summary.litres)} L`} />
                <Stat label="Spent" value={`RM${amt(summary.cost)}`} />
              </View>
            </View>
          ) : null}
        </LinearGradient>

        {/* The honest empty states. A reading needs TWO full tanks, so a short
            period can hold fills and still measure nothing — say which it is
            rather than drawing a chart with no points. */}
        {summary.legs === 0 ? (
          <Card style={{ paddingVertical: 8, marginTop: 16 }}>
            <EmptyState
              icon="speedometer-outline"
              title={
                fills.length === 0 ? 'No fills recorded yet'
                : inPeriod.length === 0 ? 'No fills in this period'
                : 'Not enough to measure yet'
              }
              sub={
                fills.length === 0
                  ? 'Turn on fuel tracking for your petrol category, then log a fill with its odometer and litres.'
                  : inPeriod.length === 0
                    ? 'Widen the period above — your fills are outside it.'
                    : 'Economy is measured between two full tanks. One more full fill and this starts working.'
              }
            />
          </Card>
        ) : (
          <>
            <Card style={{ marginTop: 16 }}>
              <Text style={[styles.cardTitle, { marginBottom: 2 }]}>Economy per reading</Text>
              <Text style={{ fontSize: 11.5, fontWeight: '600', color: C.muted }}>
                Higher is better. Each point spans two full tanks.
              </Text>
              <View style={{ marginTop: 10 }}>
                  {/* Values are hundredths of a km/L so the scale has resolution
                    to work with; the formatter turns them back. Without it the
                    axis would read "RM13.5" — LineChart plots money by default. */}
                <LineChart
                  series={economy}
                  labels={legs.map((l) => shortDate(l.at))}
                  height={140}
                  caption="Drag across to read"
                  format={(v) => `${(v / 100).toFixed(1)} km/L`}
                />
              </View>
            </Card>

            <Card style={{ marginTop: 16 }}>
              <Text style={[styles.cardTitle, { marginBottom: 2 }]}>What you paid per litre</Text>
              <Text style={{ fontSize: 11.5, fontWeight: '600', color: C.muted }}>
                One point per fill, part-fills included.
              </Text>
              <View style={{ marginTop: 10 }}>
                {/* Sen per litre, so the money default is right here — but to
                    three places, because 2.05 and 2.08 are a real difference. */}
                <LineChart
                  series={priceSeries}
                  labels={inPeriod.map((f) => shortDate(f.date))}
                  height={120}
                  caption="Drag across to read"
                  format={(v) => `RM${(v / 100).toFixed(3)}`}
                />
              </View>
            </Card>
          </>
        )}

        {/* A dropped reading is a typo, not a fact. Named so it can be fixed —
            the fill is tappable straight through to its record. */}
        {all.skipped > 0 ? (
          <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 10, marginTop: 16, backgroundColor: tint(C.warn, '18'), borderRadius: 16, padding: 14 }}>
            <Ionicons name="alert-circle-outline" size={18} color={C.warn} style={{ marginTop: 1 }} />
            <Text style={{ flex: 1, color: C.inkSoft, fontWeight: '600', fontSize: 12.5, lineHeight: 18 }}>
              {all.skipped} reading{all.skipped === 1 ? '' : 's'} left out because the odometer did not move forward. Open the fills below and check them.
            </Text>
          </View>
        ) : null}

        {inPeriod.length > 0 ? (
          <>
            <Text style={[styles.sectionT, { marginTop: 24, marginBottom: 12, marginHorizontal: 4 }]}>Fills</Text>
            <View style={{ gap: 8 }}>
              {[...inPeriod].reverse().map((f) => {
                const leg = legByTxn.get(f.txnId);
                return (
                  <PressableScale key={f.txnId} onPress={() => openTxn(f.txnId)} style={[styles.histRow, { alignItems: 'flex-start' }]}>
                    <View style={[styles.rowIc, { backgroundColor: tint(f.full ? C.primary : C.muted, '22'), marginRight: 0 }]}>
                      <MaterialCommunityIcons name={f.full ? 'gas-station' : 'gas-station-outline'} size={18} color={f.full ? C.primary : C.muted} />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.histMonth} numberOfLines={1}>
                        {fmtLitres(f.litres)} L · {fmtKm(f.odometer)} km
                      </Text>
                      <Text style={styles.histSub} numberOfLines={1}>
                        {dateLabel(f.date)} · RM{amt(f.amount)}
                        {f.litres > 0 ? ` · RM${(f.amount / 100 / f.litres).toFixed(3)}/L` : ''}
                      </Text>
                      {!f.full ? <Text style={[styles.histSub, { color: C.warn }]}>Part-fill · counted toward the next full tank</Text> : null}
                    </View>
                    {leg ? (
                      <View style={{ alignItems: 'flex-end' }}>
                        <Text style={[styles.histAmt, { color: C.positive }]}>{fmtEconomy(leg.distance / leg.litres)}</Text>
                        <Text style={styles.histSub}>km/L</Text>
                      </View>
                    ) : null}
                    <Ionicons name="chevron-forward" size={15} color={C.faint} />
                  </PressableScale>
                );
              })}
            </View>
          </>
        ) : null}

        <Text style={[styles.subHint, { marginTop: 18 }]}>
          A reading spans two full tanks, so its distance can reach back before the period above.
        </Text>
      </ScrollView>
    </Shell>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <View>
      <Text style={styles.heroStatL}>{label}</Text>
      <Text style={styles.heroStatV}>{value}</Text>
    </View>
  );
}

// The header is the same whichever state the page is in, so it lives in one place.
function Shell({ back, children }: { back: () => void; children: React.ReactNode }) {
  return (
    <View style={styles.flex}>
      <View style={styles.subHeader}>
        <Pressable onPress={back} hitSlop={12} style={styles.backBtn}>
          <Ionicons name="chevron-back" size={22} color={C.ink} />
        </Pressable>
        <Text style={styles.subTitle}>Petrol</Text>
        <View style={{ width: 36 }} />
      </View>
      {children}
    </View>
  );
}

export { PetrolScreen };
