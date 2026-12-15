import type { HeardChange, HeardKind } from '../../listen/heardLog';
import { COURSE } from '../course/course';
import { type StopTry, isLevelCheck } from '../course/stops';
import { type SkillTry, masteredAt } from '../roads/mastery';
import { skillById } from '../roads/roads';
import type { PracticeEntry } from '../types';
import { DAY, heardSpots } from './coach';
import { type StepResult, stepsOf } from './signals';
import { changeIdFor, changeName, tempoChange, tempoResults, weekStart } from './tempo';

/**
 * The progress report: XP, accuracy by skill and how each chord change is
 * going, all worked out from what's already recorded (the practice log, the
 * heard changes and the stops' tries), so nothing new needs saving or syncing.
 * Pure, so it can be tested.
 */

export interface ReportInput {
  entries: PracticeEntry[];
  heard: HeardChange[];
  tries: Record<string, StopTry[]>;
  /** Road skills' goes, by skill. */
  skillTries?: Record<string, SkillTry[]>;
  now: number;
}

// ---------------------------------------------------------------------- XP

/** XP comes only from playing the app heard, never from time on the screen. */
export const XP = { note: 1, clean: 10, rung: 25, stop: 50, level: 200 } as const;

export type XpKind = 'changes' | 'notes' | 'road' | 'clean' | 'rung' | 'stop' | 'skill' | 'level';

export interface XpEvent {
  at: number;
  xp: number;
  kind: XpKind;
  /** A stop's or level's title, for the list. */
  what?: string;
}

const lessonById = new Map(COURSE.map((l) => [l.id, l]));
const heardCheck = (id: string) => {
  const kind = lessonById.get(id)?.check.kind;
  return kind === 'clean' || kind === 'run';
};
const isRunStop = (id: string) => lessonById.get(id)?.check.kind === 'run';

export function xpEvents({ entries, heard, tries, skillTries = {} }: Omit<ReportInput, 'now'>): XpEvent[] {
  const out: XpEvent[] = [];
  for (const [id, list] of Object.entries(skillTries)) {
    const skill = skillById(id);
    if (!skill) continue;
    for (const t of list) {
      if (t.hits) out.push({ at: t.at, xp: t.hits * XP.note, kind: 'road' });
      if (t.clean) out.push({ at: t.at, xp: XP.clean, kind: 'clean' });
    }
    const at = masteredAt(skill, list);
    if (at !== null) out.push({ at, xp: XP.stop, kind: 'skill', what: skill.title });
  }
  for (const h of heard) if (h.kind === 'ok') out.push({ at: h.at, xp: XP.note, kind: 'changes' });

  for (const [id, list] of Object.entries(tries)) {
    if (!heardCheck(id)) continue;
    for (const t of list) {
      // Changes in a heard minute are in the heard log already; a run's notes aren't.
      if (isRunStop(id) && t.score > 0) out.push({ at: t.at, xp: t.score * XP.note, kind: 'notes' });
      if (t.clean) out.push({ at: t.at, xp: XP.clean, kind: 'clean' });
    }
  }

  const best = new Map<string, number>();
  for (const r of tempoResults(entries)) {
    if (!r.clean) continue;
    const before = best.get(r.change);
    if (before !== undefined && r.bpm <= before) continue;
    best.set(r.change, r.bpm);
    // The first clean minute sets the rung you start from; each one above it is a climb.
    if (before !== undefined) out.push({ at: Date.parse(r.at), xp: XP.rung, kind: 'rung', what: changeName(tempoChange(r.change)!) });
  }

  for (const e of entries) {
    if (e.kind !== 'lesson' || e.deletedAt) continue;
    const at = Date.parse(e.startedAt);
    const id = e.details.course;
    if (typeof id === 'string') {
      const lesson = lessonById.get(id);
      if (!lesson) continue;
      if (isLevelCheck(id)) out.push({ at, xp: XP.level, kind: 'level', what: `Level ${lesson.level}` });
      else if (heardCheck(id)) out.push({ at, xp: XP.stop, kind: 'stop', what: lesson.title });
    }
    const placed = e.details.placedThrough;
    if (typeof placed === 'number') for (let n = 1; n <= placed; n++) out.push({ at, xp: XP.level, kind: 'level', what: `Level ${n}` });
  }
  return out.sort((a, b) => a.at - b.at);
}

