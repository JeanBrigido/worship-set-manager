'use client';

import { useState } from 'react';
import { SongRow } from '@/components/guitar/SongRow';
import { Page, PrimaryLink, SectionHeading } from '@/components/guitar/ui';
import { matchesQuery, useLibrary } from '@/lib/guitar/songs';
import type { GuitarSong } from '@/lib/guitar/types';

function Group({ title, songs, empty }: { title: string; songs: GuitarSong[]; empty?: React.ReactNode }) {
  if (!songs.length && !empty) return null;
  return (
    <section className="mt-10" aria-label={title}>
      <SectionHeading>{title}</SectionHeading>
      {songs.length ? <div className="mt-1">{songs.map((s) => <SongRow key={s.id} song={s} />)}</div> : empty}
    </section>
  );
}

export default function SongsPage() {
  const { data: own, loaded, builtIn } = useLibrary();
  const [query, setQuery] = useState('');
  const q = query.trim();
  const mine = (own ?? []).filter((s) => matchesQuery(s, q));
  const hymns = builtIn.filter((s) => s.kind === 'song' && matchesQuery(s, q));
  const progressions = builtIn.filter((s) => s.kind === 'progression' && matchesQuery(s, q));
  const nothing = q && !mine.length && !hymns.length && !progressions.length;

  return (
    <Page>
      <h1 className="mt-4 text-[44px] font-extrabold leading-none tracking-[-1.5px]">Songs</h1>

      <div className="mt-6 flex gap-3">
        <label className="relative flex-1">
          <span className="sr-only">Search songs</span>
          <svg className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-gtr-muted" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true">
            <circle cx="11" cy="11" r="7" />
            <path d="M20 20l-3.5-3.5" />
          </svg>
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search by title or artist"
            className="h-[52px] w-full rounded-[14px] border-[1.5px] border-gtr-rule2 bg-white pl-11 pr-4 text-[17px] placeholder:text-gtr-faint focus:border-gtr-ink focus:outline-none"
          />
        </label>
      </div>

      <PrimaryLink href={`/guitar/songs/new${q ? `?title=${encodeURIComponent(q)}` : ''}`} className="mt-4">
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true">
          <path d="M12 5v14M5 12h14" />
        </svg>
        Add a song
      </PrimaryLink>

      {nothing ? (
        <p className="mt-10 text-[17px] leading-normal text-gtr-text">
          Nothing called “{q}” yet. Add it: paste the chart, give a link, or pull it from the set manager.
        </p>
      ) : null}

      {loaded ? (
        <Group
          title="Your songs"
          songs={mine}
          empty={
            q ? null : (
              <p className="mt-3 text-[15px] leading-normal text-gtr-text">
                Songs you add live here and work offline. Start with a hymn below, or add the songs from this Sunday.
              </p>
            )
          }
        />
      ) : null}
      <Group title="Hymns" songs={hymns} />
      <Group title="Progressions" songs={progressions} />
    </Page>
  );
}
