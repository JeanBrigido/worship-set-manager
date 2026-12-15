'use client';

import { keyName, summarizeProgressions } from '@wsm/theory';
import Link from 'next/link';
import { useMemo } from 'react';
import type { GuitarSong } from '@/lib/guitar/types';
import { songKeyOf } from '@/lib/guitar/viewPrefs';
import { NumberLabel } from './Chart';
import { Pick } from './Pick';

/** Added in the last half hour: marked so it's easy to find right after saving. */
const JUST_ADDED_MS = 30 * 60_000;

/** Key in big type, title, artist, and the song's first loop as a strip of numbers. */
export function SongRow({ song }: { song: GuitarSong }) {
  const loop = useMemo(() => summarizeProgressions(song.chart)[0]?.loop.slice(0, 4) ?? [], [song.chart]);
  const key = keyName(songKeyOf(song.key), 'unicode');
  const progression = song.kind === 'progression';
  const justAdded = !song.builtIn && Date.now() - new Date(song.createdAt).getTime() < JUST_ADDED_MS;
  return (
    <Link
      href={`/song?id=${song.id}`}
      className="flex min-h-16 items-center gap-3 border-b border-gtr-rule px-4 py-2.5 text-gtr-ink last:border-b-0"
    >
      <span className="w-11 flex-none font-display text-[30px] font-extrabold leading-none">{key}</span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[15px] font-semibold leading-snug">{progression ? song.artist : song.title}</span>
        {!progression && song.artist ? <span className="block truncate text-[13px] text-gtr-muted">{song.artist}</span> : null}
        {loop.length ? (
          <span className="mt-1 flex font-display text-[13px] font-bold leading-[18px] text-gtr-text" aria-hidden="true">
            {loop.map((c, i) => (
              <span key={i} className="border-l-[1.5px] border-gtr-rule px-2">
                <NumberLabel chord={c} />
              </span>
            ))}
            <span className="border-l-[1.5px] border-gtr-rule" />
          </span>
        ) : null}
      </span>
      <span className="flex flex-none flex-col items-end gap-1">
        {justAdded ? <Pick size={16} fill="amber" className="gtr-flick" /> : null}
        {justAdded || song.capo ? (
          <span className="whitespace-nowrap text-[13px] text-gtr-muted">{justAdded ? 'Just added' : `capo ${song.capo}`}</span>
        ) : null}
      </span>
    </Link>
  );
}
