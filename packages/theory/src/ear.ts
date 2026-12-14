import { type Key, MAJOR_STEPS, keyName, numberingTonic, parseKey, semitonesBetween, transposeKey } from './keys';
import { formatNumber, parseNumber } from './nashville';
import { mod12, noteToPc } from './notes';
import { COMMON_PROGRESSIONS, type CommonProgression } from './progressions';

/**
 * Ear training rounds. Pure: every function takes a random source, so the
 * tests can replay a round exactly. Sound is made by the app from these.
 */

export type Rng = () => number;

const pickOne = <T>(xs: readonly T[], rng: Rng): T => xs[Math.floor(rng() * xs.length) % xs.length]!;

function shuffle<T>(xs: readonly T[], rng: Rng): T[] {
  const a = [...xs];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1)) % (i + 1);
    [a[i], a[j]] = [a[j]!, a[i]!];
  }
  return a;
}

/** The tonic between A3 and G♯4, so every key sits in a comfortable singing range. */
export function tonicMidi(key: Key): number {
  const pc = noteToPc(numberingTonic(key));
  return 57 + mod12(pc - 57);
}

/** MIDI note for a scale degree (1-7) in the key, `octave` octaves from the tonic's. */
export function degreeMidi(key: Key, degree: number, octave = 0): number {
  return tonicMidi(key) + MAJOR_STEPS[degree - 1]! + 12 * octave;
}

// ---------------------------------------------------------------- levels

export interface LevelState {
  level: number;
  /** Results since the level last changed, newest last, at most 10. */
  recent: boolean[];
}

/**
 * Difficulty rises gradually: 8 right out of the last 10 at a level moves you
 * up; 3 wrong out of the last 5 moves you down.
 */
export function adjustLevel(state: LevelState, correct: boolean, maxLevel: number): LevelState & { changed: 'up' | 'down' | null } {
  const recent = [...state.recent, correct].slice(-10);
  const right = recent.filter(Boolean).length;
  if (recent.length >= 8 && right >= 8 && state.level < maxLevel) return { level: state.level + 1, recent: [], changed: 'up' };
  const last5 = recent.slice(-5);
  if (last5.length === 5 && last5.filter((r) => !r).length >= 3 && state.level > 1) return { level: state.level - 1, recent: [], changed: 'down' };
  return { level: state.level, recent, changed: null };
}

// ---------------------------------------------------------------- find the 1

export type Find1Context = 'drone' | 'cadence' | 'loop';

export interface Find1Level {
  level: number;
  context: Find1Context;
  notes: number;
  label: string;
}

export const FIND1_LEVELS: readonly Find1Level[] = [
  { level: 1, context: 'drone', notes: 3, label: 'Over a drone, 3 notes' },
  { level: 2, context: 'cadence', notes: 3, label: 'After a 1 4 5 1, 3 notes' },
  { level: 3, context: 'cadence', notes: 4, label: 'After a 1 4 5 1, 4 notes' },
  { level: 4, context: 'loop', notes: 4, label: 'After a loop that never lands, 4 notes' },
  { level: 5, context: 'loop', notes: 5, label: 'After a loop that never lands, 5 notes' },
];

/** Loops that end away from the 1, so you can't just match the last chord. */
const UNRESOLVED = [
  ['6m', '4', '1', '5'],
  ['1', '5', '6m', '4'],
  ['4', '1', '5', '6m'],
  ['1', '4', '6m', '5'],
];

export interface Find1Round {
  key: Key;
  context: Find1Context;
  /** Chords played first, as numbers. Empty for a drone. */
  chords: string[];
  /** Scale degrees of the notes, in the order they play. */
  degrees: number[];
  /** Index of the 1 in `degrees`. */
  answer: number;
}

export function find1Round(level: number, key: Key, rng: Rng): Find1Round {
  const lv = FIND1_LEVELS[Math.min(Math.max(level, 1), FIND1_LEVELS.length) - 1]!;
  const others = shuffle([2, 3, 4, 5, 6, 7], rng).slice(0, lv.notes - 1);
  const answer = Math.floor(rng() * lv.notes) % lv.notes;
  const degrees = [...others];
  degrees.splice(answer, 0, 1);
  const chords = lv.context === 'drone' ? [] : lv.context === 'cadence' ? ['1', '4', '5', '1'] : pickOne(UNRESOLVED, rng);
  return { key, context: lv.context, chords, degrees, answer };
}

