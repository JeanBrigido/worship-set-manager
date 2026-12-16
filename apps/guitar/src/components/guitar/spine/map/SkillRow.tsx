'use client';

import Link from 'next/link';
import { STATE_NAMES, StatePick } from '@/components/guitar/spine/StatePick';
import type { EffectiveState } from '@/lib/guitar/spine/unlock';

export const skillHref = (id: string) => `/skill?id=${encodeURIComponent(id)}`;

/**
 * A skill in a list card: its state pick, title (muted while locked) and
 * status line, and "Review due" with a 6 px amber left edge when a review is
 * due. Links to the skill page.
 */
export function SkillRow({ id, title, sub, state, due = false, last = false }: { id: string; title: string; sub: string; state: EffectiveState; due?: boolean; last?: boolean }) {
  return (
    <li className={last ? '' : 'border-b border-gtr-rule'}>
      <Link
        href={skillHref(id)}
        className={`gtr-press flex min-h-[52px] items-center gap-3 py-1.5 pr-4 text-gtr-ink no-underline hover:text-gtr-ink ${due ? 'border-l-[6px] border-gtr-amber pl-2.5' : 'pl-4'}`}
      >
        <StatePick state={state} size={26} label={STATE_NAMES[state]} />
        <span className="min-w-0 flex-1">
          <span className={`block text-[15px] font-semibold leading-[1.3] ${state === 'locked' ? 'text-gtr-muted' : 'text-gtr-ink'}`}>{title}</span>
          <span className="block text-[13px] leading-[1.35] text-gtr-muted">{sub}</span>
        </span>
        {due ? <span className="whitespace-nowrap text-[13px] text-gtr-muted">Review due</span> : null}
      </Link>
    </li>
  );
}

/** Skill rows as one white card. */
export function SkillList({ rows, label }: { rows: ReadonlyArray<{ id: string; title: string; sub: string; state: EffectiveState; due?: boolean }>; label?: string }) {
  return (
    <ul aria-label={label} className="overflow-hidden rounded-tile bg-gtr-card">
      {rows.map((r, i) => (
        <SkillRow key={r.id} {...r} last={i === rows.length - 1} />
      ))}
    </ul>
  );
}

/** The small "Sunday" tag on skills this week's songs use. */
export function SundayTag() {
  return <span className="flex-none rounded-full border border-gtr-rule bg-gtr-pearloid px-[9px] py-0.5 text-[13px] font-semibold text-gtr-ink">Sunday</span>;
}

/**
 * A skill on the Path: its state pick, title, the Sunday tag when this
 * week's songs use it, and a chevron to its page. A due review keeps the
 * 6 px amber left edge.
 */
export function PathRow({ id, title, state, due = false, sunday = false, last = false }: { id: string; title: string; state: EffectiveState; due?: boolean; sunday?: boolean; last?: boolean }) {
  return (
    <li className={last ? '' : 'border-b border-gtr-rule'}>
      <Link
        href={skillHref(id)}
        aria-label={`${title}: ${STATE_NAMES[state]}${due ? ', review due' : ''}${sunday ? ', in Sunday’s songs' : ''}`}
        className={`gtr-press flex min-h-11 items-center gap-3 py-1 pr-4 text-gtr-ink no-underline hover:text-gtr-ink ${due ? 'border-l-[6px] border-gtr-amber pl-2.5' : 'pl-4'}`}
      >
        <StatePick state={state} size={24} />
        <span className="min-w-0 flex-1 text-[15px] font-semibold leading-[1.3] text-gtr-ink">{title}</span>
        {sunday ? <SundayTag /> : null}
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="flex-none text-gtr-muted">
          <path d="M9 5l7 7-7 7" />
        </svg>
      </Link>
    </li>
  );
}
