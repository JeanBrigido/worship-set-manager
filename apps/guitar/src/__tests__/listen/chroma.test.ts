import { parseChord } from '@wsm/theory';
import { describe, expect, it } from 'vitest';
import { chromaOf, judgeChord } from '@/lib/listen/chroma';

const SR = 48000;
const WIN = 8192;

function rng(seed = 1) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 2 ** 32 - 0.5;
  };
}

/** Open-position voicings, low string to high, as MIDI notes. */
const SHAPES: Record<string, number[]> = {
  G: [43, 47, 50, 55, 59, 67],
  C: [48, 52, 55, 60, 64],
  D: [50, 57, 62, 66],
  Em: [40, 47, 52, 55, 59, 64],
  Am: [45, 52, 57, 60, 64],
  F: [41, 48, 53, 57, 60, 65],
  Bb: [46, 53, 58, 62, 65],
  A: [45, 52, 57, 61, 64],
  E: [40, 47, 52, 56, 59, 64],
  Bm: [47, 54, 59, 62, 66],
};

/** A window of a strummed chord, `after` seconds into its ring, with room noise. */
function strum(name: string, { after = 0.15, noise = 0.003, seed = 2 } = {}): Float32Array {
  const r = rng(seed);
  const out = new Float32Array(WIN);
  for (const m of SHAPES[name]!) {
    const hz = 440 * 2 ** ((m - 69) / 12);
    const ph = r() * 6;
    for (let i = 0; i < WIN; i++) {
      const t = after + i / SR;
      let v = 0;
      // Strings are rich in harmonics; the higher ones die away faster.
      for (let h = 1; h <= 8; h++) v += (Math.sin(2 * Math.PI * hz * h * t + ph * h) / h) * Math.exp(-t * h * 0.8);
      out[i] += 0.08 * v * Math.exp(-t / 1.2);
    }
  }
  for (let i = 0; i < WIN; i++) out[i] += noise * 2 * r();
  return out;
}

const chord = (s: string) => parseChord(s)!;

describe('judgeChord', () => {
  const cases: Array<[string, string[]]> = [
    ['G', ['D', 'Em', 'C']],
    ['D', ['G', 'Em', 'C']],
    ['Em', ['G', 'D', 'C']],
    ['C', ['G', 'D', 'Em']],
    ['Am', ['C', 'F', 'G']],
    ['C', ['Am', 'F', 'G']],
    ['F', ['Bb', 'C']],
    ['Bb', ['F', 'C']],
    ['A', ['D', 'E']],
    ['E', ['A', 'D']],
    ['Bm', ['D', 'G', 'A']],
  ];

  it.each(cases)('hears %s as right against the other chords in its progression', (name, others) => {
    for (const after of [0.1, 0.4, 0.9]) {
      const v = judgeChord(chromaOf(strum(name, { after }), SR), chord(name), others.map(chord));
      expect(v.kind, `${name} at ${after}s`).toBe('right');
    }
  });

  it.each(cases)('hears %s as wrong when it was expected to be the next chord', (name, others) => {
    const expected = others[0]!;
    const v = judgeChord(chromaOf(strum(name), SR), chord(expected), [name, ...others.slice(1)].map(chord));
    expect(v.kind, `played ${name}, expected ${expected}`).toBe('wrong');
    expect(v.heard).toEqual(chord(name));
  });

  // Chords that share two notes: the easy ones to confuse.
  const pairs: Array<[string, string]> = [
    ['G', 'Em'], ['Em', 'G'], ['C', 'Em'], ['Em', 'C'], ['C', 'Am'], ['Am', 'C'], ['D', 'Bm'], ['Bm', 'D'],
    ['G', 'C'], ['C', 'G'], ['G', 'D'], ['D', 'G'], ['F', 'Am'], ['Am', 'F'], ['A', 'E'], ['E', 'A'],
  ];
  it.each(pairs)('tells %s from %s, both ways round', (played, expected) => {
    const v = judgeChord(chromaOf(strum(played), SR), chord(expected), [chord(played)]);
    expect(v.kind, `played ${played}, expected ${expected}`).toBe('wrong');
    const ok = judgeChord(chromaOf(strum(played), SR), chord(played), [chord(expected)]);
    expect(ok.kind, `played ${played} as asked, ${expected} also in the song`).toBe('right');
  });

  it('calls muted strings and silence unclear', () => {
    const r = rng(9);
    const scratch = new Float32Array(WIN).map(() => 0.05 * r());
    expect(judgeChord(chromaOf(scratch, SR), chord('G'), [chord('C')]).kind).toBe('unclear');
  });
});
