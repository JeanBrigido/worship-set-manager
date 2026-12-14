import { describe, expect, it } from 'vitest';
import {
  LICKS,
  arpeggioOrder,
  chordPitchClasses,
  degreeOfPc,
  doubleStops,
  fretPc,
  parseChord,
  parseKey,
  placeLick,
  scaleMap,
  scalePositions,
  triadPath,
  triads,
} from '../src';

const chord = (s: string) => parseChord(s)!;
const key = (s: string) => parseKey(s)!;

describe('scale maps', () => {
  it('puts only scale notes on the neck', () => {
    const g = key('G');
    const dots = scaleMap(g, 'majorPentatonic');
    expect(dots.every((d) => [1, 2, 3, 5, 6].includes(d.degree))).toBe(true);
    expect(dots.find((d) => d.string === 0 && d.fret === 3)).toMatchObject({ degree: 1, home: true });
    expect(dots.some((d) => d.string === 0 && d.fret === 2)).toBe(false); // F#, the 7, isn't in the pentatonic
    expect(scaleMap(g, 'major').some((d) => d.string === 0 && d.fret === 2)).toBe(true);
    const minor = scaleMap(g, 'minorPentatonic');
    expect(minor.find((d) => d.string === 0 && d.fret === 0)).toMatchObject({ degree: 6, home: true });
    expect(degreeOfPc(key('Bb'), 2)).toBe(3);
  });

  it.each(['G', 'C', 'D', 'A', 'E', 'F', 'Bb', 'Eb', 'Ab', 'B'])('finds five positions in %s, each with its 1 chord inside', (k) => {
    const pos = scalePositions(key(k), 'majorPentatonic');
    expect(pos).toHaveLength(5);
    expect(new Set(pos.map((p) => p.shape)).size).toBe(5);
    for (const p of pos) {
      expect(p.lo).toBeGreaterThanOrEqual(0);
      expect(p.hi).toBeLessThanOrEqual(17);
      expect(p.hi - p.lo).toBeGreaterThanOrEqual(4);
      expect(p.dots.length).toBeGreaterThanOrEqual(10);
      // The chord shape sounds the 1 chord.
      const want = new Set(chordPitchClasses(chord(k)));
      const sounds = p.chord!.frets.map((f, s) => (f === null ? null : fretPc(s, f))).filter((x): x is number => x !== null);
      expect(sounds.every((pc) => want.has(pc))).toBe(true);
      expect(new Set(sounds).size).toBe(3);
    }
    // Low to high, covering the neck.
    expect(pos.map((p) => p.lo)).toEqual([...pos.map((p) => p.lo)].sort((a, b) => a - b));
  });

  it('anchors the minor pentatonic on 6m shapes', () => {
    const pos = scalePositions(key('G'), 'minorPentatonic');
    const anchored = pos.filter((p) => p.chord);
    expect(anchored.length).toBeGreaterThanOrEqual(3);
    for (const p of anchored) {
      const sounds = p.chord!.frets.map((f, s) => (f === null ? null : fretPc(s, f))).filter((x): x is number => x !== null);
      expect(new Set(sounds)).toEqual(new Set(chordPitchClasses(chord('Em'))));
    }
  });
});

describe('partial chords', () => {
  it('finds all three inversions on the top strings', () => {
    const g = triads(chord('G'));
    for (const t of g) {
      const pcs = t.notes.map((n) => fretPc(n.string, n.fret));
      expect(new Set(pcs)).toEqual(new Set([7, 11, 2]));
    }
    expect(new Set(g.map((t) => t.inversion))).toEqual(new Set(['root', 'first', 'second']));
    expect(g.some((t) => t.notes.map((n) => n.fret).join() === '7,8,7')).toBe(true); // G on the top strings at fret 7
    expect(triads(chord('Em')).every((t) => t.notes.every((n) => [4, 7, 11].includes(fretPc(n.string, n.fret))))).toBe(true);
  });

  it('keeps a progression in one area of the neck', () => {
    const path = triadPath(['G', 'D', 'Em', 'C'].map(chord), 8);
    expect(path).toHaveLength(4);
    for (const t of path) for (const n of t.notes) expect(Math.abs(n.fret - 8)).toBeLessThanOrEqual(6);
    for (let i = 1; i < path.length; i++) {
      const move = path[i]!.notes.reduce((s, n, j) => s + Math.abs(n.fret - path[i - 1]!.notes[j]!.fret), 0);
      expect(move).toBeLessThanOrEqual(6);
    }
  });
});

describe('double stops', () => {
  it('climbs in diatonic thirds on G and B', () => {
    const ds = doubleStops(key('G'), 'thirds', 0, 12);
    expect(ds.length).toBeGreaterThanOrEqual(7);
    for (const d of ds) {
      expect(((d.low.degree + 1) % 7) + 1).toBe(d.high.degree);
      expect(d.low.string).toBe(3);
      expect(d.high.string).toBe(4);
    }
  });

  it('builds sixths on G and high E', () => {
    for (const d of doubleStops(key('D'), 'sixths', 2, 12)) {
      expect(((d.low.degree + 4) % 7) + 1).toBe(d.high.degree);
      expect(d.high.string).toBe(5);
    }
  });
});

describe('arpeggios and fills', () => {
  it('picks a shape up and back down', () => {
    expect(arpeggioOrder([null, 3, 2, 0, 1, 0]).map((n) => n.string)).toEqual([1, 2, 3, 4, 5, 4, 3, 2]);
  });

  it.each(LICKS.map((l) => [l.id, l] as const))('places the %s fill near the hand', (_id, lick) => {
    for (const k of ['G', 'D', 'A', 'E', 'C', 'Bb']) {
      const notes = placeLick(key(k), lick, 7);
      expect(notes).toHaveLength(lick.notes.length);
      notes.forEach((n, i) => {
        const deg = lick.notes[i]![0];
        expect(degreeOfPc(key(k), fretPc(n.string, n.fret))).toBe(deg);
        expect(n.fret).toBeGreaterThanOrEqual(2);
        expect(n.fret).toBeLessThanOrEqual(13);
      });
    }
  });
});
