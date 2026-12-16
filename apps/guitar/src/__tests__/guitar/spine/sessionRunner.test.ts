import { describe, expect, it } from 'vitest';
import {
  type Slot,
  attemptsFor,
  buildSlots,
  debriefRows,
  easierRung,
  earnedFluent,
  fadingRows,
  listMore,
  minutesLeft,
  partLabel,
  planMiss,
  questionFor,
  sessionProgress,
  stageOpeners,
  stageSongQuestion,
  tomorrowPreview,
  whenBack,
} from '@/components/guitar/spine/session/runner';
import { ATOMS, STAGES, atomById } from '@/lib/guitar/spine/atoms';
import { emptySpine, newProgress } from '@/lib/guitar/spine/mastery';
import { seeded } from '@/lib/guitar/spine/session';
import type { AtomProgress, Question, SessionPart, SessionPlan, SessionResult, SpineData, StoredState } from '@/lib/guitar/spine/types';
import { DAY, T0 } from './fixtures';

const prog = (id: string, state: StoredState, over: Partial<AtomProgress> = {}): AtomProgress => ({
  ...newProgress(id, T0),
  state,
  introducedAt: T0 - 5 * DAY,
  lastPracticedAt: T0 - DAY,
  halfLifeDays: 2,
  dueAt: T0 + 3 * DAY,
  ...over,
});

function spine(...ps: AtomProgress[]): SpineData {
  const d = emptySpine(T0);
  for (const p of ps) d.atoms[p.id] = p;
  return d;
}

const part = (kind: SessionPart['kind'], atoms: string[], items: number, perAtom?: Record<string, number>, title: string = kind): SessionPart => ({
  kind,
  title,
  sub: '',
  minutes: 5,
  atoms,
  phone: true,
  items,
  ...(perAtom ? { perAtom } : {}),
});

const stage1 = STAGES.find((s) => s.id === 1)!;

function plan(parts: SessionPart[], guitar = true): SessionPlan {
  return { date: '2026-03-02', minutes: 30, guitar, parts };
}

describe('buildSlots', () => {
  const p = plan([
    part('review', ['notes-e-string'], 5, { 'notes-e-string': 5 }),
    part('new', ['notes-a-string'], 8, { 'notes-a-string': 8 }),
    part('mixed', ['notes-a-string', 'numbers-g-d'], 12),
    part('song', ['changes-5-keys'], 2, undefined, stage1.song!.title),
    part('cold', ['string-names'], 3, { 'string-names': 3 }),
  ]);
  const slots = buildSlots({ plan: p, atoms: ATOMS, data: spine(), stage: stage1, rng: seeded('t') });
  const of = (i: number) => slots.filter((s) => s.part === i);

  it('reviews: perAtom items in review mode', () => {
    expect(of(0)).toHaveLength(5);
    expect(of(0).every((s) => s.mode === 'review' && s.atomId === 'notes-e-string')).toBe(true);
  });

  it('new: the teach step, then the guided items, then blocked items up to perAtom', () => {
    const s = of(1);
    expect(s[0]!.kind).toBe('teach');
    const guided = s.filter((x) => x.guided);
    expect(guided).toHaveLength(5);
    expect(guided.every((x) => x.mode === 'guided')).toBe(true);
    expect(s.filter((x) => x.mode === 'blocked')).toHaveLength(3);
  });

  it('mixed: the part count, the new skill blocked for its first items', () => {
    const s = of(2);
    expect(s).toHaveLength(12);
    const fresh = s.filter((x) => x.atomId === 'notes-a-string');
    expect(fresh.slice(0, 3).every((x) => x.mode === 'blocked')).toBe(true);
    expect(fresh.slice(3).every((x) => x.mode === 'mixed')).toBe(true);
    expect(s.filter((x) => x.atomId === 'numbers-g-d').every((x) => x.mode === 'mixed')).toBe(true);
  });

  it('song: the stage song step in both keys, attempts to the part atoms', () => {
    const s = of(3);
    expect(s).toHaveLength(2);
    expect(s.map((x) => x.question?.kind)).toEqual(['song', 'song']);
    expect(s.map((x) => (x.question as Extract<Question, { kind: 'song' }>).key)).toEqual(stage1.song!.keys);
    expect(s[0]!.song).toEqual({ atoms: ['changes-5-keys'] });
  });

  it('cold: cold items', () => {
    expect(of(4)).toHaveLength(3);
    expect(of(4).every((s) => s.cold && s.mode === 'cold')).toBe(true);
  });

  it('a day without the guitar drops guitar-only skills and the song', () => {
    const phone = buildSlots({
      plan: plan([part('review', ['open-changes', 'notes-e-string'], 7), part('song', ['changes-5-keys'], 2, undefined, stage1.song!.title)], false),
      atoms: ATOMS,
      data: spine(),
      stage: stage1,
      rng: seeded('t'),
    });
    expect(phone.every((s) => s.atomId === 'notes-e-string')).toBe(true);
  });
});

