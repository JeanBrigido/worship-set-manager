'use client';

import { useCallback, useEffect, useState } from 'react';
import { dayKey } from '@/lib/guitar/spine/schedule';
import { noGuitarToday } from '@/lib/guitar/spine/view';

/** The day "No guitar today" was chosen, as 'YYYY-MM-DD'. Any other day means the guitar is in hand. */
export const NO_GUITAR_KEY = 'gtr-spine-no-guitar';

/**
 * Whether today's session has the guitar, null until read. Choosing "no
 * guitar" holds for the rest of the day on Today, the Path and skill pages.
 */
export function useGuitarToday(): [boolean | null, (guitar: boolean) => void] {
  const [guitar, setGuitar] = useState<boolean | null>(null);
  useEffect(() => {
    let stored: string | null = null;
    try {
      stored = localStorage.getItem(NO_GUITAR_KEY);
    } catch {
      // Storage blocked: the guitar is in hand.
    }
    setGuitar(!noGuitarToday(stored, Date.now()));
  }, []);
  const set = useCallback((next: boolean) => {
    try {
      if (next) localStorage.removeItem(NO_GUITAR_KEY);
      else localStorage.setItem(NO_GUITAR_KEY, dayKey(Date.now()));
    } catch {
      // Storage blocked: the choice lasts for this visit.
    }
    setGuitar(next);
  }, []);
  return [guitar, set];
}

/** The session link for the day's choice. */
export const sessionHref = (guitar: boolean | null, extra = '') => `/session?guitar=${guitar === false ? 0 : 1}${extra}`;
