import React from 'react';
import { View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { colors as C, tint } from '../../theme';
import { styles } from '../theme/styles';
import { APP_VERSION, RELEASES } from '../lib/release';
import { Text, GButton } from '../components/primitives';
import { SheetShell } from '../components/inputs';

// `all` lists every release, newest first — that's the Profile entry, where you
// go looking for something you half-remember. The pop-up after an update leaves
// it off and shows just this version, so it stays short enough to actually read.
function WhatsNewSheet({ visible, onClose, all }: { visible: boolean; onClose: () => void; all?: boolean }) {
  const shown = all ? RELEASES : RELEASES.slice(0, 1);
  return (
    <SheetShell visible={visible} onClose={onClose}>
      <View style={{ alignItems: 'center', paddingTop: 4 }}>
        <View style={styles.welcomeIc}>
          <Ionicons name="sparkles" size={28} color={C.primary} />
        </View>
        <Text style={styles.welcomeTitle}>What's new</Text>
        <Text style={styles.welcomeSub}>{all ? `You're on version ${APP_VERSION}` : `Version ${APP_VERSION}`}</Text>
      </View>

      {shown.map((rel, i) => (
        <View key={rel.version}>
          {/* Only worth a heading once there's more than one release on screen */}
          {all ? (
            <Text style={[styles.savTotLabel, { marginTop: i === 0 ? 22 : 26, marginBottom: 2, marginLeft: 2 }]}>
              VERSION {rel.version}
            </Text>
          ) : null}
          <View style={{ marginTop: all ? 12 : 20, gap: 16 }}>
            {rel.notes.map((n) => (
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
        </View>
      ))}

      <View style={{ marginTop: 24 }}>
        <GButton label="Got it" icon="checkmark" onPress={onClose} />
      </View>
    </SheetShell>
  );
}

export { WhatsNewSheet };
