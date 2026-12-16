import { describe, expect, it } from 'vitest';
import { lowestFret, parseKey, readPastedTab, tabShift } from '../src';

describe('readPastedTab', () => {
  it('reads strings, frets, slides, hammer-ons and mutes', () => {
    const t = readPastedTab(['E---------3---', 'B-----5-------', 'G-5s7-----5h6-', 'D7-----------X']);
    expect(t.strings.map((s) => s.name)).toEqual(['e', 'B', 'G', 'D']);
    expect(t.strings[2]!.items.map((i) => i.kind)).toEqual(['fret', 'slide', 'fret', 'fret', 'hammer', 'fret']);
    expect(t.strings[2]!.items.filter((i) => i.kind === 'fret').map((i) => i.fret)).toEqual([5, 7, 5, 6]);
    expect(t.strings[3]!.items.map((i) => i.kind)).toEqual(['fret', 'mute']);
    expect(t.strings[3]!.items[0]).toMatchObject({ col: 0, fret: 7 });
    expect(t.width).toBe(13);
  });

  it('takes string names from e| style rows and drops edge bars', () => {
    const t = readPastedTab(['e|--12--|', 'B|------|']);
    expect(t.strings.map((s) => s.name)).toEqual(['e', 'B']);
    expect(t.strings[0]!.items).toEqual([{ col: 2, kind: 'fret', fret: 12 }]);
  });

  it('names rows by their place when the paste has no names', () => {
    expect(readPastedTab(['--3--', '-----', '--0--']).strings.map((s) => s.name)).toEqual(['e', 'B', 'G']);
  });
});

describe('tabShift', () => {
  const k = (s: string) => parseKey(s)!;
  it('moves the nearest way, never below fret 0', () => {
    expect(tabShift('C', k('D'))).toBe(2);
    expect(tabShift('C', k('A'), 5)).toBe(-3);
    expect(tabShift('C', k('A'), 2)).toBe(9);
    expect(tabShift('C', k('Am'))).toBe(0);
    expect(tabShift('G', k('G'))).toBe(0);
  });
  it('finds the lowest fret', () => {
    expect(lowestFret([readPastedTab(['--5--7--', '--x-3---'])])).toBe(3);
  });
});
