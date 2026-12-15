'use client';

import { keyName } from '@wsm/theory';
import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';
import { Pick } from '@/components/guitar/Pick';
import { PicksRow } from '@/components/guitar/along/PicksRow';
import { Page, PageTitle, SectionHeading } from '@/components/guitar/ui';
import { LEVEL_PICKS } from '@/lib/guitar/pick';
import { GROOVE_SKILLS, type GrooveBest, loadGrooveBests } from '@/lib/guitar/play/game';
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

/** The game: a strum pattern's bass notes and strums slide to the ring, scored as you play. */
function Grooves() {
  const [bests, setBests] = useState<Record<string, GrooveBest>>({});
  useEffect(() => setBests(loadGrooveBests()), []);
  return (
    <section aria-label="Grooves" className="mt-6">
      <SectionHeading className="text-[18px]">Grooves</SectionHeading>
      <p className="mt-1 text-[15px] text-gtr-text">Bass notes and strums slide to the ring. Every one is heard, scored and timed.</p>
      <ul className="mt-3 grid grid-cols-2 gap-2.5">
        {GROOVE_SKILLS.map((s, i) => {
          const ex = s.exercise;
          const best = bests[s.id];
          return (
            <li key={s.id}>
              <Link
                href={`/play/groove?id=${s.id}`}
                className="gtr-press flex h-full flex-col rounded-tile bg-gtr-card p-3.5 text-gtr-ink no-underline hover:text-gtr-ink"
              >
                <Pick size={26} fill={LEVEL_PICKS[i % LEVEL_PICKS.length]} />
                <span className="mt-2 font-display text-[18px] font-extrabold leading-tight">{s.title}</span>
                <span className="mt-0.5 text-[13px] text-gtr-muted">
                  {ex.kind === 'strum' ? ex.meter : ''} at {s.bpm.start} bpm
                </span>
                <span className="mt-auto pt-2 text-[13px] font-semibold tabular-nums">{best ? `Best ${best.score.toLocaleString('en-US')}` : 'Not played yet'}</span>
              </Link>
            </li>
          );
        })}
      </ul>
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
      <PageTitle sub="Play along and get scored on every beat. The app listens through the mic.">Play</PageTitle>

      <Grooves />

      <SectionHeading className="mt-9 text-[22px]">Songs with the band</SectionHeading>
      <p className="mt-1 text-[15px] text-gtr-text">The chart rolls by and the app hears every change. A song earns up to three picks.</p>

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
