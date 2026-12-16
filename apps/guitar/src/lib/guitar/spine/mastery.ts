import { DAY_MS, type Grade, NEW_HALF_LIFE, dayKey, daysBetween, dueFrom, grade, recall, reschedule, sessionStats } from './schedule';
import { type AtomDef, type AtomProgress, type Attempt, type SpineData, type StoredState, proofRungs } from './types';

/**
 * What a session does to one skill: its stats, its state and its schedule.
 *
 * States move Introduced -> Practicing -> Fluent -> Mastered:
 * - Introduced: the teach step is done and its guided items are right (5 by default).
 * - Practicing: introduced, and practiced for real (not guided) once.
 * - A day at target: in one session, enough real items (20, or 4 for guitar
 *   skills) at the accuracy target, with the median right time under the target
 *   (or the target tempo reached).
 * - Fluent: target met on 3 different days with a gap of 2 days or more between
 *   two of them, a production rung passed in a target session (recognition
 *   alone never counts), and a transfer item right.
 * - Mastered: fluent, then a cold check right after 14 days or more without
 *   practice (90%+, time within 1.25x the target), plus an in-song check
 *   (theory and ear skills don't need the song).
 * - Back to Practicing: two failed reviews in a row, or a session 30% slower
 *   than the best (cold checks aside). Only target days after that count again.
 *
 * Pure, so it can be tested.
 */

export const STATE_RANK: Record<StoredState, number> = { new: 0, introduced: 1, practicing: 2, fluent: 3, mastered: 4 };
export const atLeast = (s: StoredState | undefined, min: StoredState) => STATE_RANK[s ?? 'new'] >= STATE_RANK[min];

export const DEFAULT_GUIDED = 5;
export const DEFAULT_MIN_ITEMS = 20;
export const DEFAULT_MIN_ITEMS_GUITAR = 4;
/** Quick-check questions before a lesson; all right skips it. */
export const PRETEST_ITEMS = 3;
/** Days until a missed cold check is checked again. */
export const RECHECK_DAYS = 2;
export const FLUENT_DAYS = 3;
export const SPACING_GAP_DAYS = 2;
/** Days at target, practised without a gap, that also show the skill holds. */
export const DAILY_DAYS = 5;
export const COLD_AFTER_MS = 14 * DAY_MS;
export const SLOWDOWN_DEMOTE = 1.3;
export const RECENT_MS_KEEP = 30;
export const HISTORY_KEEP = 12;
export const TARGET_DAYS_KEEP = 12;
export const PARAM_MISSES_KEEP = 24;
/** Fewest timed right answers in a session for its median to count as a speed baseline. */
export const MIN_TIMED_FOR_MEDIAN = 5;

/** Items needed in one session for a day at target. */
export const minItems = (atom: AtomDef) => atom.spec.minItems ?? (atom.guitar ? DEFAULT_MIN_ITEMS_GUITAR : DEFAULT_MIN_ITEMS);

/** Theory and ear skills are mastered without the song check. */
export const needsSong = (atom: AtomDef) => atom.track === 'hands' || atom.track === 'rhythm';

export function newProgress(id: string, now: number): AtomProgress {
  return {
    id,
    state: 'new',
    seen: 0,
    correct: 0,
    recentMs: [],
    targetDays: [],
    productionPassed: false,
    halfLifeDays: NEW_HALF_LIFE,
    difficulty: 5,
    lastPracticedAt: 0,
    dueAt: now,
    failStreak: 0,
    confusions: {},
    paramMisses: {},
    history: [],
    updatedAt: now,
  };
}

export function emptySpine(now = 0): SpineData {
  return { v: 1, atoms: {}, recentQuestions: [], songs: {}, days: {}, updatedAt: now };
}

/** Target days that count: those after the last demotion, oldest first. */
export function countedTargetDays(p: Pick<AtomProgress, 'targetDays' | 'demotedAt'>): string[] {
  const after = p.demotedAt ? dayKey(p.demotedAt) : '';
  return [...p.targetDays].filter((d) => d > after).sort();
}

