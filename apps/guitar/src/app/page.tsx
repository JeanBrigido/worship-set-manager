'use client';

import Link from 'next/link';
import { useSession } from 'next-auth/react';
import { useEffect, useMemo, useState } from 'react';
import { PartsAfter, PartsCard, PartsHero, partsLead } from '@/components/guitar/home/PartsCard';
import { SundayCard } from '@/components/guitar/home/SundayCard';
import { ToolGrid } from '@/components/guitar/home/ToolGrid';
import { Icon } from '@/components/guitar/icons';
import { Pick, PickMeter } from '@/components/guitar/Pick';
import { Page } from '@/components/guitar/ui';
import { spotsFor } from '@/lib/guitar/practice/coach';
import { useCoach } from '@/lib/guitar/practice/useCoach';
import { useReport, xpThisWeek } from '@/lib/guitar/practice/useReport';
import { type CourseState, chooseStart, useCourse } from '@/lib/guitar/course/progress';
import { LEVELS } from '@/lib/guitar/course/course';
import { ROUNDS, SESSION_MINUTES, levelStops } from '@/lib/guitar/course/stops';
import { AWAY_DEFAULT_MINUTES } from '@/lib/guitar/practice/plan';
import { LEVEL_PICKS, levelPick, pickName } from '@/lib/guitar/pick';
import { streakDays } from '@/lib/guitar/practice/log';
import { usePracticeSince } from '@/lib/guitar/practice/log';
import { weekStart } from '@/lib/guitar/practice/tempo';
import { addDays, daysPracticed } from '@/lib/guitar/practice/week';
import { useWeekGoal } from '@/lib/guitar/practice/weekPrefs';
import { BadgeCelebration } from '@/components/guitar/profile/BadgeCelebration';
import { Avatar, useSyncStatus } from '@/components/guitar/profile/parts';
import { useAccolades } from '@/lib/guitar/practice/useBadges';
import { lessonsPassed } from '@/lib/guitar/practice/useReport';
import { useSundayParts } from '@/lib/guitar/parts/useSundayParts';


const NUDGE_KEY = 'gtr-signin-nudge-v1';
const NUDGE_WAIT = 7 * 86_400_000;
const SIGN_IN = `/signin?callbackUrl=${encodeURIComponent('/progress?welcome=1')}`;

/** Signed out with progress to lose: what's only on this phone, until "Not now" (for a week). */
function SignInNudge({ lessons, xp }: { lessons: number; xp: number }) {
  const [hidden, setHidden] = useState(true);
  useEffect(() => {
    const until = Number(localStorage.getItem(NUDGE_KEY) ?? 0);
    setHidden(Date.now() < until);
  }, []);
  if (hidden || (lessons === 0 && xp === 0)) return null;
  const what = [lessons ? `${lessons} ${lessons === 1 ? 'lesson' : 'lessons'}` : '', xp ? `${xp.toLocaleString()} XP` : ''].filter(Boolean).join(' and ');
  const notNow = () => {
    try {
      localStorage.setItem(NUDGE_KEY, String(Date.now() + NUDGE_WAIT));
    } catch {
      // Storage unavailable: it hides for this visit.
    }
    setHidden(true);
  };
  return (
    <div className="mt-3 flex items-center gap-3 rounded-[22px] bg-gtr-card px-3.5 py-3 shadow-[inset_0_0_0_2px_#E0942F]">
      <Icon name="phone" size={22} className="flex-none text-gtr-muted" />
      <span className="min-w-0 flex-1">
        <span className="block text-[15px] font-extrabold">Only on this phone</span>
        <span className="block text-[13px] leading-snug text-gtr-muted">
          {what}. Sign in to keep {lessons + xp > 1 ? 'them' : 'it'}.
        </span>
        <button type="button" onClick={notNow} className="mt-0.5 text-[13px] font-bold text-gtr-ink">
          Not now
        </button>
      </span>
      <Link
        href={SIGN_IN}
        className="gtr-press flex h-[38px] flex-none items-center rounded-xl bg-gtr-ink px-3.5 text-[14px] font-extrabold text-white no-underline hover:text-white"
      >
        Sign in
      </Link>
    </div>
  );
}