// ---------------------------------------------------------------- chord numbers

export interface ChordLevel {
  level: number;
  pool: string[];
  /** How many of the four chords you name. */
  ask: number;
  /** False from the level where the first chord isn't always the 1. */
  startsHome: boolean;
  label: string;
}

export const CHORD_LEVELS: readonly ChordLevel[] = [
  { level: 1, pool: ['1', '5'], ask: 1, startsHome: true, label: '1 and 5' },
  { level: 2, pool: ['1', '4', '5'], ask: 1, startsHome: true, label: '1, 4 and 5' },
  { level: 3, pool: ['1', '4', '5', '6m'], ask: 1, startsHome: true, label: '1, 4, 5 and 6m' },
  { level: 4, pool: ['1', '4', '5', '6m'], ask: 2, startsHome: true, label: '1, 4, 5 and 6m, two chords' },
  { level: 5, pool: ['1', '2m', '4', '5', '6m'], ask: 2, startsHome: true, label: 'Adds the 2m' },
  { level: 6, pool: ['1', '2m', '3m', '4', '5', '6m'], ask: 3, startsHome: true, label: 'Adds the 3m, three chords' },
  { level: 7, pool: ['1', '2m', '3m', '4', '5', '6m'], ask: 4, startsHome: false, label: 'All four, any start' },
];

/** Level from which the spontaneous worship drill makes sense. */
export const SPONTANEOUS_FROM_LEVEL = 4;

export interface ChordRound {
  key: Key;
  numbers: string[];
  /** Indexes of the chords to name, in order. */
  ask: number[];
  pool: string[];
  /** Play a short 1 chord first, so the key is known when the loop doesn't start there. */
  reference: boolean;
}

export function chordRound(level: number, key: Key, rng: Rng): ChordRound {
  const lv = CHORD_LEVELS[Math.min(Math.max(level, 1), CHORD_LEVELS.length) - 1]!;
  const fits = COMMON_PROGRESSIONS.filter(
    (p) => p.numbers.length === 4 && p.numbers.every((n) => lv.pool.includes(n)) && (!lv.startsHome || p.numbers[0] === '1'),
  );
  let numbers: string[];
  if (fits.length && rng() < 0.5) {
    numbers = [...pickOne(fits, rng).numbers];
  } else {
    numbers = lv.startsHome ? ['1'] : [pickOne(lv.pool, rng)];
    while (numbers.length < 4) {
      const prev = numbers[numbers.length - 1];
      const choices = lv.pool.filter((n) => n !== prev);
      numbers.push(pickOne(choices, rng));
    }
    // Make sure something other than the 1 gets asked about at the easy levels.
    if (lv.pool.length === 2 && numbers.every((n, i) => i === 0 || n === '1')) numbers[2] = '5';
  }
  const askable = lv.startsHome ? [1, 2, 3] : [0, 1, 2, 3];
  const ask = shuffle(askable, rng)
    .slice(0, lv.ask)
    .sort((a, b) => a - b);
  return { key, numbers, ask, pool: lv.pool, reference: !lv.startsHome };
}

// ---------------------------------------------------------------- name the key

export interface KeyLevel {
  level: number;
  keys: string[];
  options: number;
  /** A soft 1 chord under the phrase. */
  drone: boolean;
  /** Phrases may end on the 3 or 5 instead of the 1. */
  openEnding: boolean;
  label: string;
}

const GUITAR_KEYS = ['G', 'C', 'D', 'A', 'E'];
const ALL_KEYS = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'];

export const KEY_LEVELS: readonly KeyLevel[] = [
  { level: 1, keys: GUITAR_KEYS, options: 3, drone: true, openEnding: false, label: 'Open-chord keys, over a drone' },
  { level: 2, keys: GUITAR_KEYS, options: 4, drone: false, openEnding: false, label: 'Open-chord keys, melody only' },
  { level: 3, keys: [...GUITAR_KEYS, 'F', 'Bb', 'B'], options: 4, drone: false, openEnding: true, label: 'More keys, open endings' },
  { level: 4, keys: ALL_KEYS, options: 4, drone: false, openEnding: true, label: 'All twelve keys' },
];

