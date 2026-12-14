'use client';

import Link from 'next/link';
import { useSession } from 'next-auth/react';
import { useEffect, useState } from 'react';
import { SongRow } from '@/components/guitar/SongRow';
import { Page, PrimaryLink, SectionHeading } from '@/components/guitar/ui';
import { COURSE, lessonNumber } from '@/lib/guitar/course/course';
import { useCourse } from '@/lib/guitar/course/progress';
import { streakDays, usePracticeSince } from '@/lib/guitar/practice/log';
import { formatDuration } from '@/lib/guitar/practice/signals';
import { getSong, recentIds } from '@/lib/guitar/songs';
import { type SyncStatus, onSyncStatus, syncStatus } from '@/lib/guitar/sync';
import type { GuitarSong } from '@/lib/guitar/types';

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
  const list = rest > 0 ? `${a}, ${b!.toLowerCase()} and ${rest} more` : titles.map((t, i) => (i ? t.toLowerCase() : t)).join(' and ');
  return list;
}

export default function TodayPage() {
  const { data: session, status } = useSession();
  const [now, setNow] = useState<Date | null>(null);
  const [recent, setRecent] = useState<GuitarSong[]>([]);
  const [sync, setSync] = useState<SyncStatus>('idle');
  const [since] = useState(() => new Date(Date.now() - 60 * 86_400_000));
  const { data: practice } = usePracticeSince(since);
  const [minutes, setMinutes] = useState(15);
  const course = useCourse();

  useEffect(() => {
    setNow(new Date());
    setSync(syncStatus());
    const savedMinutes = Number(localStorage.getItem('wsm-guitar-session-minutes'));
    if (savedMinutes) setMinutes(savedMinutes);
    const off = onSyncStatus(setSync);
    void Promise.all(recentIds().slice(0, 3).map(getSong)).then((songs) =>
      setRecent(songs.filter((s): s is GuitarSong => !!s)),
    );
    return () => {
      off();
    };
  }, []);

  const firstName = session?.user?.name?.split(' ')[0];
  const streak = practice ? streakDays(practice) : 0;
  const weekAgo = Date.now() - 7 * 86_400_000;
  const weekSeconds = (practice ?? []).filter((e) => Date.parse(e.startedAt) >= weekAgo).reduce((a, e) => a + e.seconds, 0);
  const practicedToday = (practice ?? []).some((e) => new Date(e.startedAt).toDateString() === new Date().toDateString());

  const lesson = course.ready ? course.next : null;
  const n = lesson ? lessonNumber(lesson.id) : 0;
  const locked = course.lockedTools.length;

  return (
    <Page className="pt-8">
      <div className="flex min-h-[22px] items-center justify-between text-[15px] text-gtr-muted">
        <span>{now ? now.toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' }) : ''}</span>
        <span className="font-semibold text-gtr-ink">{status === 'loading' ? '' : syncLabel(sync, status === 'authenticated')}</span>
      </div>

      <h1 className="mt-7 text-[44px] font-extrabold leading-none tracking-[-1.5px]">
        {now ? `${greeting(now.getHours())}${firstName ? `, ${firstName}` : ''}.` : ' '}
      </h1>
      <p className="mt-3 text-[17px] leading-[1.45] text-gtr-text">
        {!course.ready
          ? ' '
          : lesson
            ? `One thing tonight: ${lesson.title.charAt(0).toLowerCase() + lesson.title.slice(1)}. The session walks you through it.`
            : practicedToday
              ? 'You’ve practiced today. Another round, or a song?'
              : 'One session, planned around your weak spots. Just press start.'}
      </p>

      {lesson ? (
        <Link href={`/guitar/learn/lesson?id=${lesson.id}`} className="mt-6 block rounded-2xl border-[1.5px] border-gtr-rule2 p-4 text-gtr-ink hover:border-gtr-ink">
          <span className="block text-sm font-semibold text-gtr-muted">
            Start here, lesson {n} of {COURSE.length}
          </span>
          <span className="mt-0.5 block text-[22px] font-extrabold leading-tight tracking-[-0.5px]">{lesson.title}</span>
          <span aria-hidden="true" className="mt-3 grid border-r-4 border-gtr-ink" style={{ gridTemplateColumns: `repeat(${COURSE.length}, minmax(0, 1fr))` }}>
            {COURSE.map((l, i) => (
              <span key={l.id} className="flex h-5 items-end border-l-2 border-gtr-ink px-1 pb-1">
                <span className={`h-1.5 w-full rounded-sm ${course.done.has(l.id) ? 'bg-gtr-ink' : i === n - 1 ? 'bg-gtr-cobalt' : ''}`} />
              </span>
            ))}
          </span>
        </Link>
      ) : null}

      <PrimaryLink href={`/guitar/session?min=${minutes}`} className="mt-4">
        {practicedToday ? 'Start another session' : `Start ${now && now.getHours() >= 17 ? 'tonight’s' : 'today’s'} session`}
      </PrimaryLink>
      <p className="mt-3 text-center text-sm text-gtr-muted">
        {lesson ? `Lesson ${n}, then a warm-up and the looper. ` : 'Warm-up, fretboard, looper and ear. '}
        {lesson ? lesson.minutes + Math.max(6, minutes - lesson.minutes) : minutes} minutes.
        {streak ? ` ${streak} ${streak === 1 ? 'day' : 'days'} in a row.` : weekSeconds ? ` ${formatDuration(weekSeconds)} this week.` : ''}
      </p>

      {recent.length ? (
        <section className="mt-10" aria-label="Recent songs">
          <SectionHeading>Pick up where you left off</SectionHeading>
          <div className="mt-1">
            {recent.slice(0, 2).map((s) => (
              <SongRow key={s.id} song={s} />
            ))}
          </div>
        </section>
      ) : (
        <p className="mt-10 text-[17px] leading-normal text-gtr-text">
          Your songs live under <Link href="/guitar/songs">Songs</Link>. Add the ones from this Sunday, or start with a hymn.
        </p>
      )}

      <Link href="/guitar/tools" className="mt-8 flex min-h-[64px] items-center justify-between gap-4 border-y border-gtr-rule py-2.5 text-gtr-ink">
        <span>
          <span className="block text-[17px] font-bold">More tools</span>
          <span className="block text-sm text-gtr-muted">
            {!course.ready
              ? ' '
              : locked
                ? `${openList(course.openTools.map((t) => t.title))} are open. ${locked} more open as you learn.`
                : 'Looper, ear training, fretboard, scales and more.'}
          </span>
        </span>
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true" className="flex-none text-gtr-faint">
          <path d="M9 5l7 7-7 7" />
        </svg>
      </Link>
    </Page>
  );
}
