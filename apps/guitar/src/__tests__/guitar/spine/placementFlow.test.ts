import { describe, expect, it } from 'vitest';
import { TESTED_OUT_CHOICES, nextProbe, probeDone, probeProgress, probeResult, probesFor } from '@/components/guitar/spine/session/placementFlow';
import { ATOMS, atomById, playsGuitar } from '@/lib/guitar/spine/atoms';

describe('placement flow', () => {
  it('without the guitar: theory and ear probes only', () => {
    const probes = probesFor(ATOMS, false);
    expect(probes.length).toBeGreaterThan(0);
    expect(probes.every((g) => g.track === 'theory' || g.track === 'ear')).toBe(true);
  });

  it('with the guitar: rhythm and hands too', () => {
    const tracks = new Set(probesFor(ATOMS, true).map((g) => g.track));
    expect(tracks).toEqual(new Set(['theory', 'ear', 'rhythm', 'hands']));
  });

  it('a skill is done after all its questions or the first miss', () => {
    expect(probeDone([{ correct: true, ms: 1 }], 4)).toBe(false);
    expect(probeDone([{ correct: false, ms: 1 }], 4)).toBe(true);
    expect(probeDone(Array.from({ length: 4 }, () => ({ correct: true, ms: 1 })), 4)).toBe(true);
  });

  it('probeResult: counts and the median of the right answers', () => {
    expect(probeResult('x', [{ correct: true, ms: 1000 }, { correct: true, ms: 3000 }, { correct: false, ms: 9000 }])).toEqual({ atomId: 'x', correct: 2, total: 3, medianMs: 2000 });
  });

  it('walks a group skill by skill, and stops a track at a failed group', () => {
    const probes = probesFor(ATOMS, false);
    const first = nextProbe(probes, [], ATOMS)!;
    expect(first.group).toBe(probes[0]);
    expect(probeProgress(probes, first)).toBe(0);
    const failed = first.group.atomIds.map((atomId) => ({ atomId, correct: 0, total: 1, medianMs: 0 }));
    const after = nextProbe(probes, failed, ATOMS)!;
    expect(after.group.track).not.toBe(first.group.track);
    expect(probeProgress(probes, null)).toBe(1);
  });

  it('the tested-out choices are guitar skills in the catalog', () => {
    for (const id of TESTED_OUT_CHOICES) expect(playsGuitar(atomById(id)!)).toBe(true);
  });
});
