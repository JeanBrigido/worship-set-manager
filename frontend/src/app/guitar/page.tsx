'use client';

import Link from 'next/link';
import { useSession } from 'next-auth/react';
import { useEffect, useMemo, useState } from 'react';
import { WeekRow } from '@/components/guitar/WeekRow';
import { Page, PrimaryLink, Segmented } from '@/components/guitar/ui';
import { spotsFor } from '@/lib/guitar/practice/coach';
import { AREA_NAMES } from '@/lib/guitar/practice/tips';
import { readAway, useCoach, writeAway } from '@/lib/guitar/practice/useCoach';
import { AWAY_DEFAULT_MINUTES } from '@/lib/guitar/practice/plan';
import { checkSummary, placeText } from '@/lib/guitar/course/course';
import { useCourse } from '@/lib/guitar/course/progress';
import { usePracticeSince } from '@/lib/guitar/practice/log';
import { ladder, pickClimb, tempoResults, weekStart } from '@/lib/guitar/practice/tempo';
import { addDays, daysPracticed, goalLine, reminderText, weekDays } from '@/lib/guitar/practice/week';
import { useReminder, useWeekGoal } from '@/lib/guitar/practice/weekPrefs';
import { type SyncStatus, onSyncStatus, syncStatus } from '@/lib/guitar/sync';

function greeting(hour: number): string {
  if (hour < 5) return 'Late night';
  if (hour < 12) return 'Morning';
  if (hour < 18) return 'Afternoon';
  return 'Evening';
}

function syncLabel(status: SyncStatus, signedIn: boolean): string {
  if (!signedIn) return 'Saved on this device';
  switch (status) {
    case 'syncing':
      return 'Backing up…';
    case 'offline':
      return 'Offline. Saved on this device';
    case 'error':
      return 'Backup will retry';
    default:
      return 'Backed up';
  }
}

/** "Looper, chord library and 2 more" */
function openList(titles: string[]): string {
  const [a, b] = titles;
  const rest = titles.length - 2;
  return rest > 0 ? `${a}, ${b!.toLowerCase()} and ${rest} more` : titles.map((t, i) => (i ? t.toLowerCase() : t)).join(' and ');
}

function Chevron() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true" className="flex-none text-gtr-faint">
      <path d="M9 5l7 7-7 7" />
    </svg>
  );
}

const SINCE = new Date(0);

