import { describe, expect, it } from 'vitest';
import { emptySpine, newProgress } from '@/lib/guitar/spine/mastery';
import { type ProbeResult, applyPlacement, nextProbeGroup, placementProbes } from '@/lib/guitar/spine/placement';
import { DAY, T0, atom } from './fixtures';

const CAT = [
  atom('t0', { stage: 0 }),
  atom('t1a', { stage: 1, prereqs: ['t0'] }),
  atom('t1b', { stage: 1 }),
  atom('t2a', { stage: 2, prereqs: ['t1a'] }),
  atom('t3a', { stage: 3, prereqs: ['t2a'] }),
  atom('e1a', { stage: 1, track: 'ear', rungs: [5, 2] }),
  atom('e2a', { stage: 2, track: 'ear', rungs: [5, 2], prereqs: ['e1a'] }),
  atom('h0', { stage: 0, track: 'hands', guitar: true, rungs: [4], spec: { accuracy: 0.9, bpm: 90, transfer: 'x' } }),
  atom('r0', { stage: 0, track: 'rhythm', guitar: true, rungs: [4], spec: { accuracy: 0.9, bpm: 80, transfer: 'x' } }),
  atom('h1', { stage: 1, track: 'hands', guitar: true, rungs: [4], spec: { accuracy: 0.9, bpm: 90, transfer: 'x' }, prereqs: ['h0'] }),
];

const res = (atomId: string, correct: number, total = 4, medianMs = 2000): ProbeResult => ({ atomId, correct, total, medianMs });

describe('placementProbes', () => {
  it('one group per track and stage, phone stages 0-3, guitar stages 0-2', () => {
    const groups = placementProbes(CAT);
    expect(groups.map((g) => `${g.track}${g.stage}`)).toEqual(['theory0', 'theory1', 'theory2', 'theory3', 'ear1', 'ear2', 'rhythm0', 'hands0', 'hands1']);
    expect(groups[0]).toMatchObject({ atomIds: ['t0'], questions: 4 });
    expect(groups[1]).toMatchObject({ atomIds: ['t1a', 't1b'], questions: 4 });
    expect(groups.find((g) => g.track === 'hands')!.questions).toBe(3);
  });

  it('stops a track at the first group failed', () => {
    const probes = placementProbes(CAT);
    const results: ProbeResult[] = [];
    expect(nextProbeGroup(probes, results, CAT)!.stage).toBe(0);
    results.push(res('t0', 4));
    expect(nextProbeGroup(probes, results, CAT)!.stage).toBe(1);
    results.push(res('t1a', 4), res('t1b', 4));
    expect(nextProbeGroup(probes, results, CAT)).toMatchObject({ track: 'theory', stage: 2 });
    results.push(res('t2a', 1));
    // Theory stopped at stage 2: on to ear.
    expect(nextProbeGroup(probes, results, CAT)).toMatchObject({ track: 'ear', stage: 1 });
    results.push(res('e1a', 4), res('e2a', 4), res('r0', 3, 3, 0), res('h0', 3, 3, 0), res('h1', 0, 3, 0));
    expect(nextProbeGroup(probes, results, CAT)).toBeNull();
  });
});

describe('applyPlacement', () => {
  it('strong results start fluent, passes practicing, slow or wrong ones nothing', () => {
    const d = applyPlacement(emptySpine(T0), [res('t1a', 4), res('t1b', 4, 4, 3500), res('e1a', 2), res('e2a', 4, 4, 5000)], T0, CAT);
    expect(d.atoms.t1a!.state).toBe('fluent');
    expect(d.atoms.t1b!.state).toBe('practicing');
    expect(d.atoms.e1a).toBeUndefined();
    expect(d.atoms.e2a).toBeUndefined();
    expect(d.placedAt).toBe(T0);
  });

  it('earlier stages of a passed track and prerequisites start practicing', () => {
    const d = applyPlacement(emptySpine(T0), [res('t2a', 4, 4, 3500)], T0, CAT);
    expect(d.atoms.t2a!.state).toBe('practicing');
    expect(d.atoms.t1a!.state).toBe('practicing');
    expect(d.atoms.t1b!.state).toBe('practicing');
    expect(d.atoms.t0!.state).toBe('practicing');
    expect(d.atoms.t3a).toBeUndefined();
  });

  it('tested out on the guitar counts as mastered', () => {
    const d = applyPlacement(emptySpine(T0), [], T0, CAT, ['h0', 'r0']);
    expect(d.atoms.h0).toMatchObject({ state: 'mastered', productionPassed: true });
    expect(d.atoms.h0!.coldPassedAt).toBe(T0);
    expect(d.atoms.h0!.dueAt).toBeGreaterThan(T0 + 5 * DAY);
    expect(d.atoms.h0!.history.at(-1)!.why).toBe('You already play this');
  });

  it('never lowers a state', () => {
    const start = emptySpine(T0);
    start.atoms.t1a = { ...newProgress('t1a', T0), state: 'mastered' };
    const d = applyPlacement(start, [res('t1a', 4, 4, 3500)], T0, CAT);
    expect(d.atoms.t1a!.state).toBe('mastered');
  });
});

describe('placementProbes order', () => {
  it('asks the skills that open a stage before the ones built on them', () => {
    const cat = [
      atom('built', { stage: 1, prereqs: ['root'] }),
      atom('recog', { stage: 1, rungs: [1] }),
      atom('root', { stage: 1, rungs: [1, 2] }),
      atom('deep', { stage: 1, prereqs: ['built'] }),
    ];
    expect(placementProbes(cat)[0]!.atomIds).toEqual(['root', 'recog', 'built']);
  });
});
