'use client';

import { useCallback, useEffect, useRef } from 'react';
import { guitarDb } from '../db';
import { requestSync } from '../sync';
import type { DrillStatRow, PracticeEntry, PracticeKind } from '../types';
import { useLiveQuery } from '../useLiveQuery';
import type { ItemStat } from './srs';

/**
 * The practice log and drill progress, stored on this device first and
 * synced when signed in. Practice is recorded automatically: screens call
 * `usePracticeRecorder`, and short visits (under 20 seconds) are dropped.
 */

export const MIN_SECONDS = 20;

const uuid = () => crypto.randomUUID();

export async function savePractice(entry: Omit<PracticeEntry, 'clientUpdatedAt' | 'dirty' | 'deletedAt'>): Promise<void> {
  await guitarDb().practice.put({ ...entry, deletedAt: null, clientUpdatedAt: new Date().toISOString(), dirty: 1 });
  requestSync();
}

export async function deletePractice(id: string): Promise<void> {
  const entry = await guitarDb().practice.get(id);
  if (!entry) return;
  await guitarDb().practice.put({ ...entry, deletedAt: new Date().toISOString(), clientUpdatedAt: new Date().toISOString(), dirty: 1 });
  requestSync();
}

/** Live practice log since a date, newest first, without deletions. */
export function usePracticeSince(since: Date) {
  const iso = since.toISOString();
  return useLiveQuery(
    () =>
      guitarDb()
        .practice.where('startedAt')
        .aboveOrEqual(iso)
        .reverse()
        .filter((e) => !e.deletedAt)
        .toArray(),
    [iso],
  );
}

export async function practiceSince(since: Date): Promise<PracticeEntry[]> {
  return guitarDb()
    .practice.where('startedAt')
    .aboveOrEqual(since.toISOString())
    .filter((e) => !e.deletedAt)
    .toArray();
}

// ---------------------------------------------------------------- drill stats

const toStat = (r: DrillStatRow): ItemStat => ({
  id: r.id,
  box: r.box,
  due: r.due,
  seen: r.seen,
  correct: r.correct,
  avgMs: r.avgMs,
  last: r.last,
});

export async function loadDrillStats(prefix: string): Promise<Record<string, ItemStat>> {
  const rows = await guitarDb().drill.where('id').startsWith(prefix).toArray();
  return Object.fromEntries(rows.map((r) => [r.id, toStat(r)]));
}

export function useDrillStats(prefix: string) {
  return useLiveQuery(async () => {
    const rows = await guitarDb().drill.where('id').startsWith(prefix).toArray();
    return Object.fromEntries(rows.map((r) => [r.id, toStat(r)])) as Record<string, ItemStat>;
  }, [prefix]);
}

export async function saveDrillStat(stat: ItemStat): Promise<void> {
  await guitarDb().drill.put({ ...stat, clientUpdatedAt: new Date().toISOString(), dirty: 1 });
  requestSync(4000);
}

// ---------------------------------------------------------------- recorder

export interface PracticeRecorder {
  /** For continuous practice (looper): count time while running. */
  setRunning(on: boolean): void;
  /** For drills: each answer counts the time since the last one, up to a minute. */
  activity(): void;
  /** Replace the details stored with the entry. */
  setDetails(details: Record<string, unknown>): void;
  /** Seconds counted so far. */
  seconds(): number;
  /** Write the entry now (also happens on leaving the page). */
  flush(): Promise<void>;
}

const IDLE_CAP_MS = 60_000;

/**
 * Records one log entry per visit to a practice screen. Pass `enabled: false`
 * when the screen is part of a guided session, which keeps its own entry.
 */
export function usePracticeRecorder(kind: PracticeKind, enabled = true): PracticeRecorder {
  const state = useRef({
    id: uuid(),
    startedAt: null as Date | null,
    ms: 0,
    runningSince: null as number | null,
    lastActivity: null as number | null,
    details: {} as Record<string, unknown>,
  });

  const seconds = useCallback(() => {
    const s = state.current;
    const running = s.runningSince !== null ? Date.now() - s.runningSince : 0;
    return Math.round((s.ms + running) / 1000);
  }, []);

  const flush = useCallback(async () => {
    const s = state.current;
    if (!enabled || !s.startedAt) return;
    const secs = seconds();
    if (secs < MIN_SECONDS) return;
    await savePractice({ id: s.id, kind, startedAt: s.startedAt.toISOString(), seconds: secs, details: s.details });
  }, [enabled, kind, seconds]);

  const recorder = useRef<PracticeRecorder>();
  recorder.current ??= {
    setRunning(on) {
      const s = state.current;
      const now = Date.now();
      if (on && s.runningSince === null) {
        s.startedAt ??= new Date(now);
        s.runningSince = now;
      } else if (!on && s.runningSince !== null) {
        s.ms += now - s.runningSince;
        s.runningSince = null;
        void flushRef.current();
      }
    },
    activity() {
      const s = state.current;
      const now = Date.now();
      s.startedAt ??= new Date(now);
      if (s.lastActivity !== null) s.ms += Math.min(IDLE_CAP_MS, now - s.lastActivity);
      s.lastActivity = now;
    },
    setDetails(details) {
      state.current.details = details;
    },
    seconds: () => secondsRef.current(),
    flush: () => flushRef.current(),
  };

  const flushRef = useRef(flush);
  flushRef.current = flush;
  const secondsRef = useRef(seconds);
  secondsRef.current = seconds;

  useEffect(() => {
    const onHide = () => {
      if (document.visibilityState === 'hidden') void flushRef.current();
    };
    document.addEventListener('visibilitychange', onHide);
    window.addEventListener('pagehide', onHide);
    return () => {
      document.removeEventListener('visibilitychange', onHide);
      window.removeEventListener('pagehide', onHide);
      const s = state.current;
      if (s.runningSince !== null) {
        s.ms += Date.now() - s.runningSince;
        s.runningSince = null;
      }
      void flushRef.current();
    };
  }, []);

  return recorder.current;
}

// ---------------------------------------------------------------- summaries

export interface DaySummary {
  day: string;
  seconds: number;
  entries: PracticeEntry[];
}

const localDay = (iso: string) => {
  const d = new Date(iso);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

export function groupByDay(entries: PracticeEntry[]): DaySummary[] {
  const days = new Map<string, DaySummary>();
  for (const e of entries) {
    const day = localDay(e.startedAt);
    const d = days.get(day) ?? { day, seconds: 0, entries: [] };
    d.seconds += e.seconds;
    d.entries.push(e);
    days.set(day, d);
  }
  return Array.from(days.values()).sort((a, b) => (a.day < b.day ? 1 : -1));
}

/** Days in a row with any practice, counting back from today (or yesterday, if today is still empty). */
export function streakDays(entries: PracticeEntry[], today = new Date()): number {
  const days = new Set(entries.map((e) => localDay(e.startedAt)));
  const d = new Date(today);
  const key = () => localDay(d.toISOString());
  if (!days.has(key())) d.setDate(d.getDate() - 1);
  let n = 0;
  while (days.has(key())) {
    n++;
    d.setDate(d.getDate() - 1);
  }
  return n;
}

export { localDay };
