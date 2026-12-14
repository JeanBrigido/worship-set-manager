import { describe, expect, it } from 'vitest';
import { WindowBuffer } from '@/lib/listen/mic';

const block = (from: number, n: number) => new Float32Array(n).map((_, i) => from + i);

describe('WindowBuffer', () => {
  it('waits for a full window, then slides by each block', () => {
    const w = new WindowBuffer(8);
    expect(w.push(block(0, 4))).toBeNull();
    expect(Array.from(w.push(block(4, 4))!)).toEqual([0, 1, 2, 3, 4, 5, 6, 7]);
    expect(Array.from(w.push(block(8, 4))!)).toEqual([4, 5, 6, 7, 8, 9, 10, 11]);
  });

  it('keeps only the newest samples when a block is larger than the window', () => {
    const w = new WindowBuffer(4);
    expect(Array.from(w.push(block(0, 6))!)).toEqual([2, 3, 4, 5]);
  });

  it('starts over after clear', () => {
    const w = new WindowBuffer(4);
    w.push(block(0, 4));
    w.clear();
    expect(w.push(block(0, 2))).toBeNull();
  });
});
