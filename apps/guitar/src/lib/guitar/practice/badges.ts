import type { HeardChange } from '../../listen/heardLog';
import type { SongRecord } from '../along/along';
import { COURSE, LEVELS, levelLessons } from '../course/course';
import type { StopTry } from '../course/stops';
import type { Celluloid } from '../pick';
import type { SetRecord, SetRunRecord } from '../survive/survive';
import type { PracticeEntry } from '../types';
import { DAY } from './coach';
import { type XpEvent, xpTotal } from './report';
import { changeName, tempoChange, tempoResults, weekStart } from './tempo';
import { addDays, daysPracticed } from './week';

/**
 * Badges and records, worked out from what's already recorded and synced (the
 * practice log, the heard changes, the stops' tries, play-along bests and set
 * runs), so a second phone shows the same ones. Like XP, they come from
 * playing the app heard, plus the practice habit. Pure, so it can be tested.
 */

export interface BadgeInput {
  entries: PracticeEntry[];
  heard: HeardChange[];
  tries: Record<string, StopTry[]>;
  along: Record<string, SongRecord>;
  sets: Record<string, SetRecord>;
  events: XpEvent[];
  goal: number;
  now: number;
}

export type BadgeGlyph = 'first' | 'hundred' | 'minute' | 'run' | 'three' | 'set' | 'fast' | 'streak' | 'month' | 'goal' | 'xp' | 'xp10';

export interface BadgeDef {
  id: string;
  title: string;
  /** A line for the moment it's earned. */
  cheer: string;
  glyph: BadgeGlyph;
  color: Celluloid;
}

export const BADGES: readonly BadgeDef[] = [
  {
    id: 'first-change',
    title: 'The first change it heard',
    cheer: 'The app heard you change chords in time. Every badge after this one starts here.',
    glyph: 'first',
    color: 'mint',
  },
  {
    id: 'hundred',
    title: '100 changes in time',
    cheer: 'A hundred changes landed on the beat. Your hands are learning the way there.',
    glyph: 'hundred',
    color: 'amber',
  },
  {
    id: 'clean-minute',
    title: 'A clean minute, heard',
    cheer: 'A whole minute of changes, clean, and the app heard every one.',
    glyph: 'minute',
    color: 'mint',
  },
  {
    id: 'clean-run',
    title: 'A run with no slips',
    cheer: 'Every note of the run, in time. That’s the box under your fingers.',
    glyph: 'run',
    color: 'pearloid',
  },
  {
    id: 'three-picks',
    title: 'Three picks on a song',
    cheer: 'A song played along with almost nothing missed.',
    glyph: 'three',
    color: 'amber',
  },
  {
    id: 'set',
    title: 'Survived a whole set',
    cheer: 'Every song of a set, start to finish. Sunday feels closer.',
    glyph: 'set',
    color: 'tortoise',
  },
  {
    id: 'fast',
    title: 'A clean change at 100 bpm',
    cheer: 'A clean minute at 100 bpm. Most worship songs sit below that.',
    glyph: 'fast',
    color: 'amber',
  },
  {
    id: 'streak-7',
    title: 'Seven days in a row',
    cheer: 'A week without a gap. Your hands notice that more than any one long night.',
    glyph: 'streak',
    color: 'cherry',
  },
  { id: 'streak-30', title: 'Thirty days in a row', cheer: 'A month of days. This is a habit now.', glyph: 'month', color: 'cherry' },
  {
    id: 'week-goal',
    title: 'Met your week goal',
    cheer: 'The days you planned, played. Same again next week.',
    glyph: 'goal',
    color: 'mint',
  },
  { id: 'xp-1000', title: '1,000 XP', cheer: 'A thousand points of playing the app heard.', glyph: 'xp', color: 'onyx' },
  { id: 'xp-10000', title: '10,000 XP', cheer: 'Ten thousand. That’s a lot of guitar.', glyph: 'xp10', color: 'onyx' },
];

export interface BadgeState extends BadgeDef {
  /** When it was earned, or null while locked. */
  at: number | null;
  /** 0 to 1 toward it, for "next up". */
  progress: number;
  /** What's left, for a locked one: "G to C is at 84". */
  left: string;
}

const isRun = (id: string) => COURSE.find((l) => l.id === id)?.check.kind === 'run';
const isClean = (id: string) => COURSE.find((l) => l.id === id)?.check.kind === 'clean';

