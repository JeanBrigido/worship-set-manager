import { describe, expect, it } from 'vitest';
import type { HeardChange } from '@/lib/listen/heardLog';
import type { StopTry } from '@/lib/guitar/course/stops';
import { type BadgeInput, badges, nextUp, records, streaks, toCelebrate, withKept } from '@/lib/guitar/practice/badges';
import { xpEvents } from '@/lib/guitar/practice/report';
import type { PracticeEntry } from '@/lib/guitar/types';

const DAY = 86_400_000;
const NOW = new Date(2026, 11, 15, 20, 0).getTime();

const heard = (at: number, kind: HeardChange['kind']): HeardChange => ({ at, key: 'G', from: '1', to: '4', kind, bpm: 70 });

const entry = (startedAt: number, details: Record<string, unknown> = {}, seconds = 600): PracticeEntry => ({
  id: `e-${startedAt}-${Math.random()}`,
  kind: 'looper',
  startedAt: new Date(startedAt).toISOString(),
  seconds,
  details,
  clientUpdatedAt: new Date(startedAt).toISOString(),
  deletedAt: null,
  dirty: 0,
});

const tryAt = (at: number, score: number, of: number, clean: boolean): StopTry => ({ at, score, of, need: of - 2, clean });

function input(over: Partial<BadgeInput> = {}): BadgeInput {
  const base = { entries: [], heard: [], tries: {}, along: {}, sets: {}, goal: 4, now: NOW, ...over };
  return { events: xpEvents(base), ...base, ...(over.events ? { events: over.events } : {}) };
}

const byId = (list: ReturnType<typeof badges>, id: string) => list.find((b) => b.id === id)!;

describe('badges', () => {
  it('earns nothing with nothing played', () => {
    const list = badges(input());
    expect(list.every((b) => b.at === null)).toBe(true);
    expect(nextUp(list)).toBeNull();
  });

  it('dates the first change and the hundredth', () => {
    const changes = Array.from({ length: 120 }, (_, i) => heard(NOW - 120 * 1000 + i * 1000, i % 6 === 5 ? 'late' : 'ok'));
    const list = badges(input({ heard: changes }));
    expect(byId(list, 'first-change').at).toBe(changes[0]!.at);
    const oks = changes.filter((c) => c.kind === 'ok');
    expect(oks.length).toBe(100);
    expect(byId(list, 'hundred').at).toBe(oks[99]!.at);
  });

  it('says how far a locked one has to go', () => {
    const list = badges(input({ heard: [heard(NOW, 'ok'), heard(NOW, 'ok')] }));
    expect(byId(list, 'hundred')).toMatchObject({ at: null, left: '2 of 100 so far' });
    expect(byId(list, 'hundred').progress).toBeCloseTo(0.02);
  });

  it('earns a clean run only with every note, and a clean minute from a heard check', () => {
    const list = badges(
      input({
        tries: {
          'scale-box': [tryAt(NOW - DAY, 21, 23, true), tryAt(NOW, 23, 23, true)],
          'four-chords': [tryAt(NOW - 2 * DAY, 15, 16, true)],
        },
      }),
    );
    expect(byId(list, 'clean-run').at).toBe(NOW);
    expect(byId(list, 'clean-minute').at).toBe(NOW - 2 * DAY);
  });

  it('earns the fast badge from a clean tempo minute at 100', () => {
    const tempo = (at: number, bpm: number, clean: boolean) => entry(at, { tempo: { change: 'G-C', bpm, clean } });
    const slow = badges(input({ entries: [tempo(NOW - DAY, 84, true), tempo(NOW, 104, false)] }));
    expect(byId(slow, 'fast')).toMatchObject({ at: null, left: 'G to C is at 84' });
    const fast = badges(input({ entries: [tempo(NOW, 100, true)] }));
    expect(byId(fast, 'fast').at).toBe(NOW);
  });

  it('earns three picks and a survived set from their records', () => {
    const list = badges(
      input({
        along: { s1: { best: { '70': { picks: 3, landed: 40, total: 41, at: NOW - DAY } }, lastBpm: 70, at: NOW - DAY } },
        sets: {
          a: {
            name: 'Sunday',
            date: null,
            last: { at: NOW, survived: false, songsSurvived: 3, songs: 5, picks: 1 },
            best: { at: NOW - 3 * DAY, survived: true, songsSurvived: 5, songs: 5, picks: 2 },
          },
        },
      }),
    );
    expect(byId(list, 'three-picks').at).toBe(NOW - DAY);
    expect(byId(list, 'set').at).toBe(NOW - 3 * DAY);
  });
});

describe('streaks', () => {
  it('finds the longest run of days and when it was reached', () => {
    const days = [0, 1, 2, 4, 5, 6, 7, 8, 9, 10].map((d) => entry(NOW - (10 - d) * DAY));
    const s = streaks(days);
    expect(s.longest).toBe(7);
    expect(s.reached(7)).not.toBeNull();
    expect(s.reached(8)).toBeNull();
    const list = badges(input({ entries: days }));
    expect(byId(list, 'streak-7').at).toBe(s.reached(7));
    expect(byId(list, 'streak-30').left).toBe('Best: 7 days');
  });

  it('meets the week goal on the day it was reached', () => {
    const monday = new Date(2026, 11, 7, 19).getTime();
    const list = badges(input({ entries: [0, 1, 2, 3].map((d) => entry(monday + d * DAY)), goal: 4 }));
    expect(byId(list, 'week-goal').at).toBe(monday + 3 * DAY);
    const short = badges(input({ entries: [0, 1, 2].map((d) => entry(monday + d * DAY)), goal: 4 }));
    expect(byId(short, 'week-goal')).toMatchObject({ at: null, left: 'Best week: 3 of 4 days' });
  });
});

describe('records', () => {
  it('lists only what there is', () => {
    expect(records(input())).toEqual([]);
    const rows = records(
      input({
        entries: [entry(NOW - DAY, { tempo: { change: 'G-D', bpm: 92, clean: true } }), entry(NOW)],
        tries: { 'scale-box': [tryAt(NOW, 22, 23, false)] },
      }),
    );
    expect(rows.map((r) => [r.title, r.value])).toEqual([
      ['Fastest clean change', 'G to D, 92 bpm'],
      ['Longest streak', '2 days'],
      ['Most XP in a week', '22'],
      ['Best scale run', '22 of 23 notes'],
    ]);
  });
});

describe('celebrating', () => {
  const list = badges(input({ heard: [heard(NOW - DAY, 'ok')] }));

  it('celebrates nothing before tracking starts, and nothing from before it', () => {
    expect(toCelebrate(list, null)).toEqual([]);
    expect(toCelebrate(list, { since: NOW, got: {}, seen: [] })).toEqual([]);
  });

  it('celebrates a new one once', () => {
    expect(toCelebrate(list, { since: NOW - 2 * DAY, got: {}, seen: [] }).map((b) => b.id)).toEqual(['first-change']);
    expect(toCelebrate(list, { since: NOW - 2 * DAY, got: {}, seen: ['first-change'] })).toEqual([]);
  });

  it('keeps a badge once earned, even if its data ages out', () => {
    const none = badges(input());
    const kept = withKept(none, { since: 0, got: { hundred: NOW - DAY }, seen: [] });
    expect(kept.find((b) => b.id === 'hundred')).toMatchObject({ at: NOW - DAY, progress: 1 });
  });
});
