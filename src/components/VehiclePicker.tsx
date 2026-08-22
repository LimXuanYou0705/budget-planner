import React from 'react';
import { View, Pressable, ScrollView } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { colors as C, tint } from '../../theme';
import { styles } from '../theme/styles';
import { tick } from '../lib/format';
import { useStore, liveVehicles } from '../../store';
import { Text } from './primitives';

// A scrolling chip row, not a pill that opens a list.
//
// The fuel form is itself opened from a sheet when you edit a transaction, so a
// pill there would be a third stacked modal — a stack deep enough to misbehave
// on Android. And with two or three cars, chips are simply fewer taps.
//
// `keep` holds on to an archived vehicle that is currently selected, so opening
// an old fill doesn't silently reattribute it.
function VehicleChips({
  value,
  onChange,
  onCreate,
}: {
  value: string | null;
  onChange: (id: string | null) => void;
  onCreate?: () => void;
}) {
  const { state } = useStore();
  const list = liveVehicles(state, value);

  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={{ gap: 9, paddingVertical: 2 }}
      keyboardShouldPersistTaps="handled"
    >
      {list.map((v) => {
        const on = value === v.id;
        return (
          <Pressable
            key={v.id}
            onPress={() => { tick(); onChange(v.id); }}
            style={[styles.chip, on && { borderColor: C.primary, backgroundColor: tint(C.primary, '1A') }]}
          >
            <MaterialCommunityIcons name="car" size={15} color={on ? C.primary : C.inkSoft} />
            <Text style={[styles.chipT, on && { color: C.primary }]} numberOfLines={1}>{v.plate}</Text>
          </Pressable>
        );
      })}

      {/* A fill with no vehicle still records its litres and its cost — it just
          can't be measured against a particular car. Offered rather than forced,
          so a hire car doesn't have to become a vehicle. */}
      <Pressable
        onPress={() => { tick(); onChange(null); }}
        style={[styles.chip, !value && { borderColor: C.primary, backgroundColor: tint(C.primary, '1A') }]}
      >
        <Ionicons name="help-outline" size={15} color={!value ? C.primary : C.inkSoft} />
        <Text style={[styles.chipT, !value && { color: C.primary }]}>Not attributed</Text>
      </Pressable>

      {onCreate ? (
        <Pressable onPress={onCreate} style={styles.chipAdd}>
          <Ionicons name="add" size={15} color={C.primary} />
          <Text style={[styles.chipT, { color: C.primary }]}>Vehicle</Text>
        </Pressable>
      ) : null}

      {list.length === 0 ? (
        <View style={{ justifyContent: 'center' }}>
          <Text style={{ color: C.muted, fontWeight: '600', fontSize: 12.5 }}>Add a vehicle to attribute this</Text>
        </View>
      ) : null}
    </ScrollView>
  );
}

export { VehicleChips };
