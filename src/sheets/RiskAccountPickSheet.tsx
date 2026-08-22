import React from 'react';
import { View, Pressable } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { colors as C, money, tint } from '../../theme';
import { styles } from '../theme/styles';
import { pctLabel } from '../lib/risk';
import { symbolOf } from '../lib/currency';
import { useStore, riskExposure, positionsIn } from '../../store';
import { Text, GButton, EmptyState, PressableScale } from '../components/primitives';
import { SheetShell } from '../components/inputs';

// Which account you are looking at, asked before the register opens. The
// calculator is per-account by nature — margin is only ever risky relative to
// the equity behind it — so there is no "all accounts" view to fall back on.
function RiskAccountPickSheet({
  visible,
  onClose,
  onPick,
  onNew,
}: {
  visible: boolean;
  onClose: () => void;
  onPick: (id: string) => void;
  onNew: () => void;
}) {
  const { state } = useStore();
  const accounts = state.riskAccounts;

  return (
    <SheetShell visible={visible} onClose={onClose}>
      <Text style={styles.sheetTitle}>Risk calculator</Text>
      <Text style={styles.sheetSub}>Pick the trading account you want to work out.</Text>

      {accounts.length === 0 ? (
        <EmptyState
          icon="speedometer-outline"
          title="No trading accounts yet"
          sub="Add one with its balance, then log the lots you hold to see how much margin they tie up."
          cta="Create an account"
          onPress={onNew}
        />
      ) : (
        <>
          <View style={{ gap: 8, marginTop: 18 }}>
            {accounts.map((a) => {
              const { balance, used, pct, over } = riskExposure(state, a.id);
              const open = positionsIn(state, a.id).length;
              const cur = symbolOf(a.currency);
              return (
                <PressableScale key={a.id} onPress={() => onPick(a.id)} style={styles.histRow}>
                  <View
                    style={{
                      width: 36, height: 36, borderRadius: 12, alignItems: 'center', justifyContent: 'center',
                      backgroundColor: tint(over ? C.danger : C.primary, '18'),
                    }}
                  >
                    <Ionicons name={over ? 'alert-circle' : 'speedometer-outline'} size={18} color={over ? C.danger : C.primary} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.histMonth} numberOfLines={1}>{a.name}</Text>
                    <Text style={styles.histSub} numberOfLines={1}>
                      {cur}{money(balance)} · {open} position{open === 1 ? '' : 's'}
                      {open > 0 ? ` · ${cur}${money(used)} used` : ''}
                    </Text>
                  </View>
                  {/* The share, not the amount: it is the one number that says
                      at a glance whether this account needs your attention. */}
                  {open > 0 ? (
                    <Text style={[styles.histAmt, { fontSize: 13, color: over ? C.danger : C.muted }]}>
                      {balance > 0 ? pctLabel(used, balance) : 'no balance'}
                    </Text>
                  ) : null}
                  <Ionicons name="chevron-forward" size={16} color={C.faint} />
                </PressableScale>
              );
            })}
          </View>

          <View style={{ marginTop: 20 }}>
            <GButton label="New account" icon="add" onPress={onNew} light />
          </View>
        </>
      )}
    </SheetShell>
  );
}

export { RiskAccountPickSheet };
