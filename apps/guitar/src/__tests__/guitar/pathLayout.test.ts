import { describe, expect, it } from 'vitest';
import { boardHeight, pathSpots, stringPath } from '@/lib/guitar/path/layout';

describe('path layout', () => {
  it('snakes two to a row after a centered first node', () => {
    expect(pathSpots(6)).toEqual([
      { x: 175, y: 20 },
      { x: 90, y: 170 },
      { x: 260, y: 170 },
      { x: 260, y: 320 },
      { x: 90, y: 320 },
      { x: 175, y: 470 },
    ]);
  });

  it('centers a lone last node and never overlaps two nodes', () => {
    for (let n = 1; n <= 8; n++) {
      const s = pathSpots(n);
      const keys = new Set(s.map((p) => `${p.x},${p.y}`));
      expect(keys.size).toBe(n);
    }
    expect(pathSpots(3).at(-1)).toEqual({ x: 260, y: 170 });
    expect(pathSpots(4).at(-1)).toEqual({ x: 175, y: 320 });
  });

  it('sags along a row and drops between rows', () => {
    const [a, b, c] = pathSpots(3);
    expect(stringPath(b!, c!)).toMatch(/^M124 206 /);
    expect(stringPath(a!, b!)).toMatch(/^M175 146 /);
  });

  it('leaves room for the finish under the last row', () => {
    expect(boardHeight(6)).toBe(470 + 242);
  });
});
