'use client';

import { useState } from 'react';
import { SongRow } from '@/components/guitar/SongRow';
import Link from 'next/link';
import { matchesQuery, useLibrary } from '@/lib/guitar/songs';
import type { GuitarSong } from '@/lib/guitar/types';

function Group({ title, songs, empty }: { title: string; songs: GuitarSong[]; empty?: React.ReactNode }) {
  if (!songs.length && !empty) return null;
  return (
    <section className="mt-6" aria-label={title}>
      <h2 className="text-[13px] font-semibold text-gtr-muted">{title}</h2>
      {songs.length ? (
        <div className="mt-2 rounded-tile bg-gtr-card py-1">
          {songs.map((s) => (
            <SongRow key={s.id} song={s} />
          ))}
        </div>
      ) : (
        empty
      )}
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
    <main className="mx-auto flex max-w-2xl flex-col px-5 pb-8 pt-3">
      <div className="flex min-h-12 items-center justify-between gap-3">
        <h1 className="font-display text-[30px] font-extrabold leading-tight">Songs</h1>
        <Link
          href={`/songs/new${q ? `?title=${encodeURIComponent(q)}` : ''}`}
          className="gtr-press -mr-1 inline-flex h-11 items-center gap-1.5 rounded-full border-2 border-gtr-rule bg-gtr-card px-3.5 text-[13px] font-semibold text-gtr-ink"
        >
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true">
            <path d="M12 5v14M5 12h14" />
          </svg>
          Add a song
        </Link>
      </div>

      <label className="relative mt-2.5 block">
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
          className="h-12 w-full rounded-btn border-2 border-gtr-rule bg-gtr-card pl-11 pr-4 text-[15px] placeholder:text-gtr-muted focus:border-gtr-ink focus:outline-none"
        />
      </label>

      {nothing ? (
        <p className="mt-6 text-[15px] leading-normal text-gtr-text">
          Nothing called “{q}” yet. Add it: paste the chart, give a link, or pull it from the set manager.
        </p>
      ) : null}

      {loaded ? (
        <Group
          title="Your songs"
          songs={mine}
          empty={
            q ? null : (
              <p className="mt-2 text-[15px] leading-normal text-gtr-text">
                Songs you add live here and work offline. Start with a hymn below, or add the songs from this Sunday.
              </p>
            )
          }
        />
      ) : null}
      <Group title="Hymns" songs={hymns} />
      <Group title="Progressions" songs={progressions} />
    </main>
  );
}
