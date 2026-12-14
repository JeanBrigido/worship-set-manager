'use client';

import { keyName, summarizeProgressions } from '@wsm/theory';
import Link from 'next/link';
import { useMemo } from 'react';
import type { GuitarSong } from '@/lib/guitar/types';
import { songKeyOf } from '@/lib/guitar/viewPrefs';
import { NumberLabel } from './Chart';

/** Key in big type, title, and the song's first loop as a strip of numbers. */
export function SongRow({ song }: { song: GuitarSong }) {
  const loop = useMemo(() => summarizeProgressions(song.chart)[0]?.loop.slice(0, 4) ?? [], [song.chart]);
  const key = keyName(songKeyOf(song.key), 'unicode');
  return (
    <Link
      href={`/guitar/song?id=${song.id}`}
      className="flex min-h-[76px] items-center gap-4 border-b border-gtr-rule py-3 text-gtr-ink hover:bg-gtr-soft/60"
    >
      <span className="w-12 flex-none text-[28px] font-extrabold leading-none tracking-[-1px]">{key}</span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[17px] font-semibold">{song.kind === 'progression' ? song.artist : song.title}</span>
        {loop.length ? (
          <span className="mt-1.5 flex text-sm font-bold leading-[18px] text-gtr-text" aria-hidden="true">
            {loop.map((c, i) => (
              <span key={i} className="border-l-[1.5px] border-gtr-faint px-[9px]">
                <NumberLabel chord={c} />
              </span>
            ))}
            <span className="border-l-[1.5px] border-gtr-faint" />
          </span>
        ) : null}
      </span>
      {song.capo ? <span className="text-sm text-gtr-muted">capo {song.capo}</span> : null}
    </Link>
  );
}
