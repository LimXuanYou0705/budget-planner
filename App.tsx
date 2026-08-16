// Budget Planner — premium UI, wired to your own data.
import React, { useEffect, useState } from 'react';
import { useColorScheme } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  useFonts,
  IBMPlexSans_400Regular,
  IBMPlexSans_500Medium,
  IBMPlexSans_600SemiBold,
  IBMPlexSans_700Bold,
} from '@expo-google-fonts/ibm-plex-sans';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { StoreProvider } from './store';
import { styles, ensureScheme, ThemeCtx } from './src/theme/styles';
import type { ThemeMode } from './src/theme/styles';
import { Root } from './src/app/Root';
import { PrivacyProvider } from './src/lib/privacy';
import { LockedProvider } from './src/lib/locked';
import { ErrorBoundary } from './src/app/ErrorBoundary';

export default function App() {
  const [fontsLoaded] = useFonts({
    IBMPlexSans_400Regular,
    IBMPlexSans_500Medium,
    IBMPlexSans_600SemiBold,
    IBMPlexSans_700Bold,
  });
  const [mode, setMode] = useState<ThemeMode>('system');
  const sys = useColorScheme();
  const scheme: 'light' | 'dark' = mode === 'system' ? (sys === 'dark' ? 'dark' : 'light') : mode;

  useEffect(() => {
    AsyncStorage.getItem('themeMode').then((m) => {
      if (m === 'light' || m === 'dark' || m === 'system') setMode(m);
    });
  }, []);
  useEffect(() => { AsyncStorage.setItem('themeMode', mode).catch(() => {}); }, [mode]);

  ensureScheme(scheme); // swap palette + rebuild styles when the scheme changes

  if (!fontsLoaded) return null;
  return (
    <ThemeCtx.Provider value={{ mode, setMode, scheme }}>
      <GestureHandlerRootView style={styles.flex}>
        <ErrorBoundary>
          <StoreProvider>
            <PrivacyProvider>
              <LockedProvider>
                {/* key remounts the tree so every screen re-skins instantly on theme change */}
                <Root key={scheme} />
              </LockedProvider>
            </PrivacyProvider>
          </StoreProvider>
        </ErrorBoundary>
      </GestureHandlerRootView>
    </ThemeCtx.Provider>
  );
}
