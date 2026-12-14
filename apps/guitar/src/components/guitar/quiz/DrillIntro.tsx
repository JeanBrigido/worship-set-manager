'use client';

import { useState } from 'react';
import type { Walkthrough } from '@/lib/guitar/practice/tips';
import { Strip } from './Strip';

/**
 * A new drill's walkthrough: why it matters, one worked example step by step,
 * a shortcut, then three tries with hints (or skip straight to the drill).
 */
export function DrillIntro({ walk, onStart, embedded = false }: { walk: Walkthrough; onStart: (withHints: boolean) => void; embedded?: boolean }) {
  const [step, setStep] = useState(0);
  const s = walk.steps[step]!;
  const last = walk.steps.length - 1;
  const Title = embedded ? 'h2' : 'h1';
  return (
    <div>
      <p className="text-[15px] text-gtr-muted">New drill. No guitar needed.</p>
      <Title className="mt-1 text-[34px] font-extrabold leading-[1.05] tracking-[-1px]">{walk.title}</Title>
      <p className="mt-2.5 text-base leading-normal text-gtr-text">{walk.lead}</p>

      <div className="mt-6 flex items-baseline justify-between">
        <h3 className="text-[17px] font-extrabold">{walk.question}</h3>
        <span className="text-[13px] text-gtr-muted">
          Part {step + 1} of {walk.steps.length}
        </span>
      </div>
      <div className="mt-3">
        <Strip cells={s.cells} shown={s.shown} hit={s.hit} tint={s.tint} size="lg" />
      </div>
      <p key={step} role="status" className="gtr-caption mt-4 min-h-[72px] text-base leading-normal text-gtr-ink">
        {s.text}
      </p>
      <div className="flex gap-2.5">
        <button
          type="button"
          onClick={() => setStep(Math.max(0, step - 1))}
          aria-disabled={step === 0}
          className={`h-12 rounded-xl border-[1.5px] border-gtr-rule2 px-4 text-[15px] font-bold ${step === 0 ? 'text-gtr-faint' : 'text-gtr-ink'}`}
        >
          Back
        </button>
        <button
          type="button"
          onClick={() => setStep(step < last ? step + 1 : 0)}
          className="gtr-press h-12 flex-1 rounded-xl border-[1.5px] border-gtr-ink text-[15px] font-bold text-gtr-ink"
        >
          {step < last ? 'Next part' : 'Watch it again'}
        </button>
      </div>

      <h3 className="mt-7 text-[17px] font-extrabold">{walk.shortcutTitle}</h3>
      <p className="mt-1.5 text-[15px] leading-normal text-gtr-text">{walk.shortcut}</p>

      <button
        type="button"
        onClick={() => onStart(true)}
        className="gtr-press mt-6 flex h-[60px] w-full items-center justify-center rounded-btn bg-gtr-ink text-[17px] font-display font-extrabold text-white hover:bg-gtr-text"
      >
        Try three with hints
      </button>
      <button type="button" onClick={() => onStart(false)} className="mx-auto mt-1.5 flex h-11 items-center text-[15px] font-semibold text-gtr-text">
        I know this. Skip to the drill
      </button>
    </div>
  );
}
