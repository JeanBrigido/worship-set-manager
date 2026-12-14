import { describe, expect, it } from 'vitest';
import { fillTop, streakLabel, streakPicks } from '@/lib/guitar/pick';

describe('fillTop', () => {
  it('starts at the tip when empty and reaches the shoulders when full', () => {
    expect(fillTop(0)).toBe(106);
    expect(fillTop(1)).toBe(4);
    expect(fillTop(0.5)).toBe(55);
  });

  it('clamps out-of-range and bad values', () => {
    expect(fillTop(-1)).toBe(106);
    expect(fillTop(2)).toBe(4);
    expect(fillTop(Number.NaN)).toBe(106);
  });
});

describe('streakPicks', () => {
  it('keeps the most recent days, oldest first, with stable keys', () => {
    const days = [true, false, true, true];
    expect(streakPicks(days, 3)).toEqual([
      { practiced: false, key: 1 },
      { practiced: true, key: 2 },
      { practiced: true, key: 3 },
    ]);
  });
});

describe('streakLabel', () => {
  it('counts the current run and the total', () => {
    expect(streakLabel([true, false, true, true])).toBe('2 days in a row. Practiced 3 of the last 4 days.');
    expect(streakLabel([true, false])).toBe('0 days in a row. Practiced 1 of the last 2 days.');
    expect(streakLabel([false, true])).toBe('1 day in a row. Practiced 1 of the last 2 days.');
  });
});
