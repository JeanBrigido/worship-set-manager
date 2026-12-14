import { describe, expect, it } from 'vitest';
import { groupByDay, streakDays } from '@/lib/guitar/practice/log';
import type { PracticeEntry } from '@/lib/guitar/types';
import { FRET_LEVELS, currentLevel, describeItem, levelUnlocked, questionFor } from '@/lib/guitar/practice/fretDrill';
import { type PlanSignals, planSession, splitMinutes } from '@/lib/guitar/practice/plan';
import { BOX_WAIT_MS, type ItemStat, LEARNED_BOX, mastery, pickNext, review, weakest } from '@/lib/guitar/practice/srs';

const seq = (...values: number[]) => {
  let i = 0;
  return () => values[i++ % values.length]!;
};

describe('spaced repetition', () => {
  it('moves quick right answers up, slow ones stay, wrong ones go back', () => {
    const now = 1_000_000;
    let s = review(undefined, 'a', { correct: true, ms: 1500, now });
    expect(s).toMatchObject({ box: 1, seen: 1, correct: 1, avgMs: 1500, due: now + BOX_WAIT_MS[1]! });
    s = review(s, 'a', { correct: true, ms: 9000, now });
    expect(s.box).toBe(1);
    s = review(s, 'a', { correct: true, ms: 1000, now });
    expect(s.box).toBe(2);
    s = review(s, 'a', { correct: false, ms: 800, now });
    expect(s).toMatchObject({ box: 0, seen: 4, correct: 3, due: now + BOX_WAIT_MS[0]! });
  });

  it('asks due items first, the weakest most often', () => {
    const now = 10_000;
    const stats: Record<string, ItemStat> = {
      a: { id: 'a', box: 0, due: 0, seen: 3, correct: 1, avgMs: 3000, last: 0 },
      b: { id: 'b', box: 5, due: 0, seen: 9, correct: 9, avgMs: 900, last: 0 },
      c: { id: 'c', box: 2, due: now + 1, seen: 2, correct: 2, avgMs: 1000, last: 0 },
    };
    const picks = Array.from({ length: 200 }, (_, i) => pickNext(['a', 'b', 'c', 'd'], stats, now, { rng: seq((i * 0.37) % 1) }));
    expect(picks.filter((p) => p === 'a').length).toBeGreaterThan(picks.filter((p) => p === 'b').length * 5);
    expect(picks).not.toContain('c'); // not due yet
    expect(picks).not.toContain('d'); // due items come before new ones
  });

  it('introduces new items a few at a time, in teaching order', () => {
    expect(pickNext(['a', 'b', 'c', 'd', 'e'], {}, 0, { rng: () => 0 })).toBe('a');
    const learning: Record<string, ItemStat> = {};
    for (const id of ['a', 'b', 'c', 'd', 'e']) learning[id] = { id, box: 1, due: 999, seen: 1, correct: 1, avgMs: 1, last: 0 };
    // Five half-learned items and none due: practice ahead rather than add a sixth.
    expect(['a', 'b', 'c', 'd', 'e']).toContain(pickNext(['a', 'b', 'c', 'd', 'e', 'f'], learning, 0, { rng: () => 0.5 }));
  });

  it('never repeats the last item when there is a choice', () => {
    for (let i = 0; i < 20; i++) expect(pickNext(['a', 'b'], {}, 0, { avoid: 'a', rng: () => i / 20 })).toBe('b');
    expect(pickNext(['a'], {}, 0, { avoid: 'a' })).toBe('a');
  });

  it('measures mastery and weak spots', () => {
    const stats: Record<string, ItemStat> = {
      a: { id: 'a', box: LEARNED_BOX, due: 0, seen: 5, correct: 5, avgMs: 900, last: 0 },
      b: { id: 'b', box: 1, due: 0, seen: 4, correct: 1, avgMs: 4000, last: 0 },
      c: { id: 'c', box: 2, due: 0, seen: 4, correct: 4, avgMs: 2000, last: 0 },
    };
    expect(mastery(['a', 'b', 'c', 'd'], stats)).toBe(0.25);
    expect(weakest(['a', 'b', 'c'], stats, 2)).toEqual(['b', 'c']);
  });
});