describe('questionFor', () => {
  it('picks a question for the slot, avoiding the recent window', () => {
    const slot: Slot = { part: 0, kind: 'item', atomId: 'notes-e-string', mode: 'mixed' };
    const ctx = { atoms: ATOMS, data: spine(), recent: [] as string[], rng: seeded('q'), guitar: false, results: {} };
    const a = questionFor(slot, ctx)!;
    const b = questionFor(slot, { ...ctx, recent: [a.id] })!;
    expect(a.atomId).toBe('notes-e-string');
    expect(b.id).not.toBe(a.id);
  });

  it('nothing for a guitar-only skill without the guitar', () => {
    const slot: Slot = { part: 0, kind: 'item', atomId: 'open-changes', mode: 'review' };
    expect(questionFor(slot, { atoms: ATOMS, data: spine(), recent: [], rng: seeded('q'), guitar: false, results: {} })).toBeNull();
  });
});

describe('attemptsFor', () => {
  const q = questionFor(
    { part: 0, kind: 'item', atomId: 'notes-e-string', mode: 'blocked' },
    { atoms: ATOMS, data: spine(), recent: [], rng: seeded('a'), guitar: false, results: {} },
  )!;

  it('copies the question and the answer, flags guided and cold', () => {
    const [g] = attemptsFor({ part: 0, kind: 'item', atomId: q.atomId, mode: 'guided', guided: true }, q, { correct: true, ms: 1234.4, picked: 'x' }, T0);
    expect(g).toMatchObject({ atomId: q.atomId, questionId: q.id, rung: q.rung, params: q.params, correct: true, ms: 1234, guided: true, at: T0 });
    expect(g!.picked).toBeUndefined();
    const [c] = attemptsFor({ part: 0, kind: 'item', atomId: q.atomId, mode: 'cold', cold: true }, q, { correct: false, ms: 900, picked: 'F', confusion: 'one-fret-off' }, T0);
    expect(c).toMatchObject({ cold: true, correct: false, picked: 'F', confusion: 'one-fret-off' });
    expect(c!.guided).toBeUndefined();
  });

  it('a song item: one attempt per atom, inSong with the song and key', () => {
    const sq = stageSongQuestion(stage1.song!, 'D', 'changes-5-keys');
    const made = attemptsFor({ part: 0, kind: 'item', atomId: 'changes-5-keys', mode: 'review', song: { atoms: ['changes-5-keys', 'pushes'] } }, sq, { correct: true, ms: 0, bpm: 72 }, T0);
    expect(made.map((a) => a.atomId)).toEqual(['changes-5-keys', 'pushes']);
    expect(made.every((a) => a.inSong && a.params.song === stage1.song!.id && a.params.key === 'D' && a.rung === 7 && a.bpm === 72)).toBe(true);
  });
});

