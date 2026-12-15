import { type RoadId, type Skill, roadSkills } from './roads';

/**
 * How far each skill has come, from its heard tries: the tempo ladder, when
 * it opens, when it's mastered and when it fades. Pure, so it can be tested.
 */

export interface SkillTry {
  at: number;
  bpm: number;
  /** Notes in time (tab) or clean goes of the pattern (strum). */
  score: number;
  of: number;
  need: number;
  clean: boolean;
  /** Strum slots or picked notes heard in time, for XP. */
  hits?: number;
  review?: boolean;
}

export const SKILL_TRIES_KEEP = 30;

/**
 * The last tries of a skill, plus its best clean go if that's older, so
 * mastery (a clean go at the target) never drops off the end. Used here and
 * by sync when two phones' tries are merged.
 */
export function keepTries<T extends { at: number; bpm?: number; clean?: boolean }>(list: readonly T[], keep = SKILL_TRIES_KEEP): T[] {
  const sorted = [...list].sort((a, b) => a.at - b.at);
  const last = sorted.slice(-keep);
  let best: T | null = null;
  for (const t of sorted) if (t.clean && (best === null || (t.bpm ?? 0) > (best.bpm ?? 0))) best = t;
  return best && !last.includes(best) ? [best, ...last.slice(1)] : last;
}

const DAY = 86_400_000;
/** A mastered skill left this long starts to fade. */
export const FADE_AFTER = 14 * DAY;
/** Then it loses this much a day, down to FADE_FLOOR. */
const FADE_PER_DAY = 1 / 60;
export const FADE_FLOOR = 0.5;

export type SkillStatus = 'later' | 'open' | 'mastered';

export interface SkillState {
  skill: Skill;
  status: SkillStatus;
  /** Fastest clean tempo, or null. */
  best: number | null;
  /** The tempo to play next. */
  next: number;
  /** 0 to 1: how far up the ladder, faded when it's been a while. */
  progress: number;
  /** When it was first clean at the target. */
  masteredAt: number | null;
  /** The last clean go at or above the review tempo. */
  lastClean: number | null;
  /** Mastered and left long enough to fade. */
  fading: boolean;
  tries: number;
}

/** A review starts a little under the target, so it's playable cold. */
/** When a skill was first clean at its target, or null. */
export const masteredAt = (skill: Skill, tries: readonly SkillTry[]) => firstMastered(skill, tries);

function firstMastered(skill: Skill, tries: readonly SkillTry[]): number | null {
  let at: number | null = null;
  for (const t of tries) if (t.clean && t.bpm >= skill.bpm.target && (at === null || t.at < at)) at = t.at;
  return at;
}

export const reviewBpm = (s: Skill) => Math.max(s.bpm.start, Math.round((s.bpm.target * 0.9) / 2) * 2);

/** Rounded down to the ladder's steps, so the next go is always a rung. */
const rung = (s: Skill, bpm: number) => Math.min(s.bpm.target, s.bpm.start + Math.floor((bpm - s.bpm.start) / s.bpm.step) * s.bpm.step);

export function skillState(skill: Skill, tries: readonly SkillTry[], now: number, open: boolean): SkillState {
  const clean = tries.filter((t) => t.clean);
  const best = clean.length ? Math.max(...clean.map((t) => t.bpm)) : null;
  const masteredAt = firstMastered(skill, tries);
  const review = reviewBpm(skill);
  const lastClean = clean.filter((t) => t.bpm >= review).reduce<number | null>((m, t) => (m === null || t.at > m ? t.at : m), null);

  let progress = 0;
  if (best !== null) {
    const span = skill.bpm.target - skill.bpm.start;
    progress = 0.25 + 0.75 * (span > 0 ? (rung(skill, best) - skill.bpm.start) / span : 1);
  } else if (tries.length) {
    const top = Math.max(...tries.map((t) => (t.need > 0 ? t.score / t.need : 0)));
    progress = 0.2 * Math.min(1, top);
  }

  let fading = false;
  if (masteredAt !== null) {
    progress = 1;
    const since = now - (lastClean ?? masteredAt);
    if (since > FADE_AFTER) {
      fading = true;
      progress = Math.max(FADE_FLOOR, 1 - ((since - FADE_AFTER) / DAY) * FADE_PER_DAY);
    }
  }

  const next = best === null ? skill.bpm.start : Math.min(skill.bpm.target, rung(skill, best) + skill.bpm.step);
  const status: SkillStatus = masteredAt !== null ? 'mastered' : open || tries.length ? 'open' : 'later';
  return { skill, status, best, next, progress, masteredAt, lastClean, fading, tries: tries.length };
}

/** A road's skills in order. Each opens once the one before it is mastered. */
export function roadState(road: RoadId, all: Readonly<Record<string, readonly SkillTry[]>>, now: number): SkillState[] {
  const out: SkillState[] = [];
  for (const s of roadSkills(road)) {
    const prev = out.at(-1);
    out.push(skillState(s, all[s.id] ?? [], now, !prev || prev.status === 'mastered'));
  }
  return out;
}

/** The road's ring: the mean of its skills. */
export const roadProgress = (states: readonly SkillState[]) =>
  states.length ? states.reduce((a, s) => a + s.progress, 0) / states.length : 0;

/** What to play next on a road: a fading skill first, then the first one not mastered. */
export function nextSkill(states: readonly SkillState[]): SkillState | null {
  return states.find((s) => s.fading) ?? states.find((s) => s.status !== 'mastered') ?? null;
}

/** "Clean at 84 of 100 bpm" and the like, for the map. */
export function skillLine(st: SkillState, prevTitle?: string): string {
  const { skill, best } = st;
  if (st.status === 'later') return prevTitle ? `Opens when ${lowerFirst(prevTitle)} is clean at ${roadTarget(prevTitle, skill)}` : 'Later';
  if (st.status === 'mastered') return st.fading ? 'Fading. A 2-minute review brings it back' : `Clean at ${skill.bpm.target} bpm, heard`;
  if (best !== null) return `Clean at ${best} of ${skill.bpm.target} bpm`;
  return st.tries ? `Not clean yet. Starts at ${skill.bpm.start} bpm` : `Starts at ${skill.bpm.start} bpm`;
}

/** Lowercases only the first letter, so "the G scale" keeps its G. */
export const lowerFirst = (t: string) => t.charAt(0).toLowerCase() + t.slice(1);

function roadTarget(prevTitle: string, skill: Skill): string {
  const prev = roadSkills(skill.road).find((s) => s.title === prevTitle);
  return `${prev?.bpm.target ?? skill.bpm.target} bpm`;
}