const SINCE = new Date(0);

const TILE = 'rounded-tile bg-gtr-card';

/** The tuner, one tap from Today: a pick with a needle. */
function TunerButton() {
  return (
    <Link href="/tuner" aria-label="Tuner" className="gtr-press flex h-12 w-12 items-center justify-center rounded-full bg-gtr-card">
      <svg width="22" height="24" viewBox="0 0 100 110" aria-hidden="true">
        <path d="M50 106 C40 98 8 62 4 38 C0 14 22 4 50 4 C78 4 100 14 96 38 C92 62 60 98 50 106 Z" fill="none" stroke="#1E1B2E" strokeWidth="8" strokeLinejoin="round" />
        <path d="M50 84V40" stroke="#1E1B2E" strokeWidth="8" strokeLinecap="round" />
      </svg>
    </Link>
  );
}

/** Where you are: this level's pick filling as its stops clear. */
function LevelTile({ course }: { course: CourseState }) {
  const lesson = course.next;
  if (!lesson) {
    return (
      <Link href="/learn" className={`gtr-press mt-2 flex items-center gap-4 px-4 py-2.5 text-gtr-ink no-underline hover:text-gtr-ink ${TILE}`}>
        <Pick size={76} fill={levelPick(LEVELS.length)} mark="check" label="Every level cleared" />
        <span>
          <span className="block text-[13px] text-gtr-muted">Every level cleared</span>
          <span className="block font-display text-[30px] font-extrabold leading-[1.1]">Six picks earned</span>
          <span className="mt-1.5 block text-[15px] text-gtr-text">Sessions now work on whatever slips.</span>
        </span>
      </Link>
    );
  }
  const level = LEVELS[lesson.level - 1]!;
  const stops = levelStops(level.n, course.done);
  const cleared = stops.filter((x) => x.state === 'cleared').length;
  const kind = levelPick(level.n);
  return (
    <Link href="/learn" className={`gtr-press mt-2 flex items-center gap-4 px-4 py-2.5 text-gtr-ink no-underline hover:text-gtr-ink ${TILE}`}>
      <PickMeter value={cleared / stops.length} size={76} fill={kind} label={`Level ${level.n}: ${cleared} of ${stops.length} stops cleared`}>
        {level.n}
      </PickMeter>
      <span className="min-w-0 flex-1">
        <span className="block text-[13px] text-gtr-muted">
          Level {level.n}, filling {pickName(kind).replace(/^the /, '')}
        </span>
        <span className="block whitespace-nowrap font-display text-[30px] font-extrabold leading-[1.1] tabular-nums">
          {cleared} <span className="text-[18px] font-semibold text-gtr-muted">of {stops.length} stops</span>
        </span>
        <span className="mt-1.5 block text-[15px] leading-snug text-gtr-text">
          {stops.length - cleared === 1 ? 'One stop to the pick.' : `${stops.length - cleared} stops to the pick.`}
        </span>
      </span>
    </Link>
  );
}

/** Days in a row, and this week's practice days as picks. */
function StreakTile({
  streak,
  done,
  goal,
  loaded,
  xp,
  changes,
}: {
  streak: number;
  done: number;
  goal: number;
  loaded: boolean;
  /** XP since Monday, once the report has loaded. */
  xp: number | null;
  /** Changes in time over the last 30 days, or null before enough were heard. */
  changes: number | null;
}) {
  return (
    <Link href="/progress" className={`gtr-press mt-2.5 block px-4 py-2.5 text-gtr-ink no-underline hover:text-gtr-ink ${TILE}`}>
      <span className="flex items-center justify-between gap-2.5">
        <span>
          <span className="block font-display text-[22px] font-extrabold leading-[1.1]">
            {!loaded ? ' ' : streak > 1 ? `${streak} days in a row` : streak === 1 ? '1 day so far' : 'Start a streak today'}
          </span>
          <span className="mt-0.5 block text-[13px] text-gtr-muted">
            This week: {done} of {goal} practice days
          </span>
        </span>
        <span className="flex flex-none gap-1" role="img" aria-label={`This week: ${done} of ${goal} practice days`}>
          {Array.from({ length: goal }, (_, i) => (
            <Pick key={i} size={23} fill={i < done ? LEVEL_PICKS[i % LEVEL_PICKS.length] : 'card'} dashed={i >= done} />
          ))}
        </span>
      </span>
      <span className="mt-2 flex items-center gap-4 whitespace-nowrap border-t border-gtr-rule pt-2">
        <span>
          <span className="font-display text-[18px] font-extrabold tabular-nums">{xp === null ? '–' : xp.toLocaleString()}</span>{' '}
          <span className="text-[13px] text-gtr-muted">XP this week</span>
        </span>
        <span>
          <span className="font-display text-[18px] font-extrabold tabular-nums">{changes === null ? '–' : `${changes}%`}</span>{' '}
          <span className="text-[13px] text-gtr-muted">changes in time</span>
        </span>
        <Icon name="chevron" size={18} className="ml-auto flex-none text-gtr-faint" />
      </span>
    </Link>
  );
}

