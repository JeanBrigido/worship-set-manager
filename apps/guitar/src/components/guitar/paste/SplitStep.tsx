'use client';

import { type Chord, type Key, type Section, formatChord } from '@wsm/theory';
import { Fragment, useState } from 'react';
import { isUnsure, lyricOf } from '@/lib/guitar/pasteDraft';
import { Icon, Num, PLUS, Pill, Primary } from './bits';

function LineView({ section, line, songKey }: { section: Section<Chord>; line: number; songKey: Key }) {
  const chords = (section.lines[line]?.segments ?? []).flatMap((g) => (g.chord ? [g.chord] : []));
  const words = lyricOf(section, line);
  return (
    <div className="py-1.5">
      {chords.length ? (
        <div className="flex flex-wrap gap-x-2.5">
          {chords.map((c, i) => (
            <span key={i} className="whitespace-nowrap">
              <span className="font-display text-[15px] font-extrabold">{formatChord(c, 'unicode')}</span>{' '}
              <span className="font-display text-[13px] font-bold text-gtr-text">
                <Num chord={c} songKey={songKey} />
              </span>
            </span>
          ))}
        </div>
      ) : null}
      {words ? <div className="mt-0.5 text-[15px] leading-snug">{words}</div> : null}
    </div>
  );
}

/** Split a block the paste ran together, or join it with a neighbor. */
export function SplitStep({
  sections,
  index,
  songKey,
  onSplit,
  onJoin,
}: {
  sections: readonly Section<Chord>[];
  index: number;
  songKey: Key;
  onSplit: (cuts: number[]) => void;
  onJoin: (withNext: boolean) => void;
}) {
  const section = sections[index]!;
  const [cuts, setCuts] = useState<number[]>([]);
  const toggle = (at: number) => setCuts((c) => (c.includes(at) ? c.filter((x) => x !== at) : [...c, at]));

  return (
    <>
      <h1 className="mt-1 font-display text-[30px] font-extrabold leading-tight">Split a block</h1>
      <p className="mt-1.5 text-[15px] leading-normal text-gtr-text">
        With no blank lines in the paste, two parts can run together. Tap between two lines to start a new section there.
      </p>
      <div className="mt-3 rounded-tile bg-gtr-card px-4 py-3">
        <div className="flex items-center justify-between">
          <span className="inline-flex h-11 items-center gap-1.5 rounded-full border-2 border-gtr-rule px-4 text-[15px] font-semibold">
            {isUnsure(section) ? 'Not named yet' : section.name}
          </span>
          <span className="text-[13px] text-gtr-muted">{section.lines.length === 1 ? '1 line' : `${section.lines.length} lines`}</span>
        </div>
        <div className="mt-1.5">
          {section.lines.map((_, line) => (
            <Fragment key={line}>
              {line > 0 ? (
                cuts.includes(line) ? (
                  <div className="gtr-mark-in my-0.5 flex items-center gap-2">
                    <span className="flex-1 border-t-2 border-dashed border-gtr-amber" />
                    <button
                      type="button"
                      aria-pressed="true"
                      onClick={() => toggle(line)}
                      className="gtr-press h-11 rounded-full bg-gtr-ink px-4 text-[15px] font-semibold text-white"
                    >
                      New section here
                    </button>
                    <span className="flex-1 border-t-2 border-dashed border-gtr-amber" />
                  </div>
                ) : (
                  <div className="flex items-center gap-2.5">
                    <span className="flex-1 border-t border-gtr-rule" />
                    <button
                      type="button"
                      aria-label={`New section from line ${line + 1}`}
                      onClick={() => toggle(line)}
                      className="gtr-press flex h-11 w-11 items-center justify-center rounded-full bg-gtr-lining"
                    >
                      <Icon d={PLUS} size={18} />
                    </button>
                    <span className="flex-1 border-t border-gtr-rule" />
                  </div>
                )
              ) : null}
              <LineView section={section} line={line} songKey={songKey} />
            </Fragment>
          ))}
        </div>
      </div>
      <div className="mt-2.5 flex flex-wrap gap-2">
        <Pill disabled={index === 0} onClick={() => onJoin(false)} className="disabled:opacity-40">
          Join with the one above
        </Pill>
        <Pill disabled={index >= sections.length - 1} onClick={() => onJoin(true)} className="disabled:opacity-40">
          Join with the next
        </Pill>
      </div>
      <div className="mt-auto pt-4">
        <Primary onClick={() => onSplit(cuts)}>Done</Primary>
      </div>
    </>
  );
}
