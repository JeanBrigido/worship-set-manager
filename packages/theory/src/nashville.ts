/**
 * Nashville numbers: chords written as scale degrees of the key.
 *
 * In G, the chords G C D Em are 1 4 5 6m. In A they are A D E F#m, but the
 * numbers stay 1 4 5 6m. Songs are stored as numbers plus a key, so
 * transposing is just changing the key.
 */

import { type Chord, chordQuality, parseChord } from './chords';
import { type Key, degreeNote, numberingTonic } from './keys';
import {
  type AccidentalStyle,
  type Note,
  accidentalText,
  letterIndex,
  mod,
  mod12,
  noteToPc,
} from './notes';

export interface Degree {
  /** 1-7 */
  readonly degree: number;
  /** -1 (flat), 0 or +1 (sharp) */
  readonly accidental: number;
}

export interface NumberChord extends Degree {
  /** Canonical chord suffix, the same as on the lettered chord ("m", "7", "sus4"...). */
  readonly suffix: string;
  readonly bass?: Degree;
}

/** Default degree for each semitone above the tonic. */
const INTERVAL_DEGREES: readonly Degree[] = [
  { degree: 1, accidental: 0 },
  { degree: 2, accidental: -1 },
  { degree: 2, accidental: 0 },
  { degree: 3, accidental: -1 },
  { degree: 3, accidental: 0 },
  { degree: 4, accidental: 0 },
  { degree: 4, accidental: 1 },
  { degree: 5, accidental: 0 },
  { degree: 6, accidental: -1 },
  { degree: 6, accidental: 0 },
  { degree: 7, accidental: -1 },
  { degree: 7, accidental: 0 },
];

/**
 * Diminished chords usually pass upward (G - G#dim - Am), so between two
 * scale degrees they are named as a raised lower degree: #1° rather than b2°.
 */
const PASSING_DIM_DEGREES: Readonly<Record<number, Degree>> = {
  1: { degree: 1, accidental: 1 },
  3: { degree: 2, accidental: 1 },
  6: { degree: 4, accidental: 1 },
  8: { degree: 5, accidental: 1 },
  10: { degree: 6, accidental: 1 },
};

/** Spellings that are never a sensible way to name a degree: b1, b4, #3, #7. */
const AWKWARD = new Set(['-1:1', '-1:4', '1:3', '1:7']);

const MAJOR_STEPS = [0, 2, 4, 5, 7, 9, 11];

/** The degree of a note in a key, honouring the written spelling when it is sensible. */
export function noteToDegree(note: Note, key: Key, opts: { passingDim?: boolean } = {}): Degree {
  const tonic = numberingTonic(key);
  const interval = mod12(noteToPc(note) - noteToPc(tonic));

  // Try the degree implied by the letter: in C, C# is #1 and Db is b2.
  const byLetter = mod(letterIndex(note.letter) - letterIndex(tonic.letter), 7) + 1;
  let acc = mod12(interval - (MAJOR_STEPS[byLetter - 1] as number));
  if (acc > 6) acc -= 12;
  const awkward = AWKWARD.has(`${acc}:${byLetter}`);
  if (Math.abs(acc) <= 1 && !awkward) {
    if (acc !== 0 && opts.passingDim && PASSING_DIM_DEGREES[interval]) {
      return PASSING_DIM_DEGREES[interval] as Degree;
    }
    return { degree: byLetter, accidental: acc };
  }
  if (opts.passingDim && PASSING_DIM_DEGREES[interval]) return PASSING_DIM_DEGREES[interval] as Degree;
  return INTERVAL_DEGREES[interval] as Degree;
}

export function chordToNumber(chord: Chord, key: Key): NumberChord {
  const quality = chordQuality(chord);
  const passingDim = quality === 'diminished' || quality === 'half-diminished';
  const root = noteToDegree(chord.root, key, { passingDim });
  const base = { degree: root.degree, accidental: root.accidental, suffix: chord.suffix };
  return chord.bass ? { ...base, bass: noteToDegree(chord.bass, key) } : base;
}

