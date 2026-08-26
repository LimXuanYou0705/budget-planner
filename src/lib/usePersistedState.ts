// A useState that remembers itself on the device. For small UI preferences
// (collapsed sections, "show all" toggles) that should survive a restart but
// are not part of the budget data — so they are deliberately NOT in the store
// and never end up in a backup.

import { useState, useEffect, useRef } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';

const PREFIX = 'budgetPlanner.ui.';

function usePersistedState<T>(key: string, initial: T): [T, (v: T | ((prev: T) => T)) => void] {
  const [value, setValue] = useState<T>(initial);
  const loaded = useRef(false);

  useEffect(() => {
    let active = true;
    AsyncStorage.getItem(PREFIX + key)
      .then((raw) => { if (active && raw != null) setValue(JSON.parse(raw)); })
      .catch(() => {})
      .finally(() => { if (active) loaded.current = true; });
    return () => { active = false; };
  }, [key]);

  // don't write the default back before the saved value has been read
  useEffect(() => {
    if (!loaded.current) return;
    AsyncStorage.setItem(PREFIX + key, JSON.stringify(value)).catch(() => {});
  }, [key, value]);

  return [value, setValue];
}

export { usePersistedState };
