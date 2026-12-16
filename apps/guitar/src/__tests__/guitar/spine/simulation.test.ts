import { describe, expect, it } from 'vitest';
import { emptySpine } from '@/lib/guitar/spine/mastery';
import { DAY_MS, dayKey } from '@/lib/guitar/spine/schedule';
import { finishSession, planSession, seeded } from '@/lib/guitar/spine/session';
import type { AtomDef, Attempt, QuestionParams, Rung, SessionResult, SpineData } from '@/lib/guitar/spine/types';
import { currentStage, stageStatus } from '@/lib/guitar/spine/unlock';
import { ATOMS, STAGES, T0 } from './fixtures';

/**
 * 60 days of 30-minute sessions with three simulated learners. Each learner
 * has a hidden memory per skill: answers get more right with practice and
 * less right as the memory fades, and the memory lasts longer after each day
 * it's practiced. The strong learner learns fast and forgets slowly; the
 * forgetful one forgets fast and skips some days.
 */

interface Learner {
  name: string;
  /** Items until the skill is mostly learned. */
  learnRate: number;
  /** Starting memory half-life (days) and its growth per practiced day. */
  memory: number;
  growth: number;
  /** Best accuracy reached. */
  ceiling: number;
  /** Answer time as a share of the target; tempo as a share of the target. */
  speed: number;
  tempo: number;
  /** Skips a day when day % skipEvery === skipEvery - 1. */
  skipEvery: number;
}

const LEARNERS: Learner[] = [
  { name: 'strong', learnRate: 6, memory: 2, growth: 2.5, ceiling: 0.99, speed: 0.6, tempo: 1.15, skipEvery: 0 },
  { name: 'average', learnRate: 12, memory: 1, growth: 1.9, ceiling: 0.96, speed: 0.75, tempo: 1.08, skipEvery: 7 },
  { name: 'forgetful', learnRate: 14, memory: 0.4, growth: 1.35, ceiling: 0.93, speed: 0.85, tempo: 1.03, skipEvery: 3 },
];

interface Mind {
  items: number;
  h: number;
  last: number;
  lastDay: number;
}

interface Run {
  data: SpineData;
  results: SessionResult[];
  reviewShare: number[];
  stage1DoneDay: number | null;
  demotions: number;
  failedReviews: number;
  maxDue: number;
  /** Longest plan, in minutes. */
  maxPlan: number;
}

function simulate(l: Learner, days = 60): Run {
  const rnd = seeded(`sim-${l.name}`);
  const minds: Record<string, Mind> = {};
  let data = emptySpine(T0);
  const run: Run = { data, results: [], reviewShare: [], stage1DoneDay: null, demotions: 0, failedReviews: 0, maxDue: 0, maxPlan: 0 };

  const answer = (a: AtomDef, now: number, day: number, over: Partial<Attempt>, i: number): Attempt => {
    const m = (minds[a.id] ??= { items: 0, h: l.memory, last: now, lastDay: day });
    const mem = 2 ** (-(now - m.last) / DAY_MS / m.h);
    const skill = 1 - Math.exp(-m.items / l.learnRate);
    const p = l.ceiling * skill * (0.55 + 0.45 * mem) + 0.03;
    const correct = rnd() < p;
    m.items++;
    const target = a.spec.medianMs ?? 3000;
    const ms = a.guitar ? 0 : Math.round(target * l.speed * (1 + 0.6 * (1 - mem)) * (1 + 0.6 / (1 + m.items / 8)) * (0.85 + 0.3 * rnd()));
    const bpm = a.spec.bpm ? Math.round(a.spec.bpm * l.tempo * (0.8 + 0.2 * skill * mem) * (0.97 + 0.06 * rnd())) : undefined;
    const rung = a.rungs[i % a.rungs.length] as Rung;
    return { atomId: a.id, questionId: `${a.id}-${day}-${i}`, rung, params: { key: ['G', 'D', 'A', 'E'][i % 4]! }, correct, ms, bpm, transfer: i % 4 === 3, at: now, ...over };
  };

  for (let day = 0; day < days; day++) {
    if (l.skipEvery && day % l.skipEvery === l.skipEvery - 1) continue;
    const now = T0 + day * DAY_MS;
    const plan = planSession({ data, atoms: ATOMS, stages: STAGES, now, minutes: 30, guitar: true });
    run.maxPlan = Math.max(run.maxPlan, plan.parts.reduce((t, p) => t + p.minutes, 0));
    const attempts: Attempt[] = [];
    let reviewItems = 0;
    let items = 0;
    for (const part of plan.parts) {
      const atoms = part.atoms.map((id) => ATOMS.find((a) => a.id === id)!);
      if (part.kind === 'song') {
        const stage = currentStage(data, STAGES, ATOMS);
        for (let k = 0; k < part.items; k++)
          for (const a of atoms) {
            const song: QuestionParams = stage.song && part.title === stage.song.title ? { song: stage.song.id, key: stage.song.keys[k % 2]! } : {};
            attempts.push(answer(a, now, day, { rung: 7, inSong: true, params: song, transfer: false }, k));
          }
        items += part.items;
        continue;
      }
      for (const a of atoms) {
        const n = part.perAtom?.[a.id] ?? 0;
        const guided = part.kind === 'new' ? (a.teach.guided ?? 5) : 0;
        for (let i = 0; i < n; i++) attempts.push(answer(a, now, day, { guided: i < guided, cold: part.kind === 'cold' }, i));
        items += n;
        if (part.kind === 'review') reviewItems += n;
      }
    }
    // The hidden memory lasts longer after each practiced day.
    for (const a of attempts) {
      const m = minds[a.atomId]!;
      if (m.lastDay !== day) {
        m.h *= l.growth;
        m.lastDay = day;
      }
      m.last = now;
    }
    const out = finishSession({ data, atoms: ATOMS, attempts, now, minutes: 30 });
    data = out.data;
    run.results.push(out.result);
    run.demotions += out.result.moved.filter((m) => m.to === 'practicing' && m.from !== 'introduced' && m.from !== 'new').length;
    run.failedReviews += out.result.reviews.filter((r) => !r.passed).length;
    run.maxDue = Math.max(run.maxDue, Object.values(data.atoms).filter((p) => p.dueAt <= now + DAY_MS).length);
    if (day >= 14 && items) run.reviewShare.push(reviewItems / items);
    if (run.stage1DoneDay === null && stageStatus(STAGES[0]!, data, ATOMS).complete) run.stage1DoneDay = day;
  }
  run.data = data;
  return run;
}

