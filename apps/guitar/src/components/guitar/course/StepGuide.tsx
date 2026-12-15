'use client';

import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import type { DemoSpec } from '@/lib/guitar/course/course';
import { DemoPlayer } from './DemoPlayer';
import { RichText } from './Explain';

/** Glossary id for a number, when there is one. */
export const numberTerm = (n: string): string | undefined => ({ '1': 'one', '4': 'four', '5': 'five', '6m': 'sixm' })[n];

/** "the 4" as tap-to-explain markup when the number has an entry. */
export const numberMarkup = (n: string) => (numberTerm(n) ? `[[the ${n}|${numberTerm(n)}]]` : `the ${n}`);

/**
 * The three lines every practice step opens with: what to do, why it
 * matters, and how you know you've got it. Text may use [[label|term]].
 */
export function StepGuide({
  doText,
  why,
  gotIt,
  demo,
  demoSeconds,
  onWatch,
}: {
  doText: string;
  why: string;
  gotIt: string;
  demo?: DemoSpec;
  demoSeconds?: number;
  /** Called as the demo opens, so the step can stop its own sound. */
  onWatch?: () => void;
}) {
  const [watching, setWatching] = useState(false);
  return (
    <>
      <dl className="mt-3 rounded-tile bg-gtr-card px-4 py-1">
        <div className="border-b border-gtr-rule py-2.5">
          <dt className="text-[13px] font-semibold text-gtr-muted">Do</dt>
          <dd className="mt-0.5 text-[18px] font-medium leading-[1.4] text-gtr-ink">
            <RichText text={doText} />
          </dd>
        </div>
        <div className="border-b border-gtr-rule py-2.5">
          <dt className="text-[13px] font-semibold text-gtr-muted">Why</dt>
          <dd className="mt-0.5 text-[15px] leading-normal text-gtr-text">
            <RichText text={why} />
          </dd>
        </div>
        <div className="py-2.5">
          <dt className="text-[13px] font-semibold text-gtr-muted">Got it when</dt>
          <dd className="mt-0.5 text-[15px] leading-normal text-gtr-text">
            <RichText text={gotIt} />
          </dd>
        </div>
      </dl>
      {demo ? (
        <button
          type="button"
          onClick={() => {
            onWatch?.();
            setWatching(true);
          }}
          className="gtr-press mt-3.5 inline-flex h-11 items-center gap-2 rounded-full border-2 border-gtr-rule bg-gtr-card px-4 text-[15px] font-semibold text-gtr-ink hover:border-gtr-ink"
        >
          <svg width="12" height="12" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
            <path d="M7 4l13 8-13 8z" />
          </svg>
          Watch it first{demoSeconds ? `, ${Math.floor(demoSeconds / 60)}:${String(Math.round(demoSeconds % 60)).padStart(2, '0')}` : ''}
        </button>
      ) : null}
      {watching && demo ? <DemoSheet demo={demo} onClose={() => setWatching(false)} /> : null}
    </>
  );
}

/** A demo over the step, so nothing else plays while it does. Closing it stops the sound. */
function DemoSheet({ demo, onClose }: { demo: DemoSpec; onClose: () => void }) {
  const [host, setHost] = useState<Element | null>(null);
  const close = useRef(onClose);
  close.current = onClose;
  const done = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    setHost(document.querySelector('.gtr') ?? document.body);
    const back = document.activeElement as HTMLElement | null;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && close.current();
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('keydown', onKey);
      back?.focus?.();
    };
  }, []);
  useEffect(() => {
    if (host) done.current?.focus();
  }, [host]);

  if (!host) return null;
  return createPortal(
    <div className="fixed inset-0 z-50">
      <button type="button" aria-label="Close" onClick={onClose} className="absolute inset-0 h-full w-full cursor-default bg-gtr-ink opacity-40" />
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Demo"
        className="gtr-sheet absolute inset-x-0 bottom-0 mx-auto max-h-[92dvh] max-w-2xl overflow-y-auto rounded-t-tile bg-gtr-card px-5 pb-[calc(20px+env(safe-area-inset-bottom))] pt-3"
      >
        <div aria-hidden="true" className="mx-auto mb-3 h-1 w-10 rounded-full bg-gtr-rule" />
        <DemoPlayer demo={demo} />
        <button ref={done} type="button" onClick={onClose} className="gtr-press mt-4 flex h-16 w-full items-center justify-center rounded-btn bg-gtr-ink font-display text-[22px] font-extrabold text-white">
          Back to practice
        </button>
      </div>
    </div>,
    host,
  );
}
