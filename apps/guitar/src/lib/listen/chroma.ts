import { type Chord, chordPitchClasses } from '@wsm/theory';
import { fft, nextPow2 } from './fft';

/**
 * Chord hearing for listening checks. The app always knows which chord should
 * be sounding, so it doesn't name chords: it asks whether the sound matches
 * that chord better than the other chords in the progression (the usual
 * mistake is still holding the last one).
 *
 * A chroma is the sound folded into the 12 note names: how much C, C♯, D...
 * regardless of octave.
 */

export type Chroma = Float64Array;

/** Folds one window of samples into 12 note-name weights (C = 0), summing to 1. */
export function chromaOf(samples: ArrayLike<number>, sampleRate: number, { minHz = 75, maxHz = 2000 } = {}): Chroma {
  const n = nextPow2(samples.length);
  const re = new Float64Array(n);
  const im = new Float64Array(n);
  for (let i = 0; i < samples.length; i++) re[i] = samples[i]! * (0.5 - 0.5 * Math.cos((2 * Math.PI * i) / (samples.length - 1)));
  fft(re, im);
  const out = new Float64Array(12);
  const hz = sampleRate / n;
  const kLo = Math.max(1, Math.ceil(minHz / hz));
  const kHi = Math.min(n / 2 - 1, Math.floor(maxHz / hz));
  for (let k = kLo; k <= kHi; k++) {
    const mag = Math.hypot(re[k]!, im[k]!);
    const midi = 69 + 12 * Math.log2((k * hz) / 440);
    const near = Math.round(midi);
    // Only bins close to a real note count; the rest is between-notes smear.
    const off = Math.abs(midi - near);
    if (off > 0.4) continue;
    const pc = ((near % 12) + 12) % 12;
    // Compress loud peaks so one booming bass note doesn't decide the chord.
    out[pc] += Math.sqrt(mag) * (1 - off * 1.5);
  }
  const sum = out.reduce((a, b) => a + b, 0);
  if (sum > 0) for (let i = 0; i < 12; i++) out[i]! /= sum;
  return out;
}

/** Adds chromas, for averaging over a bar. */
export function sumChroma(list: readonly Chroma[]): Chroma {
  const out = new Float64Array(12);
  for (const c of list) for (let i = 0; i < 12; i++) out[i] += c[i]!;
  const sum = out.reduce((a, b) => a + b, 0);
  if (sum > 0) for (let i = 0; i < 12; i++) out[i]! /= sum;
  return out;
}

/** Where a string's overtones land, as note names above it: octave, octave + fifth, two octaves, + major third. */
const HARMONIC_STEPS = [0, 0, 7, 0, 4, 7];

/**
 * Note-name weights for a chord as a guitar sounds it: each chord tone plus
 * its overtones (a C string also rings a little G and E). Matching against
 * that, rather than the bare notes, keeps chords that share notes apart.
 */
export function chordTemplate(chord: Chord): Chroma {
  const pcs = chordPitchClasses(chord);
  const t = new Float64Array(12);
  pcs.forEach((pc, i) => {
    const w = i === 0 ? 1 : i === 1 ? 0.85 : i === 2 ? 0.85 : 0.6;
    HARMONIC_STEPS.forEach((step, h) => {
      t[(pc + step) % 12] += w * Math.sqrt(1 / (h + 1)) * 0.75 ** h;
    });
  });
  return t;
}

/** How well a chroma fits a chord, 0 to 1 (cosine similarity). */
export function chordFit(chroma: Chroma, chord: Chord): number {
  const t = chordTemplate(chord);
  let dot = 0;
  let a = 0;
  let b = 0;
  for (let i = 0; i < 12; i++) {
    dot += chroma[i]! * t[i]!;
    a += chroma[i]! * chroma[i]!;
    b += t[i]! * t[i]!;
  }
  return a && b ? dot / Math.sqrt(a * b) : 0;
}

export interface ChordVerdict {
  /** right: fits the expected chord best. wrong: another chord in the progression fits better. unclear: too little to judge. */
  kind: 'right' | 'wrong' | 'unclear';
  fit: number;
  /** The chord that fit best, when it wasn't the expected one. */
  heard?: Chord;
}

/** Below this fit, nothing chord-like was heard. */
export const MIN_FIT = 0.55;

/**
 * Share of the sound in its four strongest note names. A strummed chord sits
 * around 0.6 in its first second; noise, muted strings and a chuck are spread
 * evenly, around 0.4.
 */
export function chromaFocus(chroma: Chroma): number {
  return Array.from(chroma).sort((a, b) => b - a).slice(0, 4).reduce((a, b) => a + b, 0);
}
export const MIN_FOCUS = 0.5;

export function judgeChord(chroma: Chroma, expected: Chord, others: readonly Chord[], { margin = 0.04 } = {}): ChordVerdict {
  const fit = chordFit(chroma, expected);
  let best: Chord | undefined;
  let bestFit = -1;
  for (const c of others) {
    const f = chordFit(chroma, c);
    if (f > bestFit) {
      bestFit = f;
      best = c;
    }
  }
  if (Math.max(fit, bestFit) < MIN_FIT || chromaFocus(chroma) < MIN_FOCUS) return { kind: 'unclear', fit };
  if (best && bestFit > fit + margin) return { kind: 'wrong', fit, heard: best };
  return { kind: 'right', fit };
}
