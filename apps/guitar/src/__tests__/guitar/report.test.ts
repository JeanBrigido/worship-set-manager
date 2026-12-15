import { describe, expect, it } from 'vitest';
import type { HeardChange } from '@/lib/listen/heardLog';
import type { StopTry } from '@/lib/guitar/course/stops';
import {
  XP,
  changeRows,
  changesByWeek,
  gotBetter,
  skills,
  slipText,
  xpByWeek,
  xpEvents,
  xpLines,
  xpTotal,
} from '@/lib/guitar/practice/report';
import type { PracticeEntry } from '@/lib/guitar/types';

const DAY = 86_400_000;
const NOW = new Date(2026, 11, 15, 20, 0).getTime();

const heard = (at: number, kind: HeardChange['kind'], from = '1', to = '4'): HeardChange => ({ at, key: 'G', from, to, kind, bpm: 70 });

const entry = (startedAt: number, kind: PracticeEntry['kind'], details: Record<string, unknown>): PracticeEntry => ({
  id: `${kind}-${startedAt}`,
  kind,
  startedAt: new Date(startedAt).toISOString(),
  seconds: 60,
  details,
  clientUpdatedAt: new Date(startedAt).toISOString(),
  deletedAt: null,
  dirty: 0,
});

const tryAt = (at: number, score: number, of: number, clean: boolean): StopTry => ({ at, score, of, need: of - 2, clean });

describe('XP', () => {
  it('counts only what the app heard', () => {
    const events = xpEvents({
      heard: [heard(NOW - DAY, 'ok'), heard(NOW - DAY, 'late'), heard(NOW - DAY, 'ok')],
      tries: {
        'scale-box': [tryAt(NOW - DAY, 21, 23, true)],
        'four-chords': [tryAt(NOW - DAY, 15, 16, true)],
        numbers: [tryAt(NOW - DAY, 5, 5, true)],
      },
      entries: [
        entry(NOW - DAY, 'lesson', { course: 'scale-box', check: 'run' }),
        entry(NOW - DAY, 'lesson', { course: 'numbers', check: 'quiz' }),
        entry(NOW - DAY, 'lesson', { course: 'level-2', check: 'clean' }),
        entry(NOW - DAY, 'looper', {}),
      ],
    });
    // 2 changes + 21 run notes + 2 clean (run, minute) + scale-box stop + level 2. The quiz stop earns nothing.
    expect(xpTotal(events)).toBe(2 + 21 + 2 * XP.clean + XP.stop + XP.level);
  });

  it('gives a tempo rung only for a new best above the first', () => {
    const tempo = (at: number, bpm: number, clean: boolean) => entry(at, 'looper', { tempo: { change: 'G-C', bpm, clean } });
    const events = xpEvents({
      heard: [],
      tries: {},
      entries: [tempo(NOW - 5 * DAY, 60, true), tempo(NOW - 4 * DAY, 64, false), tempo(NOW - 3 * DAY, 64, true), tempo(NOW - 2 * DAY, 64, true)],
    });
    expect(events.filter((e) => e.kind === 'rung')).toHaveLength(1);
  });

  it('counts each level a placement passed', () => {
    const events = xpEvents({ heard: [], tries: {}, entries: [entry(NOW, 'lesson', { placedThrough: 3 })] });
    expect(xpTotal(events)).toBe(3 * XP.level);
  });

  it('adds up weeks, this one last, and lists what earned it', () => {
    const events = xpEvents({ heard: [heard(NOW - 1000, 'ok'), heard(NOW - 8 * DAY, 'ok')], tries: { 'four-chords': [tryAt(NOW - 1000, 16, 16, true)] }, entries: [] });
    const weeks = xpByWeek(events, NOW);
    expect(weeks).toHaveLength(8);
    expect(weeks.at(-1)!.xp).toBe(1 + XP.clean);
    expect(weeks.at(-2)!.xp).toBe(1);
    expect(xpLines(events, NOW - 2 * DAY).map((l) => [l.text, l.count, l.xp])).toEqual([
      ['Clean minutes, runs and goes', 1, 10],
      ['Changes in time', 1, 1],
    ]);
  });
});

describe('accuracy', () => {
  it('reads each skill over the last 30 days against the 30 before', () => {
    const recent = Array.from({ length: 20 }, (_, i) => heard(NOW - DAY, i < 18 ? 'ok' : 'late'));
    const older = Array.from({ length: 10 }, (_, i) => heard(NOW - 40 * DAY, i < 7 ? 'ok' : 'late'));
    const out = skills({
      heard: [...older, ...recent],
      tries: { 'scale-box': [tryAt(NOW - DAY, 20, 23, false)] },
      entries: [
        entry(NOW - DAY, 'fretboard', { answered: 12, correct: 9 }),
        entry(NOW - DAY, 'session', { steps: [{ kind: 'fretboard', seconds: 60, answered: 8, correct: 8 }, { kind: 'ear', seconds: 60, answered: 4, correct: 4 }] }),
      ],
      now: NOW,
    });
    const by = Object.fromEntries(out.map((s) => [s.id, s]));
    expect(by.changes).toMatchObject({ pct: 90, before: 70, count: '20 heard' });
    expect(by.runs).toMatchObject({ pct: 87, count: '23 notes heard' });
    expect(by.neck).toMatchObject({ pct: 85, count: '20 answers' });
    expect(by.ear!.pct).toBeNull();
  });
});

describe('chord changes', () => {
  it('ranks changes worst first and names the usual slip', () => {
    const list = [
      ...Array.from({ length: 6 }, (_, i) => heard(NOW - DAY, i < 2 ? 'ok' : 'late')),
      ...Array.from({ length: 4 }, () => heard(NOW - DAY, 'ok', '1', '5')),
      heard(NOW - 60 * DAY, 'late', '6m', '4'),
    ];
    const rows = changeRows(list, NOW);
    expect(rows.map((r) => [r.name, r.pct])).toEqual([
      ['G to C', 33],
      ['G to D', 100],
    ]);
    expect(slipText(rows[0]!)).toBe('Late 4 times');
    expect(slipText(rows[1]!)).toBe('Clean');
  });

  it('gives a weekly percent once a week has enough', () => {
    const weeks = changesByWeek([...Array.from({ length: 5 }, () => heard(NOW - 1000, 'ok')), heard(NOW - 8 * DAY, 'ok')], NOW);
    expect(weeks.at(-1)!.pct).toBe(100);
    expect(weeks.at(-2)!.pct).toBeNull();
  });

  it('lists a change the coach no longer calls weak', () => {
    const old = Array.from({ length: 10 }, (_, i) => heard(NOW - 9 * DAY, i < 5 ? 'ok' : 'late'));
    const fixed = Array.from({ length: 20 }, () => heard(NOW - DAY, 'ok'));
    expect(gotBetter([...old, ...fixed], NOW).map((b) => b.title)).toEqual(['G to C']);
    expect(gotBetter(old, NOW)).toEqual([]);
  });
});
