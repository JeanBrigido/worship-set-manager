import { COLD_AFTER_MS, DEFAULT_GUIDED, applySession, atLeast, blameWeakest, compactSpine, countedTargetDays, minItems } from './mastery';
import { CARDS_PER_SESSION, CARD_S, dueCards } from './cards';
import { dayKey, recall } from './schedule';
import type { AtomDef, AtomProgress, Attempt, SessionPart, SessionPlan, SessionResult, SpineData, StageDef } from './types';
import { currentStage, gateAtoms, lookup, nextNewAtoms, stageStatus } from './unlock';

/** Some rung is played on the guitar (play it, hear then play, in a song). */
const playsGuitar = (a: AtomDef) => a.rungs.some((r) => r === 4 || r === 6 || r === 7);

/**
 * A day's session, 20 to 40 minutes, in five parts:
 * 1. reviews: skills that are due, most overdue first (lowest predicted recall), 5 to 8 minutes
 * 2. new: one new skill (two in 40 minutes), its teach step, guided items, then blocked items
 * 3. mixed: the new skill with 2 or 3 practicing skills of the same stage, interleaved;
 *    it takes the time left, and each skill gets enough items for a day at target when it fits
 * 4. song: the stage's song step once it's open, or a loop for a hands or rhythm skill (guitar only)
 * 5. cold: 1 or 2 fluent or mastered skills left alone for 14 days or more, picked by the date
 *
 * Without the guitar, guitar skills and the song wait and the plan says so.
 * `finishSession` applies a finished session's attempts. Pure, so it can be tested.
 */

/** Reviews plus cold checks never take more than this share of a session. */
export const MAX_REVIEW_SHARE = 0.4;

export const PHONE_ITEM_S = 20;
export const GUITAR_ITEM_S = 60;
/** The teach step before a new skill's guided items. */
export const TEACH_S = 90;
export const SONG_ITEM_S = 120;
export const REVIEW_ITEMS = { phone: 5, guitar: 2 } as const;
export const COLD_ITEMS = { phone: 10, guitar: 2 } as const;
const MIN_MIXED_S = 4 * 60;
export const RECENT_QUESTIONS_KEEP = 60;

