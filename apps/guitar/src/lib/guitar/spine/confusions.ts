import {
  type Chord,
  type Key,
  type Note,
  STANDARD_TUNING,
  formatChord,
  formatNote,
  fretPc,
  mod12,
  numberToChord,
  parseNumber,
} from '@wsm/theory';
import { shuffled } from '../practice/quiz';
import type { Choice, ConfusionTag, FretSpot } from './types';

/**
 * Wrong answers that come from real mix-ups, each tagged so the miss screen
 * can say what was confused ("you picked the 5 for the 4") and the mastery
 * log can count it. Every builder is pure: it takes the right answer and
 * returns tagged wrong Choices. `finishChoices` dedupes and shuffles.
 */

export const wrong = (label: string, value: string, confusion: ConfusionTag): Choice => ({ label, value, confusion });

// ---------------------------------------------------------------- numbers

/**
 * The numbers each number gets mixed up with, most common first. The 4 and 5
 * are both major and sit side by side; the 6m is the 1's relative minor, the
 * 2m the 4's and the 3m the 5's.
 */
const NUMBER_MIXUPS: Record<string, Array<[string, ConfusionTag]>> = {
  '1': [
    ['6m', 'relative-swap'],
    ['5', 'neighbour-number'],
    ['4', 'neighbour-number'],
  ],
  '2m': [
    ['4', 'relative-swap'],
    ['3m', 'neighbour-number'],
    ['5', 'neighbour-number'],
  ],
  '3m': [
    ['5', 'relative-swap'],
    ['2m', 'neighbour-number'],
    ['4', 'neighbour-number'],
  ],
  '4': [
    ['5', 'four-five'],
    ['2m', 'neighbour-number'],
    ['3m', 'neighbour-number'],
  ],
  '5': [
    ['4', 'four-five'],
    ['6m', 'neighbour-number'],
    ['3m', 'relative-swap'],
  ],
  '6m': [
    ['1', 'relative-swap'],
    ['5', 'neighbour-number'],
    ['4', 'neighbour-number'],
  ],
};

const DIATONIC = ['1', '2m', '3m', '4', '5', '6m'];

/** Numbers commonly confused with `number`, tagged. Unknown numbers get their scale neighbours. */
export function numberMixups(number: string): Array<{ number: string; confusion: ConfusionTag }> {
  const base = number.replace(/\/.*$/, '');
  const known = NUMBER_MIXUPS[base];
  if (known) return known.map(([n, confusion]) => ({ number: n, confusion }));
  const degree = parseNumber(base)?.degree ?? 1;
  return DIATONIC.filter((n) => Math.abs((parseNumber(n)?.degree ?? 9) - degree) === 1).map((n) => ({ number: n, confusion: 'neighbour-number' as ConfusionTag }));
}

/** The mix-up numbers as chord choices in a key: in E, the 4 (A) gets B (the 5) and F♯m (the 2m). */
export function numberChordMixups(key: Key, number: string): Choice[] {
  return numberMixups(number).map(({ number: n, confusion }) => {
    const c = numberToChord(parseNumber(n)!, key);
    return wrong(formatChord(c, 'unicode'), formatChord(c), confusion);
  });
}

/** The mix-up numbers as number choices: for the 4, the 5 and the 2m. */
export function numberChoiceMixups(number: string): Choice[] {
  return numberMixups(number).map(({ number: n, confusion }) => wrong(n, n, confusion));
}

// ---------------------------------------------------------------- spelling

const AWKWARD = (n: Note) => (n.accidental > 0 && (n.letter === 'E' || n.letter === 'B')) || (n.accidental < 0 && (n.letter === 'C' || n.letter === 'F'));

/**
 * A note a half step off, the way a forgotten sharp or flat goes wrong:
 * F♯ becomes F, and a natural picks up the key's accidental (or the other
 * one where that would spell E♯ or C♭).
 */
export function halfStepSlip(note: Note, flats: boolean): Note {
  if (note.accidental !== 0) return { letter: note.letter, accidental: 0 };
  const up = { letter: note.letter, accidental: flats ? -1 : 1 };
  return AWKWARD(up) ? { letter: note.letter, accidental: -up.accidental } : up;
}

const LETTERS = ['C', 'D', 'E', 'F', 'G', 'A', 'B'] as const;
const NATURAL: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };

/** The other spelling of the same pitch: F♯ for G♭, B♭ for A♯. Null for naturals. */
export function enharmonicTwin(note: Note): Note | null {
  if (note.accidental === 0) return null;
  const pc = mod12(NATURAL[note.letter]! + note.accidental);
  const i = LETTERS.indexOf(note.letter as (typeof LETTERS)[number]);
  const other = LETTERS[(i + (note.accidental > 0 ? 1 : 6)) % 7]!;
  let acc = mod12(pc - NATURAL[other]!);
  if (acc > 6) acc -= 12;
  if (Math.abs(acc) > 1) return null;
  return { letter: other, accidental: acc };
}

