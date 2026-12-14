'use client';

import { type LevelState, adjustLevel } from '@wsm/theory';
import { useCallback, useEffect, useRef, useState } from 'react';
import { practiceSince } from './log';

/**
 * Where you are in each ear drill. Kept on this device for instant loading,
 * and also written into each practice-log entry, so a new device picks the
 * level back up from the synced log.
 */

export type EarDrillId = 'find1' | 'chords' | 'key' | 'spontaneous';

const STORE = 'wsm-guitar-ear-levels';

type Levels = Partial<Record<EarDrillId, LevelState>>;

function readAll(): Levels {
  try {
    return JSON.parse(localStorage.getItem(STORE) ?? '{}') as Levels;
  } catch {
    return {};
  }
}

function writeOne(id: EarDrillId, s: LevelState) {
  try {
    localStorage.setItem(STORE, JSON.stringify({ ...readAll(), [id]: s }));
  } catch {
    /* private mode: levels last for the visit only */
  }
}

export function readEarLevel(id: EarDrillId): number {
  if (typeof window === 'undefined') return 1;
  return readAll()[id]?.level ?? 1;
}

/** The level last logged for a drill, from the practice log (for a new device). */
async function loggedLevel(id: EarDrillId): Promise<number | null> {
  const entries = await practiceSince(new Date(Date.now() - 180 * 86_400_000));
  for (const e of [...entries].sort((a, b) => b.startedAt.localeCompare(a.startedAt))) {
    const drills = (e.details as { drills?: Record<string, { level?: number }> }).drills;
    const lv = drills?.[id]?.level;
    if (typeof lv === 'number' && lv >= 1) return lv;
  }
  return null;
}

export function useEarLevel(id: EarDrillId, maxLevel: number) {
  const [state, setStateRaw] = useState<LevelState>({ level: 1, recent: [] });
  const current = useRef(state);
  const setState = useCallback((s: LevelState) => {
    current.current = s;
    setStateRaw(s);
  }, []);

  useEffect(() => {
    const local = readAll()[id];
    if (local) {
      setState({ level: Math.min(local.level, maxLevel), recent: local.recent ?? [] });
      return;
    }
    let live = true;
    void loggedLevel(id).then((lv) => {
      if (live && lv) setState({ level: Math.min(lv, maxLevel), recent: [] });
    });
    return () => {
      live = false;
    };
  }, [id, maxLevel, setState]);

  /** Records an answer; returns 'up' or 'down' when the level changed. */
  const record = useCallback(
    (correct: boolean): 'up' | 'down' | null => {
      const next = adjustLevel(current.current, correct, maxLevel);
      const stored = { level: next.level, recent: next.recent };
      writeOne(id, stored);
      setState(stored);
      return next.changed;
    },
    [id, maxLevel, setState],
  );

  /** Pick a level by hand (from the level list). */
  const setLevel = useCallback(
    (level: number) => {
      const s = { level: Math.max(1, Math.min(level, maxLevel)), recent: [] };
      writeOne(id, s);
      setState(s);
    },
    [id, maxLevel, setState],
  );

  return { level: state.level, record, setLevel };
}

/** Per-drill tallies for the log entry of one visit. */
export interface EarTally {
  answered: number;
  correct: number;
  drills: Partial<Record<EarDrillId, { answered: number; correct: number; level: number }>>;
}

export const emptyTally = (): EarTally => ({ answered: 0, correct: 0, drills: {} });

export function addToTally(t: EarTally, id: EarDrillId, correct: boolean, level: number): EarTally {
  const d = t.drills[id] ?? { answered: 0, correct: 0, level };
  return {
    answered: t.answered + 1,
    correct: t.correct + (correct ? 1 : 0),
    drills: { ...t.drills, [id]: { answered: d.answered + 1, correct: d.correct + (correct ? 1 : 0), level } },
  };
}
