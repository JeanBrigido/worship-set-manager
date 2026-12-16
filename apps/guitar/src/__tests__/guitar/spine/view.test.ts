import { describe, expect, it } from 'vitest';
import { emptySpine, newProgress } from '@/lib/guitar/spine/mastery';
import type { AtomProgress, SpineData, StoredState } from '@/lib/guitar/spine/types';
import { lookup } from '@/lib/guitar/spine/unlock';
import {
  evidence,
  miniNeck,
  needsPlacement,
  nextReviewLabel,
  noGuitarToday,
  origin,
  pathMap,
  phoneLine,
  relativeDay,
  reviewDue,
  shortDate,
  songLine,
  stageDay,
  stageTile,
  statusLine,
} from '@/lib/guitar/spine/view';
import { ATOMS, DAY, STAGES, T0, atom, byId } from './fixtures';

const prog = (id: string, state: StoredState, over: Partial<AtomProgress> = {}): AtomProgress => ({
  ...newProgress(id, T0),
  state,
  introducedAt: T0,
  ...over,
});

function data(...ps: AtomProgress[]): SpineData {
  const d = emptySpine(T0);
  for (const p of ps) d.atoms[p.id] = p;
  return d;
}

const line = (id: string, d: SpineData, now = T0, newToday = false) => statusLine(byId(id)!, d, now, byId, { newToday });

describe('dates', () => {
  it('relative days', () => {
    expect(relativeDay(T0, T0)).toBe('Today');
    expect(relativeDay(T0 + DAY, T0)).toBe('Tomorrow');
    expect(relativeDay(T0 - DAY, T0)).toBe('Yesterday');
    // T0 is Monday, March 2 2026.
    expect(relativeDay(T0 + 3 * DAY, T0)).toBe('Thursday');
    expect(relativeDay(T0 + 10 * DAY, T0)).toBe('Mar 12');
    expect(shortDate(T0 - 5 * DAY)).toBe('Feb 25');
  });

  it('a past due time reads as due now', () => {
    expect(nextReviewLabel({ dueAt: T0 - 1 }, T0)).toBe('Due now');
    expect(nextReviewLabel({ dueAt: T0 + DAY }, T0)).toBe('Tomorrow');
  });

  it('review due needs practicing or better', () => {
    expect(reviewDue('practicing', prog('t1', 'practicing', { dueAt: T0 }), T0)).toBe(true);
    expect(reviewDue('introduced', prog('t1', 'introduced', { dueAt: T0 }), T0)).toBe(false);
    expect(reviewDue('fluent', prog('t1', 'fluent', { dueAt: T0 + 1 }), T0)).toBe(false);
  });
});

describe('statusLine', () => {
  it('locked skills say what they wait on', () => {
    expect(line('t2', data())).toBe('Needs: Numbers 1, 4, 5');
  });

  it('open skills: new today or not started', () => {
    expect(line('t1', data(), T0, true)).toBe('New today');
    expect(line('t1', data())).toBe('Not started yet');
  });

  it('introduced: when it started', () => {
    expect(line('t1', data(prog('t1', 'introduced')))).toBe('New today');
    expect(line('t1', data(prog('t1', 'introduced')), T0 + DAY)).toBe('Started yesterday');
    expect(line('t1', data(prog('t1', 'introduced')), T0 + 3 * DAY)).toBe('Started 3 days ago');
  });

  it('practicing: accuracy first, then speed, then days', () => {
    expect(line('t1', data(prog('t1', 'practicing', { seen: 25, correct: 22 })))).toBe('88% right, needs 90%');
    expect(line('t1', data(prog('t1', 'practicing', { seen: 20, correct: 20, recentMs: [4000, 4000, 4000, 4000, 4000] })))).toBe(
      'Answers in 4.0 s, aiming for 3.0 s',
    );
    expect(line('t1', data(prog('t1', 'practicing', { seen: 20, correct: 20, recentMs: [1000, 1000, 1000, 1000, 1000], targetDays: ['2026-03-01', '2026-03-02'] })))).toBe(
      'Day 2 of 3 at target',
    );
  });

  it('tempo skills report their best clean tempo', () => {
    expect(line('r1', data(prog('r1', 'practicing', { seen: 8, correct: 8, bestBpm: 60 })))).toBe('Steady at 60 BPM, aiming for 80');
  });

  it('placement and old progress are named', () => {
    const placed = prog('h1', 'mastered', { history: [{ at: T0, from: 'new', to: 'mastered', why: 'You already play this' }] });
    expect(line('h1', data(placed))).toBe('Mastered in placement');
    const old = prog('t1', 'practicing', { history: [{ at: T0, from: 'new', to: 'practicing', why: 'From your old progress' }] });
    expect(line('t1', data(old))).toBe('From your old progress');
    expect(origin(old)).toBe('old');
  });

  it('mastered skills left alone for 14 days are due a cold check', () => {
    expect(line('t1', data(prog('t1', 'mastered', { lastPracticedAt: T0 })), T0 + 15 * DAY)).toBe('Mastered, cold check due');
  });
});

