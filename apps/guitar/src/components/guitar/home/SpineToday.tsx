'use client';

import Link from 'next/link';
import type { ReactNode } from 'react';
import { Pick } from '@/components/guitar/Pick';
import { STATE_NAMES, StatePick } from '@/components/guitar/spine/StatePick';
import { LEVEL_PICKS } from '@/lib/guitar/pick';
import type { SessionPart } from '@/lib/guitar/spine/types';
import type { StageTile as Tile } from '@/lib/guitar/spine/view';

const TILE = 'rounded-tile bg-gtr-card';

/** Where you are: the stage, its day, and a pick per gate skill in track order. Opens the Path. */
export function StageTile({ tile }: { tile: Tile }) {
  const { stage, day, status, picks } = tile;
  return (
    <Link
      href="/learn"
      aria-label={`Stage ${stage.id}, ${stage.title}. ${status.fluentOrBetter} of ${status.total} skills Fluent or better. Open the path`}
      className={`gtr-press mt-2 block px-4 py-3 text-gtr-ink no-underline hover:text-gtr-ink ${TILE}`}
    >
      <span className="flex items-baseline justify-between gap-2 text-[13px] text-gtr-muted">
        <span>
          Stage {stage.id}, day {day}
        </span>
        <span className="tabular-nums">
          {status.fluentOrBetter} of {status.total} Fluent or better
        </span>
      </span>
      <span className="block font-display text-[22px] font-extrabold leading-[1.15]">{stage.title}</span>
      <span className="mt-2 flex flex-wrap gap-1" aria-hidden="true">
        {picks.map((p) => (
          <span key={p.id} title={`${p.title}: ${STATE_NAMES[p.state]}`}>
            <StatePick state={p.state} size={22} />
          </span>
        ))}
      </span>
    </Link>
  );
}

/** Days in a row, and this week's practice days as picks. */
export function StreakTile({ streak, done, goal, loaded }: { streak: number; done: number; goal: number; loaded: boolean }) {
  return (
    <Link href="/progress" className={`gtr-press mt-2.5 flex items-center justify-between gap-2.5 px-4 py-2.5 text-gtr-ink no-underline hover:text-gtr-ink ${TILE}`}>
      <span>
        <span className="block font-display text-[22px] font-extrabold leading-[1.1]">
          {!loaded ? ' ' : streak > 1 ? `${streak} days in a row` : streak === 1 ? '1 day so far' : 'Start a streak today'}
        </span>
        <span className="mt-0.5 block text-[13px] text-gtr-muted">
          {done} of {goal} days this week
        </span>
      </span>
      <span className="flex flex-none gap-1" role="img" aria-label={`This week: ${done} of ${goal} practice days`}>
        {Array.from({ length: goal }, (_, i) => (
          <Pick key={i} size={23} fill={i < done ? LEVEL_PICKS[i % LEVEL_PICKS.length] : 'card'} dashed={i >= done} />
        ))}
      </span>
    </Link>
  );
}

/** Today's session: total minutes, an optional line under the title, then each part as a numbered pick with its minutes. */
export function SessionParts({ parts, sub, className = 'mt-4' }: { parts: readonly SessionPart[]; sub?: ReactNode; className?: string }) {
  const total = parts.reduce((s, p) => s + p.minutes, 0);
  return (
    <section aria-labelledby="session-h" className={className}>
      <div className="flex items-baseline justify-between">
        <h1 id="session-h" className="font-display text-[30px] font-extrabold leading-[1.05]">
          Today’s session
        </h1>
        <span className="text-[15px] text-gtr-muted">{total} min</span>
      </div>
      {sub ? <p className="mt-0.5 text-[13px] text-gtr-muted">{sub}</p> : null}
      <ol className={`${sub ? 'mt-2' : 'mt-2.5'} py-0.5 ${TILE}`}>
        {parts.map((p, i) => (
          <li key={`${p.kind}-${i}`} className="flex items-center gap-3 border-b border-gtr-rule px-4 py-2.5 last:border-b-0">
            <StatePick state="introduced" size={30} number={String(i + 1)} />
            <span className="min-w-0 flex-1">
              <span className="block text-[15px] font-semibold leading-[1.3]">{p.title}</span>
              <span className="block text-[13px] leading-[1.35] text-gtr-muted">{p.sub}</span>
            </span>
            <span className="whitespace-nowrap text-[13px] text-gtr-muted">{p.minutes} min</span>
          </li>
        ))}
      </ol>
    </section>
  );
}
