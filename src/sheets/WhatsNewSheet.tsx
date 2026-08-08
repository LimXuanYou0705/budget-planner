import React from 'react';
import { View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { colors as C, tint } from '../../theme';
import { styles } from '../theme/styles';
import { APP_VERSION, WHATS_NEW } from '../lib/release';
import { Text, GButton } from '../components/primitives';
import { SheetShell } from '../components/inputs';

function WhatsNewSheet({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  return (
    <SheetShell visible={visible} onClose={onClose}>
      <View style={{ alignItems: 'center', paddingTop: 4 }}>
        <View style={styles.welcomeIc}>
          <Ionicons name="sparkles" size={28} color={C.primary} />
        </View>
        <Text style={styles.welcomeTitle}>What's new</Text>
        <Text style={styles.welcomeSub}>Version {APP_VERSION}</Text>
      </View>

      <View style={{ marginTop: 20, gap: 16 }}>
        {WHATS_NEW.map((n) => (
          <View key={n.title} style={{ flexDirection: 'row', gap: 12 }}>
            <View style={[styles.rowIc, { backgroundColor: tint(C.primary, '18'), marginRight: 0 }]}>
              <Ionicons name={n.icon} size={18} color={C.primary} />
            </View>
            <View style={styles.flex}>
              <Text style={styles.rowName}>{n.title}</Text>
              <Text style={{ color: C.muted, fontWeight: '500', fontSize: 13, lineHeight: 19, marginTop: 3 }}>{n.body}</Text>
            </View>
          </View>
        ))}
      </View>

      <View style={{ marginTop: 24 }}>
        <GButton label="Got it" icon="checkmark" onPress={onClose} />
      </View>
    </SheetShell>
  );
}

export { WhatsNewSheet };
