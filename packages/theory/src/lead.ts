import { type Chord, chordPitchClasses } from './chords';
import { STANDARD_TUNING, fretMidi, fretPc } from './fretboard';
import { type Key, type ScaleType, MAJOR_STEPS, numberingTonic, scaleHomeDegree, scaleNotes } from './keys';
import { mod12, noteToPc } from './notes';

/**
 * Lead playing: scales on the neck, the five CAGED positions tied to chord
 * shapes, top-string triads, double stops and short fills. Strings are 0 =
 * low E to 5 = high E; frets are absolute (no capo).
 */

export interface FretNote {
  string: number;
  fret: number;
}

export interface ScaleDot extends FretNote {
  /** Scale degree in the key's numbering, 1-7. */
  degree: number;
  /** True on the scale's home note: the 1, or the 6 for the 6m's minor pentatonic. */
  home: boolean;
}

const tonicPc = (key: Key) => noteToPc(numberingTonic(key));

/** Degree (1-7) of a pitch class in the key, or null if it isn't in the major scale. */
export function degreeOfPc(key: Key, pc: number): number | null {
  const i = MAJOR_STEPS.indexOf(mod12(pc - tonicPc(key)));
  return i < 0 ? null : i + 1;
}

/** Every note of the scale on the neck, frets 0..maxFret. */
export function scaleMap(key: Key, type: ScaleType, maxFret = 15): ScaleDot[] {
  const degrees = new Set(scaleNotes(key, type).map((n) => n.degree));
  const home = scaleHomeDegree(type);
  const out: ScaleDot[] = [];
  for (let string = 0; string < 6; string++) {
    for (let fret = 0; fret <= maxFret; fret++) {
      const degree = degreeOfPc(key, fretPc(string, fret));
      if (degree !== null && degrees.has(degree)) out.push({ string, fret, degree, home: degree === home });
    }
  }
  return out;
}

// ---------------------------------------------------------------- CAGED positions

export type CagedShape = 'C' | 'A' | 'G' | 'E' | 'D';

/** Major chord shapes as offsets from the root's fret on its root string. null = muted. */
const MAJOR_CAGED: Record<CagedShape, { rootString: number; offsets: (number | null)[] }> = {
  E: { rootString: 0, offsets: [0, 2, 2, 1, 0, 0] },
  A: { rootString: 1, offsets: [null, 0, 2, 2, 2, 0] },
  C: { rootString: 1, offsets: [null, 0, -1, -3, -2, -3] },
  G: { rootString: 0, offsets: [0, -1, -3, -3, -3, 0] },
  D: { rootString: 2, offsets: [null, null, 0, 2, 3, 2] },
};

/** Minor shapes for the 6m: the three everyone knows. */
const MINOR_SHAPES: Record<'Em' | 'Am' | 'Dm', { rootString: number; offsets: (number | null)[] }> = {
  Em: { rootString: 0, offsets: [0, 2, 2, 0, 0, 0] },
  Am: { rootString: 1, offsets: [null, 0, 2, 2, 1, 0] },
  Dm: { rootString: 2, offsets: [null, null, 0, 2, 3, 1] },
};

/** Place a shape so its root sits on the lowest fret that keeps every note at fret 0 or above. */
function placeShape(rootPc: number, s: { rootString: number; offsets: (number | null)[] }, minRootFret = 0): (number | null)[] {
  const open = mod12(rootPc - mod12(STANDARD_TUNING[s.rootString]!));
  const lowest = Math.min(...s.offsets.filter((o): o is number => o !== null));
  let r = open;
  while (r + lowest < 0 || r < minRootFret) r += 12;
  return s.offsets.map((o) => (o === null ? null : r + o));
}

export interface ScalePosition {
  shape: CagedShape;
  /** First and last fret of the position (inclusive). */
  lo: number;
  hi: number;
  /** The chord shape that anchors this position: the 1, or the 6m for the minor pentatonic. */
  chord: { label: string; frets: (number | null)[] } | null;
  dots: ScaleDot[];
}

const fretSpan = (frets: (number | null)[]) => {
  const f = frets.filter((x): x is number => x !== null);
  return { min: Math.min(...f), max: Math.max(...f) };
};

/**
 * The five positions of the scale, low to high, each one built around a
 * shape of the 1 chord you already play (C, A, G, E or D shape). For the
 * 6m's minor pentatonic, the anchor is the 6m chord's Em, Am or Dm shape
 * where one fits.
 */
