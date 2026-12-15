'use client';

import { useEffect, useMemo, useState } from 'react';
import { useHeardChanges } from '../../listen/heardLog';
import { useCourse, type CourseState } from '../course/progress';
import { COURSE } from '../course/course';
import { useSkillTries } from '../roads/store';
import { type StopTry, TRIES_EVENT, lastRunSpot, loadAllTries } from '../course/stops';
import type { PracticeEntry } from '../types';
import type { WeakSpot } from './coach';
import { usePracticeSince } from './log';
import {
  type ChangeRow,
  type Skill,
  type XpEvent,
  type XpWeek,
  changeRows,
  changesByWeek,
  gotBetter,
  skills,
  xpByWeek,
  xpEvents,
  xpTotal,
} from './report';
import { weekStart } from './tempo';
import { useCoach } from './useCoach';

const SINCE = new Date(0);

/** Every stop's tries, kept current as goes are saved or synced in. */
export function useAllTries(): Record<string, StopTry[]> | null {
  const [tries, setTries] = useState<Record<string, StopTry[]> | null>(null);
  useEffect(() => {
    const load = () => setTries(loadAllTries());
    load();
    window.addEventListener(TRIES_EVENT, load);
    window.addEventListener('storage', load);
    return () => {
      window.removeEventListener(TRIES_EVENT, load);
      window.removeEventListener('storage', load);
    };
  }, []);
  return tries;
}

/** Something to work on, from the coach or from the current stop's last run. */
export interface WorkSpot {
  id: string;
  title: string;
  why: string;
  /** "Chord changes", "Scale runs"... */
  area: string;
  href: string;
  /** "Fix, 3 min" */
  action: string;
}

const AREAS: Record<WeakSpot['area'], string> = {
  tempo: 'Chord changes',
  fret: 'Notes on the neck',
  keys: 'Numbers in keys',
  capo: 'Capo math',
  ear: 'By ear',
};

export interface Report {
  ready: boolean;
  now: number;
  course: CourseState;
  entries: PracticeEntry[];
  tries: Record<string, StopTry[]>;
  events: XpEvent[];
  total: number;
  weeks: XpWeek[];
  skills: Skill[];
  work: WorkSpot[];
  better: { id: string; title: string }[];
  changes: ChangeRow[];
  changeWeeks: ReturnType<typeof changesByWeek>;
  /** Coach spots by id, for a change's tip. */
  spots: WeakSpot[];
  /** Every change the app has heard. */
  heardCount: number;
}

/** Everything the progress pages show, from what this device has (synced in when signed in). */
export function useReport(): Report {
  const course = useCourse();
  const coach = useCoach();
  const heard = useHeardChanges();
  const tries = useAllTries();
  const skillTries = useSkillTries();
  const { data, loaded } = usePracticeSince(SINCE);
  const [now, setNow] = useState(0);
  useEffect(() => setNow(Date.now()), []);

  return useMemo(() => {
    const entries = data ?? [];
    const t = tries ?? {};
    const input = { entries, heard, tries: t, skillTries: skillTries ?? {}, now };
    const events = xpEvents(input);

    const work: WorkSpot[] = [];
    const stop = course.next;
    const spot = stop && stop.check.kind === 'run' ? lastRunSpot(t[stop.id] ?? []) : null;
    if (stop && spot) {
      const slipped = (t[stop.id] ?? []).slice(-4);
      work.push({
        id: `run:${stop.id}`,
        title: spot.where.charAt(0).toUpperCase() + spot.where.slice(1),
        why: `Slipped in ${slipped.filter((x) => !x.clean).length} of your last ${slipped.length} runs.`,
        area: 'Scale runs',
        href: '/session?away=0',
        action: 'Fix round',
      });
    }
    for (const s of coach.spots) {
      work.push({ id: s.id, title: s.title, why: s.why, area: AREAS[s.area], href: `/fix?id=${encodeURIComponent(s.id)}`, action: 'Fix, 3 min' });
    }

    return {
      ready: course.ready && coach.ready && loaded && tries !== null && skillTries !== null && now > 0,
      now,
      course,
      entries,
      tries: t,
      events,
      total: xpTotal(events),
      weeks: xpByWeek(events, now || Date.now()),
      skills: skills(input),
      work,
      better: gotBetter(heard, now),
      changes: changeRows(heard, now),
      changeWeeks: changesByWeek(heard, now || Date.now()),
      spots: coach.spots,
      heardCount: heard.length,
    };
  }, [data, loaded, heard, tries, skillTries, now, course, coach]);
}

/** XP since Monday. */
export const xpThisWeek = (r: Report) => r.weeks.at(-1)?.xp ?? 0;
export const weekStartMs = (now: number) => weekStart(new Date(now)).getTime();

/** Lessons passed, of the whole course. */
export const lessonsPassed = (c: CourseState) => COURSE.filter((l) => c.done.has(l.id)).length;
