import { describe, expect, it } from 'vitest';
import { ATOMS, atomById } from '@/lib/guitar/spine/atoms';
import { canPick, chooseRung, mixedQueue, phoneRungs, pickQuestion, readyToInterleave } from '@/lib/guitar/spine/picker';
import { mulberry32 } from '@/lib/guitar/spine/templates';
import type { AtomProgress } from '@/lib/guitar/spine/types';

function progress(id: string, over: Partial<AtomProgress> = {}): AtomProgress {
  return {
    id,
    state: 'practicing',
    seen: 0,
    correct: 0,
    recentMs: [],
    targetDays: [],
    productionPassed: false,
    halfLifeDays: 1,
    difficulty: 5,
    lastPracticedAt: 0,
    dueAt: 0,
    failStreak: 0,
    confusions: {},
    paramMisses: {},
    history: [],
    updatedAt: 0,
    ...over,
  };
}

describe('pickQuestion', () => {
  it('never repeats an item inside the recent window while others exist', () => {
    // numbers-g-d has 18 phone items; notes-all-strings has hundreds.
    for (const [id, window] of [
      ['numbers-g-d', 10],
      ['notes-all-strings', 20],
    ] as const) {
      const atom = atomById(id)!;
      const rng = mulberry32(7);
      const recent: string[] = [];
      for (let i = 0; i < 120; i++) {
        const q = pickQuestion({ atom, recent: recent.slice(-window), rng, mode: 'blocked', guitar: false });
        expect(recent.slice(-window)).not.toContain(q.id);
        recent.push(q.id);
      }
    }
  });

  it('finds the last unseen item of a small space', () => {
    const atom = atomById('degrees-135')!;
    // 5 keys × 3 degrees = 15 items; block 14 of them.
    const all = new Set<string>();
    const rng = mulberry32(3);
    for (let i = 0; i < 400; i++) all.add(pickQuestion({ atom, recent: [], rng, mode: 'mixed', guitar: false }).id);
    expect(all.size).toBe(15);
    const ids = Array.from(all);
    const left = ids.pop()!;
    for (let seed = 1; seed <= 10; seed++) {
      expect(pickQuestion({ atom, recent: ids, rng: mulberry32(seed), mode: 'mixed', guitar: false }).id).toBe(left);
    }
  });

  it('oversamples weak param values', () => {
    const atom = atomById('numbers-all-keys')!;
    const p = progress(atom.id, { seen: 20, correct: 15, paramMisses: { 'key:Bb': 2 } });
    const rng = mulberry32(11);
    let bb = 0;
    const n = 1400;
    for (let i = 0; i < n; i++) if (pickQuestion({ atom, progress: p, recent: [], rng, mode: 'blocked', guitar: false }).params.key === 'Bb') bb++;
    // 7 keys: 1/7 unweighted, 3/9 weighted.
    expect(bb / n).toBeGreaterThan(0.25);
    expect(bb / n).toBeLessThan(0.42);
  });

  it('never asks a guitar rung without the guitar', () => {
    const rng = mulberry32(5);
    for (const atom of ATOMS.filter((a) => canPick(a, false))) {
      for (const mode of ['guided', 'blocked', 'mixed', 'review', 'cold', 'transfer'] as const) {
        for (let i = 0; i < 5; i++) {
          const p = progress(atom.id, { seen: 60, correct: 58 });
          const q = pickQuestion({ atom, progress: p, recent: [], rng, mode, guitar: false });
          expect([4, 6, 7], `${atom.id} ${mode}`).not.toContain(q.rung);
        }
      }
    }
  });

  it('reports atoms with nothing to ask on a phone day', () => {
    const pulse = atomById('pulse')!;
    expect(phoneRungs(pulse)).toEqual([]);
    expect(canPick(pulse, false)).toBe(false);
    expect(() => pickQuestion({ atom: pulse, recent: [], rng: mulberry32(1), mode: 'blocked', guitar: false })).toThrow();
  });

  it('starts guided and blocked practice on the lowest rung', () => {
    const atom = atomById('notes-e-string')!;
    for (let s = 1; s <= 20; s++) {
      expect(pickQuestion({ atom, recent: [], rng: mulberry32(s), mode: 'guided', guitar: true }).rung).toBe(1);
      expect(pickQuestion({ atom, recent: [], rng: mulberry32(s), mode: 'blocked', guitar: true }).rung).toBe(1);
    }
  });

  it('climbs the ladder in mixed practice as accuracy holds, and steps down when it drops', () => {
    const atom = atomById('notes-e-string')!;
    const rungsAt = (p: AtomProgress, results?: boolean[]) => {
      const out: number[] = [];
      for (let s = 1; s <= 200; s++) out.push(chooseRung(atom, { progress: p, mode: 'mixed', guitar: true, rng: mulberry32(s), recentResults: results }));
      return out.reduce((a, b) => a + b, 0) / out.length;
    };
    const fresh = rungsAt(progress(atom.id, { seen: 4, correct: 4 }));
    const strong = rungsAt(progress(atom.id, { seen: 45, correct: 41 }));
    const slipping = rungsAt(progress(atom.id, { seen: 45, correct: 41 }), [false, false, true, false, false, true]);
    expect(strong).toBeGreaterThan(fresh);
    expect(slipping).toBeLessThan(strong);
  });

  it('uses production rungs for review, cold checks and transfer', () => {
    const atom = atomById('numbers-g-d')!;
    for (let s = 1; s <= 30; s++) {
      for (const mode of ['review', 'cold', 'transfer'] as const) {
        expect([2, 4], mode).toContain(pickQuestion({ atom, recent: [], rng: mulberry32(s), mode, guitar: true }).rung);
      }
    }
    const t = pickQuestion({ atom, recent: [], rng: mulberry32(1), mode: 'transfer', guitar: false });
    expect(t.transfer).toBe(true);
    expect(['A', 'E']).toContain(t.params.key);
  });

  it('moves to interleaving at 80% over 10 items', () => {
    expect(readyToInterleave(progress('x', { seen: 10, correct: 8 }))).toBe(true);
    expect(readyToInterleave(progress('x', { seen: 10, correct: 7 }))).toBe(false);
    expect(readyToInterleave(progress('x', { seen: 5, correct: 5 }))).toBe(false);
  });
});