/** A melody note: scale degree, octave offset, length in beats. */
export type PhraseNote = [degree: number, octave: number, beats: number];

/** Short, plain melodic shapes in the style of a worship chorus. Written for this app. */
const PHRASES_HOME: PhraseNote[][] = [
  [[5, -1, 1], [6, -1, 1], [1, 0, 1], [2, 0, 1], [3, 0, 2], [2, 0, 1], [1, 0, 3]],
  [[1, 0, 1], [2, 0, 1], [3, 0, 2], [5, 0, 2], [3, 0, 1], [2, 0, 1], [1, 0, 2]],
  [[3, 0, 1], [3, 0, 1], [4, 0, 1], [5, 0, 2], [4, 0, 1], [3, 0, 1], [2, 0, 1], [1, 0, 3]],
  [[5, 0, 2], [3, 0, 1], [2, 0, 1], [1, 0, 1], [6, -1, 1], [1, 0, 3]],
  [[1, 0, 1], [1, 0, 1], [6, -1, 1], [5, -1, 1], [6, -1, 1], [7, -1, 1], [1, 0, 3]],
];
const PHRASES_OPEN: PhraseNote[][] = [
  [[1, 0, 1], [3, 0, 1], [5, 0, 2], [6, 0, 1], [5, 0, 3]],
  [[5, -1, 1], [1, 0, 1], [2, 0, 1], [3, 0, 3], [2, 0, 1], [3, 0, 3]],
  [[3, 0, 1], [2, 0, 1], [1, 0, 2], [2, 0, 1], [3, 0, 1], [5, 0, 3]],
  [[6, -1, 1], [1, 0, 1], [2, 0, 2], [1, 0, 1], [2, 0, 1], [3, 0, 3]],
];

export interface KeyRound {
  key: Key;
  phrase: PhraseNote[];
  drone: boolean;
  /** Key choices, one of them right, in pitch order from C. */
  options: Key[];
}

export function keyRound(level: number, rng: Rng): KeyRound {
  const lv = KEY_LEVELS[Math.min(Math.max(level, 1), KEY_LEVELS.length) - 1]!;
  const name = pickOne(lv.keys, rng);
  const key = parseKey(name)!;
  const pool = lv.openEnding ? [...PHRASES_HOME, ...PHRASES_OPEN] : PHRASES_HOME;
  const phrase = pickOne(pool, rng);
  const wrong = shuffle(
    lv.keys.filter((k) => k !== name),
    rng,
  ).slice(0, lv.options - 1);
  // At the top level, make one wrong answer a half step away: the hardest miss.
  if (level >= 4) {
    const near = keyName(transposeKey(key, rng() < 0.5 ? 1 : -1));
    const asKey = ALL_KEYS.find((k) => noteToPc(parseKey(k)!.tonic) === noteToPc(parseKey(near)!.tonic))!;
    if (!wrong.includes(asKey)) wrong[0] = asKey;
  }
  const options = [name, ...wrong]
    .map((k) => parseKey(k)!)
    .sort((a, b) => noteToPc(a.tonic) - noteToPc(b.tonic));
  return { key, phrase, drone: lv.drone, options };
}

/** True if the phrase ends on the 1. */
export const phraseEndsHome = (p: readonly PhraseNote[]): boolean => p[p.length - 1]![0] === 1;

// ---------------------------------------------------------------- spontaneous worship

export interface SpontaneousLevel {
  level: number;
  progressions: string[];
  /** Key moves allowed, in semitones. Empty = progression changes only. */
  keyMoves: number[];
  label: string;
}

export const SPONTANEOUS_LEVELS: readonly SpontaneousLevel[] = [
  { level: 1, progressions: ['everyday', 'six-start', 'hymn-turn', 'fifties', 'hymn'], keyMoves: [], label: 'Same key, the progression changes' },
  { level: 2, progressions: ['everyday', 'six-start', 'hymn-turn', 'floating', 'fifties', 'hymn'], keyMoves: [2], label: 'Adds a lift up a whole step' },
  { level: 3, progressions: ['everyday', 'six-start', 'hymn-turn', 'floating', 'fifties', 'hymn', 'walk-down'], keyMoves: [2, 1, 5], label: 'Half steps, whole steps and a move to the 4' },
];

