'use client';

import {
  type Key,
  type NumberChart,
  type NumberChord,
  formatChord,
  numberParts,
  numberToChord,
  shapeKeyFor,
} from '@wsm/theory';
import { Fragment } from 'react';

export type ChartMode = 'chords' | 'numbers';

/** A Nashville number with its extension raised: 6m⁷, 5/7, ♭7, ♯4°. */
export function NumberLabel({ chord, className = '' }: { chord: NumberChord; className?: string }) {
  const p = numberParts(chord, 'unicode');
  return (
    <span className={className}>
      {p.prefix}
      {p.degree}
      {p.quality}
      {p.extension ? <sup className="ml-px text-[0.62em]">{p.extension}</sup> : null}
      {p.bass ? (
        <>
          <span className="mx-px font-semibold text-gtr-muted">/</span>
          {p.bass}
        </>
      ) : null}
    </span>
  );
}

/** Text form for screen readers and labels: "6m7", "5 over 7". */
export function numberSpeech(chord: NumberChord): string {
  const p = numberParts(chord, 'ascii');
  const acc = p.prefix === 'b' ? 'flat ' : p.prefix === '#' ? 'sharp ' : '';
  const quality = p.quality === 'm' ? ' minor' : p.quality === '°' ? ' diminished' : p.quality === 'ø' ? ' half-diminished' : p.quality === '+' ? ' augmented' : '';
  return `${acc}${p.degree}${quality}${p.extension ? ` ${p.extension}` : ''}${p.bass ? ` over ${p.bass}` : ''}`;
}

export function ChordText({
  chord,
  songKey,
  mode,
  capo = 0,
}: {
  chord: NumberChord;
  songKey: Key;
  mode: ChartMode;
  capo?: number;
}) {
  if (mode === 'numbers') return <NumberLabel chord={chord} />;
  const fingerKey = capo ? shapeKeyFor(songKey, capo) : songKey;
  return <>{formatChord(numberToChord(chord, fingerKey), 'unicode')}</>;
}

/**
 * Bars of chords with no lyric (intros, turnarounds, progressions), drawn as
 * a Nashville chart: four to a row, bar lines, a double bar at the end.
 */
export function BarRow({
  chords,
  songKey,
  mode,
  capo,
  flip,
  animate = false,
  size = 'md',
}: {
  chords: NumberChord[];
  songKey: Key;
  mode: ChartMode;
  capo?: number;
  flip: string;
  animate?: boolean;
  size?: 'md' | 'lg';
}) {
  return (
    <div className={`gtr-bars ${size === 'lg' ? 'gap-y-2' : ''}`} role="list">
      {chords.map((chord, i) => (
        <span
          key={i}
          role="listitem"
          className={`gtr-bar ${i === chords.length - 1 ? 'gtr-bar-end pr-4' : ''} ${size === 'lg' ? 'min-h-[52px] pl-2.5 font-display text-[30px] leading-none' : ''}`}
          style={animate ? { animationDelay: `${0.05 + i * 0.08}s` } : undefined}
        >
          {animate ? <span aria-hidden="true" className="gtr-draw absolute -left-[2px] bottom-0 top-0 w-[2px] bg-gtr-ink" style={{ animationDelay: `${0.05 + i * 0.08}s` }} /> : null}
          <span key={`${flip}-${i}`} className={flip}>
            <ChordText chord={chord} songKey={songKey} mode={mode} capo={capo} />
          </span>
        </span>
      ))}
    </div>
  );
}

/** The whole song: section names, lyric lines with chords above, bars for instrumental lines. */
export function ChartView({
  chart,
  songKey,
  mode,
  capo = 0,
  flip,
}: {
  chart: NumberChart;
  songKey: Key;
  mode: ChartMode;
  capo?: number;
  flip: string;
}) {
  return (
    <div className="flex flex-col gap-8">
      {chart.sections.map((section, si) => (
        <section key={si} aria-label={section.repeat && section.repeat > 1 ? `${section.name}, played ${section.repeat} times` : section.name}>
          <h2 className="mb-3 flex items-baseline gap-2 text-[15px] font-semibold text-gtr-ink">
            {section.name}
            {section.repeat && section.repeat > 1 ? (
              <span aria-hidden="true" className="font-display text-[15px] font-extrabold text-gtr-muted">
                ×{section.repeat}
              </span>
            ) : null}
          </h2>
          <div className="flex flex-col gap-3.5">
            {section.lines.map((line, li) => {
              const instrumental = line.segments.every((s) => !s.lyric.trim());
              if (instrumental) {
                const chords = line.segments.flatMap((s) => (s.chord ? [s.chord] : []));
                return chords.length ? (
                  <BarRow key={li} chords={chords} songKey={songKey} mode={mode} capo={capo} flip={flip} />
                ) : null;
              }
              return (
                <p key={li} className="flex flex-wrap items-end">
                  {line.segments.map((seg, gi) => (
                    <Fragment key={gi}>
                      <span className="inline-flex flex-col">
                        <span
                          className={`h-[22px] whitespace-nowrap text-base font-extrabold leading-[22px] text-gtr-ink ${seg.lyric.trim() ? 'pr-1.5' : 'pr-5'}`}
                        >
                          {seg.chord ? (
                            <span key={`${flip}-${gi}`} className={flip}>
                              <ChordText chord={seg.chord} songKey={songKey} mode={mode} capo={capo} />
                            </span>
                          ) : null}
                        </span>
                        <span className="gtr-lyric text-[19px] leading-[1.35]">{seg.lyric || ' '}</span>
                      </span>
                    </Fragment>
                  ))}
                </p>
              );
            })}
          </div>
        </section>
      ))}
    </div>
  );
}