/**
 * Enough target days, with one gap of 2 days or more between two in a row, or
 * 5 days at target in all (someone who practises daily never leaves a gap).
 */
export function spacedEnough(days: readonly string[]): boolean {
  if (days.length < FLUENT_DAYS) return false;
  if (days.length >= DAILY_DAYS) return true;
  for (let i = 1; i < days.length; i++) if (daysBetween(days[i - 1]!, days[i]!) >= SPACING_GAP_DAYS) return true;
  return false;
}

/** Ready for Fluent: spaced target days, a production rung passed, a transfer item right. */
export const fluentReady = (p: AtomProgress) => spacedEnough(countedTargetDays(p)) && p.productionPassed && !!p.transferPassedAt;

export interface SessionOutcome {
  next: AtomProgress;
  moved?: { from: StoredState; to: StoredState; why: string };
  /** The session counted a day at target. */
  targetHit: boolean;
  /** Set when the session was a review (the atom was due, or a cold check). */
  reviewPassed?: boolean;
  /** The session's grade, when there were real items. */
  grade?: Grade;
  /** Median right-answer time this session, when there were enough timed answers. */
  sessionMedianMs?: number;
}

const pushHistory = (p: AtomProgress, at: number, from: StoredState, to: StoredState, why: string) =>
  [...p.history, { at, from, to, why }].slice(-HISTORY_KEEP);

/** Keeps the most-missed params only, so the record stays small. */
function capMisses(m: Record<string, number>): Record<string, number> {
  const entries = Object.entries(m);
  if (entries.length <= PARAM_MISSES_KEEP) return m;
  return Object.fromEntries(entries.sort((a, b) => b[1] - a[1]).slice(0, PARAM_MISSES_KEEP));
}

/**
 * Applies one session's attempts at one atom. `localDate` is the session's
 * local date ('YYYY-MM-DD'), used for target days.
 */
