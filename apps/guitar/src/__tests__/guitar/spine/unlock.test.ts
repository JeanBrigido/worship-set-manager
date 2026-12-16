import { describe, expect, it } from 'vitest';
import { emptySpine, newProgress } from '@/lib/guitar/spine/mastery';
import type { AtomProgress, SpineData, StoredState } from '@/lib/guitar/spine/types';
import { currentStage, effectiveState, nextNewAtoms, stageStatus } from '@/lib/guitar/spine/unlock';
import { ATOMS, STAGES, T0, atom, byId } from './fixtures';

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

describe('effectiveState', () => {
  it('atoms without prerequisites are open; others locked until the prerequisites hold', () => {
    const d = data();
    expect(effectiveState('t1', d, byId)).toBe('new');
    expect(effectiveState('t2', d, byId)).toBe('locked');
  });

  it('a fluent or mastered prerequisite opens it', () => {
    expect(effectiveState('t2', data(prog('t1', 'fluent')), byId)).toBe('new');
    expect(effectiveState('t2', data(prog('t1', 'mastered')), byId)).toBe('new');
  });

  it('a practicing prerequisite opens it after 2 days at target', () => {
    expect(effectiveState('t2', data(prog('t1', 'practicing', { targetDays: ['2026-03-02'] })), byId)).toBe('locked');
    expect(effectiveState('t2', data(prog('t1', 'practicing', { targetDays: ['2026-03-02', '2026-03-03'] })), byId)).toBe('new');
  });

  it('target days before a demotion do not count', () => {
    const p = prog('t1', 'practicing', { targetDays: ['2026-03-02', '2026-03-03'], demotedAt: new Date(2026, 2, 4, 12).getTime() });
    expect(effectiveState('t2', data(p), byId)).toBe('locked');
  });

  it('every prerequisite must hold', () => {
    expect(effectiveState('h2', data(prog('h1', 'fluent')), byId)).toBe('locked');
    expect(effectiveState('h2', data(prog('h1', 'fluent'), prog('r1', 'mastered')), byId)).toBe('new');
  });

  it('an atom with progress is never shown locked', () => {
    expect(effectiveState('t2', data(prog('t2', 'practicing')), byId)).toBe('practicing');
  });
});

describe('stages', () => {
  const stage1 = STAGES[0]!;
  const gate1 = ['t1', 't2', 'e1', 'e2', 'r1', 'h1'];

  it('counts gate atoms only and needs the song in both keys', () => {
    const d = data(...gate1.map((id) => prog(id, 'fluent')));
    let st = stageStatus(stage1, d, ATOMS);
    expect(st).toMatchObject({ fluentOrBetter: 6, total: 6, songOpen: true, songPassed: false, complete: false });
    d.songs['song-s1'] = { keys: ['D'], at: T0 };
    expect(stageStatus(stage1, d, ATOMS).complete).toBe(false);
    d.songs['song-s1'] = { keys: ['D', 'A'], at: T0 };
    st = stageStatus(stage1, d, ATOMS);
    expect(st.complete).toBe(true);
    // 'rec' is not a gate atom.
    expect(stageStatus(STAGES[1]!, d, ATOMS).total).toBe(4);
  });

  it('the current stage is the first one not complete', () => {
    const d = data(...gate1.map((id) => prog(id, 'fluent')));
    expect(currentStage(d, STAGES, ATOMS).id).toBe(1);
    d.songs['song-s1'] = { keys: ['A', 'D'], at: T0 };
    expect(currentStage(d, STAGES, ATOMS).id).toBe(2);
  });
});

describe('nextNewAtoms', () => {
  it('lowest stage first, round-robin across tracks', () => {
    const ids = nextNewAtoms(data(), ATOMS, 4).map((a) => a.id);
    expect(ids).toEqual(['t1', 'e1', 'r1', 'h1']);
  });

  it('starts with the track whose last new atom is oldest', () => {
    const d = data(prog('t1', 'fluent', { introducedAt: T0 + 5 }), prog('e1', 'practicing', { introducedAt: T0 + 9 }));
    const ids = nextNewAtoms(d, ATOMS, 3).map((a) => a.id);
    expect(ids).toEqual(['r1', 'h1', 't2']);
  });

  it('phone-only atoms on a day without the guitar', () => {
    const ids = nextNewAtoms(data(), ATOMS, 4, { guitar: false }).map((a) => a.id);
    expect(ids).toEqual(['t1', 'e1']);
  });

  it('skips electives unless asked', () => {
    const cat = [atom('x', { elective: true }), atom('y')];
    expect(nextNewAtoms(data(), cat, 2).map((a) => a.id)).toEqual(['y']);
    expect(nextNewAtoms(data(), cat, 2, { electives: true }).map((a) => a.id)).toEqual(['x', 'y']);
  });
});

describe('nextNewAtoms with a current stage', () => {
  it('starts nothing beyond the next stage, even when its prerequisites are met', async () => {
    const { ATOMS } = await import('@/lib/guitar/spine/atoms');
    const { emptySpine, newProgress } = await import('@/lib/guitar/spine/mastery');
    const data = emptySpine(0);
    for (const a of ATOMS.filter((x) => x.stage <= 1)) data.atoms[a.id] = { ...newProgress(a.id, 0), state: 'fluent', targetDays: ['2026-01-01', '2026-01-04', '2026-01-07'] };
    data.atoms['hear-home'] = { ...data.atoms['hear-home']!, state: 'fluent' };
    const picked = nextNewAtoms(data, ATOMS, 20, { stage: 1 });
    expect(picked.length).toBeGreaterThan(0);
    for (const a of picked) expect(a.stage).toBeLessThanOrEqual(2);
    expect(nextNewAtoms(data, ATOMS, 40).some((a) => a.stage >= 3)).toBe(true);
  });
});

describe('the styles stage', () => {
  it('offers its electives once the learner reaches it', async () => {
    const { ATOMS: REAL, STAGES: REAL_STAGES } = await import('@/lib/guitar/spine/atoms');
    const { emptySpine, newProgress } = await import('@/lib/guitar/spine/mastery');
    const { nextNewAtoms } = await import('@/lib/guitar/spine/unlock');
    const last = Math.max(...REAL_STAGES.map((s) => s.id));
    const d = emptySpine(0);
    for (const a of REAL) if (a.stage < last) d.atoms[a.id] = { ...newProgress(a.id, 0), state: 'fluent' };
    const next = nextNewAtoms(d, REAL, 2, { stage: last });
    expect(next.length).toBeGreaterThan(0);
    expect(next.every((a) => a.elective)).toBe(true);
  });
});