describe('mixedQueue', () => {
  const atoms = ['numbers-g-d', 'notes-e-string', 'degrees-135', 'eighths-70', 'hear-home'].map((id) => atomById(id)!);

  it('never puts the same atom twice in a row', () => {
    for (let s = 1; s <= 50; s++) {
      const q = mixedQueue(atoms.slice(0, 2 + (s % 3)), {}, 20, mulberry32(s));
      expect(q).toHaveLength(20);
      for (let i = 1; i < q.length; i++) expect(q[i]!.id).not.toBe(q[i - 1]!.id);
    }
  });

  it('interleaves at most four atoms and includes each chosen one', () => {
    const q = mixedQueue(atoms, {}, 12, mulberry32(2));
    const ids = new Set(q.map((a) => a.id));
    expect(ids.size).toBe(4);
  });

  it('gives weaker atoms more turns', () => {
    const map = {
      'numbers-g-d': progress('numbers-g-d', { seen: 40, correct: 20 }),
      'notes-e-string': progress('notes-e-string', { seen: 40, correct: 39 }),
      'degrees-135': progress('degrees-135', { seen: 40, correct: 39 }),
    };
    let weak = 0;
    let strong = 0;
    for (let s = 1; s <= 40; s++) {
      for (const a of mixedQueue(atoms.slice(0, 3), map, 30, mulberry32(s))) {
        if (a.id === 'numbers-g-d') weak++;
        if (a.id === 'notes-e-string') strong++;
      }
    }
    expect(weak).toBeGreaterThan(strong);
  });
});
