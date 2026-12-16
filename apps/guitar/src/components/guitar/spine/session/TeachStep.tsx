'use client';

import { DEFAULT_GUIDED } from '@/lib/guitar/spine/mastery';
import { PICK_PATH } from '@/lib/guitar/pick';
import type { AtomDef } from '@/lib/guitar/spine/types';
import { PrimaryButton } from '@/components/guitar/ui';
import { TRACK_NAMES } from './runner';
import { TeachDemo } from './TeachDemo';

/** Dashed picks, one per guided question still to come. */
export function GuidedPicks({ n }: { n: number }) {
  return (
    <svg role="img" aria-label={`${n} questions, none done yet`} width={n * 23 + 3} height="24" viewBox={`0 0 ${n * 23 + 3} 24`} className="flex-none">
      {Array.from({ length: n }, (_, k) => (
        <g key={k} transform={`translate(${2 + k * 23},1) scale(0.2)`}>
          <path d={PICK_PATH} fill="#FFFFFF" stroke="#615D77" strokeWidth="9" strokeDasharray="12 9" />
        </g>
      ))}
    </svg>
  );
}

/**
 * A new skill's teach step: the demo, what to do, why, how you know you've
 * got it, then the guided questions it leads into.
 */
export function TeachStep({ atom, part, parts, onBack, onStart }: { atom: AtomDef; part: number; parts: number; onBack: () => void; onStart: () => void }) {
  const n = atom.teach.guided ?? DEFAULT_GUIDED;
  return (
    <>
      <div className="flex min-h-12 items-center gap-2.5">
        <button type="button" aria-label="Leave the session" onClick={onBack} className="-ml-3 flex h-12 w-12 flex-none items-center justify-center rounded-full text-gtr-ink">
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M15 5l-7 7 7 7" />
          </svg>
        </button>
        <span className="flex-1 text-[13px] text-gtr-muted">New skill, {TRACK_NAMES[atom.track]}</span>
        <span className="text-[13px] tabular-nums text-gtr-muted">
          Part {part} of {parts}
        </span>
      </div>
      <h1 className="mt-1 font-display text-[30px] font-extrabold leading-[1.1]">{atom.title}</h1>

      {atom.teach.demo ? (
        <div className="mt-3">
          <TeachDemo demo={atom.teach.demo} />
        </div>
      ) : null}

      <dl className="mt-3 rounded-tile bg-gtr-card px-4 py-1">
        <div className="border-b border-gtr-rule py-2.5">
          <dt className="text-[13px] font-semibold text-gtr-muted">Do</dt>
          <dd className="mt-0.5 text-[18px] font-medium leading-[1.4]">{atom.teach.do}</dd>
        </div>
        <div className="border-b border-gtr-rule py-2.5">
          <dt className="text-[13px] font-semibold text-gtr-muted">Why</dt>
          <dd className="mt-0.5 text-[15px] leading-[1.45] text-gtr-text">{atom.teach.why}</dd>
        </div>
        <div className="py-2.5">
          <dt className="text-[13px] font-semibold text-gtr-muted">Got it when</dt>
          <dd className="mt-0.5 text-[15px] leading-[1.45] text-gtr-text">{atom.teach.gotIt}</dd>
        </div>
      </dl>

      <div className="mt-3 flex items-center justify-between gap-3 rounded-tile bg-gtr-card px-4 py-3">
        <div>
          <div className="text-[15px] font-semibold">Then {n} guided questions</div>
          <div className="text-[13px] text-gtr-muted">Hints on, no score</div>
        </div>
        <GuidedPicks n={n} />
      </div>

      <div className="mt-auto pt-5">
        <PrimaryButton onClick={onStart} className="w-full">
          Try the {n} questions
        </PrimaryButton>
      </div>
    </>
  );
}
