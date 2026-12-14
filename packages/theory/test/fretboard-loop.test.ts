import { describe, expect, it } from 'vitest';
import {
  bassMidi,
  countUpFrom,
  drumBar,
  fretMidi,
  fretPc,
  loopBeats,
  loopChords,
  loopPosition,
  padVoicing,
  parseChord,
  parseKey,
  parseProgression,
  pcLabel,
  pcNames,
  positionsOf,
} from '../src';

const chord = (s: string) => parseChord(s)!;
const key = (s: string) => parseKey(s)!;

describe('fretboard', () => {
  it('knows the open strings and frets', () => {
    expect([0, 1, 2, 3, 4, 5].map((s) => fretPc(s, 0))).toEqual([4, 9, 2, 7, 11, 4]);
    expect(fretMidi(0, 0)).toBe(40);
    expect(fretPc(0, 3)).toBe(7); // G on the low E
    expect(fretPc(1, 3)).toBe(0); // C on the A string
    expect(fretPc(0, 12)).toBe(4); // octave
    expect(fretPc(4, 1)).toBe(0); // C on the B string
  });

  it('finds every place a note lives', () => {
    expect(positionsOf(7, { strings: [0, 1], maxFret: 12 })).toEqual([
      { string: 0, fret: 3 },
      { string: 1, fret: 10 },
    ]);
    expect(positionsOf(4).length).toBe(8); // E: 0 and 12 on both E strings, 7 on A, 2 on D, 9 on G, 5 on B
  });

  it('names notes with their flat twins', () => {
    expect(pcNames(1)).toEqual({ sharp: 'C♯', flat: 'D♭' });
    expect(pcNames(0)).toEqual({ sharp: 'C', flat: null });
    expect(pcLabel(10)).toBe('A♯/B♭');
    expect(pcLabel(9)).toBe('A');
  });

  it('counts up from the nearest landmark', () => {
    expect(countUpFrom(0, 3)).toEqual({ from: 0, steps: ['E', 'F', 'F♯', 'G'] });
    expect(countUpFrom(0, 7)).toEqual({ from: 7, steps: ['B'] });
    expect(countUpFrom(1, 9)).toEqual({ from: 7, steps: ['E', 'F', 'F♯'] });
    expect(countUpFrom(1, 12)).toEqual({ from: 12, steps: ['A'] });
  });
});

describe('progressions for the looper', () => {
  it('parses typed progressions', () => {
    expect(parseProgression('1 5 6m 4')?.map((n) => n.degree)).toEqual([1, 5, 6, 4]);
    expect(parseProgression('6m-4-1-5')?.length).toBe(4);
    expect(parseProgression('1,4,5/7')?.[2]?.bass).toBeTruthy();
    expect(parseProgression('1 banana')).toBeNull();
    expect(parseProgression('')).toBeNull();
  });

  it('names the chords in a key', () => {
    const loop = loopChords(parseProgression('1 5 6m 4')!, key('A'));
    expect(loop.map((c) => c.name)).toEqual(['A', 'E', 'F♯m', 'D']);
    expect(loop.map((c) => c.numberText)).toEqual(['1', '5', '6m', '4']);
    expect(loopChords(parseProgression('1 5/7 6m')!, key('G')).map((c) => c.name)).toEqual(['G', 'D/F♯', 'Em']);
  });

  it('tracks the position in the loop', () => {
    const shape = { chords: 4, beatsPerBar: 4, barsPerChord: 1 };
    expect(loopBeats(shape)).toBe(16);
    expect(loopPosition(0, shape)).toMatchObject({ chord: 0, next: 1, beat: 0, progress: 0 });
    expect(loopPosition(5, shape)).toMatchObject({ chord: 1, next: 2, beat: 1, beatInChord: 1 });
    expect(loopPosition(15, shape)).toMatchObject({ chord: 3, next: 0, beat: 3 });
    expect(loopPosition(16, shape)).toMatchObject({ chord: 0 });
    const slow = { chords: 2, beatsPerBar: 3, barsPerChord: 2 };
    expect(loopPosition(7, slow)).toMatchObject({ chord: 1, beat: 1, beatInChord: 1 });
    expect(loopPosition(5, slow)).toMatchObject({ chord: 0, beat: 2, beatInChord: 5 });
  });
});

describe('voicings', () => {
  it('keeps pad chords in one register', () => {
    for (const name of ['C', 'G', 'F#m', 'Bb', 'E7', 'Dsus4', 'Bdim']) {
      const notes = padVoicing(chord(name));
      expect(Math.min(...notes)).toBeGreaterThanOrEqual(55);
      expect(Math.max(...notes)).toBeLessThanOrEqual(66);
    }
    expect(padVoicing(chord('C'))).toEqual([55, 60, 64]); // G3 C4 E4
  });

  it('puts the bass on the root or the slash note, in octave 2', () => {
    expect(bassMidi(chord('E'))).toBe(40);
    expect(bassMidi(chord('C'))).toBe(36);
    expect(bassMidi(chord('B'))).toBe(47);
    expect(bassMidi(chord('D/F#'))).toBe(42);
  });
});

describe('drums', () => {
  it('plays a backbeat in 4/4 and a waltz in 3/4', () => {
    const four = drumBar(4);
    expect(four.filter((h) => h.voice === 'snare').map((h) => h.eighth)).toEqual([2, 6]);
    expect(four.filter((h) => h.voice === 'kick').map((h) => h.eighth)).toEqual([0, 4]);
    expect(four.filter((h) => h.voice === 'hat')).toHaveLength(8);
    const three = drumBar(3);
    expect(three.filter((h) => h.voice === 'kick').map((h) => h.eighth)).toEqual([0]);
    expect(Math.max(...three.map((h) => h.eighth))).toBeLessThan(6);
  });
});
