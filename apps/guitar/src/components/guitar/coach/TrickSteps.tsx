'use client';

import type { TrickStep } from '@/lib/guitar/practice/tips';

/** The trick for a weak spot, one short step at a time. */
export function TrickSteps({ steps, step, onStep }: { steps: TrickStep[]; step: number; onStep: (n: number) => void }) {
  const cur = steps[step]!;
  const last = steps.length - 1;
  return (
    <div>
      <div key={step} className="gtr-caption flex items-start gap-3" role="status">
        <span className="flex h-7 w-7 flex-none items-center justify-center rounded-full bg-gtr-cobalt text-sm font-extrabold text-white">{step + 1}</span>
        <p className="mt-0.5 text-[15px] leading-normal text-gtr-ink">{cur.text}</p>
      </div>
      <button type="button" onClick={() => onStep(step < last ? step + 1 : 0)} className="mt-1 flex h-11 items-center text-[15px] font-bold text-gtr-cobalt">
        {step < last ? `Next part of the trick (${step + 2} of ${steps.length})` : 'Start the trick again'}
      </button>
    </div>
  );
}
