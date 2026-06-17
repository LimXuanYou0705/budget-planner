import React from 'react';
import { View, Pressable } from 'react-native';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { colors as C } from '../../theme';
import { styles } from '../theme/styles';
import { Text, GButton } from '../components/primitives';
import { SheetShell } from '../components/inputs';

function WelcomeSheet({ visible, onClose, onSetup }: { visible: boolean; onClose: () => void; onSetup: () => void }) {
  return (
    <SheetShell visible={visible} onClose={onClose}>
      <View style={{ alignItems: 'center', paddingTop: 4 }}>
        <View style={styles.welcomeIc}>
          <MaterialCommunityIcons name="wallet" size={30} color={C.primary} />
        </View>
        <Text style={styles.welcomeTitle}>Welcome to Budget Planner</Text>
        <Text style={styles.welcomeSub}>Give every ringgit a job — set your income, add categories, and log spending. It's all private and stored only on your phone.</Text>
      </View>
      <View style={{ marginTop: 22 }}>
        <GButton label="Set up my budget" icon="rocket-outline" onPress={onSetup} />
      </View>
      <Pressable onPress={onClose} style={{ paddingVertical: 14, alignItems: 'center' }}>
        <Text style={styles.welcomeSkip}>I'll explore on my own</Text>
      </Pressable>
    </SheetShell>
  );
}

export { WelcomeSheet };