describe('planMiss', () => {
  const now = T0;
  const data = spine(prog('notes-e-string', 'practicing'), prog('major-scale-shape', 'practicing'));
  const ctx = { atoms: ATOMS, data, guitar: false, rng: seeded('m'), now };
  const atom = atomById('major-scale-shape')!;
  const slot: Slot = { part: 2, kind: 'item', atomId: atom.id, mode: 'mixed' };

  it('queues the same question a rung easier and the weakest prerequisite', () => {
    const rung3 = questionFor({ ...slot, mode: 'review' }, { atoms: ATOMS, data, recent: [], rng: seeded('r'), guitar: false, results: {} })!;
    expect(rung3.rung).toBe(3);
    const [wrong] = attemptsFor(slot, rung3, { correct: false, ms: 3000 }, now);
    const miss = planMiss(slot, rung3, wrong!, ctx);
    expect(miss.extra).toHaveLength(2);
    expect(miss.extra[0]).toMatchObject({ atomId: atom.id, extra: 'easier', part: 2 });
    expect(miss.extra[0]!.question!.rung).toBe(1);
    expect(miss.extra[1]).toMatchObject({ atomId: 'notes-e-string', extra: 'prereq' });
    expect(miss.next[0]).toMatchObject({ label: 'Next: the same question with choices', sub: 'One step easier, step 1 of 7: recognize' });
    expect(miss.next[1]).toEqual({ label: 'Checking first: Notes on the E string', sub: 'The skill under this one', state: 'practicing' });
    expect(miss.continueLabel).toBe('Try an easier one');
  });

  it('skips a prerequisite that was never introduced', () => {
    const fresh = { ...ctx, data: spine(prog('major-scale-shape', 'practicing')) };
    const q = questionFor({ ...slot, mode: 'review' }, { atoms: ATOMS, data: fresh.data, recent: [], rng: seeded('r'), guitar: false, results: {} })!;
    const [wrong] = attemptsFor(slot, q, { correct: false, ms: 3000 }, now);
    expect(planMiss(slot, q, wrong!, fresh).extra.map((s) => s.extra)).toEqual(['easier']);
  });

  it('guided misses get one more guided item; queued items queue nothing', () => {
    const g: Slot = { ...slot, mode: 'guided', guided: true };
    const q = questionFor(g, { atoms: ATOMS, data, recent: [], rng: seeded('g'), guitar: false, results: {} })!;
    const [wrong] = attemptsFor(g, q, { correct: false, ms: 1 }, now);
    const m = planMiss(g, q, wrong!, ctx);
    expect(m.extra).toHaveLength(1);
    expect(m.extra[0]).toMatchObject({ guided: true, extra: 'retry', mode: 'guided' });
    expect(planMiss({ ...slot, extra: 'easier' }, q, wrong!, ctx).extra).toHaveLength(0);
    expect(planMiss({ ...slot, cold: true }, q, wrong!, ctx).extra).toHaveLength(0);
  });

  it('easierRung: the next rung down that runs today', () => {
    expect(easierRung(atom, 3, false)).toBe(1);
    expect(easierRung(atom, 1, false)).toBe(1);
    expect(easierRung(atomById('notes-e-string')!, 4, true)).toBe(3);
  });
});

describe('header helpers', () => {
  const slots: Slot[] = [
    { part: 0, kind: 'item', atomId: 'notes-e-string', mode: 'review' },
    { part: 0, kind: 'item', atomId: 'notes-e-string', mode: 'review' },
    { part: 1, kind: 'teach', atomId: 'notes-a-string', mode: 'guided' },
    { part: 1, kind: 'item', atomId: 'notes-a-string', mode: 'guided', guided: true },
    { part: 2, kind: 'item', atomId: 'open-changes', mode: 'mixed' },
  ];

  it('partLabel counts the items of the slot part', () => {
    expect(partLabel(slots, 1, 'review')).toEqual({ label: 'Reviews, 2 of 2', at: 2, of: 2 });
    expect(partLabel(slots, 3, 'new').label).toBe('New skill, 1 of 1');
    expect(partLabel(slots, 4, 'mixed').label).toBe('Mixed practice, 1 of 1');
  });

  it('minutesLeft adds the item times from here on', () => {
    // 20 + 20 + 90 + 20 + 60 seconds
    expect(minutesLeft(slots, 0, ATOMS)).toBe(4);
    expect(minutesLeft(slots, 4, ATOMS)).toBe(1);
    expect(minutesLeft(slots, 5, ATOMS)).toBe(0);
  });

  it('sessionProgress is items answered over items', () => {
    expect(sessionProgress(slots, 0)).toBe(0);
    expect(sessionProgress(slots, 3)).toBe(0.5);
  });
});

describe('debrief', () => {
  const now = T0;
  const after = spine(
    prog('notes-a-string', 'practicing', { targetDays: ['2026-03-02'] }),
    prog('major-scale-shape', 'introduced'),
    prog('hear-home', 'fluent'),
    prog('sixteenth-strum', 'practicing'),
  );
  const result: SessionResult = {
    minutes: 28,
    moved: [{ atomId: 'major-scale-shape', from: 'new', to: 'introduced', why: 'Teach step done, 5 guided right' }],
    targetHit: [{ atomId: 'notes-a-string', days: 1 }],
    reviews: [
      { atomId: 'hear-home', passed: true, nextDueAt: now + 9 * DAY },
      { atomId: 'sixteenth-strum', passed: false, nextDueAt: now + DAY },
    ],
    fading: [{ atomId: 'sixteenth-strum', why: 'Slower than your best', dueAt: now + DAY }],
  };

  it('rows: moved first, then days at target with picks, then reviews passed', () => {
    const rows = debriefRows(result, after, ATOMS, now);
    expect(rows.map((r) => r.atomId)).toEqual(['major-scale-shape', 'notes-a-string', 'hear-home']);
    expect(rows[0]).toMatchObject({ sub: 'Now Introduced. Practice starts next time.', state: 'introduced' });
    expect(rows[1]).toMatchObject({ sub: 'Hit the target today. Day 1 of 3 toward Fluent.', days: 1, state: 'practicing' });
    expect(rows[2]).toMatchObject({ sub: 'Review passed. Back in 9 days.', state: 'fluent' });
    expect(rows[2]!.days).toBeUndefined();
  });

  it('fading rows say when it comes back', () => {
    expect(fadingRows(result, after, ATOMS, now)).toEqual([
      { atomId: 'sixteenth-strum', title: '16th-feel strum', sub: 'Slower than your best. It comes back tomorrow.', state: 'practicing' },
    ]);
  });

  it('whenBack', () => {
    expect(whenBack(now, now)).toBe('next time');
    expect(whenBack(now + DAY, now)).toBe('tomorrow');
    expect(whenBack(now + 6 * DAY, now)).toBe('in 6 days');
  });
});