export function scalePositions(key: Key, type: ScaleType): ScalePosition[] {
  const root = tonicPc(key);
  const sixth = mod12(root + 9);
  const all = scaleMap(key, type, 17);
  const out: ScalePosition[] = [];
  for (const shape of ['C', 'A', 'G', 'E', 'D'] as CagedShape[]) {
    let frets = placeShape(root, MAJOR_CAGED[shape]);
    let span = fretSpan(frets);
    // Keep every position between frets 0 and 14 so it fits on the map.
    if (span.min >= 12) {
      frets = frets.map((f) => (f === null ? null : f - 12));
      span = fretSpan(frets);
    }
    const lo = Math.max(0, span.min - 1);
    const hi = Math.max(lo + 4, span.max + 1);
    let chord: ScalePosition['chord'] = { label: `${shape} shape`, frets };
    if (type === 'minorPentatonic' || type === 'naturalMinor') {
      chord = null;
      for (const [label, s] of Object.entries(MINOR_SHAPES)) {
        for (const min of [0, 12]) {
          const f = placeShape(sixth, s, min);
          const sp = fretSpan(f);
          if (sp.min >= lo - 1 && sp.max <= hi + 1) chord ??= { label: `${label} shape`, frets: f };
        }
      }
    }
    out.push({ shape, lo, hi, chord, dots: all.filter((d) => d.fret >= lo && d.fret <= hi) });
  }
  return out.sort((a, b) => a.lo - b.lo);
}

// ---------------------------------------------------------------- partial chords

export type Inversion = 'root' | 'first' | 'second';

export interface Triad {
  /** Low to high. */
  notes: FretNote[];
  inversion: Inversion;
  /** Lowest fretted note, for sorting and for "up the neck". */
  fret: number;
}

/** String sets for three-note chords: top three (G B E) and the middle (D G B). */
export const TRIAD_STRINGS = { top: [3, 4, 5], middle: [2, 3, 4] } as const;

/**
 * Every three-string voicing of a major or minor chord on the given strings,
 * frets 1..maxFret, at most three frets wide. These are the "partial chords"
 * a second guitarist plays up the neck.
 */
export function triads(chord: Chord, strings: readonly number[] = TRIAD_STRINGS.top, maxFret = 15): Triad[] {
  const pcs = chordPitchClasses(chord).slice(0, 3);
  if (pcs.length !== 3) return [];
  const root = pcs[0]!;
  const out: Triad[] = [];
  const range = Array.from({ length: maxFret + 1 }, (_, i) => i);
  for (const a of range)
    for (const b of range)
      for (const c of range) {
        const frets = [a, b, c];
        const fretted = frets.filter((f) => f > 0);
        if (!fretted.length) continue;
        if (Math.max(...frets) - Math.min(...frets) > 3) continue;
        const notes = frets.map((f, i) => fretPc(strings[i]!, f));
        if (new Set(notes).size !== 3 || !notes.every((n) => pcs.includes(n))) continue;
        const bass = notes[0]!;
        const inversion: Inversion = bass === root ? 'root' : bass === pcs[1] ? 'first' : 'second';
        out.push({ notes: frets.map((fret, i) => ({ string: strings[i]!, fret })), inversion, fret: Math.min(...frets) });
      }
  return out.sort((x, y) => x.fret - y.fret);
}

const center = (t: Triad) => t.notes.reduce((s, n) => s + n.fret, 0) / t.notes.length;

/**
 * One triad per chord, staying near `around` and moving as little as
 * possible from chord to chord: the smooth way to play a progression on
 * the top strings.
 */
export function triadPath(chords: readonly Chord[], around: number, strings: readonly number[] = TRIAD_STRINGS.top): Triad[] {
  const options = chords.map((c) => triads(c, strings).filter((t) => Math.abs(center(t) - around) <= 4));
  if (options.some((o) => !o.length)) return [];
  // Small dynamic programme over the choices: cost = distance from `around` + movement between chords.
  let best = options[0]!.map((t) => ({ cost: Math.abs(center(t) - around), path: [t] }));
  for (let i = 1; i < options.length; i++) {
    best = options[i]!.map((t) => {
      let pick = best[0]!;
      let cost = Infinity;
      for (const p of best) {
        const prev = p.path[p.path.length - 1]!;
        const move = prev.notes.reduce((s, n, j) => s + Math.abs(n.fret - t.notes[j]!.fret), 0);
        const c = p.cost + move + Math.abs(center(t) - around) * 0.5;
        if (c < cost) {
          cost = c;
          pick = p;
        }
      }
      return { cost, path: [...pick.path, t] };
    });
  }
  return best.sort((a, b) => a.cost - b.cost)[0]!.path;
}

