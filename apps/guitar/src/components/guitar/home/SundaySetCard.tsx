'use client';

import Link from 'next/link';
import { ChartIcon, PlusIcon, SongPick, addHref, setHeading, songHref } from '@/components/guitar/sunday/bits';
import { prettyLine } from '@/lib/guitar/sunday/sunday';
import type { SundaySet } from '@/lib/guitar/sunday/types';

/** Today's first card: the set's songs, each with its readiness pick and line, opening the song for Sunday. */
export function SundaySetCard({ set }: { set: SundaySet }) {
  const n = set.songs.length;
  return (
    <section aria-labelledby="sunday-set-h" className="mt-1.5 rounded-tile bg-gtr-card py-0.5">
      <div className="flex items-baseline justify-between gap-2 px-4 pt-2">
        <h2 id="sunday-set-h" className="font-display text-[22px] font-extrabold leading-[1.15]">
          {setHeading(set.date)}
        </h2>
        <span className="text-[13px] text-gtr-muted tabular-nums">
          {set.readyCount} of {n} ready
        </span>
      </div>
      <ul>
        {set.songs.map((s, i) => {
          const missing = s.state === 'missing';
          return (
            <li key={`${s.position}-${s.title}`}>
              <Link
                href={missing ? addHref(s.title) : songHref(i)}
                aria-label={missing ? `Add ${s.title} to your songs` : `Open ${s.title} for Sunday`}
                className={`gtr-press flex min-h-11 items-center gap-3 px-4 py-1.5 text-gtr-ink no-underline hover:text-gtr-ink ${i < n - 1 ? 'border-b border-gtr-rule' : ''}`}
              >
                <SongPick state={s.state} size={24} />
                <span className="min-w-0 flex-1">
                  <span className="block text-[15px] font-semibold leading-[1.3]">{s.title}</span>
                  <span className="block text-[13px] leading-[1.35] text-gtr-muted">{prettyLine(s.line)}</span>
                </span>
                <span className="-mr-2 flex h-11 w-11 flex-none items-center justify-center rounded-full">{missing ? <PlusIcon /> : <ChartIcon />}</span>
              </Link>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
