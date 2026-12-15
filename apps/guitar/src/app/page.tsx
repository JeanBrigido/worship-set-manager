'use client';

import Link from 'next/link';
import { useSession } from 'next-auth/react';
import { useEffect, useMemo, useState } from 'react';
import { StopHero } from '@/components/guitar/home/StopHero';
import { PartsAfter, PartsCard, PartsHero, partsLead } from '@/components/guitar/home/PartsCard';
import { SundayCard } from '@/components/guitar/home/SundayCard';
import { ToolGrid } from '@/components/guitar/home/ToolGrid';
import { Icon } from '@/components/guitar/icons';
import { Pick } from '@/components/guitar/Pick';
import { Page } from '@/components/guitar/ui';
import { spotsFor } from '@/lib/guitar/practice/coach';
import { useCoach } from '@/lib/guitar/practice/useCoach';
import { useReport, xpThisWeek } from '@/lib/guitar/practice/useReport';
import { useCourse } from '@/lib/guitar/course/progress';
import { usePracticeSince } from '@/lib/guitar/practice/log';
import { weekStart } from '@/lib/guitar/practice/tempo';
import { addDays, daysPracticed } from '@/lib/guitar/practice/week';
import { useWeekGoal } from '@/lib/guitar/practice/weekPrefs';
import { BadgeCelebration } from '@/components/guitar/profile/BadgeCelebration';
import { Avatar, useSyncStatus } from '@/components/guitar/profile/parts';
import { useAccolades } from '@/lib/guitar/practice/useBadges';
import { lessonsPassed } from '@/lib/guitar/practice/useReport';
import { useSundayParts } from '@/lib/guitar/parts/useSundayParts';

function greeting(hour: number): string {
  if (hour < 5) return 'Late night';
  if (hour < 12) return 'Morning';
  if (hour < 18) return 'Afternoon';
  return 'Evening';
}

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

/**
 * Today: one main action (continue on your stop), then Sunday's set, the
 * tools used most, your weak spot and your progress.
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
  const changes = report.skills.find((x) => x.id === 'changes');
  const sunday = useSundayParts();
  const lead = partsLead(sunday);

  useEffect(() => {
    setNow(new Date());
  }, []);

  const list = useMemo(() => practice ?? [], [practice]);
  const done = now ? daysPracticed(list, weekStart(now), addDays(weekStart(now), 7)) : 0;
  const spot = spotsFor(coach.spots, false, 1)[0];
  const firstName = session?.user?.name?.split(' ')[0];

  return (
    <Page className="pb-6 pt-7">
      <div className="flex min-h-[40px] items-center justify-between text-[14px] text-gtr-muted">
        <span>{now ? now.toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' }) : ''}</span>
        {status === 'authenticated' ? (
          <Link href="/you" aria-label="You: profile, badges and settings" className="gtr-press flex rounded-full">
            <Avatar name={session?.user?.name} sync={sync} />
          </Link>
        ) : status === 'unauthenticated' ? (
          <Link
            href="/you"
            className="gtr-press flex h-10 items-center gap-1.5 rounded-full bg-gtr-card pl-2.5 pr-3.5 text-[14px] font-extrabold text-gtr-ink no-underline hover:text-gtr-ink"
          >
            <svg width={18} height={18} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.2} strokeLinecap="round" aria-hidden="true">
              <circle cx="12" cy="8.5" r="4" />
              <path d="M4.5 20a7.5 7.5 0 0 1 15 0" />
            </svg>
            Sign in
          </Link>
        ) : null}
      </div>

      <h1 className="mt-1 font-display text-[34px] font-black leading-none tracking-[-0.8px]">
        {now ? `${greeting(now.getHours())}${firstName ? `, ${firstName}` : ''}.` : ' '}
      </h1>

      {lead ? (
        <>
          <PartsHero sunday={sunday} />
          {course.fresh ? <StopHero course={course} /> : <PartsAfter sunday={sunday} course={course} />}
        </>
      ) : (
        <StopHero course={course} />
      )}
      {status === 'unauthenticated' && report.ready ? <SignInNudge lessons={lessonsPassed(course)} xp={report.total} /> : null}
      {lead ? null : (
        <>
          <SundayCard />
          <PartsCard sunday={sunday} />
        </>
      )}
      <ToolGrid course={course} />

      {spot ? (
        <Link
          href={`/fix?id=${encodeURIComponent(spot.id)}`}
          className="gtr-press mt-3 flex items-center gap-3 rounded-[22px] bg-gtr-card px-3.5 py-3 text-gtr-ink no-underline hover:text-gtr-ink"
        >
          <Pick size={26} fill="amber" tilt="right" />
          <span className="min-w-0 flex-1">
            <span className="block text-[15px] font-extrabold">Fix: {spot.title}</span>
            <span className="block text-[13px] leading-snug text-gtr-muted">{spot.why}</span>
          </span>
          <Icon name="chevron" size={18} className="text-gtr-faint" />
        </Link>
      ) : null}

      <Link href="/progress" className="gtr-press mt-3 block rounded-[22px] bg-gtr-card px-4 py-3.5 text-gtr-ink no-underline hover:text-gtr-ink">
        <span className="flex items-center justify-between">
          <span className="font-display text-[18px] font-extrabold">Your progress</span>
          <Icon name="chevron" size={18} className="text-gtr-faint" />
        </span>
        <span className="mt-2.5 grid grid-cols-3 gap-2">
          <span>
            <span className="block font-display text-[24px] font-black leading-tight">{report.ready ? xpThisWeek(report).toLocaleString() : ' '}</span>
            <span className="block text-[12px] text-gtr-muted">XP this week</span>
          </span>
          <span>
            <span className="block font-display text-[24px] font-black leading-tight">{report.ready ? (changes?.pct === null || !changes ? '–' : `${changes.pct}%`) : ' '}</span>
            <span className="block text-[12px] text-gtr-muted">Changes in time</span>
          </span>
          <span>
            <span className="flex h-[30px] items-center gap-0.5" aria-hidden="true">
              {Array.from({ length: goal }, (_, i) => (
                <Pick key={i} size={15} fill={i < done ? 'amber' : 'none'} stroke={i < done ? '#1E1B2E' : '#8E89A3'} dashed={i >= done} />
              ))}
            </span>
            <span className="block text-[12px] text-gtr-muted">{loaded ? `${done} of ${goal} days` : ' '}</span>
          </span>
        </span>
      </Link>
      <BadgeCelebration acc={acc} />
    </Page>
  );
}
