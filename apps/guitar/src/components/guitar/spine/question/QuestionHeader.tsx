'use client';

import type { Rung } from '@/lib/guitar/spine/types';
import { RungLine } from './RungLine';

/**
 * The session's top row on every question screen: a close button, the part
 * and the time left over an amber progress track. Optionally a 30 heading and
 * the rung line under it, for screens that aren't a QuestionView (which draws
 * its own prompt and rung line).
 */
export function QuestionHeader({
  partLabel,
  minutesLeft,
  progress,
  onClose,
  rung,
  heading,
}: {
  /** 'Mixed practice, 7 of 18' */
  partLabel: string;
  minutesLeft?: number;
  /** 0..1 */
  progress: number;
  onClose: () => void;
  rung?: Rung;
  heading?: string;
}) {
  const p = Number.isFinite(progress) ? Math.min(1, Math.max(0, progress)) : 0;
  const left = minutesLeft === undefined ? null : `${Math.max(0, Math.round(minutesLeft))} min left`;
  return (
    <header>
      <div className="flex min-h-12 items-center gap-2">
        <button
          type="button"
          onClick={onClose}
          aria-label="Stop practice"
          className="gtr-press -ml-3 flex h-12 w-12 flex-none items-center justify-center rounded-full text-gtr-ink"
        >
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true">
            <path d="M6 6l12 12M18 6L6 18" />
          </svg>
        </button>
        <div className="min-w-0 flex-1">
          <div className="flex justify-between gap-3 text-[13px] leading-[18px] text-gtr-muted tabular-nums">
            <span className="truncate">{partLabel}</span>
            {left ? <span className="flex-none">{left}</span> : null}
          </div>
          <div
            role="progressbar"
            aria-label={partLabel}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={Math.round(p * 100)}
            className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-gtr-rule"
          >
            <span className="gtr-meter block h-1.5 rounded-full bg-gtr-amber" style={{ width: `${(p * 100).toFixed(1)}%`, transitionProperty: 'width' }} />
          </div>
        </div>
      </div>
      {heading ? <h1 className="mt-4 font-display text-[30px] font-extrabold leading-[1.12]">{heading}</h1> : null}
      {rung ? <RungLine rung={rung} /> : null}
    </header>
  );
}
