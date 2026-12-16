import { describe, expect, it } from 'vitest';
import { applySession, blameWeakest, countedTargetDays, newProgress } from '@/lib/guitar/spine/mastery';
import { dayKey } from '@/lib/guitar/spine/schedule';
import type { AtomDef, AtomProgress, Attempt } from '@/lib/guitar/spine/types';
import { DAY, T0, atom, att, batch, byId } from './fixtures';

const theory = atom('t', { rungs: [1, 2] });
const hands = atom('h', { track: 'hands', rungs: [4, 7], guitar: true, spec: { accuracy: 0.9, bpm: 90, transfer: 'x' } });
const recog = atom('r', { rungs: [1, 2] });
const earOnly = atom('eo', { track: 'ear', rungs: [5] });

/** Runs one session on day `d`. */
function on(p: AtomProgress | undefined, a: AtomDef, attempts: Attempt[], d: number) {
  const now = T0 + d * DAY;
  return applySession(p, a, attempts.map((x) => ({ ...x, at: now })), now, dayKey(now));
}

/** A session at target: 20 items, 19 right, quick, on the recall rung. */
const atTarget = (id = 't', over: Partial<Attempt> = {}) => batch(id, 20, 19, { rung: 2, ms: 2000, ...over });
const guitarAtTarget = (id = 'h', over: Partial<Attempt> = {}) => batch(id, 4, 4, { rung: 4, ms: 0, bpm: 92, ...over });

function introduced(a: AtomDef): AtomProgress {
  return on(undefined, a, batch(a.id, 5, 5, { guided: true }), 0).next;
}

/** Fluent after target days on days 1, 2 and 5 with a transfer item. */
function fluent(a: AtomDef, session: (id: string) => Attempt[]): AtomProgress {
  let p = introduced(a);
  for (const d of [1, 2, 5]) {
    const list = session(a.id);
    list[0] = { ...list[0]!, transfer: true };
    p = on(p, a, list, d).next;
  }
  return p;
}

describe('introduced and practicing', () => {
  it('needs the teach step and 5 guided right', () => {
    expect(on(undefined, theory, batch('t', 5, 4, { guided: true }), 0).next.state).toBe('new');
    const out = on(undefined, theory, batch('t', 5, 5, { guided: true }), 0);
    expect(out.next.state).toBe('introduced');
    expect(out.moved).toMatchObject({ from: 'new', to: 'introduced' });
    expect(out.next.seen).toBe(0);
  });

  it('guided items alone never count a target day', () => {
    const out = on(undefined, theory, batch('t', 30, 30, { guided: true }), 0);
    expect(out.targetHit).toBe(false);
    expect(out.next.targetDays).toEqual([]);
  });

  it('practicing after the first real practice', () => {
    const out = on(introduced(theory), theory, batch('t', 3, 2), 1);
    expect(out.next.state).toBe('practicing');
    expect(out.next.seen).toBe(3);
    expect(out.next.correct).toBe(2);
  });

  it('new and real in one session goes straight to practicing', () => {
    const out = on(undefined, theory, [...batch('t', 5, 5, { guided: true }), ...batch('t', 4, 4)], 0);
    expect(out.moved).toMatchObject({ from: 'new', to: 'practicing' });
  });
});

describe('a day at target', () => {
  it('counts with enough items, accuracy and speed', () => {
    const out = on(introduced(theory), theory, atTarget(), 1);
    expect(out.targetHit).toBe(true);
    expect(out.next.targetDays).toEqual([dayKey(T0 + DAY)]);
  });

  it('does not count with too few items, low accuracy or slow answers', () => {
    const p = introduced(theory);
    expect(on(p, theory, batch('t', 19, 19), 1).targetHit).toBe(false);
    expect(on(p, theory, batch('t', 20, 17), 1).targetHit).toBe(false);
    expect(on(p, theory, batch('t', 20, 20, { ms: 3500 }), 1).targetHit).toBe(false);
  });

  it('guitar skills need 4 items at the target tempo', () => {
    const p = introduced(hands);
    expect(on(p, hands, guitarAtTarget(), 1).targetHit).toBe(true);
    expect(on(p, hands, guitarAtTarget('h', { bpm: 84 }), 1).targetHit).toBe(false);
    expect(on(p, hands, batch('h', 3, 3, { rung: 4, ms: 0, bpm: 95 }), 1).targetHit).toBe(false);
  });

  it('the same date counts once', () => {
    let p = on(introduced(theory), theory, atTarget(), 1).next;
    p = on(p, theory, atTarget(), 1.2).next;
    expect(p.targetDays).toHaveLength(1);
  });
});

