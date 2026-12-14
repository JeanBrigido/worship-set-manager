import { type Key, allKeys, keyName, noteToPc, numberingTonic, parseKey } from '@wsm/theory';
import type { PracticeEntry } from '../types';
import { localDay } from './log';
import { stepsOf } from './signals';

/**
 * Numbers for the progress dashboard. Pure: entries in, summaries out.
 */

const DAY_MS = 86_400_000;

/** Monday of the week containing `d`, at local midnight. */
export function weekStart(d: Date): Date {
  const x = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  const dow = (x.getDay() + 6) % 7;
  x.setDate(x.getDate() - dow);
  return x;
}

export interface WeekPoint {
  start: Date;
  minutes: number;
  answered: number;
  correct: number;
  /** Share right, or null with fewer than 5 answers. */
  accuracy: number | null;
}

/** The last `weeks` weeks, oldest first, for minutes and one drill's accuracy. */
export function weekly(entries: PracticeEntry[], opts: { now: Date; weeks?: number; drill?: 'fretboard' | 'ear' }): WeekPoint[] {
  const n = opts.weeks ?? 8;
  const first = weekStart(opts.now);
  first.setDate(first.getDate() - 7 * (n - 1));
  const points: WeekPoint[] = Array.from({ length: n }, (_, i) => {
    const start = new Date(first);
    start.setDate(first.getDate() + 7 * i);
    return { start, minutes: 0, answered: 0, correct: 0, accuracy: null };
  });
  for (const e of entries) {
    const t = Date.parse(e.startedAt);
    const i = Math.floor((weekStart(new Date(t)).getTime() - first.getTime()) / (7 * DAY_MS) + 0.01);
    const p = points[i];
    if (!p || i < 0) continue;
    p.minutes += e.seconds / 60;
    if (opts.drill) {
      for (const s of stepsOf([e])) {
        if (s.kind !== opts.drill) continue;
        p.answered += s.answered ?? 0;
        p.correct += s.correct ?? 0;
      }
    }
  }
  for (const p of points) {
    p.minutes = Math.round(p.minutes);
    p.accuracy = p.answered >= 5 ? p.correct / p.answered : null;
  }
  return points;
}

/** Longest run of consecutive practice days ever. */
export function bestStreak(entries: PracticeEntry[]): number {
  const days = Array.from(new Set(entries.map((e) => localDay(e.startedAt)))).sort();
  let best = 0;
  let run = 0;
  let prev: number | null = null;
  for (const d of days) {
    const [y, m, dd] = d.split('-').map(Number) as [number, number, number];
    const t = Date.UTC(y, m - 1, dd) / DAY_MS;
    run = prev !== null && t - prev === 1 ? run + 1 : 1;
    best = Math.max(best, run);
    prev = t;
  }
  return best;
}

export type Comfort = 0 | 1 | 2 | 3;
export const COMFORT_LABELS: Record<Comfort, string> = { 0: 'Not yet', 1: 'Started', 2: 'Getting there', 3: 'Comfortable' };

export interface KeyComfort {
  key: Key;
  name: string;
  /** Minutes looped or warmed up in this key, all time. */
  minutes: number;
  songs: number;
  comfort: Comfort;
}

/** Guitar keys first, the way the looper lists them. */
const KEY_ORDER = ['G', 'C', 'D', 'A', 'E', 'F', 'Bb', 'Eb', 'B', 'Ab', 'Db', 'F#'];

const pcOf = (name: string): number | null => {
  const k = parseKey(name.replace('♯', '#').replace('♭', 'b'));
  return k ? noteToPc(numberingTonic(k)) : null;
};

/**
 * How at home you are in each key: time spent playing in it (looper and
 * warm-ups) plus whether your songs use it. An hour of looping is
 * comfortable; a quarter of an hour is getting there.
 */
