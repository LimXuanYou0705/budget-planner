import React from 'react';
import { View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { colors as C, tint } from '../../theme';
import { styles } from '../theme/styles';
import { useStore, fillCountFor } from '../../store';
import { Text, GButton, EmptyState, PressableScale } from '../components/primitives';
import { SheetShell } from '../components/inputs';

// The list of vehicles, the way the risk calculator lists its accounts: opening
// this from Profile has to show what already exists, or the only thing that row
// can do is add another one.
//
// Archived ones are listed too, dimmed. They are hidden from the PICKERS, not
// from the place you go to manage them — otherwise a vehicle you archived by
// mistake could never be restored.
function VehiclePickSheet({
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
  const live = state.vehicles.filter((v) => !v.archived);
  const archived = state.vehicles.filter((v) => v.archived);

  return (
    <SheetShell visible={visible} onClose={onClose}>
      <Text style={styles.sheetTitle}>Vehicles</Text>
      <Text style={styles.sheetSub}>Tap one to edit it, or add another.</Text>

      {state.vehicles.length === 0 ? (
        <EmptyState
          icon="car-outline"
          title="No vehicles yet"
          sub="Add the car you fill up, then switch on fuel tracking for your petrol category and every fill will ask for its odometer and litres."
          cta="Add a vehicle"
          onPress={onNew}
        />
      ) : (
        <>
          <View style={{ gap: 8, marginTop: 18 }}>
            {[...live, ...archived].map((v) => {
              const fills = fillCountFor(state, v.id);
              const sub = [v.brand, v.model].filter(Boolean).join(' ');
              return (
                <PressableScale
                  key={v.id}
                  onPress={() => onPick(v.id)}
                  style={[styles.histRow, { alignItems: 'flex-start' }, v.archived && { opacity: 0.55 }]}
                >
                  <View style={[styles.rowIc, { backgroundColor: tint(C.primary, '18'), marginRight: 0 }]}>
                    <MaterialCommunityIcons name="car" size={18} color={C.primary} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.histMonth} numberOfLines={1}>{v.plate}</Text>
                    {sub ? <Text style={styles.histSub} numberOfLines={1}>{sub}</Text> : null}
                    <Text style={styles.histSub} numberOfLines={1}>
                      {fills === 0 ? 'No fills yet' : `${fills} fill${fills === 1 ? '' : 's'}`}
                      {v.archived ? ' · archived' : ''}
                    </Text>
                    {v.note ? (
                      <Text style={[styles.histSub, { color: C.faint }]} numberOfLines={1}>{v.note}</Text>
                    ) : null}
                  </View>
                  <Ionicons name="chevron-forward" size={16} color={C.faint} />
                </PressableScale>
              );
            })}
          </View>

          <View style={{ marginTop: 20 }}>
            <GButton label="New vehicle" icon="add" onPress={onNew} light />
          </View>
        </>
      )}
    </SheetShell>
  );
}

export { VehiclePickSheet };