describe('evidence', () => {
  it('meters from progress vs spec', () => {
    const p = prog('t1', 'practicing', { seen: 20, correct: 18, recentMs: [6000, 6000, 6000, 6000, 6000], targetDays: ['2026-03-01'], transferPassedAt: T0 });
    const m = evidence(byId('t1')!, p);
    expect(m.map((x) => x.id)).toEqual(['accuracy', 'speed', 'days', 'transfer', 'cold']);
    expect(m[0]).toMatchObject({ value: '90%', sub: 'Target 90%', fill: 1 });
    expect(m[1]).toMatchObject({ value: '6.0 s', fill: 0.5 });
    expect(m[2]).toMatchObject({ value: '1 of 3' });
    expect(m[2]!.fill).toBeCloseTo(1 / 3);
    expect(m[3]).toMatchObject({ value: 'Done', fill: 1 });
    expect(m[4]).toMatchObject({ value: 'Not yet', fill: 0 });
  });

  it('tempo skills get a tempo meter; nothing practiced reads Not yet', () => {
    const m = evidence(byId('r1')!, undefined);
    expect(m.map((x) => x.id)).toEqual(['accuracy', 'tempo', 'days', 'transfer', 'cold']);
    expect(m[0]!.value).toBe('Not yet');
    expect(m[1]).toMatchObject({ value: 'Not yet', sub: 'Target 80 BPM', fill: 0 });
    expect(m[4]!.sub).toContain('song');
  });
});

describe('stages', () => {
  it('stage day counts practice days since the stage began, today included', () => {
    const d = data(prog('t1', 'practicing', { introducedAt: T0 - 5 * DAY }));
    d.days = { '2026-02-25': 20, '2026-02-26': 25, '2026-01-01': 30 };
    expect(stageDay(STAGES[0]!, d, ATOMS, T0)).toBe(3);
    expect(stageDay(STAGES[1]!, d, ATOMS, T0)).toBe(1);
  });

  it('the tile shows the current stage gate picks in track order', () => {
    const t = stageTile(data(prog('t1', 'fluent')), T0, ATOMS, STAGES);
    expect(t.stage.id).toBe(1);
    expect(t.status.fluentOrBetter).toBe(1);
    expect(t.picks.map((p) => p.id)).toEqual(['t1', 't2', 'e1', 'e2', 'r1', 'h1']);
    expect(t.picks[0]!.state).toBe('fluent');
    expect(t.picks[1]!.state).toBe('new');
  });

  it('needs placement until placed or migrated', () => {
    expect(needsPlacement(data())).toBe(true);
    expect(needsPlacement({ ...data(), placedAt: T0 })).toBe(false);
    expect(needsPlacement(data(prog('t1', 'practicing')))).toBe(false);
  });

  it('the map splits done, current and later stages', () => {
    const m = pathMap(data(), T0, ATOMS, STAGES, new Set(['t1']));
    expect(m.done).toHaveLength(0);
    expect(m.current.stage.id).toBe(1);
    expect(m.current.groups.map((g) => g.track)).toEqual(['theory', 'ear', 'rhythm', 'hands']);
    expect(m.current.groups[0]!.rows[0]).toMatchObject({ id: 't1', sub: 'New today', state: 'new' });
    expect(m.later.map((b) => b.stage.id)).toEqual([2]);
    expect(m.later[0]!.sub).toBe('Stage 2, 5 skills, locked');
    expect(m.total).toBe(11);
  });

  it('a finished stage folds into done', () => {
    const all = ['t1', 't2', 'e1', 'e2', 'r1', 'h1'].map((id) =>
      prog(id, 'mastered', { history: [{ at: T0, from: 'new', to: 'mastered', why: 'Placement' }] }),
    );
    const d = data(...all);
    d.songs = { 'song-s1': { keys: ['D', 'A'], at: T0 } };
    const m = pathMap(d, T0, ATOMS, STAGES);
    expect(m.done.map((b) => b.stage.id)).toEqual([1]);
    expect(m.done[0]!.sub).toBe('6 skills tested out in placement');
    expect(m.current.stage.id).toBe(2);
  });

  it('song step lines', () => {
    const st = STAGES[0]!;
    const base = { fluentOrBetter: 0, total: 6, songPassed: false, songOpen: false, complete: false };
    expect(songLine(st, data(), base)!.state).toBe('locked');
    expect(songLine(st, data(), { ...base, songOpen: true })!.sub).toBe('Open: in D, then A at 80 BPM');
    const d = data();
    d.songs = { 'song-s1': { keys: ['D'], at: T0 } };
    expect(songLine(st, d, { ...base, songOpen: true })!.sub).toBe('Passed in D, next in A');
    expect(songLine(STAGES[1]!, data(), base)).toBeNull();
  });
});

