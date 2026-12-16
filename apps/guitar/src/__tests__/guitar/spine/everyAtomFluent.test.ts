import { describe, expect, it } from 'vitest';
import { ATOMS } from '@/lib/guitar/spine/atoms';
import { applySession, minItems } from '@/lib/guitar/spine/mastery';
import { dayKey, DAY_MS } from '@/lib/guitar/spine/schedule';
import { type AtomDef, type AtomProgress, type Attempt, proofRungs } from '@/lib/guitar/spine/types';

const T0 = Date.UTC(2026, 0, 5, 12);

function batch(a: AtomDef, now: number, rung: Attempt['rung'], n: number, over: Partial<Attempt> = {}): Attempt[] {
  return Array.from({ length: n }, (_, i) => ({
    atomId: a.id,
    questionId: `${a.id}-${now}-${i}`,
    rung,
    params: {},
    correct: true,
    ms: a.spec.medianMs ? Math.round(a.spec.medianMs * 0.8) : 1500,
    bpm: a.spec.bpm ? a.spec.bpm + 4 : undefined,
    at: now,
    ...over,
  }));
}

function on(p: AtomProgress | undefined, a: AtomDef, d: number, make: (now: number) => Attempt[]) {
  const now = T0 + d * DAY_MS;
  return applySession(p, a, make(now), now, dayKey(now)).next;
}

describe('every skill in the catalog', () => {
  it('has a step that can prove it', () => {
    for (const a of ATOMS) expect(proofRungs(a).length, a.id).toBeGreaterThan(0);
  });

  it('reaches Fluent when practised at target on spaced days', () => {
    const stuck: string[] = [];
    for (const a of ATOMS) {
      const proof = proofRungs(a)[0]!;
      let p = on(undefined, a, 0, (now) => batch(a, now, a.rungs[0]!, 5, { guided: true }));
      for (const d of [1, 4, 7]) p = on(p, a, d, (now) => [...batch(a, now, proof, 1, { transfer: true }), ...batch(a, now, proof, minItems(a))]);
      if (p.state !== 'fluent' && p.state !== 'mastered') stuck.push(`${a.id} (${p.state})`);
    }
    expect(stuck).toEqual([]);
  });
});