/** Tonight's session as four numbered picks, then the way in. */
function SessionPlan({ course, fix }: { course: CourseState; fix: string | null }) {
  if (!course.ready) return <div className="mt-3.5 min-h-[260px]" aria-hidden="true" />;
  if (course.fresh) {
    return (
      <section aria-labelledby="start-h" className="mt-3.5">
        <h1 id="start-h" className="font-display text-[30px] font-extrabold leading-[1.05]">
          Where are you starting from?
        </h1>
        <p className={`mt-2.5 px-4 py-3 text-[15px] leading-normal text-gtr-text ${TILE}`}>
          Six levels, one stop at a time. Already playing on Sundays? A few short checks find your level, so you don’t start over.
        </p>
        <Link href="/start" className="gtr-press mt-3 flex h-16 items-center justify-center rounded-btn bg-gtr-ink font-display text-[22px] font-extrabold text-white no-underline hover:text-white">
          Find my level
        </Link>
        <button type="button" onClick={() => chooseStart('level1')} className="mt-1 flex min-h-11 w-full items-center justify-center text-[15px] font-semibold text-gtr-ink">
          Start at Level 1
        </button>
      </section>
    );
  }
  const lesson = course.next;
  const subs: Record<string, string> = {
    warm: 'A slow minute to loosen up',
    learn: lesson ? lesson.title : 'Your weakest skill',
    use: lesson ? 'The stop’s check, heard by the app' : 'A tempo climb',
    fix: fix ?? 'Your weak spot, slower',
  };
  return (
    <section aria-labelledby="session-h" className="mt-3.5">
      <div className="flex items-baseline justify-between">
        <h1 id="session-h" className="font-display text-[30px] font-extrabold leading-[1.05]">
          Today’s session
        </h1>
        <span className="text-[15px] text-gtr-muted">{SESSION_MINUTES} min</span>
      </div>
      <ol className={`mt-2.5 py-1 ${TILE}`}>
        {ROUNDS.map((r, i) => (
          <li key={r.id} className="flex items-center gap-3 border-b border-gtr-rule px-4 py-1.5 last:border-b-0">
            <span className="relative flex-none">
              <Pick size={30} fill={i === 0 ? 'mint' : 'card'} />
              <span aria-hidden="true" className="absolute inset-x-0 top-0 flex h-[26px] items-center justify-center font-display text-[15px] font-extrabold">
                {i + 1}
              </span>
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-[15px] font-semibold leading-[1.3]">{r.title}</span>
              <span className="block text-[13px] leading-[1.35] text-gtr-muted">{subs[r.id]}</span>
            </span>
            <span className="whitespace-nowrap text-[13px] text-gtr-muted">{r.minutes} min</span>
          </li>
        ))}
      </ol>
    </section>
  );
}

/**
 * Today: where you are, your streak, tonight's session and what the coach
 * noticed, then the way in. Sunday's parts, the tools and sign-in follow.
 */
