import { describe, expect, it } from 'vitest';
import { emptySpine, newProgress } from '@/lib/guitar/spine/mastery';
import { finishSession, planSession } from '@/lib/guitar/spine/session';
import type { AtomProgress, SpineData, StoredState } from '@/lib/guitar/spine/types';
import { ATOMS, DAY, STAGES, T0, att, batch } from './fixtures';

const prog = (id: string, state: StoredState, over: Partial<AtomProgress> = {}): AtomProgress => ({
  ...newProgress(id, T0),
  state,
  introducedAt: T0,
  lastPracticedAt: T0 - DAY,
  halfLifeDays: 2,
  ...over,
});

function data(...ps: AtomProgress[]): SpineData {
  const d = emptySpine(T0);
  for (const p of ps) d.atoms[p.id] = p;
  return d;
}

const NOW = T0 + 30 * DAY;
const total = (p: ReturnType<typeof planSession>) => p.parts.reduce((s, x) => s + x.minutes, 0);

describe('planSession', () => {
  it('a first session: one new skill, mixed time, fits the minutes', () => {
    for (const minutes of [20, 30, 40]) {
      const plan = planSession({ data: emptySpine(T0), atoms: ATOMS, stages: STAGES, now: NOW, minutes, guitar: true });
      expect(total(plan)).toBeLessThanOrEqual(minutes);
      const fresh = plan.parts.find((p) => p.kind === 'new')!;
      expect(fresh.atoms).toHaveLength(minutes >= 40 ? 2 : 1);
      expect(fresh.minutes).toBeGreaterThanOrEqual(6);
      expect(fresh.minutes).toBeLessThanOrEqual(10);
      if (minutes >= 40) expect(fresh.title).toBe('Two new skills');
      else expect(fresh.title).toMatch(/^New: /);
    }
  });

  it('reviews due skills, most overdue first, within 5 to 8 minutes', () => {
    const due = ['t1', 'e1', 't2', 'e2'].map((id, i) =>
      prog(id, 'fluent', { dueAt: NOW - (i + 1) * DAY, lastPracticedAt: NOW - (i + 2) * DAY, halfLifeDays: 4 + i }),
    );
    // Recall: t1 2/4 days, e1 3/5, t2 4/6, e2 5/7 -> lowest recall is e2.
    const plan = planSession({ data: data(...due), atoms: ATOMS, stages: STAGES, now: NOW, minutes: 30, guitar: true });
    const review = plan.parts.find((p) => p.kind === 'review')!;
    expect(review.atoms).toEqual(['e2', 't2', 'e1', 't1']);
    expect(review.title).toBe('Reviews, 4 due');
    expect(review.sub).toBe('Hear the 4 and 5; Numbers 2m, 3m, 6m; Hear the 1; Numbers 1, 4, 5');
    expect(review.minutes).toBeLessThanOrEqual(8);
    expect(plan.parts.map((p) => p.kind)[0]).toBe('review');
  });

  it('caps reviews when many are due', () => {
    const many = ['t1', 't2', 'e1', 'e2', 't3', 'e3'].map((id) => prog(id, 'fluent', { dueAt: NOW - DAY, lastPracticedAt: NOW - 3 * DAY }));
    const plan = planSession({ data: data(...many), atoms: ATOMS, stages: STAGES, now: NOW, minutes: 20, guitar: true });
    const review = plan.parts.find((p) => p.kind === 'review')!;
    expect(review.minutes).toBeLessThanOrEqual(5);
    expect(review.atoms.length).toBeLessThan(6);
    expect(total(plan)).toBeLessThanOrEqual(20);
  });

  it('mixed practice holds the new skill and practicing ones, topped up to a day at target', () => {
    const d = data(prog('t1', 'practicing', { dueAt: NOW + DAY }), prog('e1', 'practicing', { dueAt: NOW + DAY }));
    const plan = planSession({ data: d, atoms: ATOMS, stages: STAGES, now: NOW, minutes: 30, guitar: true });
    const mixed = plan.parts.find((p) => p.kind === 'mixed')!;
    const fresh = plan.parts.find((p) => p.kind === 'new')!;
    expect(mixed.atoms).toContain(fresh.atoms[0]);
    expect(mixed.atoms).toEqual(expect.arrayContaining(['t1', 'e1']));
    expect(mixed.perAtom!.t1).toBeGreaterThanOrEqual(20);
    expect(mixed.items).toBe(Object.values(mixed.perAtom!).reduce((s, n) => s + n, 0));
    expect(total(plan)).toBeLessThanOrEqual(30);
  });

  it('without the guitar, drops guitar parts and says so', () => {
    const d = data(prog('h1', 'fluent', { dueAt: NOW - DAY }), prog('t1', 'fluent', { dueAt: NOW - DAY }), prog('r1', 'practicing'));
    const plan = planSession({ data: d, atoms: ATOMS, stages: STAGES, now: NOW, minutes: 30, guitar: false });
    const ids = plan.parts.flatMap((p) => p.atoms);
    expect(ids).not.toContain('h1');
    expect(ids).not.toContain('r1');
    expect(plan.parts.some((p) => p.kind === 'song')).toBe(false);
    expect(plan.parts.every((p) => p.phone)).toBe(true);
    expect(plan.dropped).toMatch(/No guitar today/);
  });

  it('the song step once every gate skill of the stage is practicing', () => {
    const ids = ['t1', 't2', 'e1', 'e2', 'r1', 'h1'];
    const d = data(...ids.map((id) => prog(id, 'practicing', { dueAt: NOW + DAY })));
    const plan = planSession({ data: d, atoms: ATOMS, stages: STAGES, now: NOW, minutes: 30, guitar: true });
    const song = plan.parts.find((p) => p.kind === 'song')!;
    expect(song.title).toBe('A 1-5-6-4 song in two keys');
    expect(song.atoms).toEqual(['r1', 'h1']);
    expect(song.items).toBe(2);
  });

  it('otherwise a loop for a practicing hands or rhythm skill', () => {
    const plan = planSession({ data: data(prog('h1', 'practicing', { dueAt: NOW + DAY })), atoms: ATOMS, stages: STAGES, now: NOW, minutes: 30, guitar: true });
    const song = plan.parts.find((p) => p.kind === 'song')!;
    expect(song).toMatchObject({ title: 'Loop it in a song', atoms: ['h1'] });
  });

  it('cold checks skills left alone 14 days or more, the same pick all day', () => {
    const rested = ['t1', 'e1', 't2'].map((id) => prog(id, 'mastered', { lastPracticedAt: NOW - 20 * DAY, dueAt: NOW + 5 * DAY }));
    const d = data(...rested, prog('e2', 'mastered', { lastPracticedAt: NOW - 3 * DAY, dueAt: NOW + 5 * DAY }));
    const a = planSession({ data: d, atoms: ATOMS, stages: STAGES, now: NOW, minutes: 30, guitar: true });
    const b = planSession({ data: d, atoms: ATOMS, stages: STAGES, now: NOW + 3_600_000, minutes: 30, guitar: true });
    const cold = a.parts.find((p) => p.kind === 'cold')!;
    expect(cold.atoms).toHaveLength(1);
    expect(['t1', 'e1', 't2']).toContain(cold.atoms[0]);
    expect(b.parts.find((p) => p.kind === 'cold')!.atoms).toEqual(cold.atoms);
    const forty = planSession({ data: d, atoms: ATOMS, stages: STAGES, now: NOW, minutes: 40, guitar: true });
    expect(forty.parts.find((p) => p.kind === 'cold')!.atoms).toHaveLength(2);
  });

  it('parts come in order and every plan fits its minutes', () => {
    const d = data(
      prog('t1', 'fluent', { dueAt: NOW - DAY }),
      prog('e1', 'practicing', { dueAt: NOW - DAY, targetDays: ['2026-03-02', '2026-03-03'] }),
      prog('h1', 'practicing'),
      prog('r1', 'mastered', { lastPracticedAt: NOW - 15 * DAY }),
    );
    for (const minutes of [20, 30, 40]) {
      const plan = planSession({ data: d, atoms: ATOMS, stages: STAGES, now: NOW, minutes, guitar: true });
      expect(total(plan)).toBeLessThanOrEqual(minutes);
      const order = ['review', 'new', 'mixed', 'song', 'cold'];
      const kinds = plan.parts.map((p) => p.kind);
      expect([...kinds].sort((x, y) => order.indexOf(x) - order.indexOf(y))).toEqual(kinds);
    }
  });
});

