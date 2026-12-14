'use client';

import {
  chordsUsed,
  shapesFor,
  formatChord,
  keyName,
  numberToChord,
  shapeKeyFor,
  formatNumber,
  summarizeProgressions,
} from '@wsm/theory';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useMemo } from 'react';
import { BarRow, NumberLabel, numberSpeech } from '@/components/guitar/Chart';
import { SecondGuitar } from '@/components/guitar/SecondGuitar';
import { BackLink, Page, PageTitle, SectionHeading, Tip } from '@/components/guitar/ui';
import { explainNumber } from '@/lib/guitar/explain';
import { useSong } from '@/lib/guitar/songs';
import { useWakeLock } from '@/lib/guitar/useWakeLock';
import { shiftKey, songKeyOf } from '@/lib/guitar/viewPrefs';

export function PracticeView({ id }: { id: string }) {
  const search = useSearchParams();
  const { data: song, loaded } = useSong(id);
  useWakeLock(true);

  const shift = Number(search.get('shift')) || 0;
  const capo = Math.min(11, Math.max(0, Number(search.get('capo')) || 0));
  const key = useMemo(() => shiftKey(songKeyOf(song?.key ?? 'C'), shift), [song?.key, shift]);

  if (!loaded) return <Page>{null}</Page>;
  if (!song) {
    return (
      <Page>
        <BackLink href="/guitar/songs" label="Back to songs" />
        <PageTitle>Song not found</PageTitle>
      </Page>
    );
  }

  const back = `/guitar/song?id=${song.id}${shift ? `&shift=${shift}` : ''}`;
  const sections = summarizeProgressions(song.chart);
  const used = chordsUsed(song.chart);
  const shapeKey = capo ? shapeKeyFor(key, capo) : null;
  const looperHref = (loop: Parameters<typeof numberToChord>[0][], section: string) => {
    const q = new URLSearchParams({
      n: loop.map((c) => formatNumber(c)).join(','),
      key: keyName(key),
      bpm: String(song.tempo ?? 72),
      sig: song.timeSignature?.startsWith('3') ? '3' : '4',
      from: `${song.title}, ${section.toLowerCase()}`,
    });
    return `/guitar/looper?${q.toString()}`;
  };
  const names = (chords: Parameters<typeof numberToChord>[0][], k = key) =>
    chords.map((c) => formatChord(numberToChord(c, k), 'unicode')).join('  ');

  return (
    <Page>
      <BackLink href={back} label={`Back to ${song.title}`} />
      <PageTitle sub={`In ${keyName(key, 'unicode')}${capo ? `, capo ${capo}` : ''}`}>Practice {song.title}</PageTitle>

      <div className="mt-6">
        <Tip lead="Learn the loops, not the song.">
          Most songs are two or three short progressions played over and over. Get each loop under your fingers and the
          whole song follows.
        </Tip>
      </div>

      <div className="mt-8 flex flex-col gap-10">
        {sections.map((s, i) => (
          <section key={i} aria-label={s.name}>
            <div className="mb-3 flex items-baseline justify-between gap-4">
              <SectionHeading>{s.name}</SectionHeading>
              <span className="text-sm text-gtr-muted">
                {s.sections.length > 1 ? s.sections.join(', ') : s.repeats > 1 ? `Loop plays ${s.repeats} times` : null}
              </span>
            </div>
            <BarRow chords={s.loop} songKey={key} mode="numbers" flip="" animate size="lg" />
            <p className="mt-3 text-[15px] font-semibold text-gtr-text">
              <span className="text-gtr-muted">In {keyName(key, 'unicode')}: </span>
              {names(s.loop)}
            </p>
            {shapeKey ? (
              <p className="mt-1 text-[15px] font-semibold text-gtr-text">
                <span className="text-gtr-muted">Capo {capo} shapes: </span>
                {names(s.loop, shapeKey)}
              </p>
            ) : null}
            {s.progression.length > s.loop.length * s.repeats ? (
              <p className="mt-1 text-sm text-gtr-muted">Ends differently the last time through. Check the chart for the ending.</p>
            ) : null}
            <Link
              href={looperHref(s.loop, s.name)}
              className="gtr-press mt-4 flex h-12 items-center justify-center gap-2 rounded-xl border-[1.5px] border-gtr-rule2 text-[15px] font-bold text-gtr-ink"
            >
              <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                <path d="M7 4.5v15l12-7.5z" />
              </svg>
              Play this loop in the looper
            </Link>
          </section>
        ))}
      </div>

      <SecondGuitar songKey={key} mainCapo={capo} sections={sections} />

      <SectionHeading className="mt-12">Chords in this song</SectionHeading>
      <ul className="mt-2">
        {used.map((c, i) => {
          const sounding = formatChord(numberToChord(c, key), 'unicode');
          const shape = shapeKey ? formatChord(numberToChord(c, shapeKey), 'unicode') : null;
          return (
            <li key={i} className="flex gap-4 border-b border-gtr-rule py-4" aria-label={numberSpeech(c)}>
              <span className="w-16 flex-none text-[30px] font-extrabold leading-none tracking-[-1px]">
                <NumberLabel chord={c} />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-[17px] font-bold">
                  {sounding}
                  {shape && shape !== sounding ? <span className="font-semibold text-gtr-muted"> (play {shape})</span> : null}
                </span>
                <span className="mt-1 block text-[15px] leading-normal text-gtr-text">{explainNumber(c)}</span>
              </span>
              {(() => {
                const played = numberToChord(c, shapeKey ?? key);
                if (!shapesFor(played).length) return null;
                return (
                  <Link
                    href={`/guitar/chords?c=${encodeURIComponent(formatChord(played))}`}
                    className="flex h-11 flex-none items-center self-center rounded-[10px] bg-gtr-soft px-3 text-sm font-bold text-gtr-ink"
                    aria-label={`How to play ${formatChord(played, 'unicode')}`}
                  >
                    Shape
                  </Link>
                );
              })()}
            </li>
          );
        })}
      </ul>

      <div className="mt-8">
        <Tip lead="Try this.">
          Play each loop four times, slowly, saying the numbers out loud. Then switch the chart to numbers and play the song
          without looking at the chord names.
        </Tip>
      </div>
    </Page>
  );
}
