import { STRING_LABELS, fretMidi, fretPc, noteToPc, numberingTonic, parseKey } from '@wsm/theory';

/**
 * Scale runs for the Level 5 stops: the major pentatonic box, played note
 * by note to a click so the app can hear each one.
 *
 * Every box is a shape of offsets from the 1 on the low E string, so moving
 * the box to a new key is just moving that one fret.
 */

export type RunShape = 'box' | 'six' | 'two';

export interface RunSpec {
  key: string;
  shape: RunShape;
  /** Ask where the 1 is on the low E before showing the box. */
  findRoot?: boolean;
  /** Play only notes from..to (inclusive) of the run, for the fix round. */
  segment?: [number, number];
}

export interface RunNote {
  /** 0 = low E. */
  string: number;
  fret: number;
  midi: number;
  /** Scale degree: 1, 2, 3, 5 or 6. */
  degree: number;
  /** Reached by sliding from the note before, so there's no pick to hear. */
  slide?: boolean;
}

/** Box 1: two notes a string, around the 1 on the low E (G: frets 2 to 5). */
const BOX1: ReadonlyArray<readonly [number, number]> = [
  [0, 0], [0, 2],
  [1, -1], [1, 2],
  [2, -1], [2, 2],
  [3, -1], [3, 1],
  [4, 0], [4, 2],
  [5, 0], [5, 2],
];

/** Box 2, the next one up the neck (G: frets 4 to 8). */
const BOX2: ReadonlyArray<readonly [number, number]> = [
  [0, 2], [0, 4],
  [1, 2], [1, 4],
  [2, 2], [2, 4],
  [3, 1], [3, 4],
  [4, 2], [4, 5],
  [5, 2], [5, 4],
];

const DEGREE: Record<number, number> = { 0: 1, 2: 2, 4: 3, 7: 5, 9: 6 };

/** The fret of the key's 1 on the low E string, from 1 to 12, so box 1 never needs a fret below 0. */
export function rootFret(key: string): number {
  const k = parseKey(key) ?? parseKey('G')!;
  const pc = noteToPc(numberingTonic(k));
  for (let f = 1; f <= 12; f++) if (fretPc(0, f) === pc) return f;
  return 12;
}

function note(r: number, tonicPc: number, [string, off]: readonly [number, number], slide = false): RunNote {
  const fret = r + off;
  const degree = DEGREE[(fretPc(string, fret) - tonicPc + 12) % 12];
  if (degree === undefined) throw new Error(`Not in the scale: string ${string}, fret ${fret}`);
  return { string, fret, midi: fretMidi(string, fret), degree, ...(slide ? { slide: true } : {}) };
}

/** Every note of a box, for drawing it. */
export function boxNotes(key: string, which: 1 | 2 = 1): RunNote[] {
  const r = rootFret(key);
  const tonic = fretPc(0, r);
  return (which === 1 ? BOX1 : BOX2).map((o) => note(r, tonic, o));
}

/** The run, in the order it's played. */
export function buildRun(spec: RunSpec): RunNote[] {
  const r = rootFret(spec.key);
  const tonic = fretPc(0, r);
  const n = (o: readonly [number, number], slide = false) => note(r, tonic, o, slide);
  let run: RunNote[];
  if (spec.shape === 'box') {
    // Up the box and back down: 12 + 11 notes.
    const up = BOX1.map((o) => n(o));
    run = [...up, ...up.slice(0, -1).reverse()];
  } else if (spec.shape === 'six') {
    // From the 6 on the D string, up through the box, back down to the
    // same 6, a step below it and home again, so the last 6 lands on the
    // downbeat of the 6m.
    const up = BOX1.slice(4).map((o) => n(o));
    run = [...up, ...up.slice(0, -1).reverse(), n([1, 2]), n([2, -1])];
  } else {
    // Box 1 up to the G string, slide into box 2, over the top and all the
    // way down box 2, then a step down to the 1 on the low E.
    const up1 = BOX1.slice(0, 8).map((o) => n(o));
    const slide = n([3, 4], true);
    const top = BOX2.slice(8).map((o) => n(o));
    const down = [...BOX2].reverse().slice(1).map((o) => n(o));
    run = [...up1, slide, ...top, ...down, n([0, 0])];
  }
  return spec.segment ? run.slice(spec.segment[0], spec.segment[1] + 1) : run;
}

/** Notes the app grades: everything but slides. */
export const gradedCount = (run: readonly RunNote[]) => run.filter((x) => !x.slide).length;

/** Slips a run may have and still clear. */
export const RUN_SLIPS_ALLOWED = 2;

export const runNeed = (runs: readonly RunNote[][]) => runs.reduce((a, r) => a + Math.max(0, gradedCount(r) - RUN_SLIPS_ALLOWED), 0);

/** Fret span to draw for a run: from just below its lowest fret to just above its highest. */
export function runWindow(run: readonly RunNote[]): [number, number] {
  const frets = run.map((x) => x.fret);
  return [Math.max(0, Math.min(...frets) - 1), Math.max(...frets) + 1];
}

export const stringName = (s: number) => STRING_LABELS[s]!;

/** The chords under the 6m run, one bar each: 6m, 4, 1, 5. */
export const SIX_LOOP = ['6m', '4', '1', '5'] as const;
