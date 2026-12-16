'use client';

import { Tip } from '@/components/guitar/ui';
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
      <p className="text-[13px] text-gtr-muted">Your weak spot{spot.away ? '. No guitar needed' : ''}</p>
      <h1 className="mt-1 font-display text-[30px] font-extrabold leading-[1.1]">{spot.title}</h1>
      <p className="mt-2 text-[15px] leading-normal text-gtr-text">{spot.why}</p>
      <Tip lead="The trick:" className="mt-3">
        {trick[0]!.text}
      </Tip>
      <div className="mt-5">
        <FixDrill spot={spot} onAnswer={onAnswer} onTempo={onTempo} />
      </div>
    </div>
  );
}

