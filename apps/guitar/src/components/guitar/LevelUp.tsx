'use client';

import { useEffect, useRef, useState } from 'react';
import { PrimaryLink, SecondaryLink } from '@/components/guitar/ui';
import { levelPick, levelStill, pickName, pickSpin } from '@/lib/guitar/pick';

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
    <div role="dialog" aria-modal="true" aria-labelledby="level-up-title" className="gtr fixed inset-0 z-40 overflow-y-auto bg-gtr-lining">
      <div className="mx-auto flex min-h-full max-w-md flex-col px-6 pb-[calc(24px+env(safe-area-inset-bottom))] pt-3">
        <button type="button" onClick={onClose} aria-label="Close" className="-ml-2.5 flex h-11 w-11 items-center justify-center text-gtr-ink">
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true">
            <path d="M6 6l12 12M18 6L6 18" />
          </svg>
        </button>

        <div className="relative mx-auto h-[280px] w-[280px] flex-none rounded-full bg-[radial-gradient(closest-side,#FFFFFF,#EEEAF3)]">
          <picture>
            <source media="(prefers-reduced-motion: reduce)" srcSet={levelStill(kind)} />
            {/* eslint-disable-next-line @next/next/no-img-element -- rendered animation, cached by the service worker */}
            <img
              src={still ? levelStill(kind) : pickSpin(kind)}
              onError={() => setStill(true)}
              alt={`${pickName(kind)}, spinning in and landing`}
              width={236}
              height={236}
              className="gtr-render absolute left-[22px] top-[26px]"
            />
          </picture>
          {/* The renders carry no number, so one file serves every visit. */}
          <span
            aria-hidden="true"
            className="gtr-land absolute left-[96px] top-[60px] flex h-[88px] w-[100px] items-center justify-center font-display text-[76px] font-black leading-none"
            style={{ color: LIGHT_RENDERS.has(kind) ? '#1E1B2E' : '#FFF6E8', opacity: 0.85 }}
          >
            {level}
          </span>
        </div>

        <h1
          id="level-up-title"
          ref={heading}
          tabIndex={-1}
          className="gtr-rise-in mt-2 text-center font-display text-[56px] font-black leading-none outline-none"
          style={{ animationDelay: '1.3s' }}
        >
          Level {level}
        </h1>
        <p className="gtr-rise-in mt-2 text-center text-[17px] text-gtr-text" style={{ animationDelay: '1.4s' }}>
          Done. You earned {pickName(kind)}.
        </p>

        <ul className="gtr-rise-in mt-5 rounded-tile bg-gtr-card px-4" style={{ animationDelay: '1.5s' }}>
          {next ? (
            <li className="border-b border-gtr-rule py-3.5 last:border-b-0">
              <span className="block font-display text-[18px] font-extrabold">Level {next.n} is open</span>
              <span className="block text-[15px] text-gtr-text">{next.title}</span>
            </li>
          ) : (
            <li className="border-b border-gtr-rule py-3.5 last:border-b-0">
              <span className="block font-display text-[18px] font-extrabold">That’s the whole course</span>
              <span className="block text-[15px] text-gtr-text">Sessions now aim at your weak spots.</span>
            </li>
          )}
          {unlock ? (
            <li className="py-3.5">
              <span className="block font-display text-[18px] font-extrabold">{unlock.title} is open in Tools</span>
              <span className="block text-[15px] text-gtr-text">{unlock.note}.</span>
            </li>
          ) : null}
        </ul>

        {next ? (
          <div className="mt-auto grid grid-cols-2 gap-3 pt-6">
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
