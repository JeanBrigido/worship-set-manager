import { formatChord, numberToChord, parseKey, parseNumber } from '@wsm/theory';
import type { PracticeEntry } from '../types';

/**
 * The tempo ladder: for each chord change, the fastest tempo you've played it
 * cleanly for a minute. A clean minute one rung up (4 bpm) climbs the ladder.
 *
 * Climbs are stored in the practice log, so they back up and sync with no
 * new kind of record: a climb from the ladder page is a "looper" entry with
 * `details.tempo`, and a climb inside a guided session is a "tempo" step in
 * the session entry. Pure, so it can be tested.
 */

export const START_BPM = 60;
export const RUNG = 4;
export const MAX_BPM = 160;

export interface TempoChange {
  id: string;
  key: string;
  from: string;
  to: string;
}

/** Open-shape changes, most useful first. Ids are the chord names. */
export const TEMPO_CHANGES: readonly TempoChange[] = [
  { id: 'G-C', key: 'G', from: '1', to: '4' },
  { id: 'G-D', key: 'G', from: '1', to: '5' },
  { id: 'G-Em', key: 'G', from: '1', to: '6m' },
  { id: 'Em-C', key: 'G', from: '6m', to: '4' },
  { id: 'C-D', key: 'G', from: '4', to: '5' },
  { id: 'D-G', key: 'D', from: '1', to: '4' },
  { id: 'D-A', key: 'D', from: '1', to: '5' },
  { id: 'D-Bm', key: 'D', from: '1', to: '6m' },
  { id: 'A-D', key: 'A', from: '1', to: '4' },
  { id: 'A-E', key: 'A', from: '1', to: '5' },
];

/**
 * A change by id: one of the ladder's, or any change written as
 * "key:from:to" ("D:5:6m"), which the coach uses for changes it heard you slip on.
 */
export function tempoChange(id: string): TempoChange | undefined {
  const listed = TEMPO_CHANGES.find((c) => c.id === id);
  if (listed) return listed;
  const [key, from, to, extra] = id.split(':');
  if (extra !== undefined || !key || !from || !to || !parseKey(key) || !parseNumber(from) || !parseNumber(to)) return undefined;
  return { id, key, from, to };
}

/** The ladder's id for a change, when it has one, else its "key:from:to" id. */
export function changeIdFor(key: string, from: string, to: string): string {
  const name = changeName({ id: '', key, from, to });
  return TEMPO_CHANGES.find((c) => changeName(c) === name)?.id ?? `${key}:${from}:${to}`;
}

const chordName = (key: string, n: string) => formatChord(numberToChord(parseNumber(n)!, parseKey(key)!), 'unicode');

/** "G to C" */
export function changeName(c: TempoChange): string {
  return `${chordName(c.key, c.from)} to ${chordName(c.key, c.to)}`;
}

export interface TempoResult {
  change: string;
  bpm: number;
  clean: boolean;
  /** ISO time. */
  at: string;
}

/** Every climb in the log, oldest first. */
export function tempoResults(entries: PracticeEntry[]): TempoResult[] {
  const out: TempoResult[] = [];
  const add = (t: unknown, at: string) => {
    if (!t || typeof t !== 'object') return;
    const r = t as Record<string, unknown>;
    if (typeof r.change !== 'string' || typeof r.bpm !== 'number' || !tempoChange(r.change)) return;
    out.push({ change: r.change, bpm: r.bpm, clean: r.clean === true, at });
  };
  for (const e of entries) {
    if (e.kind === 'session') {
      const steps = e.details.steps;
      if (Array.isArray(steps)) for (const s of steps) if (s && (s as { kind?: string }).kind === 'tempo') add(s, e.startedAt);
    } else if (e.details.tempo) add(e.details.tempo, e.startedAt);
  }
  return out.sort((a, b) => (a.at < b.at ? -1 : 1));
}

export interface LadderRow {
  change: TempoChange;
  name: string;
  /** Fastest clean tempo, or null before the first clean minute. */
  best: number | null;
  /** The tempo of the next climb. */
  next: number;
  /** Clean tempo when you started, for "up 24". */
  first: number | null;
  attempts: number;
  lastTried: string | null;
}

export const nextRung = (best: number | null) => Math.min(MAX_BPM, best === null ? START_BPM : best + RUNG);

export function ladder(results: TempoResult[]): LadderRow[] {
  return TEMPO_CHANGES.map((change) => {
    const mine = results.filter((r) => r.change === change.id);
    const clean = mine.filter((r) => r.clean);
    const best = clean.length ? Math.max(...clean.map((r) => r.bpm)) : null;
    return {
      change,
      name: changeName(change),
      best,
      next: nextRung(best),
      first: clean.length ? clean[0]!.bpm : null,
      attempts: mine.length,
      lastTried: mine.length ? mine[mine.length - 1]!.at : null,
    };
  });
}

/**
 * Tonight's climb: among the changes you've started plus the next new one,
 * the one tried longest ago (never tried counts as longest), so every change
 * keeps moving and a new one joins after the others have had a turn.
 */
export function pickClimb(rows: LadderRow[]): LadderRow {
  const started = rows.filter((r) => r.attempts > 0);
  const fresh = rows.find((r) => r.attempts === 0);
  const pool = fresh ? [...started, fresh] : started;
  return [...pool].sort((a, b) => {
    if (a.lastTried === b.lastTried) return rows.indexOf(a) - rows.indexOf(b);
    if (a.lastTried === null) return -1;
    if (b.lastTried === null) return 1;
    return a.lastTried < b.lastTried ? -1 : 1;
  })[0]!;
}

/** Monday 00:00 local time of the week holding `d`. */
export function weekStart(d: Date): Date {
  const out = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  out.setDate(out.getDate() - ((out.getDay() + 6) % 7));
  return out;
}

export interface WeekPoint {
  /** Monday of the week. */
  week: Date;
  /** Best clean tempo by the end of that week. */
  bpm: number;
}

/** Best clean tempo week by week, from the first clean minute to this week, at most `weeks` points. */
export function weeklyBest(results: TempoResult[], change: string, now: Date, weeks = 8): WeekPoint[] {
  const clean = results.filter((r) => r.change === change && r.clean);
  if (!clean.length) return [];
  const first = weekStart(new Date(clean[0]!.at));
  const last = weekStart(now);
  const points: WeekPoint[] = [];
  let best = 0;
  let i = 0;
  for (let w = new Date(first); w <= last; w.setDate(w.getDate() + 7)) {
    const end = new Date(w);
    end.setDate(end.getDate() + 7);
    while (i < clean.length && Date.parse(clean[i]!.at) < end.getTime()) best = Math.max(best, clean[i++]!.bpm);
    points.push({ week: new Date(w), bpm: best });
  }
  return points.slice(-weeks);
}