/** A chord a half step off: the shape slid one fret, or the key's sharp forgotten. */
export function halfStepChord(chord: Chord, flats: boolean): Choice {
  const c = { ...chord, root: halfStepSlip(chord.root, flats) };
  return wrong(formatChord(c, 'unicode'), formatChord(c), 'one-fret-off');
}

/** Note-name mix-ups for a spelled note: the half-step slip and the enharmonic twin. */
export function noteMixups(note: Note, flats: boolean): Choice[] {
  const out: Choice[] = [];
  const slip = halfStepSlip(note, flats);
  out.push(wrong(formatNote(slip, 'unicode'), formatNote(slip), 'one-fret-off'));
  const twin = enharmonicTwin(note);
  if (twin) out.push(wrong(formatNote(twin, 'unicode'), formatNote(twin), 'enharmonic'));
  return out;
}

// ---------------------------------------------------------------- quality

const QUALITY_SWAP: Record<string, string> = {
  '': 'm',
  m: '',
  '7': 'maj7',
  maj7: '7',
  m7: '7',
  sus4: 'sus2',
  sus2: 'sus4',
  dim: 'm',
};

/** A vs Am, 7 vs maj7, sus4 vs sus2. */
export function qualitySwap(chord: Chord): Chord {
  return { ...chord, suffix: QUALITY_SWAP[chord.suffix] ?? (chord.suffix.startsWith('m') ? '' : 'm') };
}

export function qualitySwapChoice(chord: Chord): Choice {
  const c = qualitySwap(chord);
  return wrong(formatChord(c, 'unicode'), formatChord(c), 'quality-swap');
}

// ---------------------------------------------------------------- the fretboard

const crossesB = (from: number, to: number) => from <= 3 && to >= 4;

/**
 * Semitones between two open strings: 5, except 4 from the G to the B.
 * The B string seam is the one place every shape bends.
 */
export function stringGap(from: number, to: number): number {
  return (STANDARD_TUNING[to] ?? 0) - (STANDARD_TUNING[from] ?? 0);
}

export const spotValue = (s: FretSpot) => `${s.string}:${s.fret}`;
export const spotOf = (value: string): FretSpot => {
  const [s, f] = value.split(':');
  return { string: Number(s), fret: Number(f) };
};

const STRING_LABELS = ['low E', 'A', 'D', 'G', 'B', 'high E'];
export const spotLabel = (s: FretSpot) => `${STRING_LABELS[s.string]} string, fret ${s.fret}`;

const inRange = (s: FretSpot, maxFret: number) => s.string >= 0 && s.string <= 5 && s.fret >= 0 && s.fret <= maxFret;

/**
 * Spots next to the right one: a fret either side ('one-fret-off') and the same
 * fret on a neighbouring string ('wrong-string'). Spots with the answer's own
 * pitch are left out, so a distractor is never secretly right.
 */
export function fretMixups(spot: FretSpot, opts: { strings?: number[]; maxFret?: number } = {}): Choice[] {
  const maxFret = opts.maxFret ?? 17;
  const pc = fretPc(spot.string, spot.fret);
  const out: Choice[] = [];
  const add = (s: FretSpot, tag: ConfusionTag) => {
    if (!inRange(s, maxFret)) return;
    if (opts.strings && !opts.strings.includes(s.string)) return;
    if (fretPc(s.string, s.fret) === pc) return;
    out.push(wrong(spotLabel(s), spotValue(s), tag));
  };
  add({ string: spot.string, fret: spot.fret + 1 }, 'one-fret-off');
  add({ string: spot.string, fret: spot.fret - 1 }, 'one-fret-off');
  add({ string: spot.string + 1, fret: spot.fret }, 'wrong-string');
  add({ string: spot.string - 1, fret: spot.fret }, 'wrong-string');
  add({ string: spot.string, fret: spot.fret + 2 }, 'one-fret-off');
  add({ string: spot.string, fret: spot.fret - 2 }, 'one-fret-off');
  return out;
}

/** The octave two strings up: two frets up, or three when the jump crosses the B string. */
export function octaveUp(spot: FretSpot): FretSpot {
  const to = spot.string + 2;
  return { string: to, fret: spot.fret + (crossesB(spot.string, to) ? 3 : 2) };
}

/**
 * Octave mix-ups: the shape without the B-string shift (tagged as the seam
 * only when the jump crosses it; adding a shift where none belongs is a fret
 * off), a fret off, and the right fret on the wrong string.
 */
