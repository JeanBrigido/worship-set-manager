'use client';

import { INLAY_FRETS, STRING_LETTERS } from '@wsm/theory';
import { useEffect, useRef, useState } from 'react';
import { PICK_PATH, PICK_VIEWBOX } from '@/lib/guitar/pick';

/**
 * A horizontal neck, the way you look down at your own guitar: high E on
 * top, the nut on the left. Scrolls sideways on a phone and keeps the
 * highlighted window in view. Dots carry a short label (a number).
 *
 * The Celluloid fretboard: Card ground, Rule strings and frets, an Ink nut,
 * Ink note dots with white numbers, open notes as Card dots with an Ink ring,
 * and home as an Amber pick. The chord box (ChordDiagram) speaks the same language.
 */

export type DotTone = 'home' | 'chord' | 'scale' | 'faint' | 'now' | 'ok' | 'late' | 'miss';

export interface MapDot {
  string: number;
  fret: number;
  label: string;
  tone: DotTone;
}

const FRET_W = 44;
const ROW_H = 34;

export function FretMap({
  dots,
  window,
  maxFret = 15,
  ghost = [],
  label,
  onTap,
  inset = false,
  shade = true,
  fit = null,
}: {
  dots: MapDot[];
  /** Frets to shade, inclusive. */
  window?: [number, number] | null;
  maxFret?: number;
  /** Chord-shape outline drawn under the dots. */
  ghost?: Array<{ string: number; fret: number }>;
  label: string;
  onTap?: (d: MapDot) => void;
  /** Already inside a card. Without it the neck brings its own card. */
  inset?: boolean;
  /** Mark the window; false only scrolls it into view. */
  shade?: boolean;
  /** Draw only these frets (inclusive), as wide as the space allows, so nothing scrolls out of sight. */
  fit?: [number, number] | null;
}) {
  const scroller = useRef<HTMLDivElement>(null);
  const [room, setRoom] = useState(0);
  useEffect(() => {
    const el = scroller.current;
    if (!fit || !el || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(() => setRoom(el.clientWidth));
    ro.observe(el);
    setRoom(el.clientWidth);
    return () => ro.disconnect();
  }, [fit?.[0], fit?.[1]]); // eslint-disable-line react-hooks/exhaustive-deps
  const from = fit ? fit[0] : 0;
  const last = fit ? fit[1] : maxFret;
  const W = fit ? Math.max(28, Math.min(50, Math.floor((room || 300) / (last - from + 1)))) : FRET_W;
  const width = W * (last - from + 1);

  // Bring the window into view when it changes.
  useEffect(() => {
    const el = scroller.current;
    if (!el || !window || fit) return;
    const left = window[0] * FRET_W - 12;
    el.scrollTo({ left: Math.max(0, left), behavior: 'smooth' });
  }, [window?.[0], window?.[1]]); // eslint-disable-line react-hooks/exhaustive-deps

  const x = (fret: number) => (fret === 0 ? W / 2 - 6 : (fret - from) * W + W / 2);
  const y = (string: number) => (5 - string) * ROW_H + ROW_H / 2;

  const neck = (
    <div className="flex">
      <div className="w-4 flex-none pr-0.5" aria-hidden="true">
        {[5, 4, 3, 2, 1, 0].map((s) => (
          <div key={s} className="flex items-center text-[13px] font-semibold text-gtr-muted" style={{ height: ROW_H }}>
            {STRING_LETTERS[s]}
          </div>
        ))}
      </div>
      <div
        ref={scroller}
        className={`min-w-0 flex-1 overflow-y-hidden ${fit ? 'overflow-x-hidden' : 'overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden'}`}
        role="img"
        aria-label={label}
      >
        <div className="relative" style={{ width, height: ROW_H * 6 + 22 }}>
          {window && shade ? (
            <span
              className="absolute top-0 rounded-[6px] bg-gtr-lining motion-safe:transition-all motion-safe:duration-300"
              style={{ left: Math.max(0, (window[0] - from) * W), width: (window[1] - window[0] + 1) * W, height: ROW_H * 6 }}
            />
          ) : null}
          {/* strings */}
          {[0, 1, 2, 3, 4, 5].map((s) => (
            <span
              key={s}
              className={`absolute right-0 bg-gtr-rule ${from === 0 ? 'left-[18px]' : 'left-0'}`}
              style={{ top: y(s) - (s < 3 ? 1 : 0.75), height: s < 3 ? 2 : 1.5 }}
            />
          ))}
          {/* frets and nut */}
          {from > 0 ? <span className="absolute left-0 w-0.5 bg-gtr-rule" style={{ top: ROW_H / 2, height: ROW_H * 5 + 1 }} /> : null}
          {Array.from({ length: last - from + 1 }, (_, k) => k + from).map((f) => (
            <span
              key={f}
              className={`absolute ${f === 0 ? 'w-[5px] bg-gtr-ink' : 'w-0.5 bg-gtr-rule'}`}
              style={{ left: f === 0 ? W - 5 : (f - from + 1) * W - 2, top: ROW_H / 2, height: ROW_H * 5 + 1 }}
            />
          ))}
          {/* fret numbers under the inlays */}
          {INLAY_FRETS.filter((f) => f >= from && f <= last).map((f) => (
            <span
              key={f}
              className="absolute text-center text-[13px] font-semibold tabular-nums text-gtr-muted"
              style={{ left: (f - from) * W, width: W, top: ROW_H * 6 + 2 }}
            >
              {f}
            </span>
          ))}
          {ghost.map((g, i) => (
            <svg key={`g${i}`} aria-hidden="true" width="32" height="32" viewBox="0 0 32 32" className="absolute" style={{ left: x(g.fret) - 16, top: y(g.string) - 16 }}>
              <circle cx="16" cy="16" r="15" fill="none" stroke="#615D77" strokeWidth="2" strokeDasharray="4 3" />
            </svg>
          ))}
          {dots.map((d) => (
            <button
              key={`${d.string}-${d.fret}`}
              type="button"
              tabIndex={onTap ? 0 : -1}
              onClick={() => onTap?.(d)}
              aria-label={`${d.label} on the ${STRING_LETTERS[d.string]} string, fret ${d.fret}`}
              className="absolute flex h-8 w-8 items-center justify-center rounded-full"
              style={{ left: x(d.fret) - 16, top: y(d.string) - 16 }}
            >
              <Dot tone={d.tone} label={d.label} />
            </button>
          ))}
        </div>
      </div>
    </div>
  );

  return inset ? neck : <div className="rounded-tile bg-gtr-card px-4 pb-3 pt-4">{neck}</div>;
}

/** One note on the neck. Shape carries the meaning before color does. */
function Dot({ tone, label }: { tone: DotTone; label: string }) {
  const text = 'font-display text-[13px] font-extrabold leading-none tabular-nums';
  if (tone === 'home' || tone === 'late') {
    // A pick: home stands upright; a late note tips over, the way a late hit does.
    return (
      <span className="gtr-pop flex h-8 w-8">
        <span className={`relative flex h-8 w-8 items-center justify-center ${tone === 'late' ? 'gtr-tilt-r' : ''}`}>
          <svg width="28" height="31" viewBox={PICK_VIEWBOX} aria-hidden="true" className="absolute left-0.5 top-1 overflow-visible">
            <path d={PICK_PATH} fill="#E0942F" stroke="#1E1B2E" strokeWidth="7" strokeLinejoin="round" />
          </svg>
          <span className={`relative text-gtr-ink ${text}`}>{label}</span>
        </span>
      </span>
    );
  }
  const look: Record<Exclude<DotTone, 'home' | 'late'>, string> = {
    // The notes of the chord, or of the scale on its own.
    chord: 'h-6 w-6 bg-gtr-ink text-white',
    // Open notes: Card with an Ink ring.
    scale: 'h-[22px] w-[22px] border-2 border-gtr-ink bg-gtr-card text-gtr-ink',
    faint: 'h-[22px] w-[22px] bg-gtr-lining text-gtr-muted',
    // A scale run: the note due now, then how each one went.
    now: 'h-7 w-7 border-[3px] border-gtr-amber bg-gtr-card text-gtr-ink gtr-now',
    ok: 'h-6 w-6 border-2 border-gtr-ink bg-gtr-mint text-gtr-ink',
    miss: 'h-6 w-6 border-2 border-dashed border-gtr-muted bg-gtr-lining text-gtr-muted',
  };
  // The note due now swells on its own beat; the rest pop in when they appear.
  return <span className={`flex items-center justify-center rounded-full ${tone === 'now' ? '' : 'gtr-pop'} ${look[tone]} ${text}`}>{label}</span>;
}
