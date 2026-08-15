import React, { createContext, useContext, useEffect, useState, ReactNode } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { money } from '../../theme';

// Glance privacy: the figures a shoulder-surfer can read in a second — the
// balance on Home, the headline cards on Budget — go behind dots, the way a
// banking app hides your balance. It isn't a lock: the records underneath are
// still there to be read if someone really tries. It stops the number being
// legible across a table, which is what it's for.
//
// Kept out of the budget data on purpose. It's a preference for this phone, not
// something to travel in a backup, and a restore shouldn't quietly re-hide (or
// reveal) your figures.
const KEY = 'budgetPlanner.hideAmounts.v1';

// Fixed width, so a card doesn't resize when you toggle.
const MASK = '••••';

const Ctx = createContext<{ hidden: boolean; toggle: () => void }>({ hidden: false, toggle: () => {} });

export function PrivacyProvider({ children }: { children: ReactNode }) {
  const [hidden, setHidden] = useState(false);
  useEffect(() => {
    AsyncStorage.getItem(KEY).then((v) => { if (v === '1') setHidden(true); }).catch(() => {});
  }, []);
  const toggle = () =>
    setHidden((h) => {
      AsyncStorage.setItem(KEY, h ? '0' : '1').catch(() => {});
      return !h;
    });
  return <Ctx.Provider value={{ hidden, toggle }}>{children}</Ctx.Provider>;
}

export const usePrivacy = () => useContext(Ctx);

// Drop-in for money(): same call, same surroundings. Written as `RM{amt(x)}` so
// the RM and any +/− stay put — a row that keeps its shape reads as hidden,
// where a row that collapses reads as broken.
export function useAmount() {
  const { hidden } = useContext(Ctx);
  return (sen: number) => (hidden ? MASK : money(sen));
}