export function numberToChord(num: NumberChord, key: Key): Chord {
  const root = degreeNote(key, num.degree, num.accidental);
  const base = { root, suffix: num.suffix };
  return num.bass ? { ...base, bass: degreeNote(key, num.bass.degree, num.bass.accidental) } : base;
}

export interface NumberParts {
  /** "b", "#", "♭", "♯" or "" */
  prefix: string;
  degree: string;
  /** "m", "°", "ø", "+" or "" */
  quality: string;
  /** What's left, usually shown raised: "7", "maj7", "sus4", "add9" */
  extension: string;
  /** Bass degree for slash chords, e.g. "7" in 5/7 */
  bass?: string;
}

/** Splits a suffix into the quality mark and the rest, for display. */
export function splitSuffix(suffix: string): { quality: string; extension: string } {
  if (suffix.startsWith('m7b5')) return { quality: 'ø', extension: suffix.slice(4) };
  if (suffix.startsWith('maj')) return { quality: '', extension: suffix };
  if (suffix.startsWith('m')) return { quality: 'm', extension: suffix.slice(1) };
  if (suffix.startsWith('dim')) return { quality: '°', extension: suffix.slice(3) };
  if (suffix.startsWith('aug')) return { quality: '+', extension: suffix.slice(3) };
  return { quality: '', extension: suffix };
}

function degreeText(d: Degree, style: AccidentalStyle): string {
  return accidentalText(d.accidental, style) + String(d.degree);
}

export function numberParts(num: NumberChord, style: AccidentalStyle = 'ascii'): NumberParts {
  const { quality, extension } = splitSuffix(num.suffix);
  const parts: NumberParts = {
    prefix: accidentalText(num.accidental, style),
    degree: String(num.degree),
    quality,
    extension,
  };
  if (num.bass) parts.bass = degreeText(num.bass, style);
  return parts;
}

/**
 * Plain-text number: "1", "6m", "b7", "#4°", "4maj7", "5/7", "1sus4".
 * When an extension starts with a digit right after the degree it is put in
 * brackets so 5 with a 7 reads "5(7)", never "57".
 */
export function formatNumber(num: NumberChord, style: AccidentalStyle = 'ascii'): string {
  const p = numberParts(num, style);
  const ext = p.quality === '' && /^\d/.test(p.extension) ? `(${p.extension})` : p.extension;
  return p.prefix + p.degree + p.quality + ext + (p.bass ? `/${p.bass}` : '');
}

const NUMBER_RE = /^([b#♭♯]?)([1-7])(.*?)(?:\/([b#♭♯]?)([1-7]))?$/;

function accidentalOf(s: string | undefined): number {
  if (s === 'b' || s === '♭') return -1;
  if (s === '#' || s === '♯') return 1;
  return 0;
}

/** Parses "6m", "b7", "#4°", "5(7)", "57", "4maj7", "1/3", "7ø". */
export function parseNumber(input: string): NumberChord | null {
  const m = NUMBER_RE.exec(input.trim().replace(/\s+/g, ''));
  if (!m) return null;
  let rest = (m[3] ?? '').replace(/[()]/g, '');
  if (rest.startsWith('°')) rest = 'dim' + rest.slice(1);
  else if (rest.startsWith('ø')) rest = 'm7b5' + rest.slice(1).replace(/^7/, '');
  else if (rest.startsWith('+')) rest = 'aug' + rest.slice(1);
  // Reuse the chord suffix grammar by parsing it on a dummy root.
  const probe = parseChord('C' + rest);
  if (!probe || probe.bass) return null;
  const base = { degree: Number(m[2]), accidental: accidentalOf(m[1]), suffix: probe.suffix };
  if (m[5]) return { ...base, bass: { degree: Number(m[5]), accidental: accidentalOf(m[4]) } };
  return base;
}

export function numbersEqual(a: NumberChord, b: NumberChord): boolean {
  return formatNumber(a) === formatNumber(b);
}

/** Convenience: "Em" in G gives "6m". Returns null for text that isn't a chord. */
export function chordNameToNumber(name: string, key: Key, style: AccidentalStyle = 'ascii'): string | null {
  const chord = parseChord(name);
  return chord ? formatNumber(chordToNumber(chord, key), style) : null;
}