export const xpTotal = (events: readonly XpEvent[]) => events.reduce((n, e) => n + e.xp, 0);

export interface XpWeek {
  start: Date;
  xp: number;
}

/** XP in each of the last `weeks` weeks, this week last. */
export function xpByWeek(events: readonly XpEvent[], now: number, weeks = 8): XpWeek[] {
  const thisWeek = weekStart(new Date(now)).getTime();
  return Array.from({ length: weeks }, (_, i) => {
    const start = new Date(thisWeek - (weeks - 1 - i) * 7 * DAY);
    const end = start.getTime() + 7 * DAY;
    return { start, xp: xpTotal(events.filter((e) => e.at >= start.getTime() && e.at < end)) };
  });
}

const XP_LINES: Record<XpKind, string> = {
  changes: 'Changes in time',
  notes: 'Run notes in time',
  road: 'Road notes and strums in time',
  clean: 'Clean minutes, runs and goes',
  rung: 'Tempo rungs climbed',
  stop: 'Stops cleared',
  skill: 'Road skills mastered',
  level: 'Level checks passed',
};

export interface XpLine {
  kind: XpKind;
  text: string;
  count: number;
  xp: number;
}

/** What earned XP since `since`, one line per kind, biggest first. */
export function xpLines(events: readonly XpEvent[], since: number): XpLine[] {
  const lines = new Map<XpKind, XpLine>();
  for (const e of events) {
    if (e.at < since) continue;
    const l = lines.get(e.kind) ?? { kind: e.kind, text: XP_LINES[e.kind], count: 0, xp: 0 };
    l.count += e.kind === 'changes' || e.kind === 'notes' || e.kind === 'road' ? e.xp : 1;
    l.xp += e.xp;
    lines.set(e.kind, l);
  }
  return Array.from(lines.values()).sort((a, b) => b.xp - a.xp);
}

// ---------------------------------------------------------------- accuracy

export const WINDOW = 30 * DAY;
/** Fewer than this many say nothing yet. */
export const MIN_SAMPLE = 10;

export type SkillId = 'changes' | 'runs' | 'neck' | 'ear';

export interface Skill {
  id: SkillId;
  name: string;
  /** "412 heard" */
  count: string;
  hit: number;
  of: number;
  /** Whole percent, or null with too little to go on. */
  pct: number | null;
  /** The 30 days before, for the trend. */
  before: number | null;
}

interface Tally {
  hit: number;
  of: number;
  at: number;
}

const pctOf = (hit: number, of: number) => (of >= MIN_SAMPLE ? Math.round((hit / of) * 100) : null);

/** Drill answers with the time of the entry they're in. */
function timedSteps(entries: PracticeEntry[], kind: StepResult['kind']): Tally[] {
  const out: Tally[] = [];
  for (const e of entries) {
    if (e.deletedAt) continue;
    const at = Date.parse(e.startedAt);
    for (const s of stepsOf([e])) if (s.kind === kind && s.answered) out.push({ hit: s.correct ?? 0, of: s.answered, at });
  }
  return out;
}

function tallies(input: ReportInput, id: SkillId): Tally[] {
  switch (id) {
    case 'changes':
      return input.heard.map((h) => ({ hit: h.kind === 'ok' ? 1 : 0, of: 1, at: h.at }));
    case 'runs':
      return Object.entries(input.tries)
        .filter(([lesson]) => isRunStop(lesson))
        .flatMap(([, list]) => list.map((t) => ({ hit: t.score, of: t.of, at: t.at })));
    case 'neck':
      return timedSteps(input.entries, 'fretboard');
    case 'ear':
      return timedSteps(input.entries, 'ear');
  }
}

const SKILLS: { id: SkillId; name: string; unit: (n: number) => string }[] = [
  { id: 'changes', name: 'Chord changes', unit: (n) => `${n} heard` },
  { id: 'runs', name: 'Scale runs', unit: (n) => `${n} notes heard` },
  { id: 'neck', name: 'Notes on the neck', unit: (n) => `${n} answers` },
  { id: 'ear', name: 'By ear', unit: (n) => `${n} answers` },
];

