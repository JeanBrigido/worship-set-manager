import { type AccidentalStyle, formatNote, mod12, noteFromPc } from './notes';

/**
 * Standard-tuning fretboard maths. Strings are indexed from the low E:
 * 0 = low E (6th string), 5 = high E (1st string).
 */

/** MIDI numbers of the open strings: E2 A2 D3 G3 B3 E4. */
export const STANDARD_TUNING: readonly number[] = [40, 45, 50, 55, 59, 64];

export const STRING_LETTERS: readonly string[] = ['E', 'A', 'D', 'G', 'B', 'E'];

/** How guitarists say each string. */
export const STRING_LABELS: readonly string[] = ['low E', 'A', 'D', 'G', 'B', 'high E'];

/** Frets with position dots on most guitars. 12 has two. */
export const INLAY_FRETS: readonly number[] = [3, 5, 7, 9, 12, 15];

export interface FretPosition {
  string: number;
  fret: number;
}

export function fretMidi(string: number, fret: number, tuning: readonly number[] = STANDARD_TUNING): number {
  const open = tuning[string];
  if (open === undefined) throw new RangeError(`No string ${string}`);
  return open + fret;
}

export function fretPc(string: number, fret: number, tuning: readonly number[] = STANDARD_TUNING): number {
  return mod12(fretMidi(string, fret, tuning));
}

/** Every place a pitch class sits on the given strings, low fret first. */
export function positionsOf(
  pc: number,
  opts: { strings?: readonly number[]; minFret?: number; maxFret?: number; tuning?: readonly number[] } = {},
): FretPosition[] {
  const { strings = [0, 1, 2, 3, 4, 5], minFret = 0, maxFret = 12, tuning = STANDARD_TUNING } = opts;
  const out: FretPosition[] = [];
  for (const string of strings) {
    for (let fret = minFret; fret <= maxFret; fret++) {
      if (fretPc(string, fret, tuning) === mod12(pc)) out.push({ string, fret });
    }
  }
  return out.sort((a, b) => a.fret - b.fret || a.string - b.string);
}

/** Sharp name with its flat twin, for answer buttons: "C♯" / "D♭". Naturals have no twin. */
export function pcNames(pc: number, style: AccidentalStyle = 'unicode'): { sharp: string; flat: string | null } {
  const sharp = formatNote(noteFromPc(pc, false), style);
  const flat = formatNote(noteFromPc(pc, true), style);
  return { sharp, flat: flat === sharp ? null : flat };
}

/** "C♯/D♭" or "C". */
export function pcLabel(pc: number, style: AccidentalStyle = 'unicode'): string {
  const { sharp, flat } = pcNames(pc, style);
  return flat ? `${sharp}/${flat}` : sharp;
}

/** Landmarks a beginner can find without counting: the open string and the dotted frets. */
const LANDMARKS = [0, 5, 7, 12];

/**
 * How to find a note by counting up from the nearest landmark at or below it:
 * { from: 5, steps: ['A', 'A♯', 'B'] } for the low E string, fret 7.
 * Uses the open string and frets 5, 7 and 12, which most players learn first.
 */
export function countUpFrom(string: number, fret: number, style: AccidentalStyle = 'unicode'): { from: number; steps: string[] } {
  const from = [...LANDMARKS].reverse().find((l) => l <= fret) ?? 0;
  const steps: string[] = [];
  for (let f = from; f <= fret; f++) steps.push(formatNote(noteFromPc(fretPc(string, f), false), style));
  return { from, steps };
}
