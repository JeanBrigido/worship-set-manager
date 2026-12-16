'use client';

import { useMemo, useRef, useState } from 'react';
import { PrimaryButton, Segmented } from '@/components/guitar/ui';
import { PICK_PATH } from '@/lib/guitar/pick';
import type { Question } from '@/lib/guitar/spine/types';
import { QUALITY_WORD, type WheelQuality, judgeWheel, spokenNote, wheelQualities, wheelRoots, wheelSpell } from './logic';
import { SpotNeck } from './Neck';
import { type BodyProps, Feedback, NextButton } from './parts';

type WheelQ = Extract<Question, { kind: 'wheel' }>;

const SIZE = 300;

/**
 * Rung 2, recall: no choices to lean on. Twelve root picks round a circle in
 * chromatic order, Major or Minor under it for chords, the answer so far in
 * the middle, a hint on request, then Check.
 */
export function WheelBody({ question: q, commit, result, onNext, nextLabel }: BodyProps & { question: WheelQ }) {
  const roots = useMemo(() => wheelRoots(q.flats, SIZE, undefined, wheelSpell(q)), [q]);
  const [pc, setPc] = useState<number | null>(null);
  const [quality, setQuality] = useState<WheelQuality>('maj');
  const [hint, setHint] = useState(false);
  const refs = useRef<(HTMLButtonElement | null)[]>([]);
  const done = result !== null;
  const shownQuality: WheelQuality = q.quality ? quality : 'none';
  const name = pc === null ? null : roots[pc]!.label;

  const move = (from: number, step: number) => {
    const next = (from + step + 12) % 12;
    setPc(next);
    refs.current[next]?.focus();
  };

  const check = () => {
    if (pc === null || done) return;
    commit(judgeWheel(q, pc, shownQuality));
  };

  return (
    <>
      {q.show?.length ? <SpotNeck show={q.show} hideNames={q.hideNames} className="mt-4" /> : null}
      <div role="radiogroup" aria-label="Root" className="relative mx-auto mt-[18px] flex-none" style={{ width: SIZE, height: SIZE }}>
        <svg width={SIZE} height={SIZE} viewBox={`0 0 ${SIZE} ${SIZE}`} aria-hidden="true" className="absolute left-0 top-0 block">
          <circle cx={SIZE / 2} cy={SIZE / 2} r={118} fill="none" stroke="#DAD5E3" strokeWidth={2} />
        </svg>
        <div className="absolute flex flex-col items-center justify-center" style={{ left: 70, top: 100, width: 160, height: 100 }}>
          <span className="block text-[13px] text-gtr-muted">Your answer</span>
          <span aria-live="polite" className="block font-display text-[44px] font-extrabold leading-[1.05]">
            {name ?? <span className="text-gtr-muted">?</span>}
          </span>
          {q.quality ? <span className="block text-[15px] font-semibold">{QUALITY_WORD[quality]}</span> : null}
        </div>
        {roots.map((r) => {
          const on = pc === r.pc;
          const verdict = done && on ? (result.correct ? 'hit' : 'miss') : null;
          const fill = verdict === 'hit' ? '#33BFA0' : verdict === 'miss' ? '#EEEAF3' : on ? '#1E1B2E' : '#FFFFFF';
          const ink = on && !verdict ? '#FFFFFF' : '#1E1B2E';
          const two = r.label.length > 1;
          return (
            <button
              key={r.pc}
              ref={(el) => {
                refs.current[r.pc] = el;
              }}
              type="button"
              role="radio"
              aria-checked={on}
              aria-label={spokenNote(r.label)}
              tabIndex={(pc ?? 0) === r.pc ? 0 : -1}
              disabled={done}
              onClick={() => setPc(r.pc)}
              onKeyDown={(e) => {
                if (e.key === 'ArrowRight' || e.key === 'ArrowDown') {
                  e.preventDefault();
                  move(r.pc, 1);
                } else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') {
                  e.preventDefault();
                  move(r.pc, -1);
                }
              }}
              className="gtr-press absolute block rounded-btn border-0 bg-transparent p-0 disabled:cursor-default"
              style={{ left: r.x - 26, top: r.y - 29, width: 52, height: 57 }}
            >
              <svg width="52" height="57" viewBox="0 0 100 110" aria-hidden="true" className={`block overflow-visible ${verdict ? 'gtr-pop' : ''}`}>
                <path d={PICK_PATH} fill="#00000022" transform="translate(0 5)" />
                <path d={PICK_PATH} fill={fill} stroke={verdict === 'miss' ? '#615D77' : '#1E1B2E'} strokeWidth={5} strokeDasharray={verdict === 'miss' ? '12 9' : undefined} />
                <text x="50" y={two ? 56 : 60} textAnchor="middle" fontFamily="Gabarito Variable, Gabarito, sans-serif" fontWeight={800} fontSize={two ? 36 : 46} fill={ink}>
                  {r.label}
                </text>
              </svg>
            </button>
          );
        })}
      </div>

      {q.quality ? (
        <Segmented
          label="Quality"
          className="mt-4 flex-none"
          options={wheelQualities(q).map((v) => ({ value: v, label: QUALITY_WORD[v] }))}
          value={quality}
          onChange={(v) => !done && setQuality(v)}
        />
      ) : null}

      {done ? (
        result.correct ? (
          <Feedback ok lead="Yes." ms={result.ms}>
            {q.explain(null)}
          </Feedback>
        ) : null
      ) : q.hint ? (
        <div className="mt-3 flex items-center gap-3">
          <button
            type="button"
            onClick={() => setHint(true)}
            aria-expanded={hint}
            className="gtr-press flex h-11 flex-none items-center gap-2 rounded-full border-2 border-gtr-rule bg-gtr-card pl-3.5 pr-[18px] text-[15px] font-semibold text-gtr-ink"
          >
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M9 18h6M10 21h4M12 3a6 6 0 0 0-3.6 10.8c.8.6 1.1 1.3 1.1 2.2h5c0-.9.3-1.6 1.1-2.2A6 6 0 0 0 12 3z" />
            </svg>
            Hint
          </button>
          <span aria-live="polite" className="text-[13px] leading-[1.35] text-gtr-muted">
            {hint ? q.hint : 'A nudge, if you need one'}
          </span>
        </div>
      ) : null}

      {done ? (
        <NextButton onNext={onNext} label={nextLabel} />
      ) : (
        <PrimaryButton onClick={check} disabled={pc === null} className="mt-auto flex-none">
          Check
        </PrimaryButton>
      )}
    </>
  );
}
