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
      <button type="button" aria-label="Close" onClick={onClose} className="absolute inset-0 h-full w-full cursor-default bg-[rgba(22,24,29,0.42)]" />
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="gtr-explain-title"
        className="gtr-sheet absolute inset-x-0 bottom-0 mx-auto max-w-2xl rounded-t-[22px] bg-gtr-lining px-6 pb-[calc(28px+env(safe-area-inset-bottom))] pt-3"
      >
        <div aria-hidden="true" className="mx-auto mb-4 h-1 w-10 rounded-sm bg-gtr-rule2" />
        <div className="flex items-end gap-3.5">
          {term.big ? <span className="text-[64px] font-black leading-[0.8] tracking-[-2px] text-gtr-ink">{term.big}</span> : null}
          <h2 id="gtr-explain-title" className="text-2xl font-extrabold">
            {term.title}
          </h2>
        </div>
        <p className="mt-3.5 text-base leading-normal text-gtr-text">{term.body}</p>
        {term.number ? (
          <div aria-label="In other keys" className="mt-4 grid grid-cols-4 border-r-4 border-gtr-ink">
            {SHEET_KEYS.map((k) => (
              <div key={k} className="border-l-2 border-gtr-ink px-2.5 py-0.5">
                <div className="text-xs text-gtr-muted">In {k}</div>
                <div className="text-xl font-extrabold">{chordIn(term.number!, k)}</div>
              </div>
            ))}
          </div>
        ) : null}
        <div className={`mt-5 grid gap-2.5 ${term.hear ? 'grid-cols-2' : 'grid-cols-1'}`}>
          {term.hear ? (
            <button
              type="button"
              onClick={() => hear(term)}
              className="gtr-press flex h-[52px] items-center justify-center gap-2 rounded-xl border-[1.5px] border-gtr-rule2 bg-gtr-lining text-[15px] font-bold"
            >
              <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                <path d="M7 4.5v15l12-7.5z" />
              </svg>
              {term.hear.length > 1 ? `Hear ${term.hear.join(' then ')}` : 'Hear it'}
            </button>
          ) : null}
          <button ref={done} type="button" onClick={onClose} className="gtr-press h-[52px] rounded-btn bg-gtr-ink text-[15px] font-display font-extrabold text-white">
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
        className="inline p-0 font-bold text-gtr-ink underline decoration-gtr-amber decoration-dotted decoration-2 underline-offset-4"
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
