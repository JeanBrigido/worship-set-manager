'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { useAlongRecords } from '../along/useAlongRecords';
import { SET_EVENT, loadSetRecords, type SetRecord } from '../survive/survive';
import { type BadgeState, type RecordRow, type SeenBadges, badges, levelsEarned, nextUp, records, toCelebrate, withKept } from './badges';
import { useHeardChanges } from '../../listen/heardLog';
import type { Report } from './useReport';
import { useWeekGoal } from './weekPrefs';

const SEEN_KEY = 'gtr-badges-v1';
const SEEN_EVENT = 'gtr-badges';

function readSeen(): SeenBadges | null {
  try {
    const v = JSON.parse(localStorage.getItem(SEEN_KEY) ?? 'null') as SeenBadges | null;
    return v && typeof v.since === 'number' && Array.isArray(v.seen) && v.got && typeof v.got === 'object' ? v : null;
  } catch {
    return null;
  }
}

function writeSeen(v: SeenBadges) {
  try {
    localStorage.setItem(SEEN_KEY, JSON.stringify(v));
  } catch {
    // Storage unavailable: the badge shows again next time.
  }
  window.dispatchEvent(new Event(SEEN_EVENT));
}

function useSetRecords(): Record<string, SetRecord> | null {
  const [sets, setSets] = useState<Record<string, SetRecord> | null>(null);
  useEffect(() => {
    const load = () => setSets(loadSetRecords());
    load();
    window.addEventListener(SET_EVENT, load);
    window.addEventListener('storage', load);
    return () => {
      window.removeEventListener(SET_EVENT, load);
      window.removeEventListener('storage', load);
    };
  }, []);
  return sets;
}

function useSeen(): [SeenBadges | null, boolean] {
  const [seen, setSeen] = useState<SeenBadges | null>(null);
  const [loaded, setLoaded] = useState(false);
  useEffect(() => {
    const load = () => {
      setSeen(readSeen());
      setLoaded(true);
    };
    load();
    window.addEventListener(SEEN_EVENT, load);
    return () => window.removeEventListener(SEEN_EVENT, load);
  }, []);
  return [seen, loaded];
}

export interface Accolades {
  ready: boolean;
  list: BadgeState[];
  earned: BadgeState[];
  next: BadgeState | null;
  records: RecordRow[];
  levels: number[];
  /** New since last shown. */
  fresh: BadgeState[];
  markSeen: (ids: string[]) => void;
}

/** Badges, records and level picks, from what this phone has (synced in when signed in). */
export function useAccolades(report: Report): Accolades {
  const heard = useHeardChanges();
  const along = useAlongRecords();
  const sets = useSetRecords();
  const [goal] = useWeekGoal();
  const [seen, seenLoaded] = useSeen();

  const ready = report.ready && along !== null && sets !== null && seenLoaded;

  const base = useMemo(() => {
    if (!ready) return null;
    const input = {
      entries: report.entries,
      heard,
      tries: report.tries,
      along: along ?? {},
      sets: sets ?? {},
      events: report.events,
      goal,
      now: report.now,
    };
    return { list: badges(input), records: records(input) };
  }, [ready, report, heard, along, sets, goal]);

  // Start keeping track on first sight, so badges from before (or synced in) aren't celebrated.
  // Earned ones are kept, since the heard log only holds the latest changes.
  useEffect(() => {
    if (!base) return;
    const got = { ...(seen?.got ?? {}) };
    let changed = !seen;
    for (const b of base.list)
      if (b.at !== null && got[b.id] === undefined) {
        got[b.id] = b.at;
        changed = true;
      }
    if (changed)
      writeSeen({
        since: seen?.since ?? Date.now(),
        got,
        seen: seen ? seen.seen : base.list.filter((b) => b.at !== null).map((b) => b.id),
      });
  }, [base, seen]);

  const markSeen = useCallback((ids: string[]) => {
    const now = readSeen() ?? { since: Date.now(), got: {}, seen: [] };
    writeSeen({ ...now, seen: Array.from(new Set(now.seen.concat(ids))) });
  }, []);

  return useMemo(() => {
    const list = base ? withKept(base.list, seen) : [];
    return {
      ready: !!base && seen !== null,
      list,
      earned: list.filter((b) => b.at !== null).sort((a, b) => (b.at ?? 0) - (a.at ?? 0)),
      next: nextUp(list),
      records: base?.records ?? [],
      levels: levelsEarned(report.course.done),
      fresh: base ? toCelebrate(list, seen) : [],
      markSeen,
    };
  }, [base, seen, report.course.done, markSeen]);
}
