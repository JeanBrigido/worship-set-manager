'use client';

import Link from 'next/link';
import { useEffect, useRef } from 'react';
import type { Accolades } from '@/lib/guitar/practice/useBadges';
import { CELLULOID, type Celluloid, PICK_PATH, PICK_VIEWBOX } from '@/lib/guitar/pick';
import { BadgePick } from './parts';

const BURST: Celluloid[] = ['amber', 'mint', 'cherry', 'amber', 'pearloid', 'mint', 'cherry', 'amber'];

/**
 * A new badge, full screen, once: it lands with a small burst of picks, says
 * why it matters and what's next. Shown on Today and the profile, so it comes
 * after a session rather than in the middle of one.
 */
export function BadgeCelebration({ acc }: { acc: Accolades }) {
  const badge = acc.fresh[0];
  const button = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (badge) button.current?.focus();
  }, [badge?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!badge) return null;

  const next = acc.next && acc.next.id !== badge.id ? acc.next : null;
  const done = () => acc.markSeen([badge.id]);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="badge-title"
      className="gtr-fade-in fixed inset-0 z-50 overflow-y-auto bg-gtr-lining"
    >
      <div className="mx-auto flex min-h-full max-w-md flex-col px-6 pb-[calc(24px+env(safe-area-inset-bottom))] pt-[calc(56px+env(safe-area-inset-top))]">
        <div className="relative mx-auto mt-6 flex h-[150px] w-[150px] items-center justify-center" aria-hidden="true">
          {BURST.map((c, i) => (
            <svg
              key={i}
              width={18}
              height={20}
              viewBox={PICK_VIEWBOX}
              className="gtr-burst absolute left-1/2 top-1/2 -ml-[9px] -mt-[10px]"
              style={{ ['--a' as string]: `${i * 45 + 20}deg`, animationDelay: `${180 + (i % 3) * 40}ms` }}
            >
              <path d={PICK_PATH} fill={CELLULOID[c]} stroke="#1E1B2E" strokeWidth={8} strokeLinejoin="round" />
            </svg>
          ))}
          <span className="gtr-badge-in flex">
            <BadgePick badge={badge} size={120} />
          </span>
        </div>

        <p className="mt-5 text-center text-[14px] font-bold text-gtr-muted">New badge</p>
        <h1 id="badge-title" className="mt-1 text-center font-display text-[32px] font-black leading-[1.05]">
          {badge.title}
        </h1>
        <p className="mt-2.5 text-center text-[15px] leading-normal text-gtr-text">{badge.cheer}</p>

        {next ? (
          <div className="mt-6 flex items-center gap-3 rounded-[22px] bg-gtr-card px-3.5 py-3">
            <BadgePick badge={next} size={34} locked />
            <span className="min-w-0 flex-1">
              <span className="block text-[14px] font-extrabold">Next up: {next.title}</span>
              <span className="block text-[12.5px] text-gtr-muted">{next.left}</span>
            </span>
          </div>
        ) : null}

        <div className="mt-auto pt-8">
          <button
            ref={button}
            type="button"
            onClick={done}
            className="gtr-press flex h-14 w-full items-center justify-center rounded-btn bg-gtr-ink font-display text-[18px] font-extrabold text-white"
          >
            Nice
          </button>
          <Link href="/you/badges" onClick={done} className="mt-1 block py-2.5 text-center text-[14px] font-bold text-gtr-ink">
            See all badges
          </Link>
        </div>
      </div>
    </div>
  );
}