export type ChangeKind = 'start' | 'progression' | 'key' | 'both';

export interface SpontaneousRound {
  key: Key;
  progression: CommonProgression;
  change: ChangeKind;
  /** Semitones the key moved from the last round, 0 if it stayed. */
  keyMove: number;
}

const progressionById = (id: string) => COMMON_PROGRESSIONS.find((p) => p.id === id)!;

/** The first round: a progression in the starting key. */
export function spontaneousStart(level: number, key: Key, rng: Rng): SpontaneousRound {
  const lv = SPONTANEOUS_LEVELS[Math.min(Math.max(level, 1), SPONTANEOUS_LEVELS.length) - 1]!;
  return { key, progression: progressionById(pickOne(lv.progressions, rng)), change: 'start', keyMove: 0 };
}

/**
 * What the band does next, without warning: a new progression, a new key, or
 * both. Keys don't wander far: after two lifts, the next key move comes back down.
 */
export function spontaneousNext(prev: SpontaneousRound, level: number, rng: Rng, homeKey?: Key): SpontaneousRound {
  const lv = SPONTANEOUS_LEVELS[Math.min(Math.max(level, 1), SPONTANEOUS_LEVELS.length) - 1]!;
  const kinds: ChangeKind[] = lv.keyMoves.length ? ['progression', 'progression', 'key', 'both'] : ['progression'];
  const change = pickOne(kinds, rng);
  let key = prev.key;
  let keyMove = 0;
  if (change === 'key' || change === 'both') {
    keyMove = pickOne(lv.keyMoves, rng);
    const away = homeKey ? mod12(semitonesBetween(homeKey, prev.key)) : 0;
    if (away > 0 && away + keyMove > 4) keyMove = -away;
    key = transposeKey(prev.key, keyMove);
  }
  let progression = prev.progression;
  if (change === 'progression' || change === 'both') {
    const others = lv.progressions.filter((id) => id !== prev.progression.id);
    progression = progressionById(pickOne(others, rng));
  }
  return { key, progression, change, keyMove };
}

function describeMove(semitones: number): string {
  if (semitones < 0) return semitones === -1 ? 'down a half step' : semitones === -2 ? 'down a whole step' : 'back down';
  const s = mod12(semitones);
  if (s === 1) return 'up a half step';
  if (s === 2) return 'up a whole step';
  if (s === 5) return 'to the 4';
  if (s === 10) return 'down a whole step';
  if (s === 11) return 'down a half step';
  return `${s} half steps up`;
}

const firstChordHint: Record<string, string> = {
  '1': 'It starts on the 1, so the top of the loop feels settled.',
  '6m': 'It starts on a minor chord, so the top of the loop sounds darker.',
  '4': 'It starts on the 4, away from home, so it floats.',
  '2m': 'It starts on the 2m and leans toward the 5.',
};

/** Two or three short sentences: what changed, and what to listen for. */
export function explainSpontaneous(prev: SpontaneousRound | null, next: SpontaneousRound): string[] {
  const out: string[] = [];
  const key = keyName(next.key, 'unicode');
  const nums = next.progression.numbers.map((n) => formatNumber(parseNumber(n)!, 'unicode')).join(' ');
  if (!prev) {
    out.push(`${nums} in ${key}.`);
  } else {
    if (next.keyMove) {
      const from = keyName(prev.key, 'unicode');
      out.push(
        next.keyMove === 5
          ? `The key moved to the 4, from ${from} to ${key}. The old 4 became the new 1.`
          : `The key went ${describeMove(next.keyMove)}, from ${from} to ${key}. When only the key moves, the numbers stay the same.`,
      );
    } else {
      out.push(`Same key, ${key}.`);
    }
    if (next.progression.id !== prev.progression.id) {
      out.push(`The progression changed to ${nums}.`);
    } else {
      out.push(`Same progression, ${nums}.`);
    }
  }
  const hint = firstChordHint[next.progression.numbers[0]!];
  out.push(hint ? `${hint} ${next.progression.note}` : next.progression.note);
  return out;
}
