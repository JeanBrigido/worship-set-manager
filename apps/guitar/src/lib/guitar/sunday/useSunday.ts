'use client';

import { useEffect, useMemo, useState } from 'react';
import { useAlongRecords } from '../along/useAlongRecords';
import { useLibrary } from '../songs';
import { useUpcomingSets } from '../survive/useSets';
import { useSundayStore } from './store';
import { buildSunday } from './sunday';
import type { SundaySet } from './types';

export type SundayStatus = 'loading' | 'ok' | 'none' | 'signed-out' | 'offline';

/**
 * This Sunday's set, kept current as songs, bars, plays and loop passes
 * change. 'none' when signed in with no upcoming set; offline uses the last
 * sets fetched; signed out has no set.
 */
export function useSunday(): { set: SundaySet | null; status: SundayStatus } {
  const { sets, status } = useUpcomingSets();
  const { data: own, loaded: libLoaded, builtIn } = useLibrary();
  const store = useSundayStore();
  const records = useAlongRecords();
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    setNow(Date.now());
  }, []);

  const set = useMemo(() => {
    if (!libLoaded || !store || !records || now === null || status === 'signed-out') return null;
    // Saved bars are read as it builds; a bars change fires the same event as the records, so this reruns.
    return buildSunday({ sets, library: [...(own ?? []), ...builtIn], store, records, now });
  }, [sets, own, libLoaded, builtIn, store, records, now, status]);

  const loaded = libLoaded && !!store && !!records && now !== null;
  if (status === 'signed-out') return { set: null, status };
  if (!loaded) return { set: null, status: 'loading' };
  if (status === 'loading') return { set, status: 'loading' };
  if (status === 'offline') return { set, status };
  return set ? { set, status: 'ok' } : { set: null, status: 'none' };
}
