import { COMMON_PROGRESSIONS, type CommonProgression } from '@wsm/theory';
import type { WeakSpot } from './coach';

/**
 * Plans the guided daily session from recent results, so weak spots get the
 * time. With a guitar in hand: the next course lesson (while the course is
 * under way), a tempo climb, your weakest spot, and a no-guitar drill
 * (numbers in keys or capo math), plus the looper and ear when there's time.
 * Without one: the weak spots and drills that need only the phone. Pure, so it
 * can be tested and planned offline.
 */

export type StepKind = 'lesson' | 'tempo' | 'fretboard' | 'looper' | 'ear' | 'fix' | 'keys' | 'capo';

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
  /** What the coach found, weakest first. */
  weak: WeakSpot[];
}

export interface TempoParams {
  /** A tempo ladder change id, e.g. "G-C". */
  change: string;
  bpm: number;
  /** Slowed down from the next rung because the change was stuck there. */
  eased?: boolean;
}

export interface FixParams {
  spot: WeakSpot;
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
  | { kind: 'ear'; minutes: number; params: EarParams }
  | { kind: 'fix'; minutes: number; params: FixParams }
  | { kind: 'keys'; minutes: number; params: Record<string, never> }
  | { kind: 'capo'; minutes: number; params: Record<string, never> };

export const STEP_TITLES: Record<StepKind, string> = {
  lesson: 'lesson',
  tempo: 'tempo climb',
  fretboard: 'fretboard',
  looper: 'looper',
  ear: 'ear',
  fix: 'weak spot',
  keys: 'numbers in keys',
  capo: 'capo math',
};

/** Steps that need no guitar in hand. */
export const AWAY_KINDS: readonly StepKind[] = ['fix', 'keys', 'capo', 'ear', 'fretboard'];

/** Whether a planned step can be done without a guitar. */
export const stepIsAway = (step: PlanStep) => (step.kind === 'fix' ? step.params.spot.away : AWAY_KINDS.includes(step.kind));

export const SESSION_LENGTHS = [10, 15, 20, 30] as const;

/** Away from the guitar, sessions default shorter. */
export const AWAY_DEFAULT_MINUTES = 10;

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

function looperParams(s: PlanSignals): LooperParams {
  // The key you've looped least, favoring keys your songs use; a different progression each day.
  const candidates = Array.from(new Set([...s.songKeys.map((k) => k.replace(/m$/, '')), ...LOOP_KEYS])).slice(0, 8);
  const key = candidates
    .map((k, i) => ({ k, score: (s.looperMinutesByKey[k] ?? 0) + i * 0.5 }))
    .sort((a, b) => a.score - b.score)[0]!.k;
  return { progression: COMMON_PROGRESSIONS[s.day % COMMON_PROGRESSIONS.length]!, key, bpm: 72 };
}

const earKey = (s: PlanSignals) => LOOP_KEYS[(s.day * 5) % LOOP_KEYS.length]!;

/** Numbers in keys most days, capo math every third day, and never the area the weak spot already covers. */
function theoryKind(s: PlanSignals, fix?: WeakSpot): 'keys' | 'capo' {
  const pick = s.day % 3 === 2 ? 'capo' : 'keys';
  return fix?.area === pick ? (pick === 'keys' ? 'capo' : 'keys') : pick;
}

type Draft = { kind: StepKind; weight: number; params: unknown };

function fixOr(spot: WeakSpot | undefined, fallback: Draft['kind'], weight: number): Draft {
  return spot ? { kind: 'fix', weight, params: { spot } } : { kind: fallback, weight, params: {} };
}

function build(minutes: number, drafts: Draft[]): PlanStep[] {
  const split = splitMinutes(minutes, drafts.map((d) => d.weight));
  return drafts.map((d, i) => ({ kind: d.kind, minutes: split[i]!, params: d.params }) as PlanStep);
}

/** The weakest spot to fix in a session; tempo spots are handled by the climb itself. */
const topFix = (s: PlanSignals, skip?: WeakSpot) => s.weak.find((w) => w.area !== 'tempo' && w !== skip);

/** With a guitar, once the course is done: climb, weak spot, a no-guitar drill, looper, ear. */
export function planSession(minutes: number, s: PlanSignals): PlanStep[] {
  const fix = topFix(s);
  const earWeak = s.earAccuracy !== null && s.earAccuracy < 0.6;
  return build(minutes, [
    { kind: 'tempo', weight: 0.2, params: s.climb },
    fixOr(fix, 'fretboard', s.fretAccuracy !== null && s.fretAccuracy < 0.75 ? 0.25 : 0.2),
    { kind: theoryKind(s, fix), weight: 0.15, params: {} },
    { kind: 'looper', weight: 0.3, params: looperParams(s) },
    { kind: 'ear', weight: earWeak ? 0.2 : 0.15, params: { key: earKey(s) } },
  ]);
}

/**
 * While the course is under way: the next lesson and its check, a tempo
 * climb, the weakest spot and a no-guitar drill, plus the looper when the
 * session is long enough.
 */
export function planSessionWithLesson(minutes: number, s: PlanSignals, lesson: { id: string; minutes: number }): PlanStep[] {
  const rest = Math.max(6, minutes - lesson.minutes);
  const fix = topFix(s);
  const drafts: Draft[] =
    rest >= 13
      ? [
          { kind: 'tempo', weight: 0.25, params: s.climb },
          fixOr(fix, 'fretboard', 0.25),
          { kind: theoryKind(s, fix), weight: 0.2, params: {} },
          { kind: 'looper', weight: 0.3, params: looperParams(s) },
        ]
      : [
          { kind: 'tempo', weight: 0.35, params: s.climb },
          fixOr(fix, 'fretboard', 0.35),
          { kind: theoryKind(s, fix), weight: 0.3, params: {} },
        ];
  return [{ kind: 'lesson', minutes: lesson.minutes, params: { id: lesson.id } }, ...build(rest, drafts)];
}

/** No guitar in hand: weak spots, numbers in keys, capo math and an ear drill, all on the phone. */
export function planAway(minutes: number, s: PlanSignals): PlanStep[] {
  const fix = topFix(s);
  const earFix = s.weak.find((w) => w.area === 'ear' && w !== fix);
  const second = earFix ?? s.weak.find((w) => w.area !== 'tempo' && w !== fix && w.area !== fix?.area);
  // A drill the fixes already cover gives way to another weak spot, or the fretboard.
  const used = new Set([fix, second]);
  const fixed = new Set([fix?.area, second?.area]);
  const drill = (kind: 'keys' | 'capo', weight: number): Draft => {
    if (!fixed.has(kind)) return { kind, weight, params: {} };
    const other = s.weak.find((w) => w.area !== 'tempo' && !used.has(w));
    if (!other) return { kind: 'fretboard', weight, params: {} };
    used.add(other);
    return { kind: 'fix', weight, params: { spot: other } };
  };
  return build(minutes, [
    fixOr(fix, 'fretboard', 0.3),
    drill('keys', 0.3),
    drill('capo', 0.2),
    second ? { kind: 'fix', weight: 0.2, params: { spot: second } } : { kind: 'ear', weight: 0.2, params: { key: earKey(s) } },
  ]);
}

/** Local calendar day number, for rotating plans. */
export function dayNumber(date: Date): number {
  return Math.floor((date.getTime() - date.getTimezoneOffset() * 60_000) / 86_400_000);
}
