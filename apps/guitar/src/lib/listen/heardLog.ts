'use client';

import { useEffect, useState } from 'react';
import { requestSync } from '@/lib/guitar/sync';

/**
 * Every chord change a listening check heard, for the coach and what needs
 * work. Kept on the device and, signed in, merged into the account
 * (progressSync.ts). The newest MAX are kept.
 */

export type HeardKind = 'ok' | 'late' | 'early' | 'stuck' | 'missed';

export interface HeardChange {
  /** Epoch ms. */
  at: number;
  /** The key the hands play in (the capo shape key), as written: "G", "Bb". */
  key: string;
  /** Nashville numbers of the two chords: "1", "6m". */
  from: string;
  to: string;
  kind: HeardKind;
  bpm: number;
}

const KEY = 'gtr-heard-v1';
const EVENT = 'gtr-heard';
export const HEARD_MAX = 600;

const KINDS: ReadonlySet<string> = new Set(['ok', 'late', 'early', 'stuck', 'missed']);

function valid(v: unknown): v is HeardChange {
  if (!v || typeof v !== 'object') return false;
  const r = v as Record<string, unknown>;
  return (
    typeof r.at === 'number' &&
    typeof r.key === 'string' &&
    typeof r.from === 'string' &&
    typeof r.to === 'string' &&
    typeof r.kind === 'string' &&
    KINDS.has(r.kind) &&
    typeof r.bpm === 'number'
  );
}

export function loadHeard(): HeardChange[] {
  try {
    const raw = typeof localStorage === 'undefined' ? null : localStorage.getItem(KEY);
    const list = raw ? (JSON.parse(raw) as unknown) : [];
    return Array.isArray(list) ? list.filter(valid) : [];
  } catch {
    return [];
  }
}

/** Adds a minute's changes, keeping the newest `HEARD_MAX`. */
export function addHeard(changes: readonly HeardChange[]): void {
  if (!changes.length) return;
  try {
    const all = [...loadHeard(), ...changes].slice(-HEARD_MAX);
    localStorage.setItem(KEY, JSON.stringify(all));
    window.dispatchEvent(new Event(EVENT));
    requestSync();
  } catch {
    // Private mode or storage full: the coach just won't see this minute.
  }
}

/** The heard changes, kept current as new minutes are saved. */
export function useHeardChanges(): HeardChange[] {
  const [list, setList] = useState<HeardChange[]>([]);
  useEffect(() => {
    const read = () => setList(loadHeard());
    read();
    const onStorage = (e: StorageEvent) => {
      if (e.key === KEY) read();
    };
    window.addEventListener(EVENT, read);
    window.addEventListener('storage', onStorage);
    return () => {
      window.removeEventListener(EVENT, read);
      window.removeEventListener('storage', onStorage);
    };
  }, []);
  return list;
}
