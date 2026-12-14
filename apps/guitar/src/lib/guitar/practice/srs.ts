/**
 * Spaced repetition for quick drills (Leitner boxes).
 *
 * Every drill item sits in a box. A quick right answer moves it up a box, so
 * it comes back later; a slow right answer keeps it where it is; a wrong
 * answer sends it back to box 0, so it returns within the minute. New items
 * are introduced a few at a time, so there are never too many half-learned
 * ones at once.
 */

export interface ItemStat {
  id: string;
  box: number;
  /** Epoch ms when the item is next due. */
  due: number;
  seen: number;
  correct: number;
  /** Moving average of correct-answer times. */
  avgMs: number | null;
  last: number;
}

const MIN = 60_000;
const HOUR = 60 * MIN;
const DAY = 24 * HOUR;

/** How long each box waits before the item is due again. */
export const BOX_WAIT_MS: readonly number[] = [20_000, 2 * MIN, 10 * MIN, HOUR, DAY, 3 * DAY, 7 * DAY];
export const MAX_BOX = BOX_WAIT_MS.length - 1;
/** Box at which an item counts as learned. */
export const LEARNED_BOX = 3;
/** Slower than this and a right answer doesn't move the item up. */
export const SLOW_MS = 5000;

export function newStat(id: string): ItemStat {
  return { id, box: 0, due: 0, seen: 0, correct: 0, avgMs: null, last: 0 };
}

export function review(prev: ItemStat | undefined, id: string, r: { correct: boolean; ms: number; now: number }): ItemStat {
  const s = prev ?? newStat(id);
  const box = !r.correct ? 0 : r.ms <= SLOW_MS ? Math.min(MAX_BOX, s.box + 1) : Math.max(1, s.box);
  const avgMs = !r.correct ? s.avgMs : s.avgMs === null ? r.ms : Math.round(s.avgMs * 0.7 + r.ms * 0.3);
  return {
    id,
    box,
    due: r.now + BOX_WAIT_MS[box]!,
    seen: s.seen + 1,
    correct: s.correct + (r.correct ? 1 : 0),
    avgMs,
    last: r.now,
  };
}

export interface PickOptions {
  rng?: () => number;
  /** Don't ask the same item twice in a row, if there is any other choice. */
  avoid?: string;
  /** At most this many seen-but-not-learned items before new ones are held back. */
  maxLearning?: number;
}

function weighted<T>(items: T[], weight: (t: T) => number, rng: () => number): T {
  const total = items.reduce((sum, t) => sum + weight(t), 0);
  let r = rng() * total;
  for (const t of items) {
    r -= weight(t);
    if (r < 0) return t;
  }
  return items[items.length - 1]!;
}

/** The next item to ask. `ids` is the drill's pool, in teaching order. */
export function pickNext(ids: readonly string[], stats: Record<string, ItemStat | undefined>, now: number, opts: PickOptions = {}): string {
  const { rng = Math.random, avoid, maxLearning = 5 } = opts;
  if (!ids.length) throw new Error('Empty drill');
  const pool = ids.length > 1 && avoid ? ids.filter((id) => id !== avoid) : [...ids];

  const seen = pool.filter((id) => (stats[id]?.seen ?? 0) > 0);
  const due = seen.filter((id) => stats[id]!.due <= now);
  if (due.length) return weighted(due, (id) => (MAX_BOX + 1 - stats[id]!.box) ** 2, rng);

  const learning = ids.filter((id) => (stats[id]?.seen ?? 0) > 0 && stats[id]!.box < LEARNED_BOX).length;
  const unseen = pool.filter((id) => !stats[id]?.seen);
  if (unseen.length && learning < maxLearning) {
    // Introduce new items roughly in teaching order, with a little variety.
    const window = unseen.slice(0, 3);
    return window[Math.floor(rng() * window.length)]!;
  }

  // Nothing due: practice ahead, soonest-due first, weaker items favored.
  const ahead = (seen.length ? seen : pool).slice().sort((a, b) => (stats[a]?.due ?? 0) - (stats[b]?.due ?? 0));
  return weighted(ahead.slice(0, 4), (id) => MAX_BOX + 1 - (stats[id]?.box ?? 0), rng);
}

/** Share of the pool that is learned (box ≥ 3), 0..1. */
export function mastery(ids: readonly string[], stats: Record<string, ItemStat | undefined>): number {
  if (!ids.length) return 0;
  return ids.filter((id) => (stats[id]?.box ?? 0) >= LEARNED_BOX).length / ids.length;
}

/** The items most often missed or slowest, for "your weak spots". */
export function weakest(ids: readonly string[], stats: Record<string, ItemStat | undefined>, n = 3): string[] {
  const score = (s: ItemStat) => (s.seen - s.correct) / s.seen + (s.avgMs ?? SLOW_MS) / (SLOW_MS * 4);
  return ids
    .map((id) => stats[id])
    .filter((s): s is ItemStat => !!s && s.seen >= 2)
    .sort((a, b) => score(b) - score(a))
    .slice(0, n)
    .map((s) => s.id);
}
