'use client';

import { formatChord, numberToChord, parseKey, parseNumber, shapeMidi, shapesFor } from '@wsm/theory';
import { type ReactNode, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { strum } from '@/lib/guitar/audio/engine';
import { parseTerms } from '@/lib/guitar/course/course';
import { GLOSSARY, type GlossaryTerm } from '@/lib/guitar/course/glossary';

const SHEET_KEYS = ['G', 'D', 'A', 'E'];

function chordIn(number: string, key: string): string {
  return formatChord(numberToChord(parseNumber(number)!, parseKey(key)!), 'unicode');
}

/** Strums the term's chords in G, one after another. */
function hear(term: GlossaryTerm) {
  const g = parseKey('G')!;
  (term.hear ?? []).forEach((n, i) => {
    const shape = shapesFor(numberToChord(parseNumber(n)!, g))[0];
    if (shape) setTimeout(() => void strum(shapeMidi(shape)), i * 1100);
  });
}

/** A short explanation that slides up from the bottom. */
export function ExplainSheet({ id, onClose }: { id: string; onClose: () => void }) {
  const term = GLOSSARY[id];
  const done = useRef<HTMLButtonElement>(null);
  const [host, setHost] = useState<Element | null>(null);
  const close = useRef(onClose);
  close.current = onClose;

  // Once per opening: Escape closes, and focus goes back where it was.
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

  if (!term || !host) return null;
  return createPortal(
    <div className="fixed inset-0 z-50">
      <button type="button" aria-label="Close" onClick={onClose} className="absolute inset-0 h-full w-full cursor-default bg-gtr-ink opacity-40" />
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="gtr-explain-title"
        className="gtr-sheet absolute inset-x-0 bottom-0 mx-auto max-w-2xl rounded-t-tile bg-gtr-card px-5 pb-[calc(20px+env(safe-area-inset-bottom))] pt-3"
      >
        <div aria-hidden="true" className="mx-auto mb-4 h-1 w-10 rounded-full bg-gtr-rule" />
        <div className="flex items-end gap-3.5">
          {term.big ? <span className="font-display text-[68px] font-black leading-[0.8] text-gtr-ink">{term.big}</span> : null}
          <h2 id="gtr-explain-title" className="font-display text-[22px] font-extrabold leading-[1.15]">
            {term.title}
          </h2>
        </div>
        <p className="mt-3 text-[15px] leading-normal text-gtr-text">{term.body}</p>
        {term.number ? (
          <div aria-label="In other keys" className="mt-4 grid grid-cols-4 gap-2">
            {SHEET_KEYS.map((k) => (
              <div key={k} className="rounded-btn bg-gtr-lining px-3 py-2">
                <div className="text-[13px] text-gtr-muted">In {k}</div>
                <div className="font-display text-[22px] font-extrabold">{chordIn(term.number!, k)}</div>
              </div>
            ))}
          </div>
        ) : null}
        <div className={`mt-5 grid gap-3 ${term.hear ? 'grid-cols-2' : 'grid-cols-1'}`}>
          {term.hear ? (
            <button
              type="button"
              onClick={() => hear(term)}
              className="gtr-press flex h-16 items-center justify-center gap-2 rounded-btn border-2 border-gtr-rule bg-gtr-card px-3 text-[15px] font-semibold text-gtr-ink"
            >
              <svg width="12" height="12" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                <path d="M7 4l13 8-13 8z" />
              </svg>
              {term.hear.length > 1 ? `Hear ${term.hear.join(' then ')}` : 'Hear it'}
            </button>
          ) : null}
          <button ref={done} type="button" onClick={onClose} className="gtr-press flex h-16 items-center justify-center rounded-btn bg-gtr-ink font-display text-[22px] font-extrabold text-white">
            Got it
          </button>
        </div>
      </div>
    </div>,
    host,
  );
}

/** A word with a dotted underline; tap it for a short explanation. */
export function Term({ id, children }: { id: string; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  if (!GLOSSARY[id]) return <>{children}</>;
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-haspopup="dialog"
        className="inline p-0 font-semibold text-gtr-ink underline decoration-gtr-amber decoration-dotted decoration-2 underline-offset-4"
      >
        {children}
      </button>
      {open ? <ExplainSheet id={id} onClose={() => setOpen(false)} /> : null}
    </>
  );
}

/** Text with [[label|term]] markup, the terms turned into tap-to-explain buttons. */
export function RichText({ text }: { text: string }) {
  return (
    <>
      {parseTerms(text).map((p, i) =>
        p.term ? (
          <Term key={i} id={p.term}>
            {p.text}
          </Term>
        ) : (
          <span key={i}>{p.text}</span>
        ),
      )}
    </>
  );
}
