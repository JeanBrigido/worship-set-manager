'use client';

import { useEffect, useMemo, useState } from 'react';
import type { PracticeEntry } from '../types';
import { savePractice, usePracticeSince } from '../practice/log';
import { COURSE, type CourseLesson, LEVELS, TOOLS, type Tool } from './course';
import { clearedBy, lessonsThrough } from './stops';
import { requestSync } from '@/lib/guitar/sync';

/**
 * Which course lessons are done (their check passed). Kept on this device for
 * speed, and also saved as "lesson" practice entries so they back up and
 * follow you to another device.
 */

const KEY = 'wsm-guitar-course-done';
const SKIP_KEY = 'wsm-guitar-course-skipped';
const EVENT = 'wsm-guitar-course';
/** How a new player chose to start: 'level1' or 'placed'. */
const START_KEY = 'gtr-start-v1';

function readSet(key: string): Set<string> {
  if (typeof localStorage === 'undefined') return new Set();
  try {
    const v = JSON.parse(localStorage.getItem(key) ?? '[]');
    return new Set(Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : []);
  } catch {
    return new Set();
  }
}

function writeSet(key: string, set: Set<string>) {
  localStorage.setItem(key, JSON.stringify(Array.from(set)));
  window.dispatchEvent(new Event(EVENT));
  requestSync();
}

/**
 * Course lesson ids finished, from practice entries. A passed level check
 * clears its whole level, and a placement result clears every level it
 * placed you past.
 */
export function doneFromEntries(entries: PracticeEntry[]): Set<string> {
  const out = new Set<string>();
  for (const e of entries) {
    if (e.kind !== 'lesson') continue;
    const id = e.details.course;
    if (typeof id === 'string') for (const c of clearedBy(id)) out.add(c);
    const placed = e.details.placedThrough;
    if (typeof placed === 'number') for (const c of lessonsThrough(placed)) out.add(c);
  }
  return out;
}

export async function markLessonDone(lesson: CourseLesson, seconds: number): Promise<void> {
  const done = readSet(KEY);
  for (const id of clearedBy(lesson.id)) done.add(id);
  writeSet(KEY, done);
  await savePractice({
    id: crypto.randomUUID(),
    kind: 'lesson',
    startedAt: new Date(Date.now() - seconds * 1000).toISOString(),
    seconds: Math.max(0, Math.round(seconds)),
    details: { course: lesson.id, title: lesson.title, level: lesson.level, check: lesson.check.kind },
  });
}

/** Saves a placement result: every level through `through` is done. */
export async function markPlaced(through: number, seconds: number): Promise<void> {
  const done = readSet(KEY);
  for (const id of lessonsThrough(through)) done.add(id);
  writeSet(KEY, done);
  chooseStart('placed');
  if (through < 1) return;
  await savePractice({
    id: crypto.randomUUID(),
    kind: 'lesson',
    startedAt: new Date(Date.now() - seconds * 1000).toISOString(),
    seconds: Math.max(0, Math.round(seconds)),
    details: { title: 'Find your level', placedThrough: through },
  });
}

/** Remembers that the first-launch choice was made, on this device. */
export function chooseStart(how: 'level1' | 'placed'): void {
  localStorage.setItem(START_KEY, how);
  requestSync();
  window.dispatchEvent(new Event(EVENT));
}

/** Opens every tool at once, for someone who doesn't want the course. */
export function setCourseSkipped(skipped: boolean): void {
  writeSet(SKIP_KEY, skipped ? new Set(['all']) : new Set());
}

export interface CourseState {
  ready: boolean;
  done: Set<string>;
  /** Nothing passed yet and no start chosen: show "where are you starting from". */
  fresh: boolean;
  skipped: boolean;
  /** The first lesson not done, or null when the course is finished. */
  next: CourseLesson | null;
  nextIndex: number;
  /** The level being worked on; one past the last when the course is finished. */
  currentLevel: number;
  /** A level is open once every lesson in the levels before it is done. */
  levelOpen: (n: number) => boolean;
  toolOpen: (tool: Tool) => boolean;
  openTools: Tool[];
  lockedTools: Tool[];
}

/** Pure, so it can be tested. */
export function courseState(done: Set<string>, skipped: boolean): Omit<CourseState, 'ready' | 'fresh'> {
  const nextIndex = COURSE.findIndex((l) => !done.has(l.id));
  const toolOpen = (t: Tool) => skipped || !t.opensWith || done.has(t.opensWith);
  const next = nextIndex < 0 ? null : COURSE[nextIndex]!;
  const levelOpen = (n: number) => COURSE.every((l) => l.level >= n || done.has(l.id));
  return {
    done,
    skipped,
    next,
    nextIndex: nextIndex < 0 ? COURSE.length : nextIndex,
    currentLevel: next ? next.level : LEVELS.length + 1,
    levelOpen,
    toolOpen,
    openTools: TOOLS.filter(toolOpen),
    lockedTools: TOOLS.filter((t) => !toolOpen(t)),
  };
}

const SINCE = new Date(0);

export function useCourse(): CourseState {
  const [local, setLocal] = useState<Set<string> | null>(null);
  const [skipped, setSkipped] = useState(false);
  const [started, setStarted] = useState(true);
  const { data: entries, loaded } = usePracticeSince(SINCE);

  useEffect(() => {
    const load = () => {
      setLocal(readSet(KEY));
      setSkipped(readSet(SKIP_KEY).has('all'));
      setStarted(!!localStorage.getItem(START_KEY));
    };
    load();
    window.addEventListener(EVENT, load);
    window.addEventListener('storage', load);
    return () => {
      window.removeEventListener(EVENT, load);
      window.removeEventListener('storage', load);
    };
  }, []);

  return useMemo(() => {
    const done = new Set(Array.from(local ?? []).concat(Array.from(doneFromEntries(entries ?? []))));
    const anyLog = (entries ?? []).length > 0;
    return { ready: local !== null && loaded, fresh: !started && done.size === 0 && !anyLog, ...courseState(done, skipped) };
  }, [local, entries, loaded, skipped, started]);
}