describe('fluent', () => {
  it('needs 3 target days with a gap of 2 days or more', () => {
    let p = introduced(theory);
    for (const d of [1, 2, 3]) p = on(p, theory, [att('t', true, { transfer: true }), ...atTarget()], d).next;
    expect(countedTargetDays(p)).toHaveLength(3);
    expect(p.state).toBe('practicing');
    const out = on(p, theory, atTarget(), 5);
    expect(out.next.state).toBe('fluent');
    expect(out.moved?.to).toBe('fluent');
  });

  it('needs a transfer item', () => {
    let p = introduced(theory);
    for (const d of [1, 2, 5]) p = on(p, theory, atTarget(), d).next;
    expect(p.state).toBe('practicing');
    p = on(p, theory, [att('t', true, { transfer: true })], 6).next;
    expect(p.state).toBe('fluent');
  });

  it('needs a production rung passed in a target session', () => {
    let p = introduced(theory);
    for (const d of [1, 2, 5]) p = on(p, theory, [att('t', true, { rung: 1, transfer: true }), ...atTarget('t', { rung: 1 })], d).next;
    expect(p.productionPassed).toBe(false);
    expect(p.state).toBe('practicing');
  });

  it('recognition alone never makes Fluent when the skill has a production step', () => {
    let p = introduced(recog);
    for (let d = 1; d < 30; d += 2) p = on(p, recog, [att('r', true, { rung: 1, transfer: true }), ...atTarget('r', { rung: 1 })], d).next;
    expect(countedTargetDays(p).length).toBeGreaterThanOrEqual(3);
    expect(p.state).toBe('practicing');
  });

  it('a skill with only a hearing step proves itself by ear', () => {
    let p = introduced(earOnly);
    for (const d of [1, 4, 7]) p = on(p, earOnly, [att('eo', true, { rung: 5, transfer: true }), ...atTarget('eo', { rung: 5 })], d).next;
    expect(p.state).toBe('fluent');
  });

  it('five days at target in a row count without a gap', () => {
    let p = introduced(theory);
    for (const d of [1, 2, 3, 4]) p = on(p, theory, [att('t', true, { transfer: true }), ...atTarget('t')], d).next;
    expect(p.state).toBe('practicing');
    p = on(p, theory, atTarget('t'), 5).next;
    expect(p.state).toBe('fluent');
  });
});

describe('mastered', () => {
  it('a hands skill needs a cold check after 14 days and a song check', () => {
    let p = fluent(hands, guitarAtTarget);
    expect(p.state).toBe('fluent');
    // Too soon for a cold check.
    p = on(p, hands, guitarAtTarget('h', { cold: true }), 10).next;
    expect(p.coldPassedAt).toBeUndefined();
    // 14+ days later: cold passes but the song is still missing.
    p = on(p, hands, guitarAtTarget('h', { cold: true }), 25).next;
    expect(p.coldPassedAt).toBeDefined();
    expect(p.state).toBe('fluent');
    const out = on(p, hands, [att('h', true, { rung: 7, ms: 0, bpm: 92, inSong: true })], 26);
    expect(out.next.state).toBe('mastered');
    expect(out.moved).toMatchObject({ from: 'fluent', to: 'mastered' });
  });

  it('a cold check needs 90% and time within 1.25x the target', () => {
    const p = fluent(theory, atTarget);
    expect(on(p, theory, batch('t', 10, 8, { cold: true }), 20).next.coldPassedAt).toBeUndefined();
    expect(on(p, theory, batch('t', 10, 10, { cold: true, ms: 4000 }), 20).next.coldPassedAt).toBeUndefined();
  });

  it('a missed cold check comes back within two days and does not demote on its own', () => {
    const p = fluent(theory, atTarget);
    const out = on(p, theory, batch('t', 10, 3, { cold: true }), 20);
    expect(out.next.state).toBe('fluent');
    expect(out.next.dueAt).toBeLessThanOrEqual(T0 + 22 * DAY);
  });

  it('theory and ear skills are mastered on the cold check alone', () => {
    const p = fluent(theory, atTarget);
    const out = on(p, theory, batch('t', 10, 10, { cold: true, ms: 3500 }), 20);
    expect(out.next.state).toBe('mastered');
  });
});