export function keyComfort(entries: PracticeEntry[], songKeys: string[]): KeyComfort[] {
  const minutes = new Map<number, number>();
  for (const s of stepsOf(entries)) {
    if ((s.kind !== 'looper' && s.kind !== 'warmup') || !s.key) continue;
    const pc = pcOf(s.key);
    if (pc !== null) minutes.set(pc, (minutes.get(pc) ?? 0) + s.seconds / 60);
  }
  const songs = new Map<number, number>();
  for (const k of songKeys) {
    const pc = pcOf(k);
    if (pc !== null) songs.set(pc, (songs.get(pc) ?? 0) + 1);
  }
  const keys = allKeys('major').sort((a, b) => KEY_ORDER.indexOf(keyName(a)) - KEY_ORDER.indexOf(keyName(b)));
  return keys.map((key) => {
    const pc = noteToPc(key.tonic);
    const m = Math.round(minutes.get(pc) ?? 0);
    const n = songs.get(pc) ?? 0;
    const comfort: Comfort = m >= 60 ? 3 : m >= 15 ? 2 : m > 0 || n > 0 ? 1 : 0;
    return { key, name: keyName(key, 'unicode'), minutes: m, songs: n, comfort };
  });
}

export interface FocusInputs {
  daysSincePractice: number | null;
  fret: { level: string; learned: number; total: number; accuracy: number | null };
  ear: Array<{ id: 'find1' | 'chords' | 'key'; name: string; level: number; max: number; accuracy: number | null }>;
  keys: KeyComfort[];
  /** The slowest change on the tempo ladder, or the next one to start. */
  tempo: { name: string; bpm: number | null } | null;
}

export interface Focus {
  title: string;
  detail: string;
  href: string;
}

const pct = (r: number) => `${Math.round(r * 100)}%`;

/** Up to three things to work on next, most useful first. */
export function focusAreas(f: FocusInputs): Focus[] {
  const out: Focus[] = [];
  if (f.daysSincePractice === null || f.daysSincePractice >= 2) {
    out.push({
      title: 'Get back in the habit',
      detail: f.daysSincePractice === null ? 'Nothing logged yet. A 10-minute session is a good start.' : `${f.daysSincePractice} days since you last practiced. A short session counts.`,
      href: '/guitar/session?min=10',
    });
  }

  // A key your songs use but you've barely played in.
  const songKey = f.keys.filter((k) => k.songs > 0 && k.comfort < 2).sort((a, b) => b.songs - a.songs)[0];
  if (songKey) {
    out.push({
      title: `Loop in ${songKey.name}`,
      detail: `${songKey.songs === 1 ? 'One of your songs is' : `${songKey.songs} of your songs are`} in ${songKey.name}, and you’ve looped it ${songKey.minutes} min.`,
      href: `/guitar/looper?key=${encodeURIComponent(keyName(songKey.key))}`,
    });
  }

  if (f.fret.accuracy !== null && f.fret.accuracy < 0.75) {
    out.push({ title: 'Fretboard accuracy', detail: `${pct(f.fret.accuracy)} right this week on ${f.fret.level.toLowerCase()}. Slow down and count up from the landmarks.`, href: '/guitar/fretboard' });
  } else if (f.fret.learned < f.fret.total) {
    out.push({ title: `Fretboard: ${f.fret.level.toLowerCase()}`, detail: `${f.fret.learned} of ${f.fret.total} learned.`, href: '/guitar/fretboard' });
  }

  // The ear drill furthest behind, by share of its levels.
  const ear = [...f.ear].sort((a, b) => a.level / a.max - b.level / b.max)[0];
  if (ear) {
    const weak = ear.accuracy !== null && ear.accuracy < 0.6;
    out.push({
      title: `Ear: ${ear.name.toLowerCase()}`,
      detail: weak ? `${pct(ear.accuracy!)} right lately. Replay each round before answering.` : `Level ${ear.level} of ${ear.max}.`,
      href: `/guitar/ear?drill=${ear.id}`,
    });
  }

  if (f.tempo && out.length < 3) {
    out.push({
      title: `Chord changes: ${f.tempo.name}`,
      detail: f.tempo.bpm ? `Clean at ${f.tempo.bpm} bpm, your slowest change. Climb it on the tempo ladder.` : 'Not on your tempo ladder yet. Start it at 60 bpm.',
      href: '/guitar/tempo',
    });
  }
  return out.slice(0, 3);
}
