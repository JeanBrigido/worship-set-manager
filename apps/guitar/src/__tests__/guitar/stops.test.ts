import { describe, expect, it } from 'vitest';
import { COURSE, LEVELS, levelLessons } from '@/lib/guitar/course/course';
import { courseState, doneFromEntries } from '@/lib/guitar/course/progress';
import {
  PLACEMENT,
  ROUNDS,
  SESSION_MINUTES,
  bestTry,
  clearLine,
  clearedBy,
  easedCheck,
  heardNeed,
  isLevelCheck,
  lessonsThrough,
  levelStops,
  needsEasing,
  startLevel,
} from '@/lib/guitar/course/stops';
import type { PracticeEntry } from '@/lib/guitar/types';

const entry = (details: Record<string, unknown>): PracticeEntry =>
  ({ id: 'x', kind: 'lesson', startedAt: '2026-12-01T00:00:00.000Z', seconds: 0, details }) as unknown as PracticeEntry;

describe('level paths', () => {
  it('ends levels 2 to 6 with a level check', () => {
    for (const lv of LEVELS.slice(1)) {
      const last = levelLessons(lv.n).at(-1)!;
      expect(isLevelCheck(last.id), `level ${lv.n}`).toBe(true);
    }
    expect(COURSE.filter((l) => isLevelCheck(l.id))).toHaveLength(5);
  });

  it('marks the first stop not cleared as current, in order', () => {
    const ids = levelLessons(2).map((l) => l.id);
    const stops = levelStops(2, new Set([ids[0]!, ids[2]!]));
    expect(stops.map((s) => s.state)).toEqual(['cleared', 'current', 'cleared', 'later', 'later', 'later']);
    expect(stops.map((s) => s.index)).toEqual([1, 2, 3, 4, 5, 6]);
  });

  it('clears a whole level when its level check passes', () => {
    expect(clearedBy('level-3')).toEqual(levelLessons(3).map((l) => l.id));
    expect(clearedBy('pushes')).toEqual(['pushes']);
    expect(clearedBy('nope')).toEqual([]);
    const done = doneFromEntries([entry({ course: 'level-2', title: 'Level check' })]);
    expect(done).toEqual(new Set(levelLessons(2).map((l) => l.id)));
  });

  it('places past whole levels, and opens what they open', () => {
    expect(lessonsThrough(0)).toEqual([]);
    expect(lessonsThrough(2)).toEqual([...levelLessons(1), ...levelLessons(2)].map((l) => l.id));
    const done = doneFromEntries([entry({ title: 'Find your level', placedThrough: 2 })]);
    const s = courseState(done, false);
    expect(s.currentLevel).toBe(3);
    expect(s.next?.id).toBe(levelLessons(3)[0]!.id);
    expect(s.lockedTools).toEqual([]);
  });
});

describe('placement', () => {
  it('has one check per level from 1, and none the app cannot grade', () => {
    expect(PLACEMENT.map((p) => p.level)).toEqual([1, 2, 3, 4]);
    for (const p of PLACEMENT) expect(p.check.kind).not.toBe('self');
    for (const p of PLACEMENT) if (p.check.kind === 'clean') expect(p.check.minutes).toBe(1);
  });

  it('starts you one past the last level passed', () => {
    expect(startLevel(0)).toBe(1);
    expect(startLevel(2)).toBe(3);
    expect(startLevel(4)).toBe(5);
    expect(startLevel(9)).toBe(6);
  });
});

describe('sessions on a stop', () => {
  it('has four rounds in order, 15 minutes in all', () => {
    expect(ROUNDS.map((r) => r.id)).toEqual(['warm', 'learn', 'use', 'fix']);
    expect(SESSION_MINUTES).toBe(15);
  });

  it('says what clears each kind of check', () => {
    expect(clearLine({ kind: 'clean', key: 'G', numbers: ['1'], bpm: 72, minutes: 2, play: '' })).toMatch(/^2 clean minutes in a row at 72 bpm/);
    expect(clearLine({ kind: 'clean', key: 'G', numbers: ['1'], bpm: 70, minutes: 1, play: '' })).toMatch(/^One clean minute/);
    expect(clearLine({ kind: 'quiz', drill: 'chords', need: 8, of: 10 })).toBe('8 of 10 right.');
  });

  it('eases a stop that had goes and no clean one', () => {
    const now = Date.parse('2026-12-14T20:00:00Z');
    const day = 86_400_000;
    const miss = { at: now - day, score: 12, of: 16, need: 15, clean: false };
    expect(needsEasing([], now)).toBe(false);
    expect(needsEasing([miss], now)).toBe(true);
    expect(needsEasing([miss, { ...miss, clean: true }], now)).toBe(false);
    // Tonight's own goes don't count yet.
    expect(needsEasing([{ ...miss, at: now - 60_000 }], now)).toBe(false);
    expect(easedCheck({ kind: 'clean', key: 'G', numbers: ['1'], bpm: 72, minutes: 2, play: '' })).toMatchObject({ bpm: 64, minutes: 1 });
    expect(easedCheck({ kind: 'clean', key: 'G', numbers: ['1'], bpm: 54, minutes: 1, play: '' })?.bpm).toBe(50);
    expect(easedCheck({ kind: 'quiz', drill: 'fret', need: 8, of: 10 })).toBeNull();
  });

  it('finds the best go and what a clean minute needs', () => {
    expect(heardNeed(16)).toBe(15);
    expect(bestTry([])).toBeNull();
    const a = { at: 1, score: 10, of: 16, need: 15, clean: false };
    const b = { at: 2, score: 13, of: 16, need: 15, clean: false };
    expect(bestTry([a, b, { ...a, at: 3 }])).toBe(b);
  });
});
