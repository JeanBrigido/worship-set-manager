'use client';

import { keyName } from '@wsm/theory';
import Link from 'next/link';
import { useMemo } from 'react';
import { PicksRow } from '@/components/guitar/along/PicksRow';
import { BackLink, Page, PageTitle, SectionHeading } from '@/components/guitar/ui';
import { alongSong, barsFor, bestOf, lastPlayed, type SongRecord } from '@/lib/guitar/along/along';
import { useAlongRecords } from '@/lib/guitar/along/useAlongRecords';
import { useLibrary } from '@/lib/guitar/songs';
import type { GuitarSong } from '@/lib/guitar/types';
import { songKeyOf } from '@/lib/guitar/viewPrefs';

const titleOf = (s: GuitarSong) => (s.kind === 'progression' ? s.artist ?? s.title : s.title);

function subOf(s: GuitarSong): string {
  const a = alongSong(s);
  if (!a) return 'No chords to play';
  if (s.kind === 'progression') return `${s.title.replace(/ – /g, ' ')}, ${a.tempo} bpm`;
  if (!barsFor(a).set) return 'Set the bars first';
  return `${a.beatsPerBar}/4, ${a.tempo} bpm`;
}

function Row({ song, record }: { song: GuitarSong; record?: SongRecord }) {
  const best = bestOf(record);
  return (
    <Link
      href={`/along/song?id=${song.id}`}
      className="flex min-h-[68px] items-center gap-3.5 border-b border-gtr-rule py-2.5 text-gtr-ink no-underline hover:text-gtr-ink"
    >
      <span className="w-8 flex-none font-display text-[22px] font-extrabold">{keyName(songKeyOf(song.key), 'unicode')}</span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[16px] font-bold">{titleOf(song)}</span>
        <span className="mt-0.5 block text-[13px] text-gtr-muted">{subOf(song)}</span>
      </span>
      <PicksRow picks={best?.played.picks ?? 0} size={18} gap={3} />
    </Link>
  );
}

function Group({ title, songs, records }: { title: string; songs: GuitarSong[]; records: Record<string, SongRecord> }) {
  if (!songs.length) return null;
  return (
    <section aria-label={title} className="mt-7">
      <SectionHeading className="text-[18px]">{title}</SectionHeading>
      <div className="mt-0.5">
        {songs.map((s) => (
          <Row key={s.id} song={s} record={records[s.id]} />
        ))}
      </div>
    </section>
  );
}

/** Choose a song to play along with: picks earned so far, and the one to keep going on. */
export function AlongList() {
  const { data: own, loaded, builtIn } = useLibrary();
  const records = useAlongRecords();
  const all = useMemo(() => [...(own ?? []), ...builtIn], [own, builtIn]);
  const last = records ? all.find((s) => s.id === lastPlayed(records)) : undefined;
  const best = last && records ? bestOf(records[last.id]) : null;
  const lastAlong = last ? alongSong(last) : null;

  return (
    <Page className="pb-12">
      <BackLink href="/tools" label="Back to tools" />
      <PageTitle sub="Play with the band while the chart rolls by. The app hears every change, and a song earns up to three picks.">Play along</PageTitle>

      {last && lastAlong ? (
        <Link
          href={`/along/song?id=${last.id}`}
          className="gtr-press mt-5 flex items-center gap-3.5 rounded-tile bg-gtr-card px-4 py-3.5 text-gtr-ink no-underline hover:text-gtr-ink"
        >
          <span className="min-w-0 flex-1">
            <span className="block text-[13px] text-gtr-muted">Keep going</span>
            <span className="mt-0.5 block truncate font-display text-[22px] font-extrabold">{titleOf(last)}</span>
            <span className="mt-0.5 block text-[13px] text-gtr-muted">
              {keyName(lastAlong.key, 'unicode')}, {lastAlong.beatsPerBar}/4
              {best ? `, best at ${best.bpm} bpm` : ''}
            </span>
          </span>
          <PicksRow picks={best?.played.picks ?? 0} size={26} />
        </Link>
      ) : null}

      {loaded && records ? (
        <>
          <Group title="Your songs" songs={(own ?? []).filter((s) => s.kind === 'song')} records={records} />
          <Group title="Hymns" songs={builtIn.filter((s) => s.kind === 'song')} records={records} />
          <Group title="Progressions" songs={[...(own ?? []), ...builtIn].filter((s) => s.kind === 'progression')} records={records} />
        </>
      ) : null}
    </Page>
  );
}