export function octaveMixups(root: FretSpot): Choice[] {
  const right = octaveUp(root);
  const crosses = crossesB(root.string, right.string);
  const seamFret = crosses ? root.fret + 2 : root.fret + 3;
  // Only a shape that crosses the G-B seam can forget the shift; elsewhere the extra fret is just a fret off.
  const out: Choice[] = [wrong(spotLabel({ string: right.string, fret: seamFret }), spotValue({ string: right.string, fret: seamFret }), crosses ? 'b-string-seam' : 'one-fret-off')];
  for (const s of [
    { spot: { string: right.string, fret: right.fret + (seamFret > right.fret ? -1 : 1) }, tag: 'one-fret-off' as ConfusionTag },
    { spot: { string: right.string - 1, fret: right.fret }, tag: 'wrong-string' as ConfusionTag },
    { spot: { string: right.string, fret: right.fret + (seamFret > right.fret ? 2 : -2) }, tag: 'one-fret-off' as ConfusionTag },
  ]) {
    if (inRange(s.spot, 20)) out.push(wrong(spotLabel(s.spot), spotValue(s.spot), s.tag));
  }
  return out;
}

/**
 * Where an interval sits on a higher string, from a fretted root: the fret
 * moves by the interval minus the strings' gap. `null` when it falls off the neck.
 */
export function intervalSpot(root: FretSpot, semitones: number, toString: number): FretSpot | null {
  const fret = root.fret + semitones - stringGap(root.string, toString);
  return fret >= 0 && fret <= 20 ? { string: toString, fret } : null;
}

/** The interval placed as if the strings were all a 4th apart: the B-string miss. */
export function seamMiss(root: FretSpot, semitones: number, toString: number): FretSpot | null {
  const gap = stringGap(root.string, toString);
  const even = 5 * (toString - root.string);
  if (gap === even) {
    // No seam crossed: the miss is adding the shift where it doesn't belong.
    const fret = root.fret + semitones - gap + 1;
    return fret >= 0 ? { string: toString, fret } : null;
  }
  const fret = root.fret + semitones - even;
  return fret >= 0 ? { string: toString, fret } : null;
}

// ---------------------------------------------------------------- triads

export type TopNote = 'root' | '3' | '5';
export const TOP_LABEL: Record<TopNote, string> = { root: 'The root', '3': 'The 3rd', '5': 'The 5th' };

/** The other two top notes, tagged as a wrong inversion. */
export function inversionMixups(top: TopNote): Choice[] {
  return (['root', '3', '5'] as TopNote[]).filter((t) => t !== top).map((t) => wrong(TOP_LABEL[t], t, 'wrong-inversion'));
}

// ---------------------------------------------------------------- ear

/** Scale degrees next to the answer in the pool are the usual misses. */
export function degreeMixups(degree: number, pool: readonly number[]): Choice[] {
  const sorted = [...pool].sort((a, b) => a - b);
  const i = sorted.indexOf(degree);
  return sorted
    .filter((d) => d !== degree)
    .map((d) => wrong(String(d), String(d), Math.abs(sorted.indexOf(d) - i) === 1 || Math.abs(d - degree) === 1 ? 'neighbour-number' : 'other'));
}

/**
 * Loops that sound close to a loop: one chord swapped for its usual mix-up
 * (the 4 for the 5, the 6m for the 1), or the same loop heard from another start.
 */
export function loopMixups(numbers: readonly string[], rng: () => number): Choice[] {
  const out: Choice[] = [];
  const label = (ns: readonly string[]) => ns.join(' ');
  const positions = shuffled(
    numbers.map((_, i) => i),
    rng,
  );
  for (const i of positions) {
    for (const m of numberMixups(numbers[i]!)) {
      const swapped = numbers.map((n, j) => (j === i ? m.number : n));
      if (swapped.some((n, j) => j > 0 && n === swapped[j - 1])) continue;
      out.push(wrong(label(swapped), swapped.join(','), m.confusion));
      break;
    }
    if (out.length >= 2) break;
  }
  for (let r = 1; r < numbers.length && out.length < 4; r++) {
    const rot = [...numbers.slice(r), ...numbers.slice(0, r)];
    out.push(wrong(label(rot), rot.join(','), 'other'));
  }
  return out;
}

// ---------------------------------------------------------------- assembly

/**
 * The final choice list: the answer once, then distractors in the order
 * given (tagged mix-ups first), skipping any that repeat a value or label or
 * match the answer, topped up from `fillers`, then shuffled.
 */
export function finishChoices(answer: Choice, distractors: readonly Choice[], n: number, rng: () => number, fillers: readonly Choice[] = []): Choice[] {
  const picked: Choice[] = [{ label: answer.label, value: answer.value }];
  const seen = new Set([answer.value]);
  const labels = new Set([answer.label]);
  // Fillers top up the set; untagged ones count as 'other' so every wrong choice carries a tag.
  const pool = [...distractors, ...fillers.map((f) => (f.confusion ? f : { ...f, confusion: 'other' as const }))];
  for (const c of pool) {
    if (picked.length >= n) break;
    if (seen.has(c.value) || labels.has(c.label)) continue;
    seen.add(c.value);
    labels.add(c.label);
    picked.push(c);
  }
  return shuffled(picked, rng);
}
