import { SLIPS_ALLOWED } from '@/lib/listen/barGrade';
import { requestSync } from '@/lib/guitar/sync';
import { type CheckSpec, COURSE, type CourseLesson, LEVELS, checkSummary, levelLessons } from './course';

/**
 * A level is a path of stops, one per lesson, cleared in order. The session
 * always works on the current stop: warm up, learn it, use it (its check,
 * heard when it can be), then fix a weak spot. A stop clears when its check
 * passes. The level check is the last stop on each path, and passing it early
 * clears the whole level ("testing out").
 */

export type StopState = 'cleared' | 'current' | 'later';

export interface Stop {
  lesson: CourseLesson;
  state: StopState;
  /** 1-based place on the level's path. */
  index: number;
}

export const isLevelCheck = (id: string) => /^level-\d$/.test(id);

/** The stops on a level's path. `current` is the first stop not cleared. */
export function levelStops(level: number, done: ReadonlySet<string>): Stop[] {
  const lessons = levelLessons(level);
  const current = lessons.find((l) => !done.has(l.id));
  return lessons.map((lesson, i) => ({
    lesson,
    index: i + 1,
    state: done.has(lesson.id) ? 'cleared' : lesson === current ? 'current' : 'later',
  }));
}

/** Lessons a passed check clears: a level check clears its whole level. */
export function clearedBy(id: string): string[] {
  const lesson = COURSE.find((l) => l.id === id);
  if (!lesson) return [];
  return isLevelCheck(id) ? levelLessons(lesson.level).map((l) => l.id) : [id];
}

/** Every lesson in levels 1 to `through`, for a placement result. */
export function lessonsThrough(through: number): string[] {
  return COURSE.filter((l) => l.level <= through).map((l) => l.id);
}

// ---------------------------------------------------------------- placement

export interface PlacementCheck {
  level: number;
  title: string;
  /** What this level's check asks, in one line. */
  ask: string;
  check: CheckSpec;
}

/**
 * One short check per level, heard where the app can hear it. Levels 5 and 6
 * (lead and second guitar) have no check the app can grade yet, so placement
 * stops at Level 5 and those are learned on the path.
 */
export const PLACEMENT: readonly PlacementCheck[] = [
  {
    level: 1,
    title: 'The four chords',
    ask: 'One strum on each beat through 1, 5, 6m and 4 in G, for a minute.',
    check: { kind: 'clean', key: 'G', numbers: ['1', '5', '6m', '4'], bpm: 70, minutes: 1, play: 'One strum on each beat, a bar per chord.' },
  },
  {
    level: 2,
    title: 'Pushes, in time',
    ask: '1, 5, 6m and 4, changing half a beat early on the “and” of 4, for a minute.',
    check: {
      kind: 'clean',
      key: 'G',
      numbers: ['1', '5', '6m', '4'],
      bpm: 72,
      minutes: 1,
      beats: ['strum', 'strum', 'strum', 'push on “and”'],
      play: 'Change half a beat early, on the “and” of 4, in every bar.',
    },
  },
  {
    level: 3,
    title: 'Name the changes',
    ask: 'Hear a change and name its number. 8 of 10 right.',
    check: { kind: 'quiz', drill: 'chords', key: 'A', need: 8, of: 10 },
  },
  {
    level: 4,
    title: 'Notes on the neck',
    ask: 'Find the note it asks for. 8 of 10 right.',
    check: { kind: 'quiz', drill: 'fret', need: 8, of: 10 },
  },
];

/** The last level placement can start you at. */
export const PLACEMENT_TOP = PLACEMENT.length + 1;

/** Where you start after passing the checks through `passed` (0 for none). */
export const startLevel = (passed: number) => Math.min(passed + 1, LEVELS.length);

// ---------------------------------------------------------------- sessions

export type RoundId = 'warm' | 'learn' | 'use' | 'fix';

export interface Round {
  id: RoundId;
  title: string;
  minutes: number;
}

export const ROUNDS: readonly Round[] = [
  { id: 'warm', title: 'Warm up', minutes: 2 },
  { id: 'learn', title: 'Learn', minutes: 4 },
  { id: 'use', title: 'Use it', minutes: 6 },
  { id: 'fix', title: 'Fix', minutes: 3 },
];