describe('demotion', () => {
  it('two failed reviews in a row drop to practicing and need new target days', () => {
    let p = fluent(theory, atTarget);
    const due = (q: AtomProgress) => q.dueAt;
    let d = (due(p) - T0) / DAY + 0.1;
    let out = on(p, theory, batch('t', 10, 3), d);
    expect(out.reviewPassed).toBe(false);
    expect(out.next.state).toBe('fluent');
    p = out.next;
    d = Math.max(d + 0.5, (due(p) - T0) / DAY + 0.1);
    out = on(p, theory, batch('t', 10, 3), d);
    expect(out.next.state).toBe('practicing');
    expect(out.moved).toMatchObject({ from: 'fluent', to: 'practicing', why: 'Two failed reviews in a row' });
    expect(out.next.targetDays.length).toBeGreaterThanOrEqual(3);
    expect(countedTargetDays(out.next)).toEqual([]);
    expect(out.next.transferPassedAt).toBeUndefined();
    expect(out.next.productionPassed).toBe(false);
  });

  it('a passed review in between resets the streak', () => {
    let p = fluent(theory, atTarget);
    let d = (p.dueAt - T0) / DAY + 0.1;
    p = on(p, theory, batch('t', 10, 3), d).next;
    d = (p.dueAt - T0) / DAY + 0.1;
    p = on(p, theory, batch('t', 10, 10), d).next;
    expect(p.failStreak).toBe(0);
    d = (p.dueAt - T0) / DAY + 0.1;
    p = on(p, theory, batch('t', 10, 3), d).next;
    expect(p.state).toBe('fluent');
  });

  it('30% slower than the best drops to practicing', () => {
    const p = fluent(theory, atTarget);
    expect(p.bestMedianMs).toBe(2000);
    const out = on(p, theory, batch('t', 10, 10, { ms: 2700 }), 8);
    expect(out.next.state).toBe('practicing');
    expect(out.next.demotedAt).toBe(T0 + 8 * DAY);
  });

  it('a mastered skill drops too and loses its cold and song checks', () => {
    let p = fluent(theory, atTarget);
    p = on(p, theory, batch('t', 10, 10, { cold: true }), 20).next;
    expect(p.state).toBe('mastered');
    const out = on(p, theory, batch('t', 10, 10, { ms: 2800 }), 21);
    expect(out.next.state).toBe('practicing');
    expect(out.next.coldPassedAt).toBeUndefined();
  });
});

describe('stats', () => {
  it('tracks confusions, missed params, recent times and history caps', () => {
    let p = introduced(theory);
    p = on(p, theory, [att('t', false, { confusion: 'four-five', params: { key: 'Bb', n: 4 } }), att('t', false, { confusion: 'four-five', params: { key: 'Bb', n: 5 } })], 1).next;
    expect(p.confusions['four-five']).toBe(2);
    expect(p.paramMisses['key:Bb']).toBe(2);
    expect(p.paramMisses['n:4']).toBe(1);
    for (let i = 0; i < 5; i++) p = on(p, theory, batch('t', 10, 10, { ms: 1000 + i }), 2 + i).next;
    expect(p.recentMs).toHaveLength(30);
    expect(p.history.length).toBeLessThanOrEqual(12);
    expect(p.lastPracticedAt).toBe(T0 + 6 * DAY);
  });

  it('new progress is empty and due now', () => {
    expect(newProgress('x', T0)).toMatchObject({ state: 'new', seen: 0, dueAt: T0, targetDays: [] });
  });
});

describe('blameWeakest', () => {
  it('blames the prerequisite with the lowest recall', () => {
    const h2 = byId('h2')!;
    const now = T0 + 10 * DAY;
    const strong = { ...newProgress('h1', T0), state: 'fluent' as const, halfLifeDays: 30, lastPracticedAt: now - DAY };
    const weak = { ...newProgress('r1', T0), state: 'practicing' as const, halfLifeDays: 1, lastPracticedAt: now - 3 * DAY };
    expect(blameWeakest(h2, att('h2', false, { at: now }), { h1: strong, r1: weak }, byId)).toBe('r1');
    expect(blameWeakest(byId('t1')!, att('t1', false), {}, byId)).toBeUndefined();
  });
});

describe('quick check before a lesson', () => {
  const t = atom('t', { rungs: [1, 2] });
  it('three right skips the lesson and introduces the skill', () => {
    const r = applySession(undefined, t, [1, 2, 3].map(() => att('t', true, { pretest: true, at: T0 })), T0, dayKey(T0));
    expect(r.next.state).toBe('introduced');
    expect(r.next.seen).toBe(0);
  });
  it('a miss leaves it new, and the check never counts as practice', () => {
    const r = applySession(undefined, t, [att('t', true, { pretest: true }), att('t', false, { pretest: true })], T0, dayKey(T0));
    expect(r.next.state).toBe('new');
    expect(r.next.seen).toBe(0);
  });
});

describe('playing a skill in a Sunday song', () => {
  it('counts as a review for guitar skills already practicing', async () => {
    const { creditSongPlay, emptySpine } = await import('@/lib/guitar/spine/mastery');
    const hands = atom('h', { track: 'hands', rungs: [4], guitar: true, spec: { accuracy: 0.9, bpm: 80, transfer: 'x' } });
    const theory = atom('t', { rungs: [1, 2] });
    const now = T0 + 10 * DAY;
    const d = emptySpine(T0);
    d.atoms.h = { ...newProgress('h', T0), state: 'practicing', halfLifeDays: 4, lastPracticedAt: T0 + 2 * DAY, dueAt: T0 + 6 * DAY };
    d.atoms.t = { ...newProgress('t', T0), state: 'practicing', halfLifeDays: 4, lastPracticedAt: T0 + 2 * DAY, dueAt: T0 + 6 * DAY };
    const out = creditSongPlay(d, [hands, theory], ['h', 't', 'missing'], now);
    expect(out.atoms.h!.dueAt).toBeGreaterThan(now);
    expect(out.atoms.h!.lastPracticedAt).toBe(now);
    expect(out.atoms.t).toEqual(d.atoms.t);
    expect(creditSongPlay(d, [theory], ['t'], now)).toBe(d);
  });
});
