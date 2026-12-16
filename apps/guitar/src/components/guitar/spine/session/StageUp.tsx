'use client';

import { useEffect, useRef, useState } from 'react';
import { STATE_NAMES, StatePick } from '@/components/guitar/spine/StatePick';
import { PrimaryLink } from '@/components/guitar/ui';
import { CELLULOID, PICK_PATH, PICK_VIEWBOX } from '@/lib/guitar/pick';
import type { AtomDef } from '@/lib/guitar/spine/types';
import type { EffectiveState } from '@/lib/guitar/spine/unlock';
import { TRACK_NAMES } from './runner';

export interface StageUpModel {
  stage: { id: number; title: string };
  /** 'Numbers in G, D, A, E, C, in 26 days. You played the song step in D and A.' */
  line: string;
  /** Gate skills, Fluent or Mastered, in catalog order. */
  picks: ('fluent' | 'mastered')[];
  /** 'Newly Fluent: A, B, C and 5 more', or '' */
  newly: string;
  next: { id: number; title: string; openers: { atom: AtomDef; state: EffectiveState }[] } | null;
}

/**
 * Stage complete: the level-up moment for the spine. The stage's tortoise pick
 * lands with its number, the words rise, then the next stage's first skills
 * drop in. Reduced motion shows it all at once. Same shell as LevelUp.
 */
export function StageUp({ model, onClose, href }: { model: StageUpModel; onClose: () => void; href: string }) {
  const [take, setTake] = useState(0);
  const heading = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    heading.current?.focus();
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = overflow;
    };
  }, [onClose]);

  const n = model.picks.length;
  return (
    <div role="dialog" aria-modal="true" aria-labelledby="stage-up-title" className="gtr fixed inset-0 z-40 overflow-y-auto bg-gtr-lining">
      <div className="mx-auto flex min-h-full max-w-md flex-col px-5 pb-[calc(20px+env(safe-area-inset-bottom))] pt-3">
        <div className="flex items-center justify-between">
          <button type="button" onClick={onClose} aria-label="Close" className="-ml-3 flex h-12 w-12 items-center justify-center rounded-full text-gtr-ink">
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true">
              <path d="M6 6l12 12M18 6L6 18" />
            </svg>
          </button>
          <button type="button" onClick={() => setTake((t) => t + 1)} className="gtr-press -mr-2 flex h-11 items-center gap-1.5 rounded-full bg-gtr-card px-3.5 text-[15px] font-semibold text-gtr-ink">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true">
              <path d="M4 12a8 8 0 1 0 3-6.2M4 4v4h4" />
            </svg>
            Replay
          </button>
        </div>

        <div key={take} className="flex flex-col">
          <div className="relative mx-auto -mt-2 h-[176px] w-[200px] flex-none rounded-full bg-[radial-gradient(closest-side,#FFFFFF,#EEEAF3)]">
            <svg role="img" aria-label={`The Stage ${model.stage.id} pick, tortoiseshell`} width="134" height="147" viewBox={PICK_VIEWBOX} className="gtr-land absolute left-[33px] top-[14px] overflow-visible">
              <path d={PICK_PATH} transform="translate(0 3)" fill="#00000022" />
              <path d={PICK_PATH} fill={CELLULOID.tortoise} stroke="#1E1B2E" strokeWidth="3" />
              <text x="50" y="66" textAnchor="middle" fontFamily="Gabarito Variable, Gabarito, sans-serif" fontWeight={900} fontSize="62" fill="#FFFFFF">
                {model.stage.id}
              </text>
            </svg>
          </div>
          <h1 id="stage-up-title" ref={heading} tabIndex={-1} className="gtr-rise-in text-center font-display text-[44px] font-extrabold leading-none outline-none" style={{ animationDelay: '600ms' }}>
            Stage {model.stage.id} complete
          </h1>
          <p className="gtr-rise-in mt-2 text-center text-[15px] leading-[1.45] text-gtr-text" style={{ animationDelay: '700ms' }}>
            {model.line}
          </p>

          <div className="gtr-rise-in mt-3.5 rounded-tile bg-gtr-card px-4 py-3" style={{ animationDelay: '800ms' }}>
            <div className="flex items-baseline gap-2">
              <span className="flex-none whitespace-nowrap font-display text-[30px] font-extrabold leading-[1.1] tabular-nums">
                {n} of {n}
              </span>
              <span className="text-[13px] text-gtr-muted">Fluent or better</span>
            </div>
            <div className="mt-2 flex flex-wrap gap-x-[3px] gap-y-1" aria-hidden="true">
              {model.picks.map((s, i) => (
                <StatePick key={i} state={s} size={23} />
              ))}
            </div>
            {model.newly ? <div className="mt-1.5 text-[13px] leading-[1.35] text-gtr-muted">{model.newly}</div> : null}
          </div>

          {model.next ? (
            <>
              <h2 className="gtr-rise-in mt-4 text-[15px] font-semibold" style={{ animationDelay: '900ms' }}>
                Stage {model.next.id}, {model.next.title}, opens with
              </h2>
              <ul className="mt-2 rounded-tile bg-gtr-card">
                {model.next.openers.map((o, i) => (
                  <li key={o.atom.id} className={`flex items-center gap-3 px-4 py-2.5 ${i < model.next!.openers.length - 1 ? 'border-b border-gtr-rule' : ''}`}>
                    <span className="gtr-drop flex-none" style={{ animationDelay: `${1000 + i * 140}ms` }}>
                      <StatePick state={o.state} label={STATE_NAMES[o.state]} />
                    </span>
                    <span className="flex-1 text-[15px] font-semibold">{o.atom.title}</span>
                    <span className="text-[13px] text-gtr-muted">{TRACK_NAMES[o.atom.track]}</span>
                  </li>
                ))}
              </ul>
            </>
          ) : null}
        </div>

        <div className="mt-auto pt-5">
          <PrimaryLink href={href} className="w-full">
            {model.next ? `Start Stage ${model.next.id}` : 'Back to Today'}
          </PrimaryLink>
        </div>
      </div>
    </div>
  );
}