const itemS = (a: AtomDef) => (a.guitar ? GUITAR_ITEM_S : PHONE_ITEM_S);
const clamp = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x));
/** Skill titles for a part's second line. Some titles hold commas, so they're split with semicolons. */
const titles = (as: readonly AtomDef[]) => as.map((a) => a.title).join('; ');
const NUMBER_WORDS = ['No', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight'];

/** A small seeded random generator (mulberry32), seeded from a string such as the date. */
export function seeded(seed: string): () => number {
  let h = 1779033703 ^ seed.length;
  for (let i = 0; i < seed.length; i++) {
    h = Math.imul(h ^ seed.charCodeAt(i), 3432918353);
    h = (h << 13) | (h >>> 19);
  }
  let a = h >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export interface PlanInput {
  data: SpineData;
  atoms: readonly AtomDef[];
  stages: readonly StageDef[];
  now: number;
  /** 20, 30 or 40. Default 30. */
  minutes?: number;
  guitar: boolean;
  /** The local date; default from `now`. */
  localDate?: string;
}

const part = (
  kind: SessionPart['kind'],
  title: string,
  sub: string,
  minutes: number,
  as: readonly AtomDef[],
  perAtom: Record<string, number> | undefined,
  items: number,
  phone = as.every((a) => !a.guitar),
): SessionPart => ({ kind, title, sub, minutes, atoms: as.map((a) => a.id), phone, items, ...(perAtom ? { perAtom } : {}) });

const sum = (r: Record<string, number>) => Object.values(r).reduce((s, n) => s + n, 0);

export function planSession(input: PlanInput): SessionPlan {
  const { data, atoms, stages, now, guitar } = input;
  const minutes = input.minutes ?? 30;
  const date = input.localDate ?? dayKey(now);
  const usable = atoms.filter((a) => guitar || !a.guitar);
  const prog = (a: AtomDef): AtomProgress | undefined => data.atoms[a.id];
  const stage = stages.length ? currentStage(data, stages, atoms) : null;
  const stageId = stage?.id ?? 0;
  const total = minutes * 60;
  let left = total;

  // Cold checks: fluent skills (the step to Mastered) first, then mastered ones in a dated shuffle.
  const restedLong = (a: AtomDef) => {
    const p = prog(a);
    return !!p && atLeast(p.state, 'fluent') && !!p.lastPracticedAt && now - p.lastPracticedAt >= COLD_AFTER_MS;
  };
  const rng = seeded(date);
  const fluentRested = usable.filter((a) => restedLong(a) && prog(a)!.state === 'fluent').sort((a, b) => prog(a)!.lastPracticedAt - prog(b)!.lastPracticedAt);
  const masteredRested = usable
    .filter((a) => restedLong(a) && prog(a)!.state === 'mastered')
    .map((a) => ({ a, r: rng() }))
    .sort((x, y) => x.r - y.r)
    .map((x) => x.a);
  const coldPool = [...fluentRested, ...masteredRested];

  // New skills.
  const fresh = nextNewAtoms(data, atoms, minutes >= 40 ? 2 : 1, { guitar, stage: stage ? stageId : undefined });
  const newS = fresh.length ? (minutes >= 40 ? 10 : minutes >= 30 ? 8 : 6) * 60 : 0;

  // Practicing skills that still need days at target, nearest the new skill's (or current) stage first.
  const focusStage = fresh[0]?.stage ?? stageId;
  const focusPool = usable
    .filter((a) => prog(a)?.state === 'practicing' && !coldPool.includes(a))
    .sort((a, b) => {
      const da = Math.abs(a.stage - focusStage);
      const db = Math.abs(b.stage - focusStage);
      const dueA = prog(a)!.dueAt <= now ? 0 : 1;
      const dueB = prog(b)!.dueAt <= now ? 0 : 1;
      return da - db || dueA - dueB || prog(a)!.lastPracticedAt - prog(b)!.lastPracticedAt;
    });
  const focus = focusPool.slice(0, minutes >= 30 ? 3 : 2);

  // Reviews: due, not already in the mixed part, lowest recall first, up to 5–8 minutes.
  const due = usable
    .filter((a) => {
      const p = prog(a);
      return !!p && atLeast(p.state, 'practicing') && p.dueAt <= now && !focus.includes(a) && !coldPool.includes(a);
    })
    .sort((a, b) => recall(prog(a)!, now) - recall(prog(b)!, now) || prog(a)!.dueAt - prog(b)!.dueAt);
  const reviewCap = clamp(Math.round(minutes * 0.25), 5, 8) * 60;
  const reviewItems = (a: AtomDef) => (a.guitar ? REVIEW_ITEMS.guitar : REVIEW_ITEMS.phone);
  const reviews: AtomDef[] = [];
  let reviewS = 0;
  for (const a of due) {
    const s = reviewItems(a) * itemS(a);
    if (reviewS + s > reviewCap) continue;
    reviews.push(a);
    reviewS += s;
  }
  const reviewMin = Math.ceil(reviewS / 60);
  left -= reviewMin * 60;

  const newAtoms = left >= newS ? fresh : [];
  const newMin = newAtoms.length ? newS / 60 : 0;
  left -= newMin * 60;

  const coldItems = (a: AtomDef) => (a.guitar ? COLD_ITEMS.guitar : COLD_ITEMS.phone);
  const cold: AtomDef[] = [];
  let coldS = 0;
  for (const a of coldPool) {
    if (cold.length >= (minutes >= 40 ? 2 : 1)) break;
    const s = coldItems(a) * itemS(a);
    if (left - Math.ceil((coldS + s) / 60) * 60 < MIN_MIXED_S) continue;
    cold.push(a);
    coldS += s;
  }
  const coldMin = Math.ceil(coldS / 60);
  left -= coldMin * 60;

  // Memory cards: due flip cards, 2 to 4 minutes, inside the 40% for reviews.
  const cards = cardsPart(data, atoms, now, Math.min(MAX_CARD_MIN, Math.floor(minutes * MAX_REVIEW_SHARE) - reviewMin - coldMin, Math.floor((left - MIN_MIXED_S) / 60)));
  if (cards) left -= cards.minutes * 60;

  // Song step, or a loop for a hands or rhythm skill.
  let song: SessionPart | null = null;
  if (guitar && stage) {
    const st = stageStatus(stage, data, atoms);
    const players = gateAtoms(stage, atoms).filter((a) => playsGuitar(a) && (a.track === 'hands' || a.track === 'rhythm'));
    if (stage.song && st.songOpen && !st.songPassed) {
      const items = stage.song.keys.length;
      const m = Math.ceil((items * SONG_ITEM_S) / 60);
      if (left - m * 60 >= MIN_MIXED_S)
        song = part('song', stage.song.title, `In ${stage.song.keys.join(' and ')}, ${stage.song.play}`, m, players, undefined, items, false);
    } else {
      const loopable = usable
        .filter((a) => playsGuitar(a) && (a.track === 'hands' || a.track === 'rhythm') && atLeast(prog(a)?.state, 'practicing') && !prog(a)!.songPassedAt)
        .sort((a, b) => Math.abs(a.stage - stageId) - Math.abs(b.stage - stageId));
      const a = loopable[0];
      const m = Math.ceil((2 * SONG_ITEM_S) / 60);
      if (a && left - m * 60 >= MIN_MIXED_S) song = part('song', 'Loop it in a song', a.title, m, [a], undefined, 2, false);
    }
  }
  if (song) left -= song.minutes * 60;

  // Mixed: the new skills and the practicing ones, each topped up toward a day at target.
  const newPer: Record<string, number> = {};
  for (const a of newAtoms) {
    const s = (newMin * 60) / newAtoms.length;
    newPer[a.id] = Math.max(a.teach.guided ?? DEFAULT_GUIDED, Math.floor((s - TEACH_S) / itemS(a)));
  }
  const mixedAtoms = [...newAtoms, ...focus];
  const mixedPer: Record<string, number> = {};
  let mixedS = Math.max(0, left);
  for (const a of mixedAtoms) {
    const already = newPer[a.id] !== undefined ? newPer[a.id]! - (a.teach.guided ?? DEFAULT_GUIDED) : 0;
    const take = Math.min(Math.max(0, minItems(a) - already), Math.floor(mixedS / itemS(a)));
    if (take > 0) {
      mixedPer[a.id] = take;
      mixedS -= take * itemS(a);
    }
  }
  for (let added = true; added; ) {
    added = false;
    for (const a of mixedAtoms) {
      if (mixedS < itemS(a)) continue;
      mixedPer[a.id] = (mixedPer[a.id] ?? 0) + 1;
      mixedS -= itemS(a);
      added = true;
    }
  }
  const mixedList = mixedAtoms.filter((a) => mixedPer[a.id]);
  const mixedMin = mixedList.length ? Math.floor(left / 60) : 0;

  // Nothing to mix: the spare time goes to more of the due reviews.
  let reviewMinutes = reviewMin;
  if (!mixedList.length) {
    // Reviews and cold checks stay at or under 40% of the session; the rest is left unplanned.
    let spare = Math.min(left, Math.max(0, minutes * 60 * MAX_REVIEW_SHARE - reviewS - coldS - (cards?.minutes ?? 0) * 60));
    for (const a of due) {
      const s = reviewItems(a) * itemS(a);
      if (reviews.includes(a) || s > spare) continue;
      reviews.push(a);
      spare -= s;
      reviewS += s;
    }
    reviewMinutes = Math.min(reviewMin + Math.floor(left / 60), Math.ceil(reviewS / 60), Math.floor(minutes * MAX_REVIEW_SHARE) - (cards?.minutes ?? 0) - coldMin);
  }

  const parts: SessionPart[] = [];
  if (cards) parts.push(cards);
  if (reviews.length) {
    const per = Object.fromEntries(reviews.map((a) => [a.id, reviewItems(a)]));
    parts.push(part('review', `Reviews, ${reviews.length} due`, titles(reviews), reviewMinutes, reviews, per, sum(per)));
  }
  if (newAtoms.length) {
    const word = NUMBER_WORDS[newAtoms.length] ?? String(newAtoms.length);
    const one = newAtoms.length === 1 ? newAtoms[0]! : null;
    const title = one ? `New: ${one.title}` : `${word} new skills`;
    const sub = one ? `Teach step, then ${one.teach.guided ?? DEFAULT_GUIDED} questions` : titles(newAtoms);
    parts.push(part('new', title, sub, newMin, newAtoms, newPer, sum(newPer)));
  }
  if (mixedList.length && mixedMin > 0) {
    const per = Object.fromEntries(mixedList.map((a) => [a.id, mixedPer[a.id]!]));
    parts.push(part('mixed', 'Mixed practice', titles(mixedList), mixedMin, mixedList, per, sum(per)));
  }
  if (song) parts.push(song);
  if (cold.length) {
    const per = Object.fromEntries(cold.map((a) => [a.id, coldItems(a)]));
    parts.push(part('cold', 'Cold check', titles(cold), coldMin, cold, per, sum(per)));
  }

  const plan: SessionPlan = { date, minutes, guitar, parts };
  if (!guitar) {
    const waiting = atoms.filter((a) => {
      const p = data.atoms[a.id];
      return a.guitar && !!p && atLeast(p.state, 'practicing') && p.dueAt <= now;
    }).length;
    plan.dropped = waiting
      ? `No guitar today, so ${waiting} guitar skill${waiting > 1 ? 's' : ''} and the song step wait for next time.`
      : 'No guitar today, so guitar skills and the song step wait for next time.';
  }
  return plan;
}

/** Longest a cards part runs. */
export const MAX_CARD_MIN = 4;

/** A part with the due flip cards, fit in `maxMin` minutes (at least 2), or null. */
export function cardsPart(data: SpineData, atoms: readonly AtomDef[], now: number, maxMin: number): SessionPart | null {
  if (maxMin < 2) return null;
  const list = dueCards(data, atoms, now, Math.min(CARDS_PER_SESSION, Math.floor((maxMin * 60) / CARD_S)));
  if (!list.length) return null;
  const decks = Array.from(new Set(list.map((c) => c.deck)));
  const ids = Array.from(new Set(list.map((c) => c.atomId)));
  return {
    kind: 'cards',
    title: 'Memory cards',
    sub: decks.join('; '),
    minutes: Math.max(2, Math.ceil((list.length * CARD_S) / 60)),
    atoms: ids,
    phone: true,
    items: list.length,
    cards: list.map((c) => c.id),
  };
}

// ------------------------------------------------------------------ finishing

export interface FinishInput {
  data: SpineData;
  atoms: readonly AtomDef[];
  attempts: readonly Attempt[];
  now: number;
  /** Minutes spent, for the day log. */
  minutes: number;
  localDate?: string;
  /** Song steps passed outside the attempts, e.g. from the song screen. */
  songsPassed?: { id: string; key: string }[];
}

/** A session this much slower than the best median shows as fading. */
export const FADING_SLOWDOWN = 1.2;
/** Misses blamed on one prerequisite in a session before it's brought forward for review. */
const BLAME_TO_REVIEW = 2;

/**
 * Applies a finished session: every atom's attempts through `applySession`,
 * plus the day log, songs passed, the recent-question window, blame for
 * composite misses (the weakest prerequisite comes up for review), and the
 * debrief's lists.
 */
export function finishSession(input: FinishInput): { data: SpineData; result: SessionResult } {
  const { data, atoms, attempts, now, minutes } = input;
  const date = input.localDate ?? dayKey(now);
  const atomsById = lookup(atoms);
  const byAtom = new Map<string, Attempt[]>();
  for (const a of attempts) {
    if (!atomsById(a.atomId)) continue;
    byAtom.set(a.atomId, [...(byAtom.get(a.atomId) ?? []), a]);
  }

  const next: Record<string, AtomProgress> = { ...data.atoms };
  const result: SessionResult = { minutes, moved: [], targetHit: [], reviews: [], fading: [] };
  for (const [id, list] of Array.from(byAtom.entries())) {
    const atom = atomsById(id)!;
    const before = data.atoms[id];
    const out = applySession(before, atom, list, now, date);
    next[id] = out.next;
    if (out.moved) result.moved.push({ atomId: id, ...out.moved });
    if (out.targetHit) result.targetHit.push({ atomId: id, days: countedTargetDays(out.next).length });
    if (out.reviewPassed !== undefined) result.reviews.push({ atomId: id, passed: out.reviewPassed, nextDueAt: out.next.dueAt });
    if (out.reviewPassed === false) result.fading.push({ atomId: id, why: 'Missed its review', dueAt: out.next.dueAt });
    else if (out.sessionMedianMs !== undefined && before?.bestMedianMs !== undefined && out.sessionMedianMs >= before.bestMedianMs * FADING_SLOWDOWN)
      result.fading.push({ atomId: id, why: 'Slower than your best', dueAt: out.next.dueAt });
  }

  // Blame composite misses on the weakest prerequisite.
  const blamed: Record<string, number> = {};
  for (const a of attempts) {
    const atom = atomsById(a.atomId);
    if (a.correct || a.guided || a.pretest || !atom?.prereqs.length) continue;
    const id = blameWeakest(atom, a, next, atomsById, now);
    if (id) blamed[id] = (blamed[id] ?? 0) + 1;
  }
  for (const [id, n] of Object.entries(blamed)) {
    const p = next[id];
    if (n < BLAME_TO_REVIEW || !p || !atLeast(p.state, 'practicing') || p.dueAt <= now) continue;
    next[id] = { ...p, dueAt: now, updatedAt: now };
    if (!result.fading.some((f) => f.atomId === id)) result.fading.push({ atomId: id, why: 'Missed inside a bigger skill', dueAt: now });
  }

  // Songs passed.
  const songs = { ...data.songs };
  const passed = [...(input.songsPassed ?? [])];
  for (const a of attempts) if (a.inSong && a.correct && typeof a.params.song === 'string' && typeof a.params.key === 'string') passed.push({ id: a.params.song, key: a.params.key });
  for (const s of passed) {
    const was = songs[s.id];
    songs[s.id] = { keys: was?.keys.includes(s.key) ? was.keys : [...(was?.keys ?? []), s.key], at: now };
  }

  const recentQuestions = [...data.recentQuestions, ...attempts.filter((a) => !a.guided).map((a) => a.questionId)].slice(-RECENT_QUESTIONS_KEEP);
  const days = { ...data.days, [date]: (data.days[date] ?? 0) + minutes };
  return {
    data: compactSpine({ ...data, atoms: next, songs, days, recentQuestions, updatedAt: now }),
    result,
  };
}
