'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { Pick } from '@/components/guitar/Pick';
import { atomById } from '@/lib/guitar/spine/atoms';
import type { FretSpot, Question } from '@/lib/guitar/spine/types';
import { type BoardState, boardTap, judgeBoard, neckLayout, newBoard, spotOf, spotText, spotValue, stringsLabel } from './logic';
import { Neck, NeckPick, ShowDots } from './Neck';
import { Callout, type BodyProps, Feedback, NextButton } from './parts';

type BoardQ = Extract<Question, { kind: 'board' }>;

/** How long a wrong tap's miss mark stays, ms. */
const MISS_SHOW_MS = 900;

/**
 * Rung 3, find on the board: tap every spot that fits. A right tap turns
 * into a mint pick; a wrong one shows a miss mark for a moment and counts
 * against. Done when all are found, or after three wrong taps. Arrow keys
 * move along the neck; Enter or Space taps.
 */
export function BoardBody({ question: q, commit, result, onNext, nextLabel }: BodyProps & { question: BoardQ }) {
  const L = useMemo(() => neckLayout({ strings: q.strings, from: q.from, to: q.to }), [q.strings, q.from, q.to]);
  const [state, setState] = useState<BoardState>(newBoard);
  const [flash, setFlash] = useState<string | null>(null);
  const [focus, setFocus] = useState<FretSpot>({ string: L.strings[L.strings.length - 1] ?? 0, fret: L.nut ? 0 : L.first });
  const cells = useRef(new Map<string, SVGGElement | null>());
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => {
    if (timer.current) clearTimeout(timer.current);
  }, []);

  const targets = useMemo(() => {
    const seen = new Set<string>();
    return q.targets.filter((t) => (seen.has(spotValue(t)) ? false : (seen.add(spotValue(t)), true)));
  }, [q.targets]);
  const total = targets.length;
  const firstFret = L.nut ? 0 : L.first;
  const frets = Array.from({ length: L.last - firstFret + 1 }, (_, i) => firstFret + i);

  const tap = (spot: FretSpot) => {
    if (state.done || result) return;
    const next = boardTap(state, spot, targets);
    if (next === state) return;
    setState(next);
    if (next.missed.length > state.missed.length) {
      const v = spotValue(spot);
      setFlash(v);
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(() => setFlash(null), MISS_SHOW_MS);
    }
    if (next.done) commit(judgeBoard(next, targets));
  };

  const moveFocus = (s: FretSpot) => {
    setFocus(s);
    cells.current.get(spotValue(s))?.focus();
  };
  const onKey = (e: React.KeyboardEvent, s: FretSpot) => {
    const row = L.strings.indexOf(s.string);
    let next: FretSpot | null = null;
    if (e.key === 'ArrowRight') next = { string: s.string, fret: Math.min(L.last, s.fret + 1) };
    else if (e.key === 'ArrowLeft') next = { string: s.string, fret: Math.max(firstFret, s.fret - 1) };
    else if (e.key === 'ArrowUp') next = { string: L.strings[Math.max(0, row - 1)]!, fret: s.fret };
    else if (e.key === 'ArrowDown') next = { string: L.strings[Math.min(L.strings.length - 1, row + 1)]!, fret: s.fret };
    else if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      tap(s);
      return;
    }
    if (next) {
      e.preventDefault();
      moveFocus(next);
    }
  };

  const found = state.found.length;
  const finished = state.done || result !== null;
  const atom = atomById(q.atomId);
  const rowH = L.strings.length > 1 ? Math.abs(L.stringY(L.strings[1]!) - L.stringY(L.strings[0]!)) : 48;
  const cellH = Math.min(48, rowH);
  const lead = total === 2 ? 'Both found.' : 'All found.';

  return (
    <>
      <section className="mt-5 rounded-tile bg-gtr-card px-3 pb-3 pt-3.5">
        <div className="flex items-center justify-between px-1 text-[13px] text-gtr-muted">
          <span>
            {stringsLabel(q.strings)}, frets {firstFret} to {L.last}
          </span>
          <span aria-live="polite" className="flex items-center gap-1.5 font-semibold text-gtr-ink tabular-nums">
            <Pick size={14} fill="mint" mark="check" />
            {found} of {total} found
          </span>
        </div>
        <div className="mt-2">
          <Neck layout={L} label={`${stringsLabel(q.strings)} strings, frets ${firstFret} to ${L.last}. Tap every spot that fits.`}>
            {q.show?.length ? <ShowDots layout={L} spots={q.show} /> : null}
            <g role="grid" aria-label="Frets to tap">
              {L.strings.map((s) => (
                <g role="row" key={s}>
                  {frets.map((f) => {
                    const v = spotValue({ string: s, fret: f });
                    const x = L.spotX(f);
                    const w = f === 0 && L.nut ? 26 : L.fretW;
                    const y = L.stringY(s);
                    const isFocus = focus.string === s && focus.fret === f;
                    const hit = state.found.includes(v);
                    return (
                      <g
                        key={v}
                        role="gridcell"
                        ref={(el) => {
                          cells.current.set(v, el);
                        }}
                        tabIndex={isFocus && !finished ? 0 : -1}
                        aria-label={`${spotText({ string: s, fret: f })}${hit ? ', found' : ''}`}
                        aria-disabled={finished || undefined}
                        className="cursor-pointer outline-none [&:focus-visible>rect]:stroke-gtr-ink"
                        onClick={() => {
                          setFocus({ string: s, fret: f });
                          tap({ string: s, fret: f });
                        }}
                        onKeyDown={(e) => onKey(e, { string: s, fret: f })}
                      >
                        <rect x={x - w / 2 + 1} y={y - cellH / 2 + 1} width={w - 2} height={cellH - 2} rx={8} fill="transparent" stroke="transparent" strokeWidth={3} />
                      </g>
                    );
                  })}
                </g>
              ))}
            </g>
            <g aria-hidden="true" pointerEvents="none">
              {state.found.map((v) => {
                const s = spotOf(v);
                return <NeckPick key={`h${v}`} x={L.spotX(s.fret)} y={L.stringY(s.string)} kind="hit" />;
              })}
              {flash && !state.done ? <NeckPick key={`m${flash}${state.missed.length}`} x={L.spotX(spotOf(flash).fret)} y={L.stringY(spotOf(flash).string)} kind="miss" /> : null}
              {state.done && state.missed.length
                ? targets
                    .filter((t) => !state.found.includes(spotValue(t)))
                    .map((t) => <NeckPick key={`a${spotValue(t)}`} x={L.spotX(t.fret)} y={L.stringY(t.string)} kind="answer" />)
                : null}
            </g>
          </Neck>
        </div>
      </section>

      {result?.correct ? (
        <Feedback ok lead={lead} ms={result.ms}>
          {q.explain(null)}
        </Feedback>
      ) : !finished && state.missed.length ? (
        <p aria-live="polite" className="mt-3 text-[13px] leading-[1.4] text-gtr-muted">
          {state.missed.length === 1 ? 'Not that one. ' : `${state.missed.length} misses. `}
          {3 - state.missed.length} more and this one ends.
        </p>
      ) : null}

      {result?.correct && atom?.trick ? <Callout lead="Trick." className="mt-5">{atom.trick}</Callout> : null}

      {result ? <NextButton onNext={onNext} label={nextLabel} /> : null}
    </>
  );
}
