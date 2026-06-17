import React from 'react';
import { View, Pressable } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { colors as C } from '../../theme';
import { styles } from '../theme/styles';
import { Text, GButton } from '../components/primitives';

class ErrorBoundary extends React.Component<{ children: React.ReactNode }, { error: Error | null }> {
  state = { error: null as Error | null };
  static getDerivedStateFromError(error: Error) {
    return { error };
  }
  reset = () => this.setState({ error: null });
  wipe = async () => {
    try { await AsyncStorage.clear(); } catch {}
    this.setState({ error: null });
  };
  render() {
    if (this.state.error) {
      return (
        <View style={styles.fallback}>
          <Ionicons name="alert-circle-outline" size={46} color={C.danger} />
          <Text style={styles.fallbackTitle}>Something went wrong</Text>
          <Text style={styles.fallbackSub}>The app hit an unexpected error. Try again — your saved data is safe.</Text>
          <View style={{ marginTop: 22, width: '100%' }}>
            <GButton label="Try again" icon="refresh" onPress={this.reset} />
          </View>
          <Pressable onPress={this.wipe} style={{ marginTop: 14 }}>
            <Text style={styles.fallbackReset}>Reset app data</Text>
          </Pressable>
        </View>
      );
    }
    return this.props.children;
  }
}

export { ErrorBoundary };
