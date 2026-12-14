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
      <dl className="mt-4 grid grid-cols-[92px_1fr] gap-x-3 gap-y-2.5 text-[15px] leading-[1.45]">
        <dt className="font-bold text-gtr-muted">Do</dt>
        <dd className="text-gtr-ink">
          <RichText text={doText} />
        </dd>
        <dt className="font-bold text-gtr-muted">Why</dt>
        <dd className="text-gtr-text">
          <RichText text={why} />
        </dd>
        <dt className="font-bold text-gtr-muted">Got it when</dt>
        <dd className="text-gtr-text">
          <RichText text={gotIt} />
        </dd>
      </dl>
      {demo ? (
        <button
          type="button"
          onClick={() => {
            onWatch?.();
            setWatching(true);
          }}
          className="gtr-press mt-3.5 inline-flex h-11 items-center gap-2 rounded-full border-[1.5px] border-gtr-rule2 pl-2.5 pr-3.5 text-[15px] font-bold text-gtr-ink hover:border-gtr-ink"
        >
          <svg width="16" height="16" viewBox="0 0 24 24" fill="#1E1B2E" aria-hidden="true">
            <path d="M7 4.5v15l12-7.5z" />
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
      <button type="button" aria-label="Close" onClick={onClose} className="absolute inset-0 h-full w-full cursor-default bg-[rgba(22,24,29,0.42)]" />
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Demo"
        className="gtr-sheet absolute inset-x-0 bottom-0 mx-auto max-h-[92dvh] max-w-2xl overflow-y-auto rounded-t-[22px] bg-gtr-lining px-5 pb-[calc(24px+env(safe-area-inset-bottom))] pt-3"
      >
        <div aria-hidden="true" className="mx-auto mb-3 h-1 w-10 rounded-sm bg-gtr-rule2" />
        <DemoPlayer demo={demo} />
        <button ref={done} type="button" onClick={onClose} className="gtr-press mt-4 h-[52px] w-full rounded-btn bg-gtr-ink text-[15px] font-display font-extrabold text-white">
          Back to practice
        </button>
      </div>
    </div>,
    host,
  );
}
