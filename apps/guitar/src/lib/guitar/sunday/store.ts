'use client';

import { useEffect, useState } from 'react';
import { requestSync } from '@/lib/guitar/sync';
import { type SundayStore, SUNDAY_KEY, addLoopPass, addSongRun, cleanStore, emptySundayStore } from './record';
import type { LoopPass, SongRun } from './types';

export * from './record';

/** Fired when the store changes on this phone, so open screens reload it. */
export const SUNDAY_EVENT = 'gtr-sunday';

// ---------------------------------------------------------------- this phone

export function loadSundayStore(): SundayStore {
  if (typeof localStorage === 'undefined') return emptySundayStore();
  try {
    return cleanStore(JSON.parse(localStorage.getItem(SUNDAY_KEY) ?? 'null'));
  } catch {
    return emptySundayStore();
  }
}

function save(store: SundayStore): void {
  try {
    localStorage.setItem(SUNDAY_KEY, JSON.stringify(store));
    window.dispatchEvent(new Event(SUNDAY_EVENT));
    requestSync();
  } catch {
    // Storage full or blocked: the loop still plays, it just isn't kept.
  }
}

/** Saves one pass of a section loop. */
export function recordLoopPass(p: LoopPass): void {
  save(addLoopPass(loadSundayStore(), p));
}

/** Saves one whole-song run with the track. */
export function recordSongRun(r: SongRun): void {
  save(addSongRun(loadSundayStore(), r));
}

/** The Sunday store, kept current as passes are saved here or arrive by sync. Null until read. */
export function useSundayStore(): SundayStore | null {
  const [store, setStore] = useState<SundayStore | null>(null);
  useEffect(() => {
    const load = () => setStore(loadSundayStore());
    load();
    window.addEventListener(SUNDAY_EVENT, load);
    window.addEventListener('storage', load);
    return () => {
      window.removeEventListener(SUNDAY_EVENT, load);
      window.removeEventListener('storage', load);
    };
  }, []);
  return store;
}
