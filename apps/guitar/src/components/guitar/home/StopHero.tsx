'use client';

import Link from 'next/link';
import { Icon } from '@/components/guitar/icons';
import { Pick } from '@/components/guitar/Pick';
import { LEVELS } from '@/lib/guitar/course/course';
import { type CourseState, chooseStart } from '@/lib/guitar/course/progress';
import { ROUNDS, SESSION_MINUTES, levelStops } from '@/lib/guitar/course/stops';
import { AWAY_DEFAULT_MINUTES } from '@/lib/guitar/practice/plan';
import { levelPick } from '@/lib/guitar/pick';
import { StopPath } from './StopPath';

/** Picks whose level number reads in ink rather than cream. */
const LIGHT = new Set(['mint', 'pearloid', 'amber']);

function LevelBadge({ level }: { level: number }) {
  const kind = levelPick(level);
  return (
    <span className="relative flex-none">
      <Pick size={44} fill={kind} stroke="#FFFFFF" />
      <span
        aria-hidden="true"
        className="absolute inset-x-0 bottom-1.5 top-0 flex items-center justify-center font-display text-[20px] font-black"
        style={{ color: LIGHT.has(kind) ? '#1E1B2E' : '#FFF6E8' }}
      >
        {level}
      </span>
    </span>
  );
}

const CONTINUE =
  'gtr-press mt-4 flex h-[58px] items-center justify-center gap-2 rounded-btn bg-gtr-amber font-display text-[19px] font-extrabold text-gtr-ink no-underline hover:text-gtr-ink';

function AwayLink() {
  return (
    <Link
      href={`/session?away=1&min=${AWAY_DEFAULT_MINUTES}`}
      className="mt-1.5 flex min-h-11 items-center justify-center gap-1.5 text-[14px] font-semibold text-white/80 underline-offset-2 hover:text-white"
    >
      <Icon name="phone" size={16} />
      No guitar? A {AWAY_DEFAULT_MINUTES}-minute phone session
    </Link>
  );
}

/**
 * The one main thing on Today: where you are on your level's path, and the
 * session that works on that stop.
 */
export function StopHero({ course }: { course: CourseState }) {
  const shell = 'mt-4 rounded-[26px] bg-gtr-ink px-[18px] pb-3.5 pt-[18px] text-white';

  if (!course.ready) return <div className={`${shell} min-h-[290px]`} aria-hidden="true" />;

  if (course.fresh) {
    return (
      <section className={shell} aria-labelledby="start-h">
        <h2 id="start-h" className="font-display text-[24px] font-extrabold leading-tight">
          Where are you starting from?
        </h2>
        <p className="mt-1.5 text-[15px] leading-normal text-white/75">
          Six levels, one stop at a time. Already playing on Sundays? A few short checks find your level, so you don’t start over.
        </p>
        <Link href="/start" className={CONTINUE}>
          Find my level
        </Link>
        <button type="button" onClick={() => chooseStart('level1')} className="mt-1.5 flex min-h-11 w-full items-center justify-center text-[15px] font-bold text-white">
          Start at Level 1
        </button>
      </section>
    );
  }

  const lesson = course.next;
  if (!lesson) {
    return (
      <section className={shell} aria-labelledby="hero-h">
        <div className="flex items-center gap-3">
          <Pick size={44} fill={levelPick(LEVELS.length)} stroke="#FFFFFF" mark="check" />
          <span>
            <span className="block text-[13px] text-white/65">Every level cleared</span>
            <span id="hero-h" className="block font-display text-[21px] font-extrabold leading-tight">
              Six picks earned
            </span>
          </span>
        </div>
        <p className="mt-3 text-[15px] leading-normal text-white/75">Sessions now mix a tempo climb, your weak spots, the looper and ear, weighted toward what slips.</p>
        <Link href="/session?away=0" className={CONTINUE}>
          <Icon name="play" size={18} filled />
          Start a session
        </Link>
        <AwayLink />
      </section>
    );
  }

  const level = LEVELS[lesson.level - 1]!;
  const stops = levelStops(level.n, course.done);
  const here = stops.find((s) => s.state === 'current')!;
  return (
    <section className={shell} aria-labelledby="hero-h">
      <Link href="/learn" className="flex items-center gap-3 text-white no-underline hover:text-white">
        <LevelBadge level={level.n} />
        <span className="min-w-0 flex-1">
          <span className="block text-[13px] text-white/65">
            Level {level.n}, {level.title}
          </span>
          <span id="hero-h" className="block font-display text-[21px] font-extrabold leading-[1.15]">
            Stop {here.index} of {stops.length}: {lesson.title}
          </span>
        </span>
      </Link>
      <div className="mt-3.5">
        <StopPath stops={stops} dark />
      </div>
      <ol className="mt-4 flex gap-1.5" aria-label="Tonight’s rounds">
        {ROUNDS.map((r) => (
          <li key={r.id} className="flex min-w-0 flex-1 flex-col gap-1">
            <span aria-hidden="true" className="h-1.5 rounded-[3px] bg-white/20" />
            <span className="whitespace-nowrap text-[12px] font-bold">{r.title}</span>
            <span className="text-[11px] text-white/60">{r.minutes} min</span>
          </li>
        ))}
      </ol>
      <Link href="/session?away=0" className={CONTINUE}>
        <Icon name="play" size={18} filled />
        Continue, {SESSION_MINUTES} min
      </Link>
      <AwayLink />
    </section>
  );
}