export function applySession(
  prev: AtomProgress | undefined,
  atom: AtomDef,
  attempts: readonly Attempt[],
  now: number,
  localDate: string,
): SessionOutcome {
  const before = prev ?? newProgress(atom.id, now);
  let p: AtomProgress = {
    ...before,
    recentMs: [...before.recentMs],
    targetDays: [...before.targetDays],
    confusions: { ...before.confusions },
    paramMisses: { ...before.paramMisses },
    history: [...before.history],
  };
  const from = before.state;
  let why = '';
  const move = (to: StoredState, reason: string) => {
    if (to === p.state) return;
    p.history = pushHistory(p, now, p.state, to, reason);
    p.state = to;
    why = reason;
  };

  const mine = attempts.filter((a) => a.atomId === atom.id);
  const guided = mine.filter((a) => a.guided && !a.pretest);
  const pretest = mine.filter((a) => a.pretest);
  const real = mine.filter((a) => !a.guided && !a.pretest);
  const spec = atom.spec;

  // Introduced: the quick check all right (the lesson is skipped), or the teach step and its guided items.
  const guidedNeed = atom.teach.guided ?? DEFAULT_GUIDED;
  if (p.state === 'new' && pretest.length >= PRETEST_ITEMS && pretest.every((a) => a.correct)) {
    p.introducedAt = now;
    move('introduced', `Knew it already: ${pretest.length} of ${pretest.length} on the quick check`);
  } else if (p.state === 'new' && guided.filter((a) => a.correct).length >= guidedNeed) {
    p.introducedAt = now;
    move('introduced', `Teach step done, ${guidedNeed} guided right`);
  }
  // Practicing: the first real practice after the introduction.
  if (p.state === 'introduced' && real.length) move('practicing', 'First real practice');

  // Stats.
  p.seen += real.length;
  for (const a of real) {
    if (a.correct) {
      p.correct++;
      if (a.ms > 0) p.recentMs.push(a.ms);
    } else {
      if (a.confusion) p.confusions[a.confusion] = (p.confusions[a.confusion] ?? 0) + 1;
      for (const [k, v] of Object.entries(a.params)) p.paramMisses[`${k}:${v}`] = (p.paramMisses[`${k}:${v}`] ?? 0) + 1;
    }
  }
  p.recentMs = p.recentMs.slice(-RECENT_MS_KEEP);
  p.paramMisses = capMisses(p.paramMisses);

  const s = sessionStats(real);
  const sessionMedianMs = s.timed >= MIN_TIMED_FOR_MEDIAN && s.medianMs !== null ? s.medianMs : undefined;

  // A day at target.
  const speedOk = spec.medianMs === undefined || (s.medianMs !== null && s.medianMs <= spec.medianMs);
  const tempoOk = spec.bpm === undefined || (s.bestBpm !== null && s.bestBpm >= spec.bpm);
  const targetHit = atLeast(p.state, 'practicing') && real.length >= minItems(atom) && s.accuracy >= spec.accuracy && speedOk && tempoOk;
  if (targetHit) {
    if (!p.targetDays.includes(localDate)) p.targetDays = [...p.targetDays, localDate].sort().slice(-TARGET_DAYS_KEEP);
    if (real.some((a) => a.correct && proofRungs(atom).includes(a.rung))) p.productionPassed = true;
  }
  if (atLeast(p.state, 'practicing')) {
    if (real.some((a) => a.correct && a.transfer)) p.transferPassedAt = now;
    if (real.some((a) => a.correct && a.inSong)) p.songPassedAt = now;
  }

  // Grade and review outcome.
  const g = real.length ? grade(real, spec) : undefined;
  const cold = real.filter((a) => a.cold);
  const wasReview = atLeast(before.state, 'practicing') && (before.dueAt <= now || cold.length > 0);
  if (wasReview && g) p.failStreak = g === 'again' ? p.failStreak + 1 : 0;

  // Demotion of a fluent or mastered skill.
  let demoted = false;
  if (atLeast(p.state, 'fluent')) {
    // A cold check has its own time rule (1.25x the target), so the slowdown rule skips it.
    const slower =
      !cold.length && sessionMedianMs !== undefined && before.bestMedianMs !== undefined && sessionMedianMs >= before.bestMedianMs * SLOWDOWN_DEMOTE;
    if (p.failStreak >= 2 || slower) {
      move('practicing', p.failStreak >= 2 ? 'Two failed reviews in a row' : 'Much slower than your best');
      p.demotedAt = now;
      p.failStreak = 0;
      p.productionPassed = false;
      p.transferPassedAt = undefined;
      p.coldPassedAt = undefined;
      p.songPassedAt = undefined;
      demoted = true;
    }
  }

  // Fluent.
  if (!demoted && p.state === 'practicing' && fluentReady(p)) move('fluent', 'At target on 3 spaced days, made and moved');

  // Cold check: 14 days or more without practice, near perfect, near target time.
  if (!demoted && atLeast(p.state, 'fluent') && cold.length && before.lastPracticedAt && now - before.lastPracticedAt >= COLD_AFTER_MS) {
    const c = sessionStats(cold);
    const coldSpeed = spec.medianMs === undefined || (c.medianMs !== null && c.medianMs <= spec.medianMs * 1.25);
    const coldTempo = spec.bpm === undefined || (c.bestBpm !== null && c.bestBpm >= spec.bpm * 0.9);
    if (c.accuracy >= Math.max(0.9, spec.accuracy) && coldSpeed && coldTempo) p.coldPassedAt = now;
  }

  // Mastered.
  if (!demoted && p.state === 'fluent' && p.coldPassedAt && (p.songPassedAt || !needsSong(atom)))
    move('mastered', needsSong(atom) ? 'Cold check and song passed' : 'Cold check passed');

  // Baselines.
  if (sessionMedianMs !== undefined && (p.bestMedianMs === undefined || sessionMedianMs < p.bestMedianMs)) p.bestMedianMs = sessionMedianMs;
  if (s.bestBpm !== null && (p.bestBpm === undefined || s.bestBpm > p.bestBpm)) p.bestBpm = s.bestBpm;

  // Schedule.
  if (g) p = reschedule(p, g, now, { motor: atom.guitar });
  else if (guided.length || pretest.length) {
    p.lastPracticedAt = now;
    p.halfLifeDays = NEW_HALF_LIFE;
    p.dueAt = dueFrom(NEW_HALF_LIFE, now);
  }
  // A missed cold check isn't a demotion: the skill comes back for a re-check within two days.
  // Only a second miss in a row (failStreak) drops it to practicing.
  if (!demoted && cold.length && atLeast(before.state, 'fluent') && p.coldPassedAt !== now) {
    p.dueAt = Math.min(p.dueAt, now + RECHECK_DAYS * DAY_MS);
  }
  p.updatedAt = now;

  return {
    next: p,
    moved: p.state !== from ? { from, to: p.state, why } : undefined,
    targetHit,
    reviewPassed: wasReview && g ? g !== 'again' : undefined,
    grade: g,
    sessionMedianMs,
  };
}

