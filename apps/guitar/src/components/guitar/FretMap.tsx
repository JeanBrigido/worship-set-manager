'use client';

import { INLAY_FRETS, STRING_LETTERS } from '@wsm/theory';
import { useEffect, useRef } from 'react';

/**
 * A horizontal neck, the way you look down at your own guitar: high E on
 * top, the nut on the left. Scrolls sideways on a phone and keeps the
 * highlighted window in view. Dots carry a short label (a number).
 */

export type DotTone = 'home' | 'chord' | 'scale' | 'faint';

export interface MapDot {
  string: number;
  fret: number;
  label: string;
  tone: DotTone;
}

const FRET_W = 50;
const ROW_H = 34;

const TONE: Record<DotTone, string> = {
  home: 'bg-gtr-cobalt text-white',
  chord: 'bg-gtr-ink text-white',
  scale: 'bg-white text-gtr-ink ring-[1.5px] ring-inset ring-gtr-ink',
  faint: 'bg-gtr-soft text-gtr-faint',
};

export function FretMap({
  dots,
  window,
  maxFret = 15,
  ghost = [],
  label,
  onTap,
}: {
  dots: MapDot[];
  /** Frets to shade, inclusive. */
  window?: [number, number] | null;
  maxFret?: number;
  /** Chord-shape outline drawn under the dots. */
  ghost?: Array<{ string: number; fret: number }>;
  label: string;
  onTap?: (d: MapDot) => void;
}) {
  const scroller = useRef<HTMLDivElement>(null);
  const width = FRET_W * (maxFret + 1);

  // Bring the window into view when it changes.
  useEffect(() => {
    const el = scroller.current;
    if (!el || !window) return;
    const left = window[0] * FRET_W - 12;
    el.scrollTo({ left: Math.max(0, left), behavior: 'smooth' });
  }, [window?.[0], window?.[1]]); // eslint-disable-line react-hooks/exhaustive-deps

  const x = (fret: number) => (fret === 0 ? FRET_W / 2 - 6 : fret * FRET_W + FRET_W / 2);
  const y = (string: number) => (5 - string) * ROW_H + ROW_H / 2;

  return (
    <div className="-mx-6 flex">
      <div className="flex-none bg-gtr-paper pl-6 pr-1 pt-[2px]" aria-hidden="true">
        {[5, 4, 3, 2, 1, 0].map((s) => (
          <div key={s} className="flex items-center text-xs font-bold text-gtr-muted" style={{ height: ROW_H }}>
            {STRING_LETTERS[s]}
          </div>
        ))}
      </div>
      <div ref={scroller} className="min-w-0 flex-1 overflow-x-auto pb-2 pr-6" role="img" aria-label={label}>
        <div className="relative" style={{ width, height: ROW_H * 6 + 22 }}>
          {window ? (
            <span
              className="absolute top-0 rounded-[6px] bg-[#E4E8FE] transition-all duration-300"
              style={{ left: window[0] * FRET_W, width: (window[1] - window[0] + 1) * FRET_W, height: ROW_H * 6 }}
            />
          ) : null}
          {/* strings */}
          {[0, 1, 2, 3, 4, 5].map((s) => (
            <span key={s} className="absolute left-[18px] right-0 bg-gtr-ink" style={{ top: y(s), height: s < 3 ? 2 : 1.5 }} />
          ))}
          {/* frets and nut */}
          {Array.from({ length: maxFret + 1 }, (_, f) => (
            <span
              key={f}
              className={`absolute ${f === 0 ? 'w-[5px] bg-gtr-ink' : 'w-[1.5px] bg-gtr-wire'}`}
              style={{ left: f === 0 ? FRET_W - 5 : (f + 1) * FRET_W - 1, top: ROW_H / 2, height: ROW_H * 5 + 1 }}
            />
          ))}
          {/* fret numbers under the inlays */}
          {INLAY_FRETS.filter((f) => f <= maxFret).map((f) => (
            <span key={f} className="absolute text-center text-xs font-semibold text-gtr-muted" style={{ left: f * FRET_W, width: FRET_W, top: ROW_H * 6 + 4 }}>
              {f}
            </span>
          ))}
          {ghost.map((g, i) => (
            <span
              key={`g${i}`}
              aria-hidden="true"
              className="absolute rounded-full ring-[3px] ring-gtr-cobalt/40"
              style={{ left: x(g.fret) - 15, top: y(g.string) - 15, width: 30, height: 30 }}
            />
          ))}
          {dots.map((d) => (
            <button
              key={`${d.string}-${d.fret}`}
              type="button"
              tabIndex={onTap ? 0 : -1}
              onClick={() => onTap?.(d)}
              aria-label={`${d.label} on the ${STRING_LETTERS[d.string]} string, fret ${d.fret}`}
              className={`absolute flex items-center justify-center rounded-full text-[12px] font-extrabold transition-colors duration-150 ${TONE[d.tone]}`}
              style={{ left: x(d.fret) - 12, top: y(d.string) - 12, width: 24, height: 24 }}
            >
              {d.label}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
