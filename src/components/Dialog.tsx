import React, { createContext, useContext, useState } from 'react';
import { View, Modal, Pressable } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { gradient as G } from '../../theme';
import { styles } from '../theme/styles';
import { Text, PressableScale } from './primitives';

type DialogButton = { text: string; style?: 'default' | 'cancel' | 'destructive'; onPress?: () => void };
const DialogCtx = createContext<(title: string, message?: string, buttons?: DialogButton[]) => void>(() => {});
function useDialog() { return useContext(DialogCtx); }

// App-wide confirm/alert modal. Mirrors Alert.alert's (title, message, buttons) API so the
// call sites read the same, but renders our themed centered card instead of the OS popup.
function DialogProvider({ children }: { children: React.ReactNode }) {
  const [cfg, setCfg] = useState<{ title: string; message?: string; buttons: DialogButton[] } | null>(null);
  const [open, setOpen] = useState(false);
  const show = (title: string, message?: string, buttons?: DialogButton[]) => {
    setCfg({ title, message, buttons: buttons && buttons.length ? buttons : [{ text: 'OK' }] });
    setOpen(true);
  };
  // Close, then run the action. We only hide (keep cfg) so the card keeps its content
  // through the fade-out; an action that opens another dialog re-opens with fresh cfg.
  const run = (b: DialogButton) => { setOpen(false); b.onPress?.(); };
  // A "dismiss" button is Cancel, or any plain button with no action (e.g. OK / Done).
  const isDismiss = (b: DialogButton) => b.style === 'cancel' || (!b.onPress && b.style !== 'destructive');
  const dismiss = () => run(cfg?.buttons.find(isDismiss) ?? { text: '' });
  // Real actions on top, the dismiss/Cancel option last.
  const ordered = cfg ? [...cfg.buttons.filter((b) => !isDismiss(b)), ...cfg.buttons.filter(isDismiss)] : [];
  // Two short buttons sit side by side (dismiss left, action right) like a standard
  // dialog; one button is full-width; 3+ (or long labels) stack so text stays readable.
  const row = ordered.length === 2 && ordered.every((b) => b.text.length <= 14);
  const lone = ordered.length === 1;
  const display = row ? [...ordered].reverse() : ordered;

  return (
    <DialogCtx.Provider value={show}>
      {children}
      <Modal visible={open} transparent animationType="fade" onRequestClose={dismiss} statusBarTranslucent>
        <Pressable style={styles.centerBackdrop} onPress={dismiss}>
          <Pressable style={styles.centerCard} onPress={() => {}}>
            <Text style={styles.dialogTitle}>{cfg?.title}</Text>
            {cfg?.message ? <Text style={styles.dialogMsg}>{cfg.message}</Text> : null}
            <View style={row ? styles.dialogRow : styles.dialogBtns}>
              {display.map((b, i) => {
                const fx = row ? styles.flex : null;
                if (b.style === 'destructive') return (
                  <PressableScale key={i} onPress={() => run(b)} style={[styles.dialogBtn, styles.dialogDanger, fx]}>
                    <Text style={styles.dialogBtnT}>{b.text}</Text>
                  </PressableScale>
                );
                if (!isDismiss(b) || lone) return (
                  <PressableScale key={i} onPress={() => run(b)} style={fx}>
                    <LinearGradient colors={G.primary} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.dialogBtn}>
                      <Text style={styles.dialogBtnT}>{b.text}</Text>
                    </LinearGradient>
                  </PressableScale>
                );
                return (
                  <PressableScale key={i} onPress={() => run(b)} style={[styles.dialogBtn, styles.dialogNeutral, fx]}>
                    <Text style={styles.dialogNeutralT}>{b.text}</Text>
                  </PressableScale>
                );
              })}
            </View>
          </Pressable>
        </Pressable>
      </Modal>
    </DialogCtx.Provider>
  );
}

export { DialogCtx, useDialog, DialogProvider };
export type { DialogButton };
