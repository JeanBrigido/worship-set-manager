'use client';

import { STRING_LABELS, fretPc, pcNames } from '@wsm/theory';
import { type ItemState, itemState } from '@/lib/guitar/practice/coach';
import type { ItemStat } from '@/lib/guitar/practice/srs';

const FRETS = Array.from({ length: 13 }, (_, i) => i);
const LANDMARKS = [5, 7, 12];

const STYLE: Record<ItemState, string> = {
  missed: 'border-gtr-mistake bg-white text-gtr-mistake',
  slow: 'border-gtr-rule2 bg-gtr-rule2 text-gtr-ink',
  solid: 'border-gtr-ink bg-gtr-ink text-white',
  new: 'border-gtr-rule bg-white text-gtr-faint',
};

/**
 * One string, frets 0 to 12: each note marked missed, slow or solid, so you
 * can see where the gap is. `marks` lights frets in cobalt for a trick step.
 */
export function FretStringMap({ string, stats, marks = [] }: { string: number; stats: Record<string, ItemStat | undefined>; marks?: number[] }) {
  const states = FRETS.map((f) => itemState(stats[`fret:n:${string}:${f}`]));
  const describe = (st: ItemState) => FRETS.filter((f) => states[f] === st).join(', ');
  const label = [
    `${STRING_LABELS[string]} string, frets 0 to 12.`,
    describe('missed') && `Missed: frets ${describe('missed')}.`,
    describe('slow') && `Slow: frets ${describe('slow')}.`,
    describe('solid') && `Solid: frets ${describe('solid')}.`,
  ]
    .filter(Boolean)
    .join(' ');
  return (
    <div>
      <div role="img" aria-label={label}>
        <div className="grid gap-[3px]" style={{ gridTemplateColumns: 'repeat(13, minmax(0, 1fr))' }}>
          {FRETS.map((f) => {
            const on = marks.includes(f);
            return (
              <span
                key={f}
                className={`flex h-10 items-center justify-center rounded-md border-2 text-xs font-extrabold transition-[background-color,color,border-color,transform] duration-300 motion-reduce:transition-none ${
                  on ? 'border-gtr-cobalt bg-gtr-cobalt text-white' : STYLE[states[f]!]
                }`}
                style={{ transform: on ? 'translateY(-3px)' : 'none' }}
              >
                {pcNames(fretPc(string, f)).sharp}
              </span>
            );
          })}
        </div>
        <div className="mt-1 grid gap-[3px]" style={{ gridTemplateColumns: 'repeat(13, minmax(0, 1fr))' }}>
          {FRETS.map((f) => (
            <span key={f} className={`text-center text-[11px] ${LANDMARKS.includes(f) ? 'font-extrabold text-gtr-ink' : 'text-gtr-muted'}`}>
              {f}
            </span>
          ))}
        </div>
      </div>
      <div className="mt-2.5 flex flex-wrap gap-x-4 gap-y-1 text-[13px] text-gtr-text">
        <span className="flex items-center gap-1.5">
          <span className="h-3.5 w-3.5 rounded border-2 border-gtr-mistake" />
          Missed
        </span>
        <span className="flex items-center gap-1.5">
          <span className="h-3.5 w-3.5 rounded bg-gtr-rule2" />
          Slow
        </span>
        <span className="flex items-center gap-1.5">
          <span className="h-3.5 w-3.5 rounded bg-gtr-ink" />
          Solid
        </span>
        <span className="flex items-center gap-1.5">
          <span className="h-3.5 w-3.5 rounded border-2 border-gtr-rule" />
          Not tried yet
        </span>
      </div>
    </div>
  );
}
