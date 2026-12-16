import { describe, expect, it } from 'vitest';
import { STATE_RANK, countedTargetDays, emptySpine, newProgress, spacedEnough } from '@/lib/guitar/spine/mastery';
import { MIGRATION_HINTS, type OldProgress, migrateOldProgress } from '@/lib/guitar/spine/migrate';
import { ATOMS, T0 } from './fixtures';

const MAP: Record<string, string> = {
  'course:numbers': 't1',
  'course:four-chords': 't2',
  'course:hear-1': 'e1',
  'drill:fret:n:': 't3',
  'drill:fret:n:0:': 'e3',
  'drill:keys:': 't2',
  'road:fill-answer': 'h2',
  'tempo:G-C': 'h1',
  'tempo:G-D': 'r1',
  'ear:chords:3': 'e2',
  'course:gone': 'not-an-atom',
};

/** Today's progress keys, as a long-time player has them. */
const OLD: OldProgress = {
  courseDone: ['numbers', 'four-chords', 'hear-1', 'gone', 'unmapped'],
  drillStats: [
    // Strong low-E items.
    ...Array.from({ length: 6 }, (_, i) => ({ id: `fret:n:0:${i}`, box: 4, correct: 10, seen: 10, avgMs: 1500 })),
    // Weak A-string items.
    { id: 'fret:n:1:5', box: 1, correct: 3, seen: 6, avgMs: 4000 },
    { id: 'keys:G:f:4', box: 2, correct: 4, seen: 5, avgMs: 2500 },
    { id: 'atom:t1', box: 6, correct: 99, seen: 99, avgMs: 1000 },
  ],
  roadMastered: ['fill-answer'],
  tempoBest: { 'G-C': 96, 'G-D': 64 },
  earLevels: { chords: 4, find1: 1 },
};

describe('migrateOldProgress', () => {
  const d = migrateOldProgress(OLD, ATOMS, T0, MAP);

  it('never gives more than practicing', () => {
    for (const p of Object.values(d.atoms)) expect(STATE_RANK[p.state]).toBeLessThanOrEqual(STATE_RANK.practicing);
    expect(d.migratedAt).toBe(T0);
  });

  it('course ticks give practicing', () => {
    expect(d.atoms.t1!.state).toBe('practicing');
    expect(d.atoms.e1!.state).toBe('practicing');
    expect(countedTargetDays(d.atoms.t1!)).toEqual([]);
  });

  it('strong evidence fills spaced target days, pending the rest', () => {
    for (const id of ['e3', 'h2', 'h1', 'e2']) {
      expect(d.atoms[id]!.state).toBe('practicing');
      expect(spacedEnough(countedTargetDays(d.atoms[id]!))).toBe(true);
    }
    // Heard on the guitar: production counts; transfer still needed.
    expect(d.atoms.h1!.productionPassed).toBe(true);
    expect(d.atoms.h1!.transferPassedAt).toBeUndefined();
    expect(d.atoms.e3!.productionPassed).toBe(false);
  });

  it('weak evidence gives practicing, tempo under target keeps its best', () => {
    expect(d.atoms.r1).toMatchObject({ state: 'practicing', bestBpm: 64, targetDays: [] });
    expect(d.atoms.h1!.bestBpm).toBe(96);
    expect(d.atoms.t3).toMatchObject({ state: 'practicing', seen: 6 });
  });

  it('drill rows go to their longest matching prefix and skip atom rows', () => {
    expect(d.atoms.e3!.seen).toBe(60);
    expect(d.atoms.t2!.seen).toBe(5);
  });

  it('ignores keys without a catalog atom and loses nothing already there', () => {
    expect(d.atoms['not-an-atom']).toBeUndefined();
    const prev = emptySpine(T0);
    prev.atoms.t1 = { ...newProgress('t1', T0), state: 'fluent', seen: 40, correct: 38 };
    prev.atoms.rec = { ...newProgress('rec', T0), state: 'practicing' };
    prev.songs['song-s1'] = { keys: ['D'], at: T0 };
    const out = migrateOldProgress(OLD, ATOMS, T0, MAP, prev);
    expect(out.atoms.t1!.state).toBe('fluent');
    expect(out.atoms.t1!.seen).toBe(40);
    expect(out.atoms.rec!.state).toBe('practicing');
    expect(out.songs['song-s1']!.keys).toEqual(['D']);
  });

  it('an empty input maps to nothing', () => {
    expect(migrateOldProgress({}, ATOMS, T0, MAP).atoms).toEqual({});
  });

  it('the hint table uses the documented key forms', () => {
    for (const k of Object.keys(MIGRATION_HINTS)) expect(k).toMatch(/^(course|drill|road|tempo|ear):/);
  });
});