// ---------------------------------------------------------------- double stops

export interface DoubleStop {
  low: FretNote & { degree: number };
  high: FretNote & { degree: number };
}

/**
 * Diatonic double stops climbing the scale: thirds on the G and B strings,
 * or sixths on the G and high E strings (skipping the B).
 */
export function doubleStops(key: Key, interval: 'thirds' | 'sixths', fromFret = 0, toFret = 15): DoubleStop[] {
  const lowString = 3;
  const highString = interval === 'thirds' ? 4 : 5;
  const steps = interval === 'thirds' ? 2 : 5;
  const out: DoubleStop[] = [];
  for (let fret = fromFret; fret <= toFret; fret++) {
    const degree = degreeOfPc(key, fretPc(lowString, fret));
    if (degree === null) continue;
    const upper = ((degree - 1 + steps) % 7) + 1;
    const target = mod12(tonicPc(key) + MAJOR_STEPS[upper - 1]!);
    for (let f = fret - 2; f <= fret + 3; f++) {
      if (f < 0 || f > toFret + 3 || fretPc(highString, f) !== target) continue;
      if (fretMidi(highString, f) <= fretMidi(lowString, fret)) continue;
      out.push({ low: { string: lowString, fret, degree }, high: { string: highString, fret: f, degree: upper } });
      break;
    }
  }
  return out;
}

// ---------------------------------------------------------------- arpeggios and fills

/** A shape's notes as a picking pattern: root string up to the top, then back down. */
export function arpeggioOrder(frets: readonly (number | null)[]): FretNote[] {
  const played = frets.map((fret, string) => ({ string, fret })).filter((n): n is FretNote => n.fret !== null);
  if (played.length < 3) return played;
  const up = played;
  const down = played.slice(1, -1).reverse();
  return [...up, ...down];
}

export interface Lick {
  id: string;
  name: string;
  /** [degree, octave] from the 1 of the key, in order. */
  notes: Array<[number, number]>;
  /** Where it fits in a song. */
  when: string;
}

/** Short fills built from the major pentatonic, written for this app. */
export const LICKS: readonly Lick[] = [
  { id: 'walk-up', name: 'Walk-up home', notes: [[5, -1], [6, -1], [1, 0]], when: 'At the end of a line, landing on the 1 chord.' },
  { id: 'sigh', name: 'The sigh', notes: [[3, 0], [2, 0], [1, 0]], when: 'Over the 1 after the singer finishes a phrase.' },
  { id: 'pent-drop', name: 'Pentatonic drop', notes: [[1, 1], [6, 0], [5, 0], [3, 0]], when: 'Over the 1 or the 4, falling into the next line.' },
  { id: 'answer', name: 'Call and answer', notes: [[5, 0], [6, 0], [5, 0], [3, 0], [2, 0]], when: 'In a gap between vocal lines, ending unresolved on the 2.' },
  { id: 'six-turn', name: 'Turn on the 6m', notes: [[6, 0], [1, 1], [6, 0], [5, 0]], when: 'Over the 6m, to color the minor chord.' },
  { id: 'climb', name: 'Climb to the 5', notes: [[1, 0], [2, 0], [3, 0], [5, 0]], when: 'Before a chorus, over the 4 to the 5.' },
];

/**
 * Places a lick on the neck near `around`: each note on the string that
 * keeps the hand closest to the last note, never above `around + 5`.
 */
export function placeLick(key: Key, lick: Lick, around: number): FretNote[] {
  const base = 52 + mod12(tonicPc(key) - 52); // the 1 between E3 and D♯4: the middle of the neck
  const out: FretNote[] = [];
  let hand = around;
  for (const [degree, octave] of lick.notes) {
    const midi = base + MAJOR_STEPS[degree - 1]! + 12 * octave;
    let best: FretNote | null = null;
    let cost = Infinity;
    for (let string = 0; string < 6; string++) {
      const fret = midi - STANDARD_TUNING[string]!;
      if (fret < 0 || fret > 17) continue;
      const c = Math.abs(fret - hand) + (fret > around + 5 || fret < around - 3 ? 10 : 0) + (string < 2 ? 1 : 0);
      if (c < cost) {
        cost = c;
        best = { string, fret };
      }
    }
    if (!best) return [];
    out.push(best);
    hand = best.fret;
  }
  return out;
}

/** MIDI note numbers for fretted notes. */
export const notesMidi = (notes: readonly FretNote[]): number[] => notes.map((n) => fretMidi(n.string, n.fret));
