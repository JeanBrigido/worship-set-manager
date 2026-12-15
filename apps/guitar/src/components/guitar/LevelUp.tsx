'use client';

import { useEffect, useRef, useState } from 'react';
import { Pick } from '@/components/guitar/Pick';
import { PrimaryLink, SecondaryLink } from '@/components/guitar/ui';
import { levelPick, levelStill, pickName, pickSpin } from '@/lib/guitar/pick';
import { XP } from '@/lib/guitar/practice/report';
import { streakDays, usePracticeSince } from '@/lib/guitar/practice/log';

const SINCE = new Date(0);

/** Renders on which the level number reads in ink rather than cream. */
const LIGHT_RENDERS = new Set(['mint', 'pearloid', 'amber']);

/**
 * The level-up moment: the level's celluloid pick spins in and lands (rendered
 * in Blender), the level number settles onto it, then the words rise.
 * Reduced motion shows the landed pick at once. Offline before the animation
 * was ever loaded, the precached still stands in.
 */
export function LevelUp({
  level,
  next,
  unlock,
  onClose,
}: {
  /** The level just finished. */
  level: number;
  /** The next level and where its first lesson is, unless the course is done. */
  next?: { n: number; title: string; href: string };
  /** A tool this last lesson opened. */
  unlock?: { title: string; note: string };
  onClose: () => void;
}) {
  const kind = levelPick(level);
  const [still, setStill] = useState(false);
  const [take, setTake] = useState(0);
  const { data: practice } = usePracticeSince(SINCE);
  const streak = practice ? streakDays(practice) : null;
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

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="level-up-title"
      className="gtr fixed inset-0 z-40 overflow-y-auto bg-gtr-lining"
    >
      <div className="mx-auto flex min-h-full max-w-md flex-col px-5 pb-[calc(24px+env(safe-area-inset-bottom))] pt-3">
        <div className="flex items-center justify-between">
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="-ml-3 flex h-12 w-12 items-center justify-center rounded-full text-gtr-ink"
          >
            <svg
              width="22"
              height="22"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.2"
              strokeLinecap="round"
              aria-hidden="true"
            >
              <path d="M6 6l12 12M18 6L6 18" />
            </svg>
          </button>
          <button
            type="button"
            onClick={() => setTake((t) => t + 1)}
            className="gtr-press -mr-2 flex h-11 items-center gap-1.5 rounded-full bg-gtr-card px-3.5 text-[15px] font-semibold text-gtr-ink"
          >
            <svg
              width="18"
              height="18"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.2"
              strokeLinecap="round"
              aria-hidden="true"
            >
              <path d="M4 12a8 8 0 1 0 3-6.2M4 4v4h4" />
            </svg>
            Replay
          </button>
        </div>

        <div key={take} className="flex flex-col">
          <div className="relative mx-auto -mt-1.5 h-[300px] w-[300px] flex-none rounded-full bg-[radial-gradient(closest-side,#FFFFFF,#EEEAF3)]">
            <picture>
              <source
                media="(prefers-reduced-motion: reduce)"
                srcSet={levelStill(kind)}
              />
              {/* eslint-disable-next-line @next/next/no-img-element -- rendered animation, cached by the service worker */}
              <img
                src={
                  still
                    ? levelStill(kind)
                    : `${pickSpin(kind)}${take ? `#${take}` : ''}`
                }
                onError={() => setStill(true)}
                alt={`${pickName(kind)}, spinning in and landing`}
                width={250}
                height={250}
                className="gtr-render absolute left-[25px] top-[30px]"
              />
            </picture>
            {/* The renders carry no number, so one file serves every visit. */}
            <span
              aria-hidden="true"
              className="gtr-land absolute left-[100px] top-[62px] flex h-[100px] w-[100px] items-center justify-center font-display text-[84px] font-black leading-none"
              style={{
                color: LIGHT_RENDERS.has(kind) ? '#1E1B2E' : '#FFF6E8',
                opacity: 0.7,
              }}
            >
              {level}
            </span>
          </div>

          <h1
            id="level-up-title"
            ref={heading}
            tabIndex={-1}
            className="gtr-rise-in text-center font-display text-[68px] font-black leading-[0.95] outline-none"
            style={{ animationDelay: '1.4s' }}
          >
            Level {level}
          </h1>
          <p
            className="gtr-rise-in mt-2.5 text-center text-[15px] leading-normal text-gtr-text"
            style={{ animationDelay: '1.5s' }}
          >
            You earned the {pickName(kind).replace(/^the /, '')}.
          </p>

          <div
            className="gtr-rise-in mt-3.5 grid grid-cols-2 gap-2"
            style={{ animationDelay: '1.58s' }}
          >
            <div className="rounded-2xl bg-gtr-card px-3.5 py-2.5">
              <div className="font-display text-[30px] font-extrabold leading-[1.1]">
                +{XP.level} XP
              </div>
              <div className="text-[13px] text-gtr-muted">For the level</div>
            </div>
            <div className="rounded-2xl bg-gtr-card px-3.5 py-2.5">
              <div className="font-display text-[30px] font-extrabold leading-[1.1]">
                {streak === null
                  ? ' '
                  : `${streak} ${streak === 1 ? 'day' : 'days'}`}
              </div>
              <div className="text-[13px] text-gtr-muted">
                {streak === 1 ? 'Streak started' : 'Streak kept'}
              </div>
            </div>
          </div>

          <div className="mt-4 text-[15px] font-semibold">Unlocked</div>
          <ul className="mt-2 rounded-[20px] bg-gtr-card py-1">
            <li className="flex min-h-[52px] items-center gap-3 border-b border-gtr-rule px-4 py-2 last:border-b-0">
              <span className="gtr-drop" style={{ animationDelay: '1.7s' }}>
                <Pick size={26} fill={next ? levelPick(next.n) : kind} />
              </span>
              <span className="min-w-0 flex-1 text-[15px] font-semibold">
                {next
                  ? `Level ${next.n}, ${next.title}`
                  : 'That’s the whole course'}
              </span>
              <span className="text-[13px] text-gtr-muted">
                {next ? 'Level' : 'Sessions aim at weak spots'}
              </span>
            </li>
            {unlock ? (
              <li className="flex min-h-[52px] items-center gap-3 px-4 py-2">
                <span className="gtr-drop" style={{ animationDelay: '1.8s' }}>
                  <Pick size={26} fill="amber" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-[15px] font-semibold">
                    {unlock.title}
                  </span>
                  <span className="block text-[13px] leading-snug text-gtr-muted">
                    {unlock.note}
                  </span>
                </span>
                <span className="text-[13px] text-gtr-muted">Tool</span>
              </li>
            ) : null}
          </ul>
        </div>

        {next ? (
          <div className="mt-auto grid grid-cols-2 gap-2.5 pt-5">
            <SecondaryLink href="/" className="h-16">
              Done for today
            </SecondaryLink>
            <PrimaryLink href={next.href}>Keep going</PrimaryLink>
          </div>
        ) : (
          <div className="mt-auto pt-6">
            <PrimaryLink href="/">Back to Today</PrimaryLink>
          </div>
        )}
      </div>
    </div>
  );
}
