'use client';

import { COMMON_PROGRESSIONS, formatChord, numberToChord, parseKey, progressionNumbers } from '@wsm/theory';
import Link from 'next/link';
import { useSession } from 'next-auth/react';
import { useEffect, useState } from 'react';
import { BarRow } from '@/components/guitar/Chart';
import { SongRow } from '@/components/guitar/SongRow';
import { Page, PrimaryLink, SectionHeading, Tip } from '@/components/guitar/ui';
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

  useEffect(() => {
    setNow(new Date());
    setSync(syncStatus());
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
        Today’s loop is below. Play it in G, then open a song and flip it to numbers.
      </p>

      <section aria-label="Today’s progression" className="mt-8">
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

      <PrimaryLink href={`/guitar/song?id=seed-progression-${prog.id}`} className="mt-6">
        Open this loop
      </PrimaryLink>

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