describe('finishSession', () => {
  it('applies attempts per atom and logs the day, songs and questions', () => {
    const d = data(prog('t1', 'practicing', { dueAt: NOW + DAY }));
    const attempts = [
      ...batch('t1', 20, 20, { at: NOW }),
      ...batch('e1', 5, 5, { guided: true, at: NOW }),
      ...batch('e1', 3, 3, { at: NOW }),
      att('h1', true, { inSong: true, params: { song: 'song-s1', key: 'D' }, at: NOW }),
    ];
    const { data: next, result } = finishSession({ data: d, atoms: ATOMS, attempts, now: NOW, minutes: 30 });
    expect(next.atoms.t1!.targetDays).toHaveLength(1);
    expect(result.targetHit).toEqual([{ atomId: 't1', days: 1 }]);
    expect(result.moved).toEqual(expect.arrayContaining([expect.objectContaining({ atomId: 'e1', from: 'new', to: 'practicing' })]));
    expect(next.songs['song-s1']!.keys).toEqual(['D']);
    expect(Object.values(next.days)).toEqual([30]);
    expect(next.recentQuestions.length).toBeLessThanOrEqual(60);
    expect(next.recentQuestions).not.toContain('e1-4');
  });

  it('reports failed reviews and slowdowns as fading', () => {
    const d = data(
      prog('t1', 'fluent', { dueAt: NOW - DAY }),
      prog('e1', 'practicing', { dueAt: NOW + DAY, bestMedianMs: 1000 }),
    );
    const attempts = [...batch('t1', 10, 2, { at: NOW }), ...batch('e1', 10, 10, { ms: 1300, at: NOW })];
    const { result } = finishSession({ data: d, atoms: ATOMS, attempts, now: NOW, minutes: 20 });
    expect(result.reviews).toEqual([expect.objectContaining({ atomId: 't1', passed: false })]);
    expect(result.fading.map((f) => f.atomId).sort()).toEqual(['e1', 't1']);
  });

  it('brings the weakest prerequisite forward when a composite skill is missed', () => {
    const d = data(
      prog('h1', 'fluent', { halfLifeDays: 30, lastPracticedAt: NOW - DAY, dueAt: NOW + 5 * DAY }),
      prog('r1', 'practicing', { halfLifeDays: 1, lastPracticedAt: NOW - 3 * DAY, dueAt: NOW + DAY }),
      prog('h2', 'practicing', { dueAt: NOW + DAY }),
    );
    const { data: next } = finishSession({ data: d, atoms: ATOMS, attempts: batch('h2', 4, 1, { at: NOW, ms: 0, bpm: 70 }), now: NOW, minutes: 20 });
    expect(next.atoms.r1!.dueAt).toBe(NOW);
    expect(next.atoms.h1!.dueAt).toBe(NOW + 5 * DAY);
  });
});

describe('review share', () => {
  it('reviews and cold checks never take more than 40% of a session', () => {
    const ids = ['t1', 't2', 'e1', 'e2', 't3', 'e3', 'r1', 'h1', 'h2'];
    for (const minutes of [20, 30, 40] as const) {
      for (const guitar of [true, false]) {
        const all = ids.map((id) => prog(id, 'mastered', { dueAt: NOW - DAY, lastPracticedAt: NOW - 20 * DAY }));
        const plan = planSession({ data: data(...all), atoms: ATOMS, stages: STAGES, now: NOW, minutes, guitar });
        const share = plan.parts.filter((p) => p.kind === 'review' || p.kind === 'cold').reduce((n, p) => n + p.minutes, 0);
        expect(share, `${minutes} min, guitar ${guitar}`).toBeLessThanOrEqual(minutes * 0.4);
      }
    }
  });
});
