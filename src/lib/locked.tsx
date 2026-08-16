import React, { createContext, useContext, useEffect, useState, ReactNode } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';

// "Does the total include money I can't reach?" — EPF, a locked deposit, any
// goal with `excluded` set. There are two honest answers and which one you want
// depends on why you're asking, so the app lets you choose.
//
// Shared rather than owned by the card that offers the switch: the same figure
// is quoted on the back of the Home hero and on the Budget savings card, and
// two screens disagreeing about "Total saved" reads as a bug, not as two points
// of view.
//
// Kept out of the budget data, like the privacy switch — it is a preference for
// this phone, not something that should travel in a backup.
const KEY = 'budgetPlanner.withLocked.v1';

const Ctx = createContext<{ withLocked: boolean; toggle: () => void }>({ withLocked: true, toggle: () => {} });

export function LockedProvider({ children }: { children: ReactNode }) {
  // Defaults to including it. Leaving money out of a total is the surprising
  // answer, so it has to be one you asked for.
  const [withLocked, setWithLocked] = useState(true);
  useEffect(() => {
    AsyncStorage.getItem(KEY).then((v) => { if (v === '0') setWithLocked(false); }).catch(() => {});
  }, []);
  const toggle = () =>
    setWithLocked((v) => {
      AsyncStorage.setItem(KEY, v ? '0' : '1').catch(() => {});
      return !v;
    });
  return <Ctx.Provider value={{ withLocked, toggle }}>{children}</Ctx.Provider>;
}

export const useLocked = () => useContext(Ctx);