/** Accuracy in each skill over the last 30 days, and the 30 before. */
export function skills(input: ReportInput): Skill[] {
  return SKILLS.map(({ id, name, unit }) => {
    const all = tallies(input, id);
    const sum = (from: number, to: number) => {
      const t = all.filter((x) => x.at >= from && x.at < to);
      return { hit: t.reduce((n, x) => n + x.hit, 0), of: t.reduce((n, x) => n + x.of, 0) };
    };
    const now = sum(input.now - WINDOW, input.now + 1);
    const prev = sum(input.now - 2 * WINDOW, input.now - WINDOW);
    return { id, name, count: unit(now.of), hit: now.hit, of: now.of, pct: pctOf(now.hit, now.of), before: pctOf(prev.hit, prev.of) };
  });
}

// ------------------------------------------------------------ chord changes

export interface WeekPct {
  start: Date;
  pct: number | null;
}

/** Changes in time, week by week, this week last. */
export function changesByWeek(heard: readonly HeardChange[], now: number, weeks = 8): WeekPct[] {
  const thisWeek = weekStart(new Date(now)).getTime();
  return Array.from({ length: weeks }, (_, i) => {
    const start = new Date(thisWeek - (weeks - 1 - i) * 7 * DAY);
    const end = start.getTime() + 7 * DAY;
    const t = heard.filter((h) => h.at >= start.getTime() && h.at < end);
    const ok = t.filter((h) => h.kind === 'ok').length;
    return { start, pct: t.length >= 5 ? Math.round((ok / t.length) * 100) : null };
  });
}

export type Slip = Exclude<HeardKind, 'ok'>;

export interface ChangeRow {
  /** "G to C" */
  name: string;
  /** The ladder or "key:from:to" id, for a fix. */
  change: string;
  heard: number;
  pct: number;
  /** The most common slip and how often, when there were any. */
  slip: { kind: Slip; times: number } | null;
}

const SLIP_WORDS: Record<Slip, string> = { late: 'Late', early: 'Early', stuck: 'Still on the old chord', missed: 'No strum' };

export function slipText(row: ChangeRow): string {
  if (!row.slip) return 'Clean';
  const { kind, times } = row.slip;
  return `${SLIP_WORDS[kind]} ${times === 1 ? 'once' : times === 2 ? 'twice' : `${times} times`}`;
}

/** Each change heard in the last 30 days, worst first. */
export function changeRows(heard: readonly HeardChange[], now: number): ChangeRow[] {
  const groups = new Map<string, { change: string; list: HeardChange[] }>();
  for (const h of heard) {
    if (now - h.at > WINDOW) continue;
    const id = changeIdFor(h.key, h.from, h.to);
    const c = tempoChange(id);
    if (!c) continue;
    const name = changeName(c);
    const g = groups.get(name) ?? { change: id, list: [] };
    g.change = id;
    g.list.push(h);
    groups.set(name, g);
  }
  const rows: ChangeRow[] = [];
  groups.forEach(({ change, list }, name) => {
    const ok = list.filter((h) => h.kind === 'ok').length;
    const counts = new Map<Slip, number>();
    for (const h of list) if (h.kind !== 'ok') counts.set(h.kind, (counts.get(h.kind) ?? 0) + 1);
    let slip: ChangeRow['slip'] = null;
    counts.forEach((times, kind) => {
      if (!slip || times > slip.times) slip = { kind, times };
    });
    rows.push({ name, change, heard: list.length, pct: Math.round((ok / list.length) * 100), slip });
  });
  return rows.sort((a, b) => a.pct - b.pct || b.heard - a.heard);
}

// -------------------------------------------------------------- what's better

export interface Better {
  /** The coach's spot id. */
  id: string;
  title: string;
}

/** Changes the coach called weak a week ago that aren't any more. */
export function gotBetter(heard: readonly HeardChange[], now: number): Better[] {
  const then = now - 7 * DAY;
  const before = heardSpots({ heard: heard.filter((h) => h.at <= then), now: then });
  const current = new Set(heardSpots({ heard: [...heard], now }).map((s) => s.change));
  return before.filter((s) => !current.has(s.change)).map((s) => ({ id: s.id, title: changeName(tempoChange(s.change!)!) }));
}
