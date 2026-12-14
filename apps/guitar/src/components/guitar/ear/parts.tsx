'use client';

import type { ReactNode } from 'react';

/** The round black play button from the ear-training design. */
export function PlayCircle({ busy, started, onPlay, label }: { busy: boolean; started: boolean; onPlay: () => void; label?: string }) {
  return (
    <div className="mt-6 flex justify-center">
      <button
        type="button"
        onClick={onPlay}
        disabled={busy}
        aria-label={started ? 'Play it again' : 'Play the first round'}
        className={`gtr-press flex h-24 w-24 flex-col items-center justify-center gap-0.5 rounded-full bg-gtr-ink text-[13px] font-semibold text-white disabled:opacity-60 ${busy ? 'gtr-listening' : ''}`}
      >
        {busy ? (
          <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
            <path d="M11 5L6 9H3v6h3l5 4z" />
            <path d="M15.5 8.5a5 5 0 0 1 0 7M18.5 5.5a9 9 0 0 1 0 13" />
          </svg>
        ) : (
          <svg width="26" height="26" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
            <path d="M7 4.5v15l12-7.5z" />
          </svg>
        )}
        {busy ? 'Listening' : (label ?? (started ? 'Play again' : 'Play'))}
      </button>
    </div>
  );
}

/** One feedback line under the answers, cobalt when right, orange when wrong. */
export function Feedback({ state, children }: { state: 'idle' | 'right' | 'wrong'; children: ReactNode }) {
  const color = state === 'right' ? 'text-gtr-ink' : state === 'wrong' ? 'text-gtr-mistake' : 'text-gtr-muted';
  return (
    <p aria-live="polite" className={`mt-5 min-h-[48px] text-base leading-normal ${color}`}>
      {children}
    </p>
  );
}

export function NextButton({ show, onClick, children = 'Next round', className = 'mt-2' }: { show: boolean; onClick: () => void; children?: ReactNode; className?: string }) {
  if (!show) return null;
  return (
    <button type="button" onClick={onClick} className={`gtr-press h-14 w-full rounded-btn bg-gtr-ink text-base font-display font-extrabold text-white ${className}`}>
      {children}
    </button>
  );
}

/** "Level 3 of 7: 1, 4, 5 and 6m" with a level-change note when it moves. */
export function LevelLine({ level, max, label, extra, moved }: { level: number; max: number; label: string; extra?: string; moved: 'up' | 'down' | null }) {
  return (
    <p className="mt-1.5 text-[15px] text-gtr-muted" aria-live="polite">
      {moved === 'up' ? <strong className="text-gtr-ink">Level up. </strong> : moved === 'down' ? <strong className="text-gtr-ink">Easing off a level. </strong> : null}
      Level {level} of {max}: {label}.{extra ? ` ${extra}` : ''}
    </p>
  );
}

export const ORDINALS = ['first', 'second', 'third', 'fourth', 'fifth'];
export const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
