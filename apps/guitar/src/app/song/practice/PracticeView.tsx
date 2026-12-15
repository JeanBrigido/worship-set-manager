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
import { BackLink, Missing, Page, SecondaryLink, Tip } from '@/components/guitar/ui';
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
      <Missing
        back="/songs"
        backLabel="Back to songs"
        title="Song not found"
        body="It may have been deleted on another phone."
        action={{ href: '/songs', label: 'Back to songs' }}
      />
    );
  }

  const back = `/song?id=${song.id}${shift ? `&shift=${shift}` : ''}`;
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
    return `/looper?${q.toString()}`;
  };
  const names = (chords: Parameters<typeof numberToChord>[0][], k = key) =>
    chords.map((c) => formatChord(numberToChord(c, k), 'unicode')).join(' ');

  return (
    <Page>
      <div className="flex min-h-12 items-center gap-2.5">
        <BackLink href={back} label={`Back to ${song.title}`} />
        <span className="min-w-0 flex-1 truncate text-[13px] text-gtr-muted">
          In {keyName(key, 'unicode')}
          {capo ? `, capo ${capo}` : ''}
        </span>
      </div>
      <h1 className="mt-1 font-display text-[30px] font-extrabold leading-[1.1]">Practice {song.title}</h1>

      <Tip lead="Learn the loops, not the song." className="mt-6">
        Most songs are two or three short progressions played over and over. Get each loop under your fingers and the
        whole song follows.
      </Tip>

      <div className="mt-6 flex flex-col gap-3">
        {sections.map((s, i) => (
          <section key={i} aria-label={s.name} className="rounded-tile bg-gtr-card p-4">
            <div className="flex items-baseline justify-between gap-3">
              <h2 className="font-display text-[22px] font-extrabold">{s.name}</h2>
              <span className="text-right text-[13px] text-gtr-muted">
                {s.sections.length > 1 ? s.sections.join(', ') : s.repeats > 1 ? `Loop plays ${s.repeats} times` : null}
              </span>
            </div>
            <div className="mt-3">
              <BarRow chords={s.loop} songKey={key} mode="numbers" flip="" animate size="lg" />
            </div>
            <div className="mt-3.5 border-t border-gtr-rule pt-3">
              <p className="text-[13px] font-semibold text-gtr-muted">In {keyName(key, 'unicode')}</p>
              <p className="mt-0.5 text-[18px] font-medium [word-spacing:6px]">{names(s.loop)}</p>
              {shapeKey ? (
                <>
                  <p className="mt-2 text-[13px] font-semibold text-gtr-muted">Capo {capo} shapes</p>
                  <p className="mt-0.5 text-[18px] font-medium [word-spacing:6px]">{names(s.loop, shapeKey)}</p>
                </>
              ) : null}
              {s.progression.length > s.loop.length * s.repeats ? (
                <p className="mt-1.5 text-[13px] leading-[1.4] text-gtr-muted">Ends differently the last time through. Check the chart for the ending.</p>
              ) : null}
            </div>
            <SecondaryLink href={looperHref(s.loop, s.name)} className="mt-4">
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M8 5.5v13l10.5-6.5z" />
              </svg>
              Play this loop in the looper
            </SecondaryLink>
          </section>
        ))}
      </div>

      <SecondGuitar songKey={key} mainCapo={capo} sections={sections} />

      <section aria-labelledby="chords-h" className="mt-8">
        <h2 id="chords-h" className="font-display text-[22px] font-extrabold">
          Chords in this song
        </h2>
        <ul className="mt-3 rounded-tile bg-gtr-card py-1">
          {used.map((c, i) => {
            const sounding = formatChord(numberToChord(c, key), 'unicode');
            const shape = shapeKey ? formatChord(numberToChord(c, shapeKey), 'unicode') : null;
            const played = numberToChord(c, shapeKey ?? key);
            return (
              <li
                key={i}
                className={`flex items-center gap-3 px-4 py-3 ${i < used.length - 1 ? 'border-b border-gtr-rule' : ''}`}
                aria-label={numberSpeech(c)}
              >
                <span className="w-12 flex-none font-display text-[30px] font-extrabold leading-none">
                  <NumberLabel chord={c} />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-[15px] font-semibold leading-[1.3]">
                    {sounding}
                    {shape && shape !== sounding ? <span className="font-normal text-gtr-muted"> (play {shape})</span> : null}
                  </span>
                  <span className="block text-[13px] leading-[1.4] text-gtr-muted">{explainNumber(c)}</span>
                </span>
                {shapesFor(played).length ? (
                  <Link
                    href={`/chords?c=${encodeURIComponent(formatChord(played))}`}
                    className="gtr-press flex h-11 flex-none items-center rounded-full bg-gtr-lining px-4 text-[15px] font-semibold text-gtr-ink"
                    aria-label={`How to play ${formatChord(played, 'unicode')}`}
                  >
                    Shape
                  </Link>
                ) : null}
              </li>
            );
          })}
        </ul>
      </section>

      <Tip lead="Try this." className="mt-6">
        Play each loop four times, slowly, saying the numbers out loud. Then switch the chart to numbers and play the song
        without looking at the chord names.
      </Tip>
    </Page>
  );
}