describe('tomorrowPreview', () => {
  it('a fresh learner: a new skill, and the minutes of tomorrow’s plan', () => {
    const t = tomorrowPreview({ data: emptySpine(T0), atoms: ATOMS, stages: STAGES, now: T0, minutes: 30, guitar: false });
    expect(t.title).toMatch(/^A new skill, /);
    expect(t.minutes).toBeGreaterThan(0);
    expect(t.minutes).toBeLessThanOrEqual(30);
  });

  it('counts tomorrow’s reviews and names a fading one', () => {
    const data = spine(
      prog('notes-e-string', 'fluent', { dueAt: T0 + DAY / 2, lastPracticedAt: T0 - 3 * DAY }),
      prog('hear-home', 'fluent', { dueAt: T0 + DAY / 2, lastPracticedAt: T0 - 3 * DAY }),
    );
    const t = tomorrowPreview({ data, atoms: ATOMS, stages: STAGES, now: T0, minutes: 30, guitar: false, fading: ['hear-home'] });
    expect(t.title).toMatch(/^2 reviews, then /);
    expect(t.sub).toBe('Hear home, the 1 is one of the reviews');
  });
});

describe('stage complete', () => {
  it('stageOpeners: the next stage’s first skill per track', () => {
    const open = stageOpeners(emptySpine(T0), ATOMS, 2);
    expect(open.map((o) => o.atom.track)).toEqual(['theory', 'ear', 'rhythm', 'hands']);
    expect(open.every((o) => o.atom.stage === 2)).toBe(true);
  });

  it('earnedFluent leaves out skills placed there', () => {
    const d = spine(
      prog('notes-e-string', 'fluent', { history: [{ at: T0, from: 'practicing', to: 'fluent', why: 'At target on 3 spaced days, made and moved' }] }),
      prog('notes-a-string', 'fluent', { history: [{ at: T0, from: 'new', to: 'fluent', why: 'Placement' }] }),
    );
    const theirs = STAGES.find((s) => s.id === atomById('notes-e-string')!.stage)!;
    expect(earnedFluent(theirs, d, ATOMS).map((a) => a.id)).toEqual(['notes-e-string']);
  });

  it('listMore', () => {
    expect(listMore(['A', 'B'])).toBe('A and B');
    expect(listMore(['A', 'B', 'C', 'D', 'E'])).toBe('A, B, C and 2 more');
  });
});

describe('focusPlan', () => {
  it('teaches a new skill, drills a started one, and refuses a locked one', async () => {
    const { focusPlan } = await import('@/components/guitar/spine/session/runner');
    const { ATOMS, atomById } = await import('@/lib/guitar/spine/atoms');
    const { emptySpine, newProgress } = await import('@/lib/guitar/spine/mastery');
    const data = emptySpine(0);
    const first = ATOMS.find((a) => a.prereqs.length === 0 && !a.guitar)!;
    const fresh = focusPlan(first, data, false, '2026-12-16', ATOMS)!;
    expect(fresh.parts[0]!.kind).toBe('new');
    data.atoms[first.id] = { ...newProgress(first.id, 0), state: 'practicing' };
    const drill = focusPlan(first, data, false, '2026-12-16', ATOMS)!;
    expect(drill.parts[0]!.kind).toBe('mixed');
    expect(drill.parts[0]!.items).toBeGreaterThanOrEqual(12);
    const locked = ATOMS.find((a) => a.prereqs.length > 0 && a.stage >= 3)!;
    expect(focusPlan(atomById(locked.id)!, emptySpine(0), true, '2026-12-16', ATOMS)).toBeNull();
  });
});