export const SESSION_MINUTES = ROUNDS.reduce((a, r) => a + r.minutes, 0);

/** Slower by this much when a stop didn't clear last time. */
export const EASE_BY = 8;

/** What clears a stop, in one line. */
export function clearLine(check: CheckSpec): string {
  switch (check.kind) {
    case 'clean':
      return `${check.minutes === 1 ? 'One clean minute' : `${check.minutes} clean minutes in a row`} at ${check.bpm} bpm, heard by the app. One slip a minute is fine.`;
    case 'quiz':
      return `${check.need} of ${check.of} right.`;
    case 'self':
      return 'You tick off each thing once you’ve really done it.';
    case 'run':
      return `${checkSummary(check)}, heard by the app. Two slips a run are fine.`;
  }
}

/** One go at a stop's check: a heard minute or a quiz round. */
export interface StopTry {
  at: number;
  score: number;
  of: number;
  /** What a clean go needs. */
  need: number;
  clean: boolean;
  /** A scale run's spot that slipped most, for the fix round. */
  spot?: RunTrySpot;
}

/** Where a run slipped: which run of the check, and the notes around the slips. */
export interface RunTrySpot {
  run: number;
  from: number;
  to: number;
  where: string;
}

/** Changes a heard minute needs to land to be clean. */
export const heardNeed = (bars: number) => Math.max(0, bars - SLIPS_ALLOWED);

const TRIES_KEY = 'gtr-stop-tries-v1';
export const TRIES_EVENT = 'gtr-tries';
const MAX_TRIES = 30;

function readTries(): Record<string, StopTry[]> {
  if (typeof localStorage === 'undefined') return {};
  try {
    const v = JSON.parse(localStorage.getItem(TRIES_KEY) ?? '{}');
    return v && typeof v === 'object' && !Array.isArray(v) ? v : {};
  } catch {
    return {};
  }
}

export const loadTries = (lessonId: string): StopTry[] => readTries()[lessonId] ?? [];

/** Every stop's tries, by lesson id. */
export const loadAllTries = (): Record<string, StopTry[]> => readTries();

export function recordTry(lessonId: string, t: StopTry): void {
  const all = readTries();
  all[lessonId] = [...(all[lessonId] ?? []), t].slice(-MAX_TRIES);
  localStorage.setItem(TRIES_KEY, JSON.stringify(all));
  window.dispatchEvent(new Event(TRIES_EVENT));
  requestSync();
}

/** A stop that had goes but didn't clear: the warm-up slows it down. */
export function needsEasing(tries: readonly StopTry[], now: number): boolean {
  const before = tries.filter((t) => t.at < now - 30 * 60_000);
  return before.length > 0 && !before.some((t) => t.clean);
}

export type EasedCheck = Extract<CheckSpec, { kind: 'clean' | 'run' }>;

/** The check at a slower tempo, for the warm-up. Heard checks have one: a minute, or the first run. */
export function easedCheck(check: CheckSpec): EasedCheck | null {
  if (check.kind === 'clean') return { ...check, bpm: Math.max(50, check.bpm - EASE_BY), minutes: 1 };
  if (check.kind === 'run') return { ...check, runs: check.runs.slice(0, 1).map((r) => ({ ...r, findRoot: false })), bpm: Math.max(50, check.bpm - EASE_BY) };
  return null;
}

/** The latest spot a run check slipped on, if its latest go had one. */
export function lastRunSpot(tries: readonly StopTry[]): RunTrySpot | null {
  const t = tries.at(-1);
  return t && !t.clean && t.spot ? t.spot : null;
}

/** The fix round's tempo for a slipped spot. */
export const FIX_SLOWER = 10;

/** "Almost: 13 of 15", from this session's best go. */
export function bestTry(tries: readonly StopTry[]): StopTry | null {
  let best: StopTry | null = null;
  for (const t of tries) if (!best || t.score / Math.max(1, t.need) > best.score / Math.max(1, best.need)) best = t;
  return best;
}
