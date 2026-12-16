'use client';

import type { ReactNode } from 'react';
import { BottomZone } from '@/components/guitar/quiz/kit';
import { PillButton, PrimaryButton } from '@/components/guitar/ui';

/**
 * The ear drills' thumb zone. Before an answer the primary plays the round
 * (Play, then Play again; Listening while it sounds). After one it moves on
 * (Next round), and a pill plays the round again.
 */
export function EarActions({
  busy,
  started,
  answered,
  onPlay,
  onNext,
  aside,
  extra,
}: {
  busy: boolean;
  started: boolean;
  answered: boolean;
  onPlay: () => void;
  onNext: () => void;
  /** A coach note and links above the thumb zone. */
  aside?: ReactNode;
  /** Extra pills beside "Play it again" once answered. */
  extra?: ReactNode;
}) {
  return (
    <>
      {aside ? <div className="mt-6">{aside}</div> : null}
      <BottomZone>
        {answered ? (
          <>
            <PrimaryButton onClick={onNext} className="self-stretch">
              Next round
            </PrimaryButton>
            <div className="flex flex-wrap justify-center gap-2">
              <PillButton disabled={busy} onClick={onPlay}>
                {busy ? 'Listening…' : 'Play it again'}
              </PillButton>
              {extra}
            </div>
          </>
        ) : (
          <PlayButton busy={busy} started={started} onPlay={onPlay} />
        )}
      </BottomZone>
    </>
  );
}

/** The primary that plays the round. While it sounds, an Amber ring spreads from it. */
function PlayButton({ busy, started, onPlay }: { busy: boolean; started: boolean; onPlay: () => void }) {
  return (
    <PrimaryButton aria-disabled={busy} onClick={() => (busy ? undefined : onPlay())} className={`self-stretch ${busy ? 'gtr-listening' : ''}`}>
      {busy ? (
        <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true">
          <path d="M11 5L6 9H3v6h3l5 4z" />
          <path d="M15.5 8.5a5 5 0 0 1 0 7M18.5 5.5a9 9 0 0 1 0 13" />
        </svg>
      ) : (
        <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
          <path d="M7 4l13 8-13 8z" />
        </svg>
      )}
      {busy ? 'Listening' : started ? 'Play again' : 'Play'}
    </PrimaryButton>
  );
}

/** "Level 3 of 7: 1, 4, 5 and 6m" with a level-change note when it moves. */
export function levelLine({ level, max, label, extra, moved }: { level: number; max: number; label: string; extra?: string; moved: 'up' | 'down' | null }) {
  return (
    <>
      {moved === 'up' ? <strong className="font-semibold text-gtr-ink">Level up. </strong> : moved === 'down' ? <strong className="font-semibold text-gtr-ink">Easing off a level. </strong> : null}
      Level {level} of {max}: {label}.{extra ? ` ${extra}` : ''}
    </>
  );
}

export const ORDINALS = ['first', 'second', 'third', 'fourth', 'fifth'];
export const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
