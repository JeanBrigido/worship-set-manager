'use client';

import { type ReactNode, useState } from 'react';
import { PillButton, PrimaryButton, SecondaryButton } from '@/components/guitar/ui';
import type { Walkthrough } from '@/lib/guitar/practice/tips';
import { BottomZone, QuestionCard } from './kit';
import { Strip } from './Strip';

/**
 * A new drill's walkthrough: one worked example step by step on a card, a
 * shortcut, why it matters, then three tries with hints (or skip straight to
 * the drill) in the thumb zone. On its own page the header carries the title;
 * inside a session (`embedded`) the walkthrough names itself.
 */
export function DrillIntro({ walk, onStart, embedded = false, aside }: { walk: Walkthrough; onStart: (withHints: boolean) => void; embedded?: boolean; aside?: ReactNode }) {
  const [step, setStep] = useState(0);
  const s = walk.steps[step]!;
  const last = walk.steps.length - 1;
  return (
    <div className="flex flex-1 flex-col">
      <p className="text-[13px] text-gtr-muted">New drill. No guitar needed.</p>
      {embedded ? <h2 className="mt-0.5 font-display text-[22px] font-extrabold leading-[1.15]">{walk.title}</h2> : null}
      <p className="mt-1 text-[18px] font-medium leading-[1.4]">{walk.lead}</p>

      <QuestionCard title={walk.question} line={`Part ${step + 1} of ${walk.steps.length}`} className="mt-6">
        <div className="mt-3">
          <Strip cells={s.cells} shown={s.shown} hit={s.hit} tint={s.tint} size="lg" />
        </div>
        <p key={step} role="status" className="gtr-caption mt-3 min-h-[66px] text-[15px] leading-[1.45] text-gtr-text">
          {s.text}
        </p>
        <div className="mt-3 flex gap-3">
          <SecondaryButton onClick={() => setStep(Math.max(0, step - 1))} aria-disabled={step === 0} className={`w-24 flex-none ${step === 0 ? 'opacity-40' : ''}`}>
            Back
          </SecondaryButton>
          <SecondaryButton onClick={() => setStep(step < last ? step + 1 : 0)} className="flex-1">
            {step < last ? 'Next part' : 'Watch it again'}
          </SecondaryButton>
        </div>
      </QuestionCard>

      <dl className="mt-3 rounded-tile bg-gtr-card px-4 py-3">
        <dt className="text-[13px] font-semibold text-gtr-muted">{walk.shortcutTitle}</dt>
        <dd className="mt-0.5 text-[15px] leading-[1.45] text-gtr-text">{walk.shortcut}</dd>
      </dl>

      {aside ? <div className="mt-3">{aside}</div> : null}

      <BottomZone>
        <PrimaryButton onClick={() => onStart(true)} className="self-stretch">
          Try three with hints
        </PrimaryButton>
        <PillButton onClick={() => onStart(false)}>I know this. Skip to the drill</PillButton>
      </BottomZone>
    </div>
  );
}