describe('Today', () => {
  it('phone line names the phone parts', () => {
    const p = (phone: boolean) => ({ kind: 'review' as const, atoms: phone ? ['t1', 'e1'] : ['t1', 'r1'] });
    const song = { kind: 'song' as const, atoms: ['t1'] };
    const line = (ps: ReturnType<typeof p>[] | Array<ReturnType<typeof p> | typeof song>) => phoneLine(ps, byId);
    expect(line([p(true), p(true), p(true), song, p(false)])).toBe('Parts 1 to 3 run on the phone.');
    expect(line([p(true), p(true), p(false)])).toBe('Parts 1 and 2 run on the phone.');
    expect(line([p(true), p(false), p(true)])).toBe('Parts 1 and 3 run on the phone.');
    expect(line([p(false), p(true)])).toBe('Part 2 runs on the phone.');
    expect(line([p(true), p(true)])).toBe('All of it runs on the phone.');
    expect(line([p(false), song])).toBeNull();
  });

  it('the no-guitar choice lasts the day', () => {
    expect(noGuitarToday('2026-03-02', T0)).toBe(true);
    expect(noGuitarToday('2026-03-01', T0)).toBe(false);
    expect(noGuitarToday(null, T0)).toBe(false);
  });
});

describe('miniNeck', () => {
  it('a string demo marks scale numbers, the 1 filled', () => {
    const n = miniNeck({ kind: 'string', string: 1, key: 'A', from: 0, to: 12, label: 'A major on the A string' })!;
    expect(n.strings).toEqual([1]);
    expect(n.dots.filter((d) => d.filled).map((d) => d.fret)).toEqual([0, 12]);
    expect(n.dots.map((d) => d.label).slice(0, 3)).toEqual(['1', '2', '3']);
  });

  it('a naturals neck fills the landmark frets', () => {
    const n = miniNeck({ kind: 'neck', key: 'C', dots: 'naturals', strings: [1], label: 'Naturals on the A' })!;
    expect(n.dots.map((d) => d.label)).toEqual(['A', 'B', 'C', 'D', 'E', 'F', 'G', 'A']);
    expect(n.dots.filter((d) => d.filled).map((d) => d.fret)).toEqual([3, 5, 12]);
  });

  it('other demos get no neck', () => {
    expect(miniNeck({ kind: 'rhythm', pattern: 'x...', bpm: 70, label: 'r' })).toBeNull();
    expect(miniNeck(undefined)).toBeNull();
  });

  it('works with any catalog lookup', () => {
    const solo = [atom('x', { teach: { do: 'd', why: 'w', gotIt: 'g' } })];
    expect(statusLine(solo[0]!, data(), T0, lookup(solo))).toBe('Not started yet');
  });
});
