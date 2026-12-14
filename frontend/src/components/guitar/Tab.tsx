'use client';

import { STRING_LETTERS } from '@wsm/theory';
import type { TabStep } from '@/lib/guitar/lessons';

/**
 * Guitar tab: six lines, high E on top, fret numbers on the strings, one
 * column per step. Labels (chord or number) above. Scrolls sideways; the
 * playing column is highlighted.
 */
export function Tab({ steps, active = null, label }: { steps: TabStep[]; active?: number | null; label: string }) {
  const desc = steps
    .map((s) => s.notes.map((n) => `${STRING_LETTERS[n.string]} string fret ${n.fret}`).join(' and ') + (s.tech ? (s.tech === 'h' ? ', hammer-on' : ', pull-off') : ''))
    .join('; ');
  return (
    <div className="-mx-6 overflow-x-auto px-6 pb-1" role="img" aria-label={`${label}. ${desc}.`}>
      <div className="flex min-w-max font-mono text-[15px] font-bold" aria-hidden="true">
        <div className="flex flex-col pr-2 pt-6 text-xs font-semibold text-gtr-muted">
          {[5, 4, 3, 2, 1, 0].map((s) => (
            <span key={s} className="flex h-6 items-center">
              {STRING_LETTERS[s]}
            </span>
          ))}
        </div>
        {steps.map((step, i) => {
          const w = Math.max(30, Math.min(64, step.beats * 26), (step.label?.length ?? 0) * 7.5 + 8);
          return (
            <div key={i} className={`relative rounded-md transition-colors duration-100 ${active === i ? 'bg-[#E4E8FE]' : ''}`} style={{ width: w }}>
              <div className="h-6 whitespace-nowrap px-0.5 font-sans text-xs font-bold text-gtr-text">{step.label ?? ''}</div>
              {[5, 4, 3, 2, 1, 0].map((s) => {
                const n = step.notes.find((x) => x.string === s);
                return (
                  <div key={s} className="relative flex h-6 items-center">
                    <span className="absolute inset-x-0 top-1/2 h-px bg-gtr-wire" />
                    {n ? (
                      <span className={`relative bg-gtr-paper px-0.5 ${active === i ? 'bg-[#E4E8FE] text-gtr-cobalt' : 'text-gtr-ink'}`}>
                        {step.tech ? <span className="text-[11px] text-gtr-muted">{step.tech}</span> : null}
                        {n.fret}
                      </span>
                    ) : null}
                  </div>
                );
              })}
            </div>
          );
        })}
        <div className="ml-1 mt-6 w-[3px] bg-gtr-ink" style={{ height: 144 }} />
      </div>
    </div>
  );
}