const mean = (xs: number[]) => (xs.length ? xs.reduce((s, x) => s + x, 0) / xs.length : 0);
const runs = Object.fromEntries(LEARNERS.map((l) => [l.name, simulate(l)])) as Record<string, Run>;
const states = (r: Run) => Object.values(r.data.atoms).reduce<Record<string, number>>((m, p) => ({ ...m, [p.state]: (m[p.state] ?? 0) + 1 }), {});

describe('60-day simulation', () => {
  it('the strong learner finishes stage 1 within 60 days', () => {
    expect(runs.strong!.stage1DoneDay, JSON.stringify(states(runs.strong!))).not.toBeNull();
    expect(runs.strong!.stage1DoneDay!).toBeLessThan(60);
  });

  it('the average learner makes steady progress', () => {
    const s = states(runs.average!);
    expect((s.fluent ?? 0) + (s.mastered ?? 0), JSON.stringify(s)).toBeGreaterThanOrEqual(3);
  });

  it('the forgetful learner gets demotions or failed reviews, but no runaway', () => {
    const f = runs.forgetful!;
    expect(f.demotions + f.failedReviews).toBeGreaterThan(0);
    // The backlog stays bounded: never every skill due at once, and progress still happens.
    expect(f.maxDue).toBeLessThan(ATOMS.length);
    const s = states(f);
    expect((s.practicing ?? 0) + (s.fluent ?? 0) + (s.mastered ?? 0), JSON.stringify(s)).toBeGreaterThanOrEqual(4);
  });

  it('every plan fits its 30 minutes', () => {
    for (const l of LEARNERS) expect(runs[l.name]!.maxPlan, l.name).toBeLessThanOrEqual(30);
  });

  it('reviews stay under 40% of session items after day 14', () => {
    for (const l of LEARNERS) expect(mean(runs[l.name]!.reviewShare), l.name).toBeLessThan(0.4);
  });

  it('a skill with only a hearing step still reaches Fluent', () => {
    for (const l of LEARNERS.slice(0, 2)) expect(['fluent', 'mastered'], l.name).toContain(runs[l.name]!.data.atoms.earOnly?.state);
  });


  it('the stored value stays small', () => {
    for (const l of LEARNERS) expect(JSON.stringify(runs[l.name]!.data).length).toBeLessThan(20_000);
  });
});

// Handy when tuning: `SIM_REPORT=1 npx vitest run simulation`.
if (process.env.SIM_REPORT) {
  for (const l of LEARNERS) {
    const r = runs[l.name]!;
    console.log(l.name, {
      stage1DoneDay: r.stage1DoneDay,
      states: states(r),
      demotions: r.demotions,
      failedReviews: r.failedReviews,
      reviewShare: mean(r.reviewShare).toFixed(2),
      maxDue: r.maxDue,
      stage: currentStage(r.data, STAGES, ATOMS).id,
      days: Object.keys(r.data.days).length,
      last: dayKey(r.data.updatedAt),
    });
  }
}
