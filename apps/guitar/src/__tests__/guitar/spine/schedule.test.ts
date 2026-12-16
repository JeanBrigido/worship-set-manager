import { describe, expect, it } from 'vitest';
import { newProgress } from '@/lib/guitar/spine/mastery';
import {
  MIN_HALF_LIFE,
  NEW_HALF_LIFE,
  TARGET_RECALL,
  dayKey,
  daysBetween,
  grade,
  intervalDays,
  recall,
  reschedule,
} from '@/lib/guitar/spine/schedule';
import { DAY, T0, batch } from './fixtures';

const spec = { accuracy: 0.9, medianMs: 3000, transfer: 'x' };

describe('recall', () => {
  it('halves every half-life and is 0 before any practice', () => {
    const p = { ...newProgress('a', T0), halfLifeDays: 2, lastPracticedAt: T0 };
    expect(recall(p, T0)).toBe(1);
    expect(recall(p, T0 + 2 * DAY)).toBeCloseTo(0.5);
    expect(recall(p, T0 + 4 * DAY)).toBeCloseTo(0.25);
    expect(recall(newProgress('b', T0), T0)).toBe(0);
  });

  it('is due when recall reaches the target', () => {
    expect(TARGET_RECALL).toBe(0.9);
    const p = reschedule({ ...newProgress('a', T0), halfLifeDays: 10 }, 'good', T0);
    expect(recall(p, p.dueAt)).toBeCloseTo(0.9, 3);
    expect(intervalDays(10)).toBeCloseTo(-10 * Math.log2(0.9));
  });
});

describe('grade', () => {
  it('again when well under the accuracy target, hard just under it', () => {
    expect(grade(batch('a', 10, 5), spec)).toBe('again');
    expect(grade(batch('a', 10, 8), spec)).toBe('hard');
  });

  it('right but slow is hard', () => {
    expect(grade(batch('a', 10, 10, { ms: 4000 }), spec)).toBe('hard');
  });

  it('good at target, easy when perfect and quick', () => {
    expect(grade(batch('a', 10, 9, { ms: 2800 }), spec)).toBe('good');
    expect(grade(batch('a', 10, 10, { ms: 1500 }), spec)).toBe('easy');
  });

  it('under the target tempo is hard', () => {
    const tempo = { accuracy: 0.9, bpm: 90, transfer: 'x' };
    expect(grade(batch('a', 4, 4, { ms: 0, bpm: 80 }), tempo)).toBe('hard');
    expect(grade(batch('a', 4, 4, { ms: 0, bpm: 92 }), tempo)).toBe('good');
    expect(grade(batch('a', 4, 4, { ms: 0, bpm: 100 }), tempo)).toBe('easy');
  });

  it('leaves guided items out', () => {
    expect(grade([...batch('a', 10, 10), ...batch('a', 10, 0, { guided: true })], spec)).not.toBe('again');
  });
});

describe('reschedule', () => {
  const base = { ...newProgress('a', T0), halfLifeDays: 4, lastPracticedAt: T0 - 2 * DAY };

  it('grows on good and easy, a little on hard, shrinks on again', () => {
    const now = T0 + 2 * DAY; // well past due: full growth
    const good = reschedule(base, 'good', now).halfLifeDays;
    const easy = reschedule(base, 'easy', now).halfLifeDays;
    const hard = reschedule(base, 'hard', now).halfLifeDays;
    const again = reschedule(base, 'again', now).halfLifeDays;
    expect(good).toBeGreaterThan(4 * 2);
    expect(easy).toBeGreaterThan(good);
    expect(hard).toBeGreaterThan(4);
    expect(hard).toBeLessThan(good);
    expect(again).toBeCloseTo(1.6);
  });

  it('never shrinks below the floor', () => {
    let p = { ...base, halfLifeDays: 0.3 };
    for (let i = 0; i < 5; i++) p = reschedule(p, 'again', T0 + i * DAY);
    expect(p.halfLifeDays).toBe(MIN_HALF_LIFE);
    expect(p.difficulty).toBe(10);
  });

  it('grows guitar skills more', () => {
    const now = T0 + 2 * DAY;
    expect(reschedule(base, 'good', now, { motor: true }).halfLifeDays).toBeGreaterThan(reschedule(base, 'good', now).halfLifeDays);
  });

  it('grows less for practice long before it was due', () => {
    const early = reschedule(base, 'good', base.lastPracticedAt + DAY / 24).halfLifeDays;
    const late = reschedule(base, 'good', base.lastPracticedAt + 3 * DAY).halfLifeDays;
    expect(early).toBeLessThan(late);
  });

  it('hard skills grow slower than easy ones', () => {
    const now = T0 + 2 * DAY;
    expect(reschedule({ ...base, difficulty: 9 }, 'good', now).halfLifeDays).toBeLessThan(reschedule({ ...base, difficulty: 2 }, 'good', now).halfLifeDays);
  });

  it('a new atom starts at half a day', () => {
    expect(newProgress('x', T0).halfLifeDays).toBe(NEW_HALF_LIFE);
  });
});

describe('dates', () => {
  it('local day keys and whole days between them', () => {
    expect(dayKey(T0)).toBe('2026-03-02');
    expect(daysBetween('2026-03-02', '2026-03-05')).toBe(3);
    expect(daysBetween('2026-03-28', '2026-04-02')).toBe(5);
  });
});
