import { describe, expect, it } from 'vitest';
import { ATOMS, PATTERNS, STAGES, atomById, atomsInStage, dependents } from '@/lib/guitar/spine/atoms';
import type { StageId, Track } from '@/lib/guitar/spine/types';

const TRACKS: Track[] = ['theory', 'ear', 'rhythm', 'hands'];

describe('spine catalog', () => {
  it('has 90 to 110 atoms with unique ids', () => {
    expect(ATOMS.length).toBeGreaterThanOrEqual(90);
    expect(ATOMS.length).toBeLessThanOrEqual(110);
    expect(new Set(ATOMS.map((a) => a.id)).size).toBe(ATOMS.length);
  });

  it('only names prerequisites that exist, in the same stage or earlier', () => {
    for (const a of ATOMS) {
      for (const p of a.prereqs) {
        const pre = atomById(p);
        expect(pre, `${a.id} -> ${p}`).toBeDefined();
        expect(pre!.stage, `${a.id} -> ${p}`).toBeLessThanOrEqual(a.stage);
      }
    }
  });

  it('has no cycles', () => {
    const state = new Map<string, 'open' | 'done'>();
    const visit = (id: string, path: string[]) => {
      if (state.get(id) === 'done') return;
      if (state.get(id) === 'open') throw new Error(`cycle: ${[...path, id].join(' > ')}`);
      state.set(id, 'open');
      for (const p of atomById(id)!.prereqs) visit(p, [...path, id]);
      state.set(id, 'done');
    };
    for (const a of ATOMS) expect(() => visit(a.id, [])).not.toThrow();
  });

  it('reaches every atom from the stage 0 and stage 1 roots', () => {
    const roots = ATOMS.filter((a) => a.prereqs.length === 0);
    for (const r of roots) expect(r.stage, r.id).toBeLessThanOrEqual(1);
    const reached = new Set(roots.map((r) => r.id));
    let grew = true;
    while (grew) {
      grew = false;
      for (const a of ATOMS) {
        if (!reached.has(a.id) && a.prereqs.every((p) => reached.has(p))) {
          reached.add(a.id);
          grew = true;
        }
      }
    }
    expect(ATOMS.filter((a) => !reached.has(a.id)).map((a) => a.id)).toEqual([]);
  });

  it('keeps the stage 1 skills as specified', () => {
    expect(atomsInStage(1).map((a) => a.title)).toEqual([
      'Notes on the E string',
      'Notes on the A string',
      'Major scale shape',
      '1-4-5-6m in G and D',
      '1-4-5-6m in A, E and C',
      'Hear home, the 1',
      'Degrees 1, 3, 5',
      '8ths at 70 BPM',
      '16th-feel strum',
      'Pushes',
      'Chord changes in 5 keys',
      'Sus and add9 touches',
    ]);
  });

  it('covers all four tracks in stages 1 to 7 (stage 0 is placement)', () => {
    for (let s = 1; s <= 7; s++) {
      const tracks = new Set(atomsInStage(s as StageId).map((a) => a.track));
      for (const t of TRACKS) expect(tracks.has(t), `stage ${s} ${t}`).toBe(true);
    }
  });

  it('gives each stage 1 to 7 a song step in two keys', () => {
    for (const st of STAGES.filter((s) => s.id >= 1)) {
      expect(st.song, `stage ${st.id}`).not.toBeNull();
      expect(st.song!.numbers.length).toBeGreaterThan(0);
      expect(st.song!.keys[0]).not.toBe(st.song!.keys[1]);
    }
  });

  it('marks only stage 7 skills as electives, and electives never gate', () => {
    for (const a of ATOMS.filter((x) => x.elective)) {
      expect(a.stage).toBe(7);
      expect(a.gate).toBe(false);
    }
  });

  it('marks an atom guitar-only when every rung is played on the guitar', () => {
    for (const a of ATOMS) expect(a.guitar, a.id).toBe(a.rungs.every((r) => r === 4 || r === 6 || r === 7));
    expect(ATOMS.find((a) => a.id === 'notes-a-string')!.guitar).toBe(false);
  });

  it('lists the atoms that depend on one', () => {
    expect(dependents('notes-e-string').map((a) => a.id)).toContain('major-scale-shape');
  });

  it('writes strum patterns as 16 or 12 slot grids', () => {
    for (const p of PATTERNS) {
      expect([12, 16], p.id).toContain(p.grid.length);
      expect(p.grid, p.id).toMatch(/^[x.\-mb]+$/);
    }
  });
});
