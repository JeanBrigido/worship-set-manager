import { courseLesson } from '../course/course';
import type { PracticeEntry } from '../types';
import { stepsOf } from './signals';
import { type TempoResult, changeName, tempoChange, weekStart } from './tempo';

/**
 * The practice week, Monday to Sunday: which days had practice, how they
 * compare with the weekly goal, and a short summary of last week. Pure, so it
 * can be tested.
 *
 * A day counts toward the goal once it has five minutes of practice, from a
 * guided session or any tool. The goal is the week, so a missed day is never
 * a reset.
 */

export const DAY_SECONDS_TO_COUNT = 5 * 60;
export const GOAL_CHOICES = [3, 4, 5, 6] as const;
export const DEFAULT_GOAL = 4;

const dayKey = (d: Date) => `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;

export function addDays(d: Date, n: number): Date {
  const out = new Date(d);
  out.setDate(out.getDate() + n);
  return out;
}

function secondsByDay(entries: PracticeEntry[]): Map<string, number> {
  const out = new Map<string, number>();
  for (const e of entries) {
    const k = dayKey(new Date(e.startedAt));
    out.set(k, (out.get(k) ?? 0) + e.seconds);
  }
  return out;
}

const inRange = (e: { startedAt: string } | { at: string }, start: Date, end: Date) => {
  const t = Date.parse('startedAt' in e ? e.startedAt : e.at);
  return t >= start.getTime() && t < end.getTime();
};

export type DayState = 'done' | 'missed' | 'today' | 'later';

export interface WeekDay {
  date: Date;
  /** M, T, W... */
  short: string;
  name: string;
  state: DayState;
}

const SHORT = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];
const NAMES = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

/** This week's seven days, Monday first. Today shows as done once it counts. */
export function weekDays(entries: PracticeEntry[], now: Date): WeekDay[] {
  const start = weekStart(now);
  const secs = secondsByDay(entries);
  const today = dayKey(now);
  return SHORT.map((short, i) => {
    const date = addDays(start, i);
    const k = dayKey(date);
    const counted = (secs.get(k) ?? 0) >= DAY_SECONDS_TO_COUNT;
    const state: DayState = counted ? 'done' : k === today ? 'today' : date < now ? 'missed' : 'later';
    return { date, short, name: NAMES[i]!, state };
  });
}

/** Days with enough practice to count, between two dates. */
export function daysPracticed(entries: PracticeEntry[], start: Date, end: Date): number {
  const secs = secondsByDay(entries.filter((e) => inRange(e, start, end)));
  return Array.from(secs.values()).filter((s) => s >= DAY_SECONDS_TO_COUNT).length;
}

/** "3 more by Sunday" / "Goal met" / "Goal met, plus 1" */
export function goalLine(done: number, goal: number): string {
  if (done < goal) return `${goal - done} more by Sunday`;
  return done === goal ? 'Goal met' : `Goal met, plus ${done - goal}`;
}

export interface WeekSummary {
  start: Date;
  end: Date;
  days: number;
  seconds: number;
  /** Titles of course lessons passed. */
  passed: string[];
  /** Changes that got faster: "G to C", from and to. */
  faster: Array<{ name: string; from: number; to: number }>;
  /** One thing to work on next, or null when nothing stands out. */
  focus: string | null;
}

const pct = (n: number) => `${Math.round(n * 100)}%`;

/** The week starting on `start` (a Monday). */
export function weekSummary(entries: PracticeEntry[], tempo: TempoResult[], start: Date): WeekSummary {
  const end = addDays(start, 7);
  const week = entries.filter((e) => inRange(e, start, end));

  const passed = week
    .filter((e) => e.kind === 'lesson' && typeof e.details.course === 'string')
    .map((e) => courseLesson(e.details.course as string)?.title ?? (e.details.title as string | undefined))
    .filter((t): t is string => !!t);

  const faster: WeekSummary['faster'] = [];
  const byChange = new Map<string, { before: number | null; after: number | null }>();
  for (const r of tempo) {
    if (!r.clean || Date.parse(r.at) >= end.getTime()) continue;
    const row = byChange.get(r.change) ?? { before: null, after: null };
    if (Date.parse(r.at) < start.getTime()) row.before = Math.max(row.before ?? 0, r.bpm);
    else row.after = Math.max(row.after ?? 0, r.bpm);
    byChange.set(r.change, row);
  }
  byChange.forEach((row, id) => {
    const c = tempoChange(id);
    if (!c || row.after === null || (row.before !== null && row.after <= row.before)) return;
    const from = row.before ?? Math.min(...tempo.filter((r) => r.change === id && r.clean && inRange(r, start, end)).map((r) => r.bpm));
    if (row.after > from) faster.push({ name: changeName(c), from, to: row.after });
  });

  const steps = stepsOf(week);
  const ratio = (kind: string) => {
    const s = steps.filter((x) => x.kind === kind);
    const answered = s.reduce((n, x) => n + (x.answered ?? 0), 0);
    return answered >= 10 ? s.reduce((n, x) => n + (x.correct ?? 0), 0) / answered : null;
  };
  const ear = ratio('ear');
  const fret = ratio('fretboard');
  let focus: string | null = null;
  if (ear !== null && ear < 0.7) focus = `Ear training: ${pct(ear)} right. A few minutes most days moves it fastest.`;
  else if (fret !== null && fret < 0.75) focus = `Notes on the neck: ${pct(fret)} right. Short, frequent drills work best.`;
  else {
    const bests = new Map<string, number>();
    for (const r of tempo) if (r.clean && Date.parse(r.at) < end.getTime()) bests.set(r.change, Math.max(bests.get(r.change) ?? 0, r.bpm));
    if (bests.size >= 2) {
      const sorted = Array.from(bests.entries()).sort((a, b) => a[1] - b[1]);
      const [slowId, slow] = sorted[0]!;
      const fast = sorted[sorted.length - 1]![1];
      if (fast - slow >= 12) focus = `${changeName(tempoChange(slowId)!)} is your slowest change, at ${slow} bpm. Give it an extra climb.`;
    }
  }

  return {
    start,
    end,
    days: daysPracticed(entries, start, end),
    seconds: week.reduce((n, e) => n + e.seconds, 0),
    passed,
    faster,
    focus,
  };
}

// ---------------------------------------------------------------- reminder

export interface ReminderPrefs {
  /** "19:30" */
  time: string;
  /** Monday first. */
  days: boolean[];
}

export const DEFAULT_REMINDER: ReminderPrefs = { time: '19:30', days: [true, true, true, true, true, true, false] };

const ICS_DAYS = ['MO', 'TU', 'WE', 'TH', 'FR', 'SA', 'SU'];

/** Link to a calendar file that repeats on the chosen days at the chosen time. */
export function reminderHref(p: ReminderPrefs): string {
  const days = ICS_DAYS.filter((_, i) => p.days[i]).join(',');
  return `/api/guitar/reminder?time=${encodeURIComponent(p.time)}&days=${days}`;
}

/** "7:30 pm, Monday to Saturday" */
export function reminderText(p: ReminderPrefs): string {
  const [h, m] = p.time.split(':').map(Number) as [number, number];
  const time = `${((h + 11) % 12) + 1}:${String(m).padStart(2, '0')} ${h < 12 ? 'am' : 'pm'}`;
  const on = NAMES.filter((_, i) => p.days[i]);
  let days: string;
  if (on.length === 7) days = 'every day';
  else if (on.length === 0) days = 'no days picked';
  else {
    // A single run of days reads as "Monday to Saturday".
    const idx = p.days.map((d, i) => (d ? i : -1)).filter((i) => i >= 0);
    const run = idx.every((v, i) => i === 0 || v === idx[i - 1]! + 1);
    days = run && on.length >= 3 ? `${on[0]} to ${on[on.length - 1]}` : on.length === 1 ? on[0]! : `${on.slice(0, -1).join(', ')} and ${on[on.length - 1]}`;
  }
  return `${time}, ${days}`;
}

/**
 * A calendar file (iCalendar) for a repeating practice reminder. Times are
 * "floating", so they follow the phone's own time zone.
 */
export function reminderIcs(time: string, days: string[], appUrl: string): string {
  const m = /^(\d{1,2}):(\d{2})$/.exec(time);
  const h = m ? Math.min(23, Number(m[1])) : 19;
  const min = m ? Math.min(59, Number(m[2])) : 30;
  const byday = days.filter((d) => ICS_DAYS.includes(d));
  const rule = byday.length ? byday.join(',') : 'MO,TU,WE,TH,FR,SA';
  const hh = String(h).padStart(2, '0');
  const mm = String(min).padStart(2, '0');
  const endMin = h * 60 + min + 20;
  const eh = String(Math.min(23, Math.floor(endMin / 60))).padStart(2, '0');
  const em = String(endMin >= 24 * 60 ? 59 : endMin % 60).padStart(2, '0');
  // A Monday in the past, so the series starts right away.
  const day = '20260105';
  return [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Worship Set Manager//Guitar practice//EN',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'BEGIN:VEVENT',
    'UID:guitar-practice-reminder@worship-set-manager',
    'DTSTAMP:20260105T000000Z',
    `DTSTART:${day}T${hh}${mm}00`,
    `DTEND:${day}T${eh}${em}00`,
    `RRULE:FREQ=WEEKLY;BYDAY=${rule}`,
    'SUMMARY:Guitar practice',
    `DESCRIPTION:Tonight’s session is ready: ${appUrl}`,
    `URL:${appUrl}`,
    'BEGIN:VALARM',
    'ACTION:DISPLAY',
    'DESCRIPTION:Guitar practice',
    'TRIGGER:PT0M',
    'END:VALARM',
    'END:VEVENT',
    'END:VCALENDAR',
    '',
  ].join('\r\n');
}
