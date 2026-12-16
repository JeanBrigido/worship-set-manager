import type { AtomProgress, Attempt, MasterySpec } from './types';

/**
 * When each skill comes back for review: a half-life model, a light cousin of
 * FSRS and half-life regression.
 *
 * Each atom has a half-life in days: how long until the chance of recalling
 * it falls to one half. Recall is predicted as 2^(-days since practice / half-life),
 * and a review is due when it would fall below TARGET_RECALL (0.9). A session
 * is graded again, hard, good or easy from right/wrong and speed (or tempo),
 * and the grade grows or shrinks the half-life. Pure, so it can be tested.
 */

export const DAY_MS = 86_400_000;
/** Reviews are due when predicted recall would fall below this. */
export const TARGET_RECALL = 0.9;
/** A newly introduced atom's half-life, in days. */
export const NEW_HALF_LIFE = 0.5;
export const MIN_HALF_LIFE = 0.2;
export const MAX_HALF_LIFE = 400;
/** Motor (guitar) skills decay slower, so their half-life grows faster. */
export const MOTOR_BONUS = 1.5;

export type Grade = 'again' | 'hard' | 'good' | 'easy';

/** Predicted recall now, 0..1. Never practiced counts as 0. */
export function recall(p: Pick<AtomProgress, 'halfLifeDays' | 'lastPracticedAt'>, now: number): number {
  if (!p.lastPracticedAt) return 0;
  const days = Math.max(0, now - p.lastPracticedAt) / DAY_MS;
  return 2 ** (-days / Math.max(MIN_HALF_LIFE, p.halfLifeDays));
}

/** Days from practice until recall reaches the target: -h·log2(0.9). */
export const intervalDays = (halfLifeDays: number) => -halfLifeDays * Math.log2(TARGET_RECALL);

/** The middle value, or null for an empty list. */
export function median(xs: readonly number[]): number | null {
  if (!xs.length) return null;
  const s = [...xs].sort((a, b) => a - b);
  const m = s.length >> 1;
  return s.length % 2 ? s[m]! : (s[m - 1]! + s[m]!) / 2;
}

/** The session's numbers for one atom: right share, median right-answer time, best right tempo. */
export function sessionStats(attempts: readonly Attempt[]) {
  const n = attempts.length;
  const right = attempts.filter((a) => a.correct);
  const timed = right.filter((a) => a.ms > 0).map((a) => a.ms);
  const bpms = right.filter((a) => typeof a.bpm === 'number').map((a) => a.bpm!);
  return {
    n,
    accuracy: n ? right.length / n : 0,
    medianMs: median(timed),
    timed: timed.length,
    bestBpm: bpms.length ? Math.max(...bpms) : null,
  };
}

/**
 * Grades one atom's attempts in a session (guided items left out).
 * Well under the accuracy target is again; under it, or right but slower than
 * the target time, or under the target tempo, is hard; at target is good;
 * near perfect and clearly quick (or above tempo) is easy.
 */
export function grade(attempts: readonly Attempt[], spec: MasterySpec): Grade {
  const real = attempts.filter((a) => !a.guided);
  if (!real.length) return 'hard';
  const s = sessionStats(real);
  if (s.accuracy < Math.min(spec.accuracy - 0.2, 0.75)) return 'again';
  if (s.accuracy < spec.accuracy) return 'hard';
  const slow = spec.medianMs !== undefined && s.medianMs !== null && s.medianMs > spec.medianMs;
  const underTempo = spec.bpm !== undefined && (s.bestBpm === null || s.bestBpm < spec.bpm);
  if (slow || underTempo) return 'hard';
  const quick = spec.medianMs === undefined || (s.medianMs !== null && s.medianMs <= spec.medianMs * 0.75);
  const fast = spec.bpm === undefined || (s.bestBpm !== null && s.bestBpm >= spec.bpm * 1.1);
  return s.accuracy >= Math.max(0.95, spec.accuracy) && quick && fast ? 'easy' : 'good';
}

const GROWTH: Record<Grade, number> = { again: 0.4, hard: 1.2, good: 2.2, easy: 3 };
const DIFFICULTY_STEP: Record<Grade, number> = { again: 1.5, hard: 0.5, good: -0.2, easy: -0.8 };

export interface RescheduleOptions {
  /** A guitar (motor) skill: grows longer. */
  motor?: boolean;
}

const clamp = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x));

/**
 * The atom's next half-life, difficulty and due time after a graded session.
 * Good and easy multiply the half-life (scaled down for hard atoms, up for easy
 * ones, and by 1.5 for guitar skills); hard grows it a little; again cuts it to
 * 40%. Practicing again well before the review was due earns less growth, so
 * several sessions in one day don't stretch the schedule.
 */
export function reschedule(p: AtomProgress, g: Grade, now: number, opts: RescheduleOptions = {}): AtomProgress {
  const h = Math.max(MIN_HALF_LIFE, p.halfLifeDays || NEW_HALF_LIFE);
  let next: number;
  if (g === 'again') {
    next = h * GROWTH.again;
  } else {
    // Difficulty 1 grows ~25% more, difficulty 10 ~30% less.
    const ease = 1 + (5 - p.difficulty) * 0.06;
    let growth = 1 + (GROWTH[g] - 1) * ease;
    if (opts.motor && g !== 'hard') growth *= MOTOR_BONUS;
    // Early practice (recall still high) counts for less.
    const elapsed = p.lastPracticedAt ? Math.max(0, now - p.lastPracticedAt) / DAY_MS : intervalDays(h);
    const spacing = clamp(elapsed / intervalDays(h), 0.25, 1);
    next = h * (1 + (growth - 1) * spacing);
  }
  const halfLifeDays = clamp(next, MIN_HALF_LIFE, MAX_HALF_LIFE);
  return {
    ...p,
    halfLifeDays,
    difficulty: clamp(p.difficulty + DIFFICULTY_STEP[g], 1, 10),
    lastPracticedAt: now,
    dueAt: now + Math.round(intervalDays(halfLifeDays) * DAY_MS),
  };
}

/** Due time for a half-life starting now, without a grade (introduction, placement). */
export const dueFrom = (halfLifeDays: number, now: number) => now + Math.round(intervalDays(halfLifeDays) * DAY_MS);

// ------------------------------------------------------------------ dates

const pad = (n: number) => String(n).padStart(2, '0');

/** The local date 'YYYY-MM-DD' of an epoch time. */
export function dayKey(ms: number): string {
  const d = new Date(ms);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** Whole days from date a to date b ('YYYY-MM-DD'), DST-proof. */
export function daysBetween(a: string, b: string): number {
  const t = (s: string) => {
    const [y, m, d] = s.split('-').map(Number);
    return Date.UTC(y!, (m ?? 1) - 1, d ?? 1);
  };
  return Math.round((t(b) - t(a)) / DAY_MS);
}