const rankOf = (p: AtomProgress | undefined) => STATE_RANK[p?.state ?? 'new'];

/**
 * When a composite atom is missed, which prerequisite to blame: the one with
 * the lowest predicted recall, then the lowest state. Undefined when the atom
 * has no known prerequisites.
 */
export function blameWeakest(
  atom: AtomDef,
  _wrong: Attempt,
  progress: Readonly<Record<string, AtomProgress | undefined>>,
  atomsById: (id: string) => AtomDef | undefined,
  now: number = _wrong.at,
): string | undefined {
  const prereqs = atom.prereqs.filter((id) => atomsById(id));
  if (!prereqs.length) return undefined;
  const score = (id: string) => {
    const p = progress[id];
    return { r: p ? recall(p, now) : 0, rank: rankOf(p) };
  };
  return [...prereqs].sort((a, b) => {
    const x = score(a);
    const y = score(b);
    return x.r - y.r || x.rank - y.rank;
  })[0];
}

/** Trims every list in the data to its cap, so the stored value stays small. */
export function compactSpine(data: SpineData, maxDays = 120, maxQuestions = 60): SpineData {
  const atoms: Record<string, AtomProgress> = {};
  for (const [id, p] of Object.entries(data.atoms)) {
    atoms[id] = {
      ...p,
      recentMs: p.recentMs.slice(-RECENT_MS_KEEP),
      targetDays: p.targetDays.slice(-TARGET_DAYS_KEEP),
      history: p.history.slice(-HISTORY_KEEP),
      paramMisses: capMisses(p.paramMisses),
    };
  }
  const days = Object.fromEntries(
    Object.entries(data.days)
      .sort((a, b) => (a[0] < b[0] ? -1 : 1))
      .slice(-maxDays),
  );
  return { ...data, atoms, days, recentQuestions: data.recentQuestions.slice(-maxQuestions) };
}

/**
 * Playing a skill inside a Sunday song counts as practising it: a clean loop
 * or run of a set song reschedules the guitar skills that song uses as a
 * good review (practised early, it counts for less, as any early review).
 * Only skills already practicing or better move; nothing is promoted.
 */
export function creditSongPlay(data: SpineData, atoms: readonly AtomDef[], atomIds: readonly string[], now: number): SpineData {
  let changed = false;
  const next = { ...data.atoms };
  for (const id of Array.from(new Set(atomIds))) {
    const atom = atoms.find((a) => a.id === id);
    const p = next[id];
    if (!atom || !atom.guitar || !p || !atLeast(p.state, 'practicing')) continue;
    next[id] = { ...reschedule(p, 'good', now, { motor: true }), updatedAt: now };
    changed = true;
  }
  return changed ? { ...data, atoms: next, updatedAt: now } : data;
}