const dayKey = (d: Date) => `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;

/** Days with practice, oldest first, as local midnights. */
function practiceDays(entries: readonly PracticeEntry[]): Date[] {
  const days = new Map<string, Date>();
  for (const e of entries) {
    if (e.deletedAt) continue;
    const t = new Date(e.startedAt);
    const d = new Date(t.getFullYear(), t.getMonth(), t.getDate());
    days.set(dayKey(d), d);
  }
  return Array.from(days.values()).sort((a, b) => a.getTime() - b.getTime());
}

/** The longest run of days in a row, and when each length was first reached. */
export function streaks(entries: readonly PracticeEntry[]): { longest: number; reached: (n: number) => number | null } {
  const days = practiceDays(entries);
  const firstAt = new Map<number, number>();
  let run = 0;
  let prev: Date | null = null;
  for (const d of days) {
    const next = prev ? new Date(prev.getFullYear(), prev.getMonth(), prev.getDate() + 1) : null;
    run = next && dayKey(next) === dayKey(d) ? run + 1 : 1;
    if (!firstAt.has(run)) firstAt.set(run, d.getTime() + DAY / 2);
    prev = d;
  }
  const longest = firstAt.size ? Math.max(...Array.from(firstAt.keys())) : 0;
  return { longest, reached: (n) => firstAt.get(n) ?? null };
}

const earliest = (xs: Iterable<number>) => {
  let out: number | null = null;
  for (const x of Array.from(xs)) if (out === null || x < out) out = x;
  return out;
};

/** When the running XP first reached `n`. */
function xpReached(events: readonly XpEvent[], n: number): number | null {
  let sum = 0;
  for (const e of events) {
    sum += e.xp;
    if (sum >= n) return e.at;
  }
  return null;
}

const runRank = (r: SetRunRecord) => (r.survived ? 1000 : 0) + r.songsSurvived * 10 + r.picks;

interface Best {
  fastest: { name: string; bpm: number } | null;
  run: { score: number; of: number } | null;
  picks: number;
  set: SetRunRecord | null;
  weekDays: number;
}

function bests(input: BadgeInput): Best {
  let fastest: Best['fastest'] = null;
  for (const r of tempoResults(input.entries)) {
    if (!r.clean || (fastest && r.bpm <= fastest.bpm)) continue;
    const c = tempoChange(r.change);
    if (c) fastest = { name: changeName(c), bpm: r.bpm };
  }

  let run: Best['run'] = null;
  for (const [id, list] of Object.entries(input.tries)) {
    if (!isRun(id)) continue;
    for (const t of list) if (t.of > 0 && (!run || t.score / t.of > run.score / run.of)) run = { score: t.score, of: t.of };
  }

  let picks = 0;
  for (const r of Object.values(input.along)) for (const p of Object.values(r.best ?? {})) picks = Math.max(picks, p.picks);

  let set: SetRunRecord | null = null;
  for (const r of Object.values(input.sets)) if (r.best && (!set || runRank(r.best) > runRank(set))) set = r.best;

  let weekDays = 0;
  for (const w of weekStarts(input.entries)) weekDays = Math.max(weekDays, daysPracticed(input.entries, w, addDays(w, 7)));

  return { fastest, run, picks, set, weekDays };
}

/** Each week with practice, by its Monday. */
function weekStarts(entries: readonly PracticeEntry[]): Date[] {
  const weeks = new Map<number, Date>();
  for (const d of practiceDays(entries)) {
    const w = weekStart(d);
    weeks.set(w.getTime(), w);
  }
  return Array.from(weeks.values()).sort((a, b) => a.getTime() - b.getTime());
}

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const frac = (a: number, b: number) => Math.max(0, Math.min(1, b > 0 ? a / b : 0));

/** Every badge, earned or not, in the order they're listed. */
export function badges(input: BadgeInput): BadgeState[] {
  const ok = input.heard.filter((h) => h.kind === 'ok').sort((a, b) => a.at - b.at);
  const b = bests(input);
  const s = streaks(input.entries);
  const total = xpTotal(input.events);

  const tries = Object.entries(input.tries);
  const cleanMinuteAt = earliest(tries.filter(([id]) => isClean(id)).flatMap(([, l]) => l.filter((t) => t.clean).map((t) => t.at)));
  const bestMinute = Math.max(0, ...tries.filter(([id]) => isClean(id)).flatMap(([, l]) => l.map((t) => frac(t.score, t.need))));
  const cleanRunAt = earliest(
    tries.filter(([id]) => isRun(id)).flatMap(([, l]) => l.filter((t) => t.of > 0 && t.score >= t.of).map((t) => t.at)),
  );
  const threeAt = earliest(
    Object.values(input.along).flatMap((r) =>
      Object.values(r.best ?? {})
        .filter((p) => p.picks >= 3)
        .map((p) => p.at),
    ),
  );
  const setAt = earliest(Object.values(input.sets).flatMap((r) => [r.best, r.last].filter((x) => x?.survived).map((x) => x.at)));
  const fastAt = earliest(
    tempoResults(input.entries)
      .filter((r) => r.clean && r.bpm >= 100)
      .map((r) => Date.parse(r.at)),
  );

  let goalAt: number | null = null;
  for (const w of weekStarts(input.entries)) {
    if (daysPracticed(input.entries, w, addDays(w, 7)) < input.goal) continue;
    const inWeek = input.entries.filter(
      (e) => !e.deletedAt && Date.parse(e.startedAt) >= w.getTime() && Date.parse(e.startedAt) < addDays(w, 7).getTime(),
    );
    goalAt = Math.max(...inWeek.map((e) => Date.parse(e.startedAt)));
    break;
  }

  const state: Record<string, Pick<BadgeState, 'at' | 'progress' | 'left'>> = {
    'first-change': { at: ok[0]?.at ?? null, progress: 0, left: 'Turn on listening in a check' },
    hundred: { at: ok[99]?.at ?? null, progress: frac(ok.length, 100), left: `${ok.length} of 100 so far` },
    'clean-minute': { at: cleanMinuteAt, progress: bestMinute, left: 'In a stop’s heard check' },
    'clean-run': {
      at: cleanRunAt,
      progress: b.run ? frac(b.run.score, b.run.of) : 0,
      left: b.run ? `Best: ${b.run.score} of ${b.run.of} notes` : 'In Level 5',
    },
    'three-picks': { at: threeAt, progress: frac(b.picks, 3), left: b.picks ? `Best: ${plural(b.picks, 'pick')}` : 'In play along' },
    set: {
      at: setAt,
      progress: b.set ? frac(b.set.songsSurvived, b.set.songs) : 0,
      left: b.set ? `Best: ${b.set.songsSurvived} of ${b.set.songs} songs` : 'In Survive the set',
    },
    fast: {
      at: fastAt,
      progress: frac(b.fastest?.bpm ?? 0, 100),
      left: b.fastest ? `${b.fastest.name} is at ${b.fastest.bpm}` : 'On the tempo ladder',
    },
    'streak-7': { at: s.reached(7), progress: frac(s.longest, 7), left: `Best: ${plural(s.longest, 'day')}` },
    'streak-30': { at: s.reached(30), progress: frac(s.longest, 30), left: `Best: ${plural(s.longest, 'day')}` },
    'week-goal': { at: goalAt, progress: frac(b.weekDays, input.goal), left: `Best week: ${b.weekDays} of ${input.goal} days` },
    'xp-1000': { at: xpReached(input.events, 1000), progress: frac(total, 1000), left: `${total.toLocaleString()} of 1,000` },
    'xp-10000': { at: xpReached(input.events, 10000), progress: frac(total, 10000), left: `${total.toLocaleString()} of 10,000` },
  };

  return BADGES.map((d) => {
    const x = state[d.id]!;
    return { ...d, ...x, progress: x.at !== null ? 1 : x.progress };
  });
}

/** The locked badge closest to earned, for "next up". */
export function nextUp(list: readonly BadgeState[]): BadgeState | null {
  const locked = list.filter((x) => x.at === null && x.progress > 0);
  return locked.sort((a, b) => b.progress - a.progress)[0] ?? null;
}

// ---------------------------------------------------------------- records

export interface RecordRow {
  id: string;
  title: string;
  value: string;
}

/** Personal bests; only the ones there's something for. */
export function records(input: BadgeInput): RecordRow[] {
  const b = bests(input);
  const s = streaks(input.entries);
  const out: RecordRow[] = [];
  if (b.fastest) out.push({ id: 'fastest', title: 'Fastest clean change', value: `${b.fastest.name}, ${b.fastest.bpm} bpm` });
  if (s.longest > 1) out.push({ id: 'streak', title: 'Longest streak', value: plural(s.longest, 'day') });
  if (b.set)
    out.push({
      id: 'set',
      title: 'Best set',
      value: `${b.set.songsSurvived} of ${plural(b.set.songs, 'song')}, ${plural(b.set.picks, 'pick')}`,
    });
  const weekXp = new Map<number, number>();
  for (const e of input.events) {
    const w = weekStart(new Date(e.at)).getTime();
    weekXp.set(w, (weekXp.get(w) ?? 0) + e.xp);
  }
  const most = Math.max(0, ...Array.from(weekXp.values()));
  if (most > 0) out.push({ id: 'week-xp', title: 'Most XP in a week', value: most.toLocaleString() });
  if (b.run) out.push({ id: 'run', title: 'Best scale run', value: `${b.run.score} of ${b.run.of} notes` });
  return out;
}

// ---------------------------------------------------------------- level picks

export const LEVEL_SHORT = ['Start', 'Rhythm', 'Ears', 'Neck', 'Lead', 'Second'] as const;

/** Levels whose every lesson is done. */
export function levelsEarned(done: ReadonlySet<string>): number[] {
  return LEVELS.filter((l) => levelLessons(l.n).every((x) => done.has(x.id))).map((l) => l.n);
}

// ---------------------------------------------------------------- seen

/** Badges already shown, kept on this phone. */
export interface SeenBadges {
  /** When this phone started keeping track: older badges are never celebrated. */
  since: number;
  /** Earned badges and when, so one never goes away once seen. */
  got: Record<string, number>;
  seen: string[];
}

/** The badges to celebrate now: earned since tracking began, not yet shown. */
export function toCelebrate(list: readonly BadgeState[], seen: SeenBadges | null): BadgeState[] {
  if (!seen) return [];
  return list.filter((x) => x.at !== null && x.at >= seen.since && !seen.seen.includes(x.id));
}

/** Badges earned now or before, keeping ones that once counted (the heard log is capped). */
export function withKept(list: readonly BadgeState[], seen: SeenBadges | null): BadgeState[] {
  return list.map((x) => (x.at === null && seen?.got[x.id] ? { ...x, at: seen.got[x.id]!, progress: 1 } : x));
}
