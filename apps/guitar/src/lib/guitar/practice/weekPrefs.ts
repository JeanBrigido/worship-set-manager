'use client';

import { useCallback, useEffect, useState } from 'react';
import { DEFAULT_GOAL, GOAL_CHOICES, type ReminderPrefs } from './week';
import { requestSync } from '@/lib/guitar/sync';

/** The weekly goal and the reminder settings, kept on this device and synced to the account. */

const GOAL_KEY = 'wsm-guitar-week-goal';
const REMINDER_KEY = 'wsm-guitar-reminder';
const EVENT = 'wsm-guitar-week-prefs';

function read<T>(key: string, parse: (v: unknown) => T | null): T | null {
  try {
    const raw = localStorage.getItem(key);
    return raw === null ? null : parse(JSON.parse(raw));
  } catch {
    return null;
  }
}

function write(key: string, value: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Storage unavailable: the choice lasts for this visit.
  }
  window.dispatchEvent(new Event(EVENT));
  requestSync();
}

const parseGoal = (v: unknown) => (GOAL_CHOICES.includes(v as never) ? (v as number) : null);

const parseReminder = (v: unknown): ReminderPrefs | null => {
  const r = v as Partial<ReminderPrefs> | null;
  if (!r || typeof r.time !== 'string' || !/^\d{2}:\d{2}$/.test(r.time)) return null;
  if (!Array.isArray(r.days) || r.days.length !== 7) return null;
  return { time: r.time, days: r.days.map(Boolean) };
};

function useStored<T>(key: string, parse: (v: unknown) => T | null): [T | null, boolean, (v: T) => void] {
  const [value, setValue] = useState<T | null>(null);
  const [loaded, setLoaded] = useState(false);
  useEffect(() => {
    const load = () => {
      setValue(read(key, parse));
      setLoaded(true);
    };
    load();
    window.addEventListener(EVENT, load);
    window.addEventListener('storage', load);
    return () => {
      window.removeEventListener(EVENT, load);
      window.removeEventListener('storage', load);
    };
    // parse is a module-level function.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  const set = useCallback((v: T) => write(key, v), [key]);
  return [value, loaded, set];
}

export function useWeekGoal(): [number, (n: number) => void] {
  const [goal, , set] = useStored(GOAL_KEY, parseGoal);
  return [goal ?? DEFAULT_GOAL, set];
}

/** The reminder, or null before one has been set up. */
export function useReminder(): { reminder: ReminderPrefs | null; loaded: boolean; setReminder: (r: ReminderPrefs) => void } {
  const [reminder, loaded, setReminder] = useStored(REMINDER_KEY, parseReminder);
  return { reminder, loaded, setReminder };
}
