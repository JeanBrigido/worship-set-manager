'use client';

import { FixDrill } from '@/components/guitar/coach/FixDrill';
import type { PlanStep } from '@/lib/guitar/practice/plan';
import { trickFor } from '@/lib/guitar/practice/tips';

/** A weak spot inside the session: what it is, the first step of the trick, then the narrowed drill. */
export function SessionFixStep({
  spot,
  onAnswer,
  onTempo,
}: {
  spot: Extract<PlanStep, { kind: 'fix' }>['params']['spot'];
  onAnswer: (a: { correct: boolean; label: string }) => void;
  onTempo: (t: { change: string; bpm: number; clean: boolean }) => void;
}) {
  const trick = trickFor(spot);
  return (
    <div>
      <p className="text-[15px] font-semibold text-gtr-muted">Your weak spot{spot.away ? '. No guitar needed' : ''}</p>
      <h1 className="mt-1 text-[30px] font-extrabold leading-[1.05] tracking-[-0.8px]">{spot.title}</h1>
      <p className="mt-2 text-[15px] leading-normal text-gtr-text">{spot.why}</p>
      <p className="mt-3 rounded-xl bg-gtr-soft px-3.5 py-3 text-[15px] leading-normal text-gtr-ink">
        <strong>The trick:</strong> {trick[0]!.text}
      </p>
      <div className="mt-5">
        <FixDrill spot={spot} onAnswer={onAnswer} onTempo={onTempo} />
      </div>
    </div>
  );
}

