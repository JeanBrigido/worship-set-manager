import { COMMON_PROGRESSIONS, type CommonProgression } from '@wsm/theory';

/**
 * Plans the guided daily session: a tempo climb, fretboard, looper, ear, in
 * that order, with the time split adapted to recent results so weak spots get
 * more of it. While the course is under way, a session is the next lesson,
 * then the climb and the looper. Pure, so it can be tested and planned offline.
 */

export type StepKind = 'lesson' | 'tempo' | 'fretboard' | 'looper' | 'ear';

export interface WarmupPair {
  id: string;
  from: string;
  to: string;
  why: string;
}

/** Chord changes worth drilling, as numbers, most common first. Used by the warm-up demo and older log entries. */
export const WARMUP_PAIRS: readonly WarmupPair[] = [
  { id: '1-4', from: '1', to: '4', why: '1 to 4 is the change you’ll make most on Sunday, in every key.' },
  { id: '1-5', from: '1', to: '5', why: '1 to 5 and back is the pull home that ends most lines.' },
  { id: '6m-4', from: '6m', to: '4', why: '6m to 4 opens the loop that spontaneous worship sits on.' },
  { id: '5-6m', from: '5', to: '6m', why: '5 to 6m is the turn into the minor that makes a chorus lift.' },
  { id: '4-5', from: '4', to: '5', why: '4 to 5 builds tension before the 1.' },
  { id: '1-6m', from: '1', to: '6m', why: '1 and 6m share two notes. Feel how little your hand needs to move.' },
  { id: '2m-5', from: '2m', to: '5', why: '2m to 5 is the strongest lead-in to the 1.' },
];

/** Keys worth looping in, beyond the player's own songs. */
const LOOP_KEYS = ['G', 'C', 'D', 'E', 'A', 'B', 'F', 'Bb', 'Eb', 'Ab', 'Db', 'F#'];

export interface PlanSignals {
  /** Days since some fixed date, so plans rotate day to day but are stable within a day. */
  day: number;
  /** Fretboard accuracy over the last week, 0..1, or null if not practiced. */
  fretAccuracy: number | null;
  /** Ear accuracy over the last week, 0..1, or null. */
  earAccuracy: number | null;
  /** Tonight's tempo climb, picked from the ladder. */
  climb: TempoParams;
  /** Looper minutes per key over the last two weeks, by key name. */
  looperMinutesByKey: Record<string, number>;
  /** Keys of songs in the player's library, most used first. */
  songKeys: string[];
}

export interface TempoParams {
  /** A tempo ladder change id, e.g. "G-C". */
  change: string;
  bpm: number;
}

export interface LooperParams {
  progression: CommonProgression;
  key: string;
  bpm: number;
}

export interface EarParams {
  key: string;
}

export interface LessonParams {
  /** A Start here course lesson id. */
  id: string;
}

export type PlanStep =
  | { kind: 'lesson'; minutes: number; params: LessonParams }
  | { kind: 'tempo'; minutes: number; params: TempoParams }
  | { kind: 'fretboard'; minutes: number; params: Record<string, never> }
  | { kind: 'looper'; minutes: number; params: LooperParams }
  | { kind: 'ear'; minutes: number; params: EarParams };

export const STEP_TITLES: Record<StepKind, string> = {
  lesson: 'lesson',
  tempo: 'tempo climb',
  fretboard: 'fretboard',
  looper: 'looper',
  ear: 'ear',
};

export const SESSION_LENGTHS = [10, 15, 20, 30] as const;

/** Splits `total` minutes by weight, each step at least 2, summing exactly to `total`. */
export function splitMinutes(total: number, weights: number[]): number[] {
  const sum = weights.reduce((a, b) => a + b, 0);
  const raw = weights.map((w) => Math.max(2, (total * w) / sum));
  const floors = raw.map(Math.floor);
  let left = total - floors.reduce((a, b) => a + b, 0);
  const order = raw.map((r, i) => ({ i, frac: r - Math.floor(r) })).sort((a, b) => b.frac - a.frac);
  for (let k = 0; left > 0; k++, left--) floors[order[k % order.length]!.i]!++;
  // Minimums can push the total over; take the excess from the largest steps.
  while (left < 0) {
    const big = floors.indexOf(Math.max(...floors));
    floors[big]!--;
    left++;
  }
  return floors;
}

export function planSession(minutes: number, s: PlanSignals): PlanStep[] {
  // tempo climb, fretboard, looper, ear
  const w = [0.2, 0.3, 0.3, 0.2];
  if (s.fretAccuracy !== null && s.fretAccuracy < 0.75) {
    w[1]! += 0.1;
    w[2]! -= 0.05;
    w[0]! -= 0.05;
  }
  if (s.earAccuracy !== null && s.earAccuracy < 0.6) {
    w[3]! += 0.1;
    w[2]! -= 0.05;
    w[0]! -= 0.05;
  }
  const [mTempo, mFret, mLoop, mEar] = splitMinutes(minutes, w) as [number, number, number, number];

  // Looper: the key you've looped least, favoring keys your songs use; a different progression each day.
  const candidates = Array.from(new Set([...s.songKeys.map((k) => k.replace(/m$/, '')), ...LOOP_KEYS])).slice(0, 8);
  const loopKey = candidates
    .map((k, i) => ({ k, score: (s.looperMinutesByKey[k] ?? 0) + i * 0.5 }))
    .sort((a, b) => a.score - b.score)[0]!.k;
  const progression = COMMON_PROGRESSIONS[s.day % COMMON_PROGRESSIONS.length]!;

  const earKey = LOOP_KEYS[(s.day * 5) % LOOP_KEYS.length]!;

  return [
    { kind: 'tempo', minutes: mTempo, params: s.climb },
    { kind: 'fretboard', minutes: mFret, params: {} },
    { kind: 'looper', minutes: mLoop, params: { progression, key: loopKey, bpm: 72 } },
    { kind: 'ear', minutes: mEar, params: { key: earKey } },
  ];
}

/**
 * While the course is under way, a session is the next lesson and its check,
 * followed by just the tempo climb and the looper, so there's less to take in.
 */
export function planSessionWithLesson(minutes: number, s: PlanSignals, lesson: { id: string; minutes: number }): PlanStep[] {
  const rest = Math.max(6, minutes - lesson.minutes);
  const [mTempo, mLoop] = splitMinutes(rest, [0.4, 0.6]) as [number, number];
  const full = planSession(minutes, s);
  const loop = full.find((x) => x.kind === 'looper')!;
  return [
    { kind: 'lesson', minutes: lesson.minutes, params: { id: lesson.id } },
    { kind: 'tempo', minutes: mTempo, params: s.climb },
    { ...loop, minutes: mLoop },
  ] as PlanStep[];
}

/** Local calendar day number, for rotating plans. */
export function dayNumber(date: Date): number {
  return Math.floor((date.getTime() - date.getTimezoneOffset() * 60_000) / 86_400_000);
}
