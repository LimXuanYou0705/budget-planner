import React, { useState } from 'react';
import { View, ScrollView, Pressable } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { LinearGradient } from 'expo-linear-gradient';
import { colors as C, gradient as G, shadow, money, tint } from '../../theme';
import { styles } from '../theme/styles';
import { SHORT, monthKey, tick } from '../lib/format';
import { useKeepScroll } from '../lib/keepScroll';
import { useStore, sortedAssetRecords, latestAssetRecord, assetTotal, assetRecordForMonth, computedAssets, computedBalance, assetSplit } from '../../store';
import type { AssetRecord } from '../../store';
import { Text, Card, GButton, EmptyState, PressableScale } from '../components/primitives';
import { SplitBar, toSlices } from '../components/charts';
import type { Slice } from '../components/charts';

const dateLabel = (ts: number) => {
  const d = new Date(ts);
  return `${d.getDate()} ${SHORT[d.getMonth()]} ${d.getFullYear()}`;
};
const monthLabel = (ts: number) => {
  const d = new Date(ts);
  return `${SHORT[d.getMonth()]} ${d.getFullYear()}`;
};
// When the record was actually saved, as opposed to the day it describes. These
// differ whenever you backdate, and it is the tiebreak between two records that
// share an as-of date, so it is worth being able to see.
const stampLabel = (ts: number) => {
  const d = new Date(ts);
  const h = d.getHours();
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${dateLabel(ts)}, ${h12}:${String(d.getMinutes()).padStart(2, '0')}${h < 12 ? 'am' : 'pm'}`;
};

// One line of the reconciliation breakdown, on the gradient card.
function Line({ label, amount, strong }: { label: string; amount: number; strong?: boolean }) {
  return (
    <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
      <Text style={styles.heroStatL}>{label}</Text>
      <Text style={[styles.heroStatV, strong && { fontSize: 17 }]}>
        {amount < 0 ? '−' : ''}RM{money(Math.abs(amount))}
      </Text>
    </View>
  );
}

// How the recorded total lines up with what the app expected you to be holding:
// money set aside in goals, plus the month's income you hadn't spent yet. Both
// figures are read off the record, not recomputed from today's data, so an old
// record still reconciles against what was true when it was written.
function ReconcileCard({ record }: { record: AssetRecord }) {
  const actual = assetTotal(record);
  const saved = record.computedSaved;
  const left = record.computedLeft;
  const expected = saved + left;
  const diff = actual - expected;
  // A ringgit-perfect match is unrealistic, so allow a small band before calling
  // it a mismatch: RM10, or 1% of the total for larger balances.
  const tol = Math.max(1000, Math.round(Math.max(actual, expected) * 0.01));
  const tallies = Math.abs(diff) <= tol;
  const nothingToCompare = saved === 0 && left === 0;

  return (
    <LinearGradient colors={G.primary} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={[styles.stat, shadow.md]}>
      <Text style={styles.statLabel}>{record.name} · as of {dateLabel(record.date)}</Text>
      <Text style={styles.statBig}>RM {money(actual)}</Text>
      <Text style={styles.statSub}>Recorded {stampLabel(record.createdAt)}</Text>
      {nothingToCompare ? (
        <Text style={styles.heroWelcome}>
          Nothing to compare against yet — set your income and add a savings goal, and your next record will reconcile against them.
        </Text>
      ) : (
        <>
          <View style={{ marginTop: 16, paddingTop: 14, borderTopWidth: 1, borderTopColor: 'rgba(255,255,255,0.18)' }}>
            <Line label="Tracked in goals" amount={saved} />
            <Line label="Left to spend · all months" amount={left} />
            <View style={{ height: 1, backgroundColor: 'rgba(255,255,255,0.18)', marginTop: 2, marginBottom: 10 }} />
            <Line label="Expected" amount={expected} strong />
            <Line label={tallies ? 'Difference' : diff >= 0 ? 'Unaccounted for' : 'Missing'} amount={diff} strong />
          </View>
          <Text style={styles.heroWelcome}>
            {tallies
              ? 'Tallies ✓ — your accounts match what the app expected.'
              : diff >= 0
                ? 'You hold more than the app accounts for — money from before you started tracking, or income you haven’t logged.'
                : 'Your accounts hold less than expected — most likely spending that hasn’t been logged yet.'}
          </Text>
        </>
      )}
    </LinearGradient>
  );
}

// The by-location breakdown. The headline is the ONE computed-assets figure;
// everything below it is a decomposition of that number, closed off by a
// residual so the parts always sum to the whole. Untagged transactions are
// counted in the headline and land in the residual — never dropped.
function ComputedView({ openAssetRecord, openTransactions }: { openAssetRecord: (id?: string) => void; openTransactions: (accountId?: string) => void }) {
  const { state } = useStore();
  const [catFilter, setCatFilter] = useState<string | null>(null);

  const headline = computedAssets(state);
  const rows = state.assetAccounts.map((a) => ({ account: a, computed: computedBalance(state, a.id) }));
  const known = rows.reduce((sum, r) => sum + r.computed.amount, 0);
  const residual = headline - known;
  const untagged = state.transactions.filter((t) => !t.accountId).length;

  // Deliberately ignores the chip filter below — this is the overview the filter
  // narrows away from. assetSplit is shared with the Budget page so the two
  // can't drift.
  const slices: Slice[] = toSlices(assetSplit(state));

  const groups = state.assetCategories
    .filter((c) => !catFilter || c.id === catFilter)
    .map((cat) => ({ cat, rows: rows.filter((r) => r.account.categoryId === cat.id) }))
    .filter((g) => g.rows.length > 0);

  if (state.assetAccounts.length === 0) {
    return (
      <Card style={{ paddingVertical: 8, marginTop: 16 }}>
        <EmptyState
          icon="calculator-outline"
          title="Nothing to compute yet"
          sub="Add your accounts, record their balances once, then tag transactions — the app keeps each balance up to date from there."
        />
      </Card>
    );
  }

  return (
    <>
      <LinearGradient colors={G.primary} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={[styles.stat, shadow.md]}>
        <Text style={styles.statLabel}>Computed assets · today</Text>
        <Text style={styles.statBig}>RM {money(headline)}</Text>
        <Text style={styles.statSub}>Money set aside in goals, plus this month's unspent income</Text>
      </LinearGradient>

      <Card style={{ marginTop: 16 }}>
        <Text style={styles.savTotLabel}>WHERE IT SITS</Text>
        <View style={{ marginTop: 2 }}>
          <SplitBar slices={slices} />
        </View>
        {slices.every((x) => x.amount <= 0) ? (
          <Text style={{ color: C.muted, fontWeight: '600', fontSize: 12.5, marginTop: 6 }}>
            Record what your accounts hold and tag a few transactions — the split appears here.
          </Text>
        ) : null}
        {/* A negative slice can't be drawn, so it is named instead rather than
            silently vanishing from a bar that claims to cover everything. */}
        {residual < 0 ? (
          <Text style={{ color: C.danger, fontWeight: '600', fontSize: 12, marginTop: 8, lineHeight: 17 }}>
            Accounts hold RM{money(-residual)} more than the computed total — the bar shows them alone.
          </Text>
        ) : null}
      </Card>

      {state.assetCategories.length > 1 ? (
        <View style={{ marginTop: 10 }}>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingVertical: 6, alignItems: 'center' }}>
            <Pressable onPress={() => { tick(); setCatFilter(null); }} style={[styles.filterChip, !catFilter && styles.filterChipOn]}>
              <Text style={[styles.filterChipT, !catFilter && { color: C.primary }]}>All</Text>
            </Pressable>
            {state.assetCategories.map((c) => (
              <Pressable key={c.id} onPress={() => { tick(); setCatFilter(c.id); }} style={[styles.filterChip, catFilter === c.id && styles.filterChipOn]}>
                <Text style={[styles.filterChipT, catFilter === c.id && { color: C.primary }]}>{c.name}</Text>
              </Pressable>
            ))}
          </ScrollView>
        </View>
      ) : null}

      {groups.map(({ cat, rows: accs }) => {
        const catTotal = accs.reduce((s, r) => s + r.computed.amount, 0);
        return (
          <Card key={cat.id} style={{ marginTop: 16 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
              <View style={[styles.rowIc, { backgroundColor: tint(cat.color, '22'), marginRight: 0 }]}>
                <MaterialCommunityIcons name={cat.icon as any} size={18} color={cat.color} />
              </View>
              <Text style={[styles.cardTitle, { flex: 1, marginBottom: 0 }]} numberOfLines={1}>{cat.name}</Text>
              <Text style={styles.histAmt}>RM{money(catTotal)}</Text>
            </View>
            <View style={{ marginTop: 12, gap: 8 }}>
              {accs.map(({ account, computed }) => (
                <PressableScale
                  key={account.id}
                  onPress={() => openTransactions(account.id)}
                  style={[styles.histRow, account.archived && { opacity: 0.55 }]}
                >
                  <View style={{ flex: 1 }}>
                    <Text style={styles.histMonth} numberOfLines={1}>{account.name}</Text>
                    <Text style={styles.histSub}>
                      {computed.since ? `as of ${dateLabel(computed.since)}` : 'tagged activity only'}
                      {account.archived ? ' · archived' : ''}
                    </Text>
                  </View>
                  <Text style={[styles.histAmt, computed.amount < 0 && { color: C.danger }]}>
                    {computed.amount < 0 ? '−' : ''}RM{money(Math.abs(computed.amount))}
                  </Text>
                  <Ionicons name="chevron-forward" size={15} color={C.faint} />
                </PressableScale>
              ))}
            </View>
          </Card>
        );
      })}

      {/* Closes the gap between the headline and what could be placed in an
          account: untagged transactions, accounts with no starting balance, and
          money that predates the app. Tapping it goes to the tagging tool. */}
      <Card style={{ marginTop: 16 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center' }}>
          <View style={{ flex: 1 }}>
            <Text style={styles.histMonth}>Not attributed to an account</Text>
            <Text style={styles.histSub}>
              {untagged > 0
                ? `${untagged} untagged transaction${untagged === 1 ? '' : 's'}, plus anything from before you started`
                : 'Money from before you started tracking'}
            </Text>
          </View>
          <Text style={[styles.histAmt, residual < 0 && { color: C.danger }]}>
            {residual < 0 ? '−' : ''}RM{money(Math.abs(residual))}
          </Text>
        </View>
        {untagged > 0 ? (
          <Pressable onPress={() => openTransactions('none')} style={{ alignSelf: 'flex-start', marginTop: 12 }}>
            <Text style={{ color: C.primary, fontWeight: '700', fontSize: 13.5 }}>Assign {untagged} transaction{untagged === 1 ? '' : 's'} →</Text>
          </Pressable>
        ) : null}
      </Card>

      <Text style={[styles.subHint, { marginTop: 18 }]}>
        Accounts and the residual always add up to the computed total above.
      </Text>
    </>
  );
}

// `view` is owned by Root: this screen unmounts whenever the record editor opens,
// so keeping the selected tab local would silently reset it on the way back.
function AssetsScreen({ back, view, setView, openAssetRecord, openAssetCategory, openAssetAccount, openTransactions }: any) {
  const { state } = useStore();
  // Opening a record, or an account's transactions, unmounts this screen. Coming
  // back should return you to the row you tapped, not the top of the page.
  const keep = useKeepScroll('assets');

  const records = sortedAssetRecords(state);
  const latest = latestAssetRecord(state);

  return (
    <View style={styles.flex}>
      <View style={styles.subHeader}>
        <Pressable onPress={back} hitSlop={12} style={styles.backBtn}>
          <Ionicons name="chevron-back" size={22} color={C.ink} />
        </Pressable>
        <Text style={styles.subTitle}>Assets</Text>
        <View style={{ width: 36 }} />
      </View>

      <ScrollView {...keep.bind} style={styles.flex} contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        <View style={styles.seg}>
          {([['records', 'Records'], ['computed', 'Computed'], ['accounts', 'Accounts']] as const).map(([v, label]) => (
            <Pressable key={v} style={styles.segItem} onPress={() => { tick(); setView(v); }}>
              {view === v ? (
                <LinearGradient colors={G.primary} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={styles.segActive}>
                  <Text style={styles.segActiveT}>{label}</Text>
                </LinearGradient>
              ) : (
                <View style={styles.segIdle}><Text style={styles.segIdleT}>{label}</Text></View>
              )}
            </Pressable>
          ))}
        </View>

        {view === 'computed' ? (
          <ComputedView openAssetRecord={openAssetRecord} openTransactions={openTransactions} />
        ) : view === 'records' ? (
          <>
            {latest ? <ReconcileCard record={latest} /> : null}

            {records.length > 0 ? (
              <>
                <Text style={[styles.sectionT, { marginTop: 24, marginBottom: 12, marginHorizontal: 4 }]}>History</Text>
                <View style={{ gap: 8 }}>
                  {records.map((r) => {
                    const counts = assetRecordForMonth(state, monthKey(r.date))?.id === r.id;
                    return (
                      <PressableScale key={r.id} onPress={() => openAssetRecord(r.id)} style={styles.histRow}>
                        <View style={{ flex: 1 }}>
                          <Text style={styles.histMonth} numberOfLines={1}>{r.name}</Text>
                          <Text style={styles.histSub}>
                            as of {dateLabel(r.date)}
                            {counts ? ` · counts for ${monthLabel(r.date)}` : ''}
                          </Text>
                          <Text style={[styles.histSub, { color: C.faint }]} numberOfLines={1}>
                            recorded {stampLabel(r.createdAt)}
                          </Text>
                        </View>
                        <Text style={styles.histAmt}>RM{money(assetTotal(r))}</Text>
                        <Ionicons name="chevron-forward" size={16} color={C.faint} />
                      </PressableScale>
                    );
                  })}
                </View>
              </>
            ) : (
              <Card style={{ paddingVertical: 8, marginTop: 16 }}>
                <EmptyState
                  icon="documents-outline"
                  title="No records yet"
                  sub="Write down what every account holds today, and check it against what the app says you've saved."
                  cta={state.assetAccounts.length > 0 ? 'Record my assets' : undefined}
                  onPress={state.assetAccounts.length > 0 ? () => openAssetRecord() : undefined}
                />
              </Card>
            )}

            {state.assetAccounts.length > 0 ? (
              <View style={{ marginTop: 18 }}>
                <GButton label="New record" icon="add" onPress={() => openAssetRecord()} />
              </View>
            ) : (
              <View style={{ marginTop: 18 }}>
                <GButton label="Set up accounts first" icon="arrow-forward" onPress={() => { tick(); setView('accounts'); }} />
              </View>
            )}
          </>
        ) : (
          <>
            {state.assetCategories.length === 0 ? (
              <Card style={{ paddingVertical: 8, marginTop: 16 }}>
                <EmptyState
                  icon="albums-outline"
                  title="No categories yet"
                  sub="Group your money by where it sits — Bank, E-wallet, Cash, Investment."
                  cta="Create a category"
                  onPress={() => openAssetCategory()}
                />
              </Card>
            ) : null}

            {state.assetCategories.map((cat) => {
              const accs = state.assetAccounts.filter((a) => a.categoryId === cat.id);
              const live = accs.filter((a) => !a.archived);
              const archived = accs.filter((a) => a.archived);
              return (
                <Card key={cat.id} style={{ marginTop: 16 }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                    <View style={[styles.rowIc, { backgroundColor: tint(cat.color, '22'), marginRight: 0 }]}>
                      <MaterialCommunityIcons name={cat.icon as any} size={18} color={cat.color} />
                    </View>
                    <Text style={[styles.cardTitle, { flex: 1, marginBottom: 0 }]} numberOfLines={1}>{cat.name}</Text>
                    <Pressable onPress={() => openAssetCategory(cat.id)} hitSlop={10} style={styles.histIconBtn}>
                      <Ionicons name="pencil" size={15} color={C.primary} />
                    </Pressable>
                  </View>

                  {accs.length === 0 ? (
                    <Text style={{ color: C.muted, fontWeight: '600', fontSize: 12.5, marginTop: 12 }}>No accounts in this category yet.</Text>
                  ) : (
                    <View style={{ marginTop: 12, gap: 8 }}>
                      {[...live, ...archived].map((a) => (
                        <PressableScale
                          key={a.id}
                          onPress={() => openAssetAccount(a.id)}
                          style={[styles.histRow, a.archived && { opacity: 0.55 }]}
                        >
                          <View style={{ flex: 1 }}>
                            <Text style={styles.histMonth} numberOfLines={1}>{a.name}</Text>
                            {a.archived ? <Text style={styles.histSub}>Archived · kept in past records</Text> : null}
                          </View>
                          <Ionicons name="chevron-forward" size={16} color={C.faint} />
                        </PressableScale>
                      ))}
                    </View>
                  )}

                  <Pressable onPress={() => openAssetAccount(undefined, cat.id)} style={{ alignSelf: 'flex-start', marginTop: 12 }}>
                    <Text style={{ color: C.primary, fontWeight: '700', fontSize: 13.5 }}>+ Add account</Text>
                  </Pressable>
                </Card>
              );
            })}

            {state.assetCategories.length > 0 ? (
              <View style={{ marginTop: 18 }}>
                <GButton label="Add category" icon="add" onPress={() => openAssetCategory()} />
              </View>
            ) : null}
          </>
        )}
      </ScrollView>
    </View>
  );
}

export { AssetsScreen };