describe('fretboard levels', () => {
  it('has the right pools', () => {
    expect(FRET_LEVELS.map((l) => l.items.length)).toEqual([6, 26, 78]);
    expect(new Set(FRET_LEVELS[2]!.items).size).toBe(78);
    expect(FRET_LEVELS[1]!.items.slice(0, 2)).toEqual(['fret:n:0:0', 'fret:n:1:0']);
  });

  it('turns item ids into questions', () => {
    expect(questionFor('fret:s:1')).toEqual({ id: 'fret:s:1', string: 1, fret: null, answerPc: 9 });
    expect(questionFor('fret:n:0:3')).toMatchObject({ string: 0, fret: 3, answerPc: 7 });
    expect(describeItem('fret:n:0:3')).toBe('low E string, fret 3');
    expect(describeItem('fret:s:5')).toBe('the high E string');
  });

  it('opens the next level at 80% mastery', () => {
    expect(currentLevel({}).id).toBe('strings');
    expect(levelUnlocked(1, {})).toBe(false);
    const stats: Record<string, ItemStat> = {};
    for (const id of FRET_LEVELS[0]!.items.slice(0, 5)) stats[id] = { id, box: 3, due: 0, seen: 3, correct: 3, avgMs: 1000, last: 0 };
    expect(levelUnlocked(1, stats)).toBe(true);
    expect(currentLevel(stats).id).toBe('lowEA');
  });
});

describe('session plan', () => {
  const base: PlanSignals = { day: 0, fretAccuracy: null, earAccuracy: null, climb: { change: 'G-C', bpm: 60 }, looperMinutesByKey: {}, songKeys: [], weak: [] };

  it('splits minutes exactly, at least 2 per step', () => {
    for (const total of [8, 10, 15, 20, 30]) {
      const parts = splitMinutes(total, [0.2, 0.3, 0.3, 0.2]);
      expect(parts.reduce((a, b) => a + b, 0)).toBe(total);
      expect(Math.min(...parts)).toBeGreaterThanOrEqual(2);
    }
    expect(splitMinutes(15, [0.2, 0.3, 0.3, 0.2])).toEqual([3, 5, 4, 3]);
  });

  it('runs tempo climb, fretboard, a no-guitar drill, looper, ear', () => {
    const plan = planSession(15, base);
    expect(plan.map((p) => p.kind)).toEqual(['tempo', 'fretboard', 'keys', 'looper', 'ear']);
    expect(plan.reduce((a, p) => a + p.minutes, 0)).toBe(15);
  });

  it('gives weak spots more time', () => {
    const normal = planSession(20, base);
    const weakFret = planSession(20, { ...base, fretAccuracy: 0.5 });
    expect(weakFret[1]!.minutes).toBeGreaterThan(normal[1]!.minutes);
    const weakEar = planSession(20, { ...base, earAccuracy: 0.3 });
    expect(weakEar[4]!.minutes).toBeGreaterThan(normal[4]!.minutes);
  });

  it('climbs the chosen change and loops the least-looped key', () => {
    const plan = planSession(15, {
      ...base,
      climb: { change: 'D-A', bpm: 84 },
      looperMinutesByKey: { A: 30, G: 5 },
      songKeys: ['A', 'G'],
    });
    const warm = plan[0]!;
    const loop = plan[3]!;
    expect(warm.kind === 'tempo' && warm.params).toEqual({ change: 'D-A', bpm: 84 });
    expect(loop.kind === 'looper' && loop.params.key).toBe('C');
    const withSongs = planSession(15, { ...base, songKeys: ['Bb'] });
    expect(withSongs[3]!.kind === 'looper' && withSongs[3]!.params.key).toBe('Bb');
  });
});

describe('practice log summaries', () => {
  const entry = (startedAt: Date, seconds = 300): PracticeEntry => ({
    id: String(startedAt.getTime()),
    kind: 'looper',
    startedAt: startedAt.toISOString(),
    seconds,
    details: {},
    clientUpdatedAt: startedAt.toISOString(),
    deletedAt: null,
    dirty: 0,
  });
  const day = (offset: number, hour = 9) => {
    const d = new Date(2026, 11, 14, hour);
    d.setDate(d.getDate() + offset);
    return d;
  };

  it('groups by local day, newest first', () => {
    const days = groupByDay([entry(day(0, 8), 60), entry(day(-1)), entry(day(0, 20), 120)]);
    expect(days.map((d) => [d.day, d.seconds])).toEqual([
      ['2026-12-14', 180],
      ['2026-12-13', 300],
    ]);
  });

  it('counts the streak back from today, or from yesterday if today is empty', () => {
    const today = day(0, 12);
    expect(streakDays([entry(day(0)), entry(day(-1)), entry(day(-2)), entry(day(-4))], today)).toBe(3);
    expect(streakDays([entry(day(-1)), entry(day(-2))], today)).toBe(2);
    expect(streakDays([entry(day(-2))], today)).toBe(0);
    expect(streakDays([], today)).toBe(0);
  });
});
