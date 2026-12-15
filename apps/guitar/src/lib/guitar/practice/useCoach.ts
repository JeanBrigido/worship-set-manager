'use client';

import { useMemo } from 'react';
import { guitarDb } from '../db';
import { useLiveQuery } from '../useLiveQuery';
import { type WeakSpot, solidThings, weakSpots } from './coach';
import { readEarLevel } from './earLevels';
import { usePracticeSince } from './log';
import type { ItemStat } from './srs';
import { tempoResults } from './tempo';
import { useHeardChanges } from '../../listen/heardLog';

const SINCE = new Date(0);

/** Every drill stat on this device, live. */
export function useAllDrillStats() {
  return useLiveQuery(async () => {
    const rows = await guitarDb().drill.toArray();
    return Object.fromEntries(
      rows.map((r) => [r.id, { id: r.id, box: r.box, due: r.due, seen: r.seen, correct: r.correct, avgMs: r.avgMs, last: r.last }]),
    ) as Record<string, ItemStat>;
  }, []);
}

export interface CoachState {
  ready: boolean;
  spots: WeakSpot[];
  solid: string[];
  stats: Record<string, ItemStat>;
}

/** What the coach says right now, from this device's stats and log. Updates as you practice. */
export function useCoach(): CoachState {
  const { data: stats, loaded: statsLoaded } = useAllDrillStats();
  const { data: entries, loaded: logLoaded } = usePracticeSince(SINCE);
  const heard = useHeardChanges();
  return useMemo(() => {
    const ready = statsLoaded && logLoaded;
    const s = stats ?? {};
    const input = { stats: s, tempo: tempoResults(entries ?? []), heard, now: Date.now() };
    return {
      ready,
      spots: ready ? weakSpots(input) : [],
      solid: ready ? solidThings({ ...input, find1Level: readEarLevel('find1') }) : [],
      stats: s,
    };
  }, [stats, entries, heard, statsLoaded, logLoaded]);
}

const AWAY_KEY = 'wsm-guitar-away';

/** Whether the guitar is out of reach right now. Remembered for the day. */
export function readAway(): boolean {
  try {
    const v = JSON.parse(localStorage.getItem(AWAY_KEY) ?? 'null') as { day?: string; away?: boolean } | null;
    return !!v && v.day === new Date().toDateString() && v.away === true;
  } catch {
    return false;
  }
}

export function writeAway(away: boolean): void {
  try {
    localStorage.setItem(AWAY_KEY, JSON.stringify({ day: new Date().toDateString(), away }));
  } catch {
    /* private mode */
  }
}
