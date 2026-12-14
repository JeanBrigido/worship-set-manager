'use client';

import { COMMON_PROGRESSIONS, formatChord, numberToChord, parseKey, progressionNumbers } from '@wsm/theory';
import Link from 'next/link';
import { useSession } from 'next-auth/react';
import { useEffect, useState } from 'react';
import { BarRow } from '@/components/guitar/Chart';
import { SongRow } from '@/components/guitar/SongRow';
import { Page, PrimaryLink, SecondaryLink, SectionHeading, Tip } from '@/components/guitar/ui';
import { streakDays, usePracticeSince } from '@/lib/guitar/practice/log';
import { formatDuration } from '@/lib/guitar/practice/signals';
import { getSong, recentIds } from '@/lib/guitar/songs';
import { type SyncStatus, onSyncStatus, syncStatus } from '@/lib/guitar/sync';
import type { GuitarSong } from '@/lib/guitar/types';

const G = parseKey('G')!;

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

export default function TodayPage() {
  const { data: session, status } = useSession();
  const [now, setNow] = useState<Date | null>(null);
  const [recent, setRecent] = useState<GuitarSong[]>([]);
  const [sync, setSync] = useState<SyncStatus>('idle');
  const [since] = useState(() => new Date(Date.now() - 60 * 86_400_000));
  const { data: practice } = usePracticeSince(since);
  const [minutes, setMinutes] = useState(15);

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

  const day = now ? Math.floor((now.getTime() - now.getTimezoneOffset() * 60000) / 86_400_000) : 0;
  const prog = COMMON_PROGRESSIONS[day % COMMON_PROGRESSIONS.length]!;
  const chords = progressionNumbers(prog);
  const firstName = session?.user?.name?.split(' ')[0];
  const streak = practice ? streakDays(practice) : 0;
  const weekAgo = Date.now() - 7 * 86_400_000;
  const weekSeconds = (practice ?? []).filter((e) => Date.parse(e.startedAt) >= weekAgo).reduce((a, e) => a + e.seconds, 0);
  const practicedToday = (practice ?? []).some((e) => new Date(e.startedAt).toDateString() === new Date().toDateString());

  return (
    <Page className="pt-8">
      <div className="flex min-h-[22px] items-center justify-between text-[15px] text-gtr-muted">
        <span>{now ? now.toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' }) : ''}</span>
        <span className="font-semibold text-gtr-ink">{status === 'loading' ? '' : syncLabel(sync, status === 'authenticated')}</span>
      </div>

      <h1 className="mt-7 text-[44px] font-extrabold leading-none tracking-[-1.5px]">
        {now ? `${greeting(now.getHours())}${firstName ? `, ${firstName}` : ''}.` : ' '}
      </h1>
      <p className="mt-3 text-[17px] leading-[1.45] text-gtr-text">
        {practicedToday
          ? 'You’ve practiced today. Another round, or a song?'
          : 'Warm-up, fretboard, looper and ear, planned around your weak spots.'}
      </p>

      <PrimaryLink href={`/guitar/session?min=${minutes}`} className="mt-6">
        {practicedToday ? 'Start another session' : 'Start today’s session'}
        <span className="ml-2 font-semibold opacity-80">{minutes} min</span>
      </PrimaryLink>
      <p className="mt-3 text-center text-sm text-gtr-muted">
        {streak ? `${streak} ${streak === 1 ? 'day' : 'days'} in a row. ` : ''}
        {weekSeconds ? `${formatDuration(weekSeconds)} this week.` : 'Fifteen minutes a day is plenty.'}
      </p>

      <nav aria-label="Practice tools" className="mt-8 border-t border-gtr-rule">
        {[
          { href: '/guitar/looper', title: 'Looper', note: 'Play along with a progression in any key' },
          { href: '/guitar/fretboard', title: 'Fretboard', note: 'Learn where the notes are' },
          { href: '/guitar/ear', title: 'Ear training', note: 'Find the 1, name the numbers, name the key' },
          { href: '/guitar/lessons', title: 'Lead and color', note: 'Scales, fills and voicings for the second guitar' },
          { href: '/guitar/spontaneous', title: 'Spontaneous worship', note: 'The band changes without warning; follow it by ear' },
          { href: '/guitar/log', title: 'Progress', note: 'Streaks, accuracy, your keys and what to work on' },
        ].map((t) => (
          <Link key={t.href} href={t.href} className="flex min-h-[60px] items-center justify-between gap-4 border-b border-gtr-rule py-2 text-gtr-ink">
            <span>
              <span className="block text-[17px] font-bold">{t.title}</span>
              <span className="block text-sm text-gtr-muted">{t.note}</span>
            </span>
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true" className="flex-none text-gtr-faint">
              <path d="M9 5l7 7-7 7" />
            </svg>
          </Link>
        ))}
      </nav>

      <section aria-label="Today’s progression" className="mt-10">
        <div className="mb-3 flex items-baseline justify-between gap-4">
          <SectionHeading>{prog.name}</SectionHeading>
          <span className="text-sm text-gtr-muted">Today’s loop</span>
        </div>
        {now ? <BarRow chords={chords} songKey={G} mode="numbers" flip="" animate size="lg" /> : <div className="h-16" />}
        <p className="mt-3 text-[15px] font-semibold text-gtr-text">
          <span className="text-gtr-muted">In G: </span>
          {chords.map((c) => formatChord(numberToChord(c, G), 'unicode')).join('  ')}
        </p>
        <p className="mt-3 text-[15px] leading-normal text-gtr-text">{prog.note}</p>
      </section>

      <div className="mt-5 grid grid-cols-2 gap-3">
        <SecondaryLink href={`/guitar/looper?prog=${prog.id}&key=G`}>Play it in the looper</SecondaryLink>
        <SecondaryLink href={`/guitar/song?id=seed-progression-${prog.id}`}>Open the chart</SecondaryLink>
      </div>

      {recent.length ? (
        <section className="mt-10" aria-label="Recent songs">
          <SectionHeading>Pick up where you left off</SectionHeading>
          <div className="mt-1">
            {recent.map((s) => (
              <SongRow key={s.id} song={s} />
            ))}
          </div>
        </section>
      ) : (
        <p className="mt-10 text-[17px] leading-normal text-gtr-text">
          Your songs live under <Link href="/guitar/songs">Songs</Link>. Add the ones from this Sunday, or start with a hymn.
        </p>
      )}

      <div className="mt-10">
        <Tip lead="Lost in a spontaneous moment?">
          Listen to the bass. The note it keeps coming back to is almost always the 1, or the 6m when the song feels sad.
        </Tip>
      </div>
    </Page>
  );
}