export default function TodayPage() {
  const { data: session, status } = useSession();
  const [now, setNow] = useState<Date | null>(null);
  const [sync, setSync] = useState<SyncStatus>('idle');
  const { data: practice, loaded } = usePracticeSince(SINCE);
  const [minutes, setMinutes] = useState(15);
  const course = useCourse();
  const [goal] = useWeekGoal();
  const { reminder, loaded: reminderLoaded } = useReminder();
  const coach = useCoach();
  const [away, setAwayState] = useState(false);
  const setAway = (v: boolean) => {
    setAwayState(v);
    writeAway(v);
  };

  useEffect(() => {
    setNow(new Date());
    setAwayState(readAway());
    setSync(syncStatus());
    const savedMinutes = Number(localStorage.getItem('wsm-guitar-session-minutes'));
    if (savedMinutes) setMinutes(savedMinutes);
    return onSyncStatus(setSync);
  }, []);

  const list = useMemo(() => practice ?? [], [practice]);
  const days = useMemo(() => (now ? weekDays(list, now) : []), [list, now]);
  const done = now ? daysPracticed(list, weekStart(now), addDays(weekStart(now), 7)) : 0;
  const missed = days.some((d) => d.state === 'missed');
  const climb = useMemo(() => pickClimb(ladder(tempoResults(list))), [list]);
  const practicedToday = days.some((d) => d.state === 'done' && now && d.date.toDateString() === now.toDateString());

  const firstName = session?.user?.name?.split(' ')[0];
  const lesson = course.ready ? course.next : null;
  const locked = course.lockedTools.length;
  const total = lesson ? lesson.minutes + Math.max(6, minutes - lesson.minutes) : minutes;
  const spots = spotsFor(coach.spots, away);
  const evening = !!now && now.getHours() >= 17;

  return (
    <Page className="pt-8">
      <div className="flex min-h-[22px] items-center justify-between text-[15px] text-gtr-muted">
        <span>{now ? now.toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' }) : ''}</span>
        <span className="font-semibold text-gtr-ink">{status === 'loading' ? '' : syncLabel(sync, status === 'authenticated')}</span>
      </div>

      <h1 className="mt-6 text-[44px] font-extrabold leading-none tracking-[-1.5px]">
        {now ? `${greeting(now.getHours())}${firstName ? `, ${firstName}` : ''}.` : ' '}
      </h1>

      <Link href="/guitar/week" className="mt-6 block text-gtr-ink no-underline hover:text-gtr-ink">
        <span className="flex items-baseline justify-between gap-3">
          <span className="text-[17px] font-bold">{loaded ? `${done} of ${goal} practice days this week` : ' '}</span>
          <span className="text-sm text-gtr-muted">{loaded ? goalLine(done, goal) : ''}</span>
        </span>
        <span className="mt-3 block">
          <WeekRow days={days} />
        </span>
        {missed && done < goal ? (
          <span className="mt-2.5 block text-sm leading-snug text-gtr-muted">Missed a day? That’s fine. The goal is the week, not every day.</span>
        ) : null}
      </Link>

      {away ? null : lesson ? (
        <Link href={`/guitar/learn/lesson?id=${lesson.id}`} className="mt-7 block border-t border-gtr-rule pt-5 text-gtr-ink no-underline hover:text-gtr-ink">
          <span className="block text-[15px] text-gtr-muted">{placeText(lesson.id)}</span>
          <span className="mt-1.5 block text-[30px] font-extrabold leading-[1.05] tracking-[-1px]">{lesson.title}</span>
          <span className="mt-3 flex items-center gap-2.5 text-[15px] leading-snug text-gtr-text">
            <span className="flex h-[26px] flex-none items-center rounded-md bg-[#E4E8FE] px-2.5 text-[13px] font-bold text-gtr-cobalt-hover">Check</span>
            {checkSummary(lesson.check)}
          </span>
        </Link>
      ) : course.ready ? (
        <div className="mt-7 border-t border-gtr-rule pt-5">
          <p className="text-[17px] font-bold">You’ve finished all six levels.</p>
          <p className="mt-1 text-[15px] leading-normal text-gtr-text">Sessions now mix a tempo climb, the fretboard, the looper and ear training, weighted toward your weak spots.</p>
        </div>
      ) : null}

      <Segmented
        label="Is your guitar nearby?"
        className="mt-7"
        value={away ? 'away' : 'guitar'}
        onChange={(v) => setAway(v === 'away')}
        options={[
          { value: 'guitar', label: 'Guitar in hand' },
          { value: 'away', label: 'No guitar' },
        ]}
      />

      {away ? (
        <>
          <PrimaryLink href={`/guitar/session?away=1&min=${AWAY_DEFAULT_MINUTES}`} className="mt-4 bg-gtr-ink hover:bg-gtr-ink">
            Start a no-guitar session
          </PrimaryLink>
          <p className="mt-2.5 text-center text-sm text-gtr-muted">Your weak spots, numbers in keys, capo math and an ear drill. {AWAY_DEFAULT_MINUTES} minutes, anywhere.</p>
        </>
      ) : (
        <>
          <PrimaryLink href={`/guitar/session?min=${minutes}`} className="mt-4">
            {practicedToday ? 'Start another session' : `Start ${evening ? 'tonight’s' : 'today’s'} session`}
          </PrimaryLink>
          <p className="mt-2.5 text-center text-sm text-gtr-muted">
            {!course.ready
              ? ' '
              : lesson
                ? `The lesson and its check, a tempo climb, then your weak spot and a no-guitar drill. ${total} minutes.`
                : `Tempo climb, your weak spot, a no-guitar drill, the looper and ear. ${total} minutes.`}
          </p>
        </>
      )}

      <section aria-labelledby="work-on" className="mt-8">
        <h2 id="work-on" className="text-[22px] font-extrabold tracking-[-0.5px]">
          What to work on
        </h2>
        <p className="mt-1 text-sm leading-snug text-gtr-muted">
          {spots.length ? 'From your drills over the last two weeks. Each fix takes about 3 minutes.' : coach.ready ? 'Nothing stands out yet. As you drill, the notes, keys and changes you miss show up here, with a tip and a quick fix.' : ' '}
        </p>
        {spots.length ? (
          <ul className="mt-2.5 border-t border-gtr-rule">
            {spots.map((w) => (
              <li key={w.id}>
                <Link href={`/guitar/fix?id=${encodeURIComponent(w.id)}`} className="flex min-h-[76px] items-center gap-3.5 border-b border-gtr-rule py-3 text-gtr-ink no-underline hover:text-gtr-ink">
                  <span className="flex h-11 w-11 flex-none items-center justify-center rounded-[10px] bg-gtr-soft text-xs font-extrabold">{AREA_NAMES[w.area].tag}</span>
                  <span className="min-w-0 flex-1">
                    <span className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                      <span className="text-base font-bold">{w.title}</span>
                      {w.away && !away ? <span className="rounded-[5px] bg-[#E4E8FE] px-1.5 py-0.5 text-xs font-bold text-gtr-cobalt-hover">No guitar</span> : null}
                    </span>
                    <span className="mt-0.5 block text-sm leading-snug text-gtr-muted">{w.why}</span>
                  </span>
                  <Chevron />
                </Link>
              </li>
            ))}
          </ul>
        ) : null}
        {coach.solid.length ? (
          <p className="mt-4 flex items-start gap-2.5 text-sm leading-snug text-gtr-text">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="mt-px flex-none text-gtr-ink">
              <path d="M5 12.5l4.5 4.5L19 7" />
            </svg>
            <span>
              <strong className="text-gtr-ink">Solid now:</strong> {coach.solid.join(', ')}.
            </span>
          </p>
        ) : null}
      </section>

      <div className="mt-7">
        <Link href="/guitar/tempo" className={`${away ? 'hidden' : 'flex'} min-h-[72px] items-center gap-3.5 border-y border-gtr-rule py-2.5 text-gtr-ink no-underline hover:text-gtr-ink`}>
          <span aria-hidden="true" className="grid h-11 w-11 flex-none grid-rows-4 gap-[3px]">
            <span className="rounded-sm bg-gtr-rule2" />
            <span className="rounded-sm bg-gtr-cobalt" />
            <span className="rounded-sm bg-gtr-ink" />
            <span className="rounded-sm bg-gtr-ink" />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block text-base font-bold">{loaded ? `${evening ? 'Tonight’s' : 'Today’s'} climb: ${climb.name} at ${climb.next}` : 'Tempo ladder'}</span>
            <span className="mt-0.5 block text-sm text-gtr-muted">
              {loaded ? (climb.best !== null ? `Clean at ${climb.best} so far. One clean minute moves you up.` : 'A new change, starting slow. One clean minute moves you up.') : ' '}
            </span>
          </span>
          <Chevron />
        </Link>

        <Link href="/guitar/week" className={`flex min-h-[60px] items-center gap-3.5 border-b border-gtr-rule ${away ? 'border-t' : ''} text-gtr-ink no-underline hover:text-gtr-ink`}>
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="mx-[11px] flex-none text-gtr-muted">
            <path d="M6 8a6 6 0 1 1 12 0c0 7 3 9 3 9H3s3-2 3-9" />
            <path d="M10.3 21a1.94 1.94 0 0 0 3.4 0" />
          </svg>
          <span className="flex-1 text-[15px] text-gtr-text">
            {!reminderLoaded ? ' ' : reminder ? `Reminder at ${reminderText(reminder)}` : 'Set a practice reminder'}
          </span>
          <Chevron />
        </Link>

        <Link href="/guitar/tools" className="flex min-h-[64px] items-center justify-between gap-4 border-b border-gtr-rule py-2.5 text-gtr-ink no-underline hover:text-gtr-ink">
          <span>
            <span className="block text-base font-bold">More tools</span>
            <span className="block text-sm text-gtr-muted">
              {!course.ready
                ? ' '
                : locked
                  ? `${openList(course.openTools.map((t) => t.title))} are open. ${locked} more open as you learn.`
                  : 'Looper, ear training, fretboard, scales and more.'}
            </span>
          </span>
          <Chevron />
        </Link>
      </div>
    </Page>
  );
}