export default function TodayPage() {
  const { data: session, status } = useSession();
  const [now, setNow] = useState<Date | null>(null);
  const sync = useSyncStatus();
  const { data: practice, loaded } = usePracticeSince(SINCE);
  const course = useCourse();
  const [goal] = useWeekGoal();
  const coach = useCoach();
  const report = useReport();
  const acc = useAccolades(report);
  const sunday = useSundayParts();
  const lead = partsLead(sunday);

  useEffect(() => {
    setNow(new Date());
  }, []);

  const list = useMemo(() => practice ?? [], [practice]);
  const done = now ? daysPracticed(list, weekStart(now), addDays(weekStart(now), 7)) : 0;
  const streak = now ? streakDays(list, now) : 0;
  const spot = spotsFor(coach.spots, false, 1)[0];

  return (
    <Page className="!pt-3 pb-6">
      <div className="flex min-h-12 items-center justify-between">
        <span className="font-display text-[22px] font-extrabold">{now ? now.toLocaleDateString('en-US', { weekday: 'long' }) : ' '}</span>
        <span className="-mr-2 flex items-center gap-2">
          {status === 'authenticated' ? (
            <Link href="/you" aria-label="You: profile, badges and settings" className="gtr-press flex rounded-full">
              <Avatar name={session?.user?.name} sync={sync} size={48} />
            </Link>
          ) : status === 'unauthenticated' ? (
            <Link
              href="/you"
              className="gtr-press flex h-12 items-center gap-1.5 rounded-full bg-gtr-card pl-3 pr-4 text-[14px] font-semibold text-gtr-ink no-underline hover:text-gtr-ink"
            >
              <svg width={18} height={18} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.2} strokeLinecap="round" aria-hidden="true">
                <circle cx="12" cy="8.5" r="4" />
                <path d="M4.5 20a7.5 7.5 0 0 1 15 0" />
              </svg>
              Sign in
            </Link>
          ) : null}
          <TunerButton />
        </span>
      </div>

      {lead ? <PartsHero sunday={sunday} /> : null}

      {course.ready && !course.fresh ? (
        <>
          <LevelTile course={course} />
          <StreakTile
            streak={streak}
            done={done}
            goal={goal}
            loaded={loaded}
            xp={report.ready ? xpThisWeek(report) : null}
            changes={report.ready ? (report.skills.find((x) => x.id === 'changes')?.pct ?? null) : null}
          />
        </>
      ) : null}

      <SessionPlan course={course} fix={spot?.title ?? null} />

      {spot && course.ready && !course.fresh ? (
        <Link
          href={`/fix?id=${encodeURIComponent(spot.id)}`}
          className={`gtr-press mt-2.5 block border-l-[6px] border-gtr-amber px-3.5 py-2.5 text-[15px] leading-[1.4] text-gtr-text no-underline hover:text-gtr-text ${TILE}`}
        >
          <b className="font-semibold text-gtr-ink">Coach:</b> {spot.why} It’s in today’s Fix round.
        </Link>
      ) : null}

      {course.ready && !course.fresh ? (
        <div className="pb-1 pt-4">
          <p className="mb-1.5 flex items-center justify-center gap-1.5 text-[13px] text-gtr-muted">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M5 13l4 4L19 7" />
            </svg>
            Saved for offline
          </p>
          <Link
            href="/session?away=0"
            className="gtr-press flex h-16 items-center justify-center rounded-btn bg-gtr-ink font-display text-[22px] font-extrabold text-white no-underline hover:text-white"
          >
            Start session
          </Link>
          <Link
            href={`/session?away=1&min=${AWAY_DEFAULT_MINUTES}`}
            className="mt-1 flex min-h-11 items-center justify-center gap-1.5 text-[14px] font-semibold text-gtr-text"
          >
            <Icon name="phone" size={16} />
            No guitar? A {AWAY_DEFAULT_MINUTES}-minute phone session
          </Link>
        </div>
      ) : null}

      {status === 'unauthenticated' && report.ready ? <SignInNudge lessons={lessonsPassed(course)} xp={report.total} /> : null}
      {lead ? (
        course.fresh ? null : <PartsAfter sunday={sunday} course={course} />
      ) : (
        <>
          <SundayCard />
          <PartsCard sunday={sunday} />
        </>
      )}
      <ToolGrid course={course} />
      <BadgeCelebration acc={acc} />
    </Page>
  );
}
