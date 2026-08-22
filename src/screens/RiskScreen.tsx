import React from 'react';
import { View, ScrollView, Pressable } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { LinearGradient } from 'expo-linear-gradient';
import { colors as C, gradient as G, shadow, tint, PALETTE } from '../../theme';
import { styles } from '../theme/styles';
import { SHORT } from '../lib/format';
import { useKeepScroll } from '../lib/keepScroll';
import { fmtCount, pctLabel } from '../lib/risk';
import { symbolOf } from '../lib/currency';
import { useAmount } from '../lib/privacy';
import { useStore, positionsIn, positionMargin, riskExposure } from '../../store';
import type { RiskPosition } from '../../store';
import { Text, Card, GButton, EmptyState, PressableScale, HideToggle } from '../components/primitives';
import { SplitBar } from '../components/charts';
import type { Slice } from '../components/charts';

// A red take on gradient.primary, for the one state that has to be impossible to
// miss. Literal hexes like the shared gradients — they sit on a coloured surface,
// so they don't follow the theme.
const DANGER_GRAD = ['#FB7185', '#EF4444', '#B91C1C'] as const;

// When the position was opened, to the minute. Two lots of the same instrument
// bought an hour apart are different decisions, so the time earns its place.
const stampLabel = (ts: number) => {
  const d = new Date(ts);
  const h = d.getHours();
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${d.getDate()} ${SHORT[d.getMonth()]} ${d.getFullYear()}, ${h12}:${String(d.getMinutes()).padStart(2, '0')}${h < 12 ? 'am' : 'pm'}`;
};

// A stable colour per position. Positions carry no colour of their own, and
// picking by list index would repaint the whole bar every time one was opened.
const colorFor = (id: string) => {
  let h = 0;
  for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) >>> 0;
  return PALETTE[h % PALETTE.length];
};

// One open position: what it is, the working behind its margin, and what share
// of the account's committed margin it accounts for.
function PositionRow({ position, total, cur, onPress }: { position: RiskPosition; total: number; cur: string; onPress: () => void }) {
  const amt = useAmount();
  const margin = positionMargin(position);
  const color = colorFor(position.id);
  return (
    <PressableScale onPress={onPress} style={[styles.histRow, { alignItems: 'flex-start' }]}>
      <View style={{ width: 36, height: 36, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: tint(color, '22') }}>
        <Ionicons name="layers-outline" size={18} color={color} />
      </View>
      <View style={{ flex: 1 }}>
        {/* Upper-cased on the way out as well as on the way in, so a position
            saved before the form started doing it still reads as a ticker. */}
        <Text style={styles.histMonth} numberOfLines={1}>{position.name.toUpperCase()}</Text>
        {/* The working, not just the answer — so a wrong figure can be traced
            to the field that caused it without opening the form. */}
        <Text style={styles.histSub} numberOfLines={1}>
          {cur}{amt(position.price)} × {fmtCount(position.multiplier)} × {fmtCount(position.quantity)}
        </Text>
        {position.note ? (
          <Text style={[styles.histSub, { color: C.inkSoft }]} numberOfLines={2}>{position.note}</Text>
        ) : null}
        <Text style={[styles.histSub, { color: C.faint }]} numberOfLines={1}>Opened {stampLabel(position.createdAt)}</Text>
      </View>
      <View style={{ alignItems: 'flex-end' }}>
        <Text style={styles.histAmt}>{cur}{amt(margin)}</Text>
        <Text style={[styles.histSub, { color, fontWeight: '800' }]}>{pctLabel(margin, total)}</Text>
      </View>
    </PressableScale>
  );
}

// The register for one trading account. Everything on it is derived from the
// positions below — nothing is stored as a total, so a corrected price moves the
// headline, the bar and the warning together.
function RiskScreen({
  accountId,
  back,
  switchAccount,
  openAccount,
  openPosition,
}: {
  accountId: string | null;
  back: () => void;
  switchAccount: () => void;
  openAccount: (id: string) => void;
  openPosition: (id?: string) => void;
}) {
  const { state } = useStore();
  const amt = useAmount();
  // Above the early return below — a hook cannot be called conditionally. Keyed
  // per account, since each has a register of its own length.
  const keep = useKeepScroll('risk:' + (accountId ?? ''));
  const account = accountId ? state.riskAccounts.find((a) => a.id === accountId) ?? null : null;

  // Deleting the account you were looking at is a normal thing to do from the
  // edit sheet, and it leaves this screen pointing at nothing. Say so rather
  // than rendering an empty register that looks like lost data.
  if (!account) {
    return (
      <View style={styles.flex}>
        <View style={styles.subHeader}>
          <Pressable onPress={back} hitSlop={12} style={styles.backBtn}>
            <Ionicons name="chevron-back" size={22} color={C.ink} />
          </Pressable>
          <Text style={styles.subTitle}>Risk calculator</Text>
          <View style={{ width: 36 }} />
        </View>
        <View style={{ paddingHorizontal: 18 }}>
          <Card style={{ paddingVertical: 8, marginTop: 16 }}>
            <EmptyState
              icon="speedometer-outline"
              title="No account selected"
              sub="The account you were looking at is gone. Pick another one, or create a new one."
              cta="Choose an account"
              onPress={switchAccount}
            />
          </Card>
        </View>
      </View>
    );
  }

  // Every figure on this page is labelled in the account's own currency.
  const cur = symbolOf(account.currency);
  const positions = positionsIn(state, account.id);
  const { balance, used, free, pct, over } = riskExposure(state, account.id);
  const slices: Slice[] = positions.map((p) => ({
    key: p.id,
    name: p.name.toUpperCase(),
    color: colorFor(p.id),
    amount: positionMargin(p),
  }));

  return (
    <View style={styles.flex}>
      {/* Left-aligned rather than centred: the title is the account's own name,
          and two controls sit on the right. */}
      <View style={styles.subHeader}>
        <Pressable onPress={back} hitSlop={12} style={styles.backBtn}>
          <Ionicons name="chevron-back" size={22} color={C.ink} />
        </Pressable>
        <View style={{ flex: 1, marginLeft: 12 }}>
          <Text style={styles.subTitle} numberOfLines={1}>{account.name}</Text>
          <Text style={{ fontSize: 11.5, fontWeight: '700', color: C.muted }}>Risk calculator</Text>
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <Pressable onPress={switchAccount} hitSlop={10} style={styles.backBtn} accessibilityLabel="Switch account">
            <Ionicons name="swap-horizontal" size={19} color={C.primary} />
          </Pressable>
          <HideToggle />
        </View>
      </View>

      <ScrollView {...keep.bind} style={styles.flex} contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        <LinearGradient
          colors={over ? DANGER_GRAD : G.primary}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={[styles.stat, shadow.md]}
        >
          <Text style={styles.statLabel}>Total margin · {positions.length} position{positions.length === 1 ? '' : 's'}</Text>
          <Text style={styles.statBig}>{cur} {amt(used)}</Text>
          <Text style={styles.statSub}>
            {balance > 0
              ? `${Math.round(pct)}% of your ${cur}${amt(balance)} balance`
              : 'No balance set on this account yet'}
          </Text>
          {/* The same white-on-gradient track Home uses for its month. Clamped
              at full: past the balance the bar has nowhere further to go, and
              the card has already turned red to say so. Only drawn when there is
              a balance — with none there is no denominator, so a bar would be
              showing a share of nothing. */}
          {balance > 0 ? (
            <View style={[styles.heroTrack, { marginTop: 14, marginBottom: 0 }]}>
              <View style={[styles.heroFill, { width: (`${Math.max(2, Math.min(100, pct))}%` as any) }]} />
            </View>
          ) : null}
          {/* The headroom, in the same breath as the total — it is the number
              that decides whether another lot is affordable. */}
          {balance > 0 || used > 0 ? (
            <View style={{ marginTop: 14, paddingTop: 12, borderTopWidth: 1, borderTopColor: 'rgba(255,255,255,0.2)' }}>
              <Text style={styles.heroStatL}>{over ? 'Over your balance by' : 'Room left before you are over'}</Text>
              <Text style={[styles.heroStatV, { fontSize: 17, marginTop: 2 }]}>{cur}{amt(Math.abs(free))}</Text>
            </View>
          ) : null}
        </LinearGradient>

        {/* The whole reason the calculator exists. Deliberately its own block
            below the headline rather than a colour on it — a figure you have to
            interpret is not a warning. */}
        {over ? (
          <View
            style={{
              flexDirection: 'row', alignItems: 'flex-start', gap: 11, marginTop: 14,
              backgroundColor: tint(C.danger, '18'), borderWidth: 1.5, borderColor: C.danger,
              borderRadius: 18, padding: 15,
            }}
          >
            <Ionicons name="warning" size={20} color={C.danger} style={{ marginTop: 1 }} />
            <View style={{ flex: 1 }}>
              <Text style={{ fontSize: 14.5, fontWeight: '800', color: C.danger }}>High risk — this is not healthy</Text>
              <Text style={{ fontSize: 13, fontWeight: '600', color: C.inkSoft, lineHeight: 19, marginTop: 5 }}>
                Your open positions tie up {cur}{amt(used)}, which is {cur}{amt(-free)} more than this account holds
                {balance > 0 ? ` (${cur}${amt(balance)})` : ''}. Sell some lots to bring the margin back under your balance.
              </Text>
            </View>
          </View>
        ) : null}

        <Card style={{ marginTop: 16 }}>
          <View style={{ flexDirection: 'row', alignItems: 'flex-start' }}>
            <View style={{ flex: 1 }}>
              <Text style={styles.savTotLabel}>ACCOUNT BALANCE</Text>
              <Text style={styles.savTotBig}>{cur}{amt(balance)}</Text>
              {account.note ? (
                <Text style={{ color: C.muted, fontWeight: '600', fontSize: 12.5, lineHeight: 18, marginTop: 4 }}>{account.note}</Text>
              ) : null}
            </View>
            <Pressable onPress={() => openAccount(account.id)} hitSlop={10} style={styles.histIconBtn}>
              <Ionicons name="pencil" size={15} color={C.primary} />
            </Pressable>
          </View>
          {balance === 0 ? (
            <Text style={{ color: C.warn, fontWeight: '700', fontSize: 12.5, marginTop: 8, lineHeight: 18 }}>
              Set a balance and the calculator can tell you how much of it your lots have committed.
            </Text>
          ) : null}
        </Card>

        {slices.length > 0 ? (
          <Card style={{ marginTop: 16 }}>
            <Text style={styles.savTotLabel}>WHERE THE MARGIN SITS</Text>
            <View style={{ marginTop: 2 }}>
              <SplitBar slices={slices} cur={cur} />
            </View>
          </Card>
        ) : null}

        {positions.length > 0 ? (
          <>
            <Text style={[styles.sectionT, { marginTop: 24, marginBottom: 12, marginHorizontal: 4 }]}>Positions</Text>
            <View style={{ gap: 8 }}>
              {positions.map((p) => (
                <PositionRow key={p.id} position={p} total={used} cur={cur} onPress={() => openPosition(p.id)} />
              ))}
            </View>
          </>
        ) : (
          <Card style={{ paddingVertical: 8, marginTop: 16 }}>
            <EmptyState
              icon="layers-outline"
              title="No positions yet"
              sub="Add what you hold — price, multiplier and quantity — and the margin it ties up is worked out for you."
            />
          </Card>
        )}

        <View style={{ marginTop: 18 }}>
          <GButton label="New position" icon="add" onPress={() => openPosition()} />
        </View>

        <Text style={[styles.subHint, { marginTop: 18 }]}>
          The risk calculator is separate from your budget. Nothing here counts as money you can spend.
        </Text>
      </ScrollView>
    </View>
  );
}

export { RiskScreen };
