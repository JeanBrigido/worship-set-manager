/**
 * Keys and scales.
 *
 * Numbering convention: Nashville numbers are always counted from the major
 * key. A song in E minor is numbered from G major, so its home chord is the
 * 6m. That matches how worship teams talk ("it sits on the 6") and keeps the
 * 1-4-5-6m vocabulary the same in every song.
 */

import {
  type AccidentalStyle,
  type Note,
  formatNote,
  letterOffset,
  mod12,
  noteToPc,
  parseNote,
  spellWithLetter,
} from './notes';

export type Mode = 'major' | 'minor';

export interface Key {
  readonly tonic: Note;
  readonly mode: Mode;
}

/** Semitones from the tonic for scale degrees 1-7 of a major scale. */
export const MAJOR_STEPS: readonly number[] = [0, 2, 4, 5, 7, 9, 11];

/** Conventional tonic spellings, indexed by pitch class. */
const MAJOR_TONICS = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'];
const MINOR_TONICS = ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'G#', 'A', 'Bb', 'B'];

const KEY_RE = /^([A-G](?:##|bb|#|b|♯|♭)?)\s*(m|min|minor|maj|major|M)?$/;

/** Parses "G", "Bb", "F#m", "E minor", "Ebmaj", "c#m". */
export function parseKey(input: string): Key | null {
  let s = input.trim();
  if (!s) return null;
  s = s[0]!.toUpperCase() + s.slice(1);
  const m = KEY_RE.exec(s);
  if (!m) return null;
  const tonic = parseNote(m[1]!);
  if (!tonic) return null;
  const q = m[2] ?? '';
  const mode: Mode = q === 'm' || /^min/i.test(q) ? 'minor' : 'major';
  return { tonic, mode };
}

export function keyName(key: Key, style: AccidentalStyle = 'ascii'): string {
  return formatNote(key.tonic, style) + (key.mode === 'minor' ? 'm' : '');
}

/** Long name for people: "E minor", "B♭ major". */
export function keyLongName(key: Key, style: AccidentalStyle = 'unicode'): string {
  return `${formatNote(key.tonic, style)} ${key.mode}`;
}

export function majorKey(tonic: Note): Key {
  return { tonic, mode: 'major' };
}

/** The major key the numbers are counted from: G for both G and Em. */
export function numberingTonic(key: Key): Note {
  if (key.mode === 'major') return key.tonic;
  return spellWithLetter(letterOffset(key.tonic.letter, 2), noteToPc(key.tonic) + 3);
}

export function relativeMinor(key: Key): Key {
  const t = numberingTonic(key);
  return { tonic: spellWithLetter(letterOffset(t.letter, 5), noteToPc(t) + 9), mode: 'minor' };
}

export function relativeMajor(key: Key): Key {
  return { tonic: numberingTonic(key), mode: 'major' };
}

/**
 * The note on a scale degree of the key (counted from the numbering tonic),
 * spelled by letter: degree 7 of F# is E#, b7 of G is F, #4 of C is F#.
 */
export function degreeNote(key: Key, degree: number, accidental = 0): Note {
  if (!Number.isInteger(degree) || degree < 1 || degree > 7) {
    throw new RangeError(`Scale degree must be 1-7, got ${degree}`);
  }
  const tonic = numberingTonic(key);
  const letter = letterOffset(tonic.letter, degree - 1);
  const pc = noteToPc(tonic) + (MAJOR_STEPS[degree - 1] as number) + accidental;
  return spellWithLetter(letter, pc);
}

/** Respells a key with its conventional name (C# major becomes Db major). */
export function conventionalKey(key: Key): Key {
  return transposeKey(key, 0);
}

export function transposeKey(key: Key, semitones: number): Key {
  const pc = mod12(noteToPc(key.tonic) + semitones);
  const table = key.mode === 'major' ? MAJOR_TONICS : MINOR_TONICS;
  return { tonic: parseNote(table[pc] as string) as Note, mode: key.mode };
}

/** All twelve keys in a mode, conventionally spelled, starting from C. */
export function allKeys(mode: Mode = 'major'): Key[] {
  const table = mode === 'major' ? MAJOR_TONICS : MINOR_TONICS;
  return table.map((name) => ({ tonic: parseNote(name) as Note, mode }));
}

export function keysEqual(a: Key, b: Key): boolean {
  return a.mode === b.mode && noteToPc(a.tonic) === noteToPc(b.tonic);
}

/** Semitones to move from one key to another, in the range -5..+6. */
export function semitonesBetween(from: Key, to: Key): number {
  let d = mod12(noteToPc(numberingTonic(to)) - noteToPc(numberingTonic(from)));
  if (d > 6) d -= 12;
  return d;
}

/** True when the key signature uses flats (F, Bb, Eb... and their minors). */
export function keyUsesFlats(key: Key): boolean {
  const t = numberingTonic(key);
  return t.accidental < 0 || (t.letter === 'F' && t.accidental === 0);
}

export type ScaleType = 'major' | 'majorPentatonic' | 'minorPentatonic' | 'naturalMinor';

export interface ScaleNote {
  note: Note;
  /** Scale degree counted from the major numbering tonic (1-7). */
  degree: number;
  /** Semitones above the numbering tonic. */
  semitones: number;
}

const SCALE_DEGREES: Record<ScaleType, readonly number[]> = {
  major: [1, 2, 3, 4, 5, 6, 7],
  majorPentatonic: [1, 2, 3, 5, 6],
  // The minor pentatonic of the 6m: same notes as the major pentatonic, home on 6.
  minorPentatonic: [6, 1, 2, 3, 5],
  naturalMinor: [6, 7, 1, 2, 3, 4, 5],
};

/** The scale's notes, starting from its home note. */
export function scaleNotes(key: Key, type: ScaleType): ScaleNote[] {
  return SCALE_DEGREES[type].map((degree) => ({
    note: degreeNote(key, degree),
    degree,
    semitones: MAJOR_STEPS[degree - 1] as number,
  }));
}

/** The degree the scale treats as home: 1 for major scales, 6 for minor ones. */
export function scaleHomeDegree(type: ScaleType): number {
  return type === 'minorPentatonic' || type === 'naturalMinor' ? 6 : 1;
}
