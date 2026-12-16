'use client';

import type { ReactNode } from 'react';
import { STATE_NAMES, StatePick } from '@/components/guitar/spine/StatePick';
import { PrimaryButton } from '@/components/guitar/ui';
import { MarkPick, SongPick } from './marks';
import type { DebriefRow, ReadyRow, TodaysBest } from './runner';

export interface DebriefModel {
  /** Minutes in the session, and how many of them were on the guitar. */
  minutes: number;
  guitarMinutes: number;
  /** Days practised this week and the week goal, null while the log loads. */
  week: { done: number; goal: number } | null;
  best: TodaysBest | null;
  moved: DebriefRow[];
  /** "Noche de paz, the intro in 6/8." */
  tomorrow: string;
}

function Card({ label, right, children }: { label: string; right?: string; children: ReactNode }) {
  return (
    <section aria-label={label} className="mt-3 rounded-tile bg-gtr-card pb-0.5">
      <div className="flex items-baseline justify-between gap-2 px-4 pb-0.5 pt-2.5">
        <h2 className="text-[13px] font-semibold text-gtr-muted">{label}</h2>
        {right ? <span className="text-[13px] text-gtr-muted">{right}</span> : null}
      </div>
      {children}
    </section>
  );
}

function Row({ lead, title, sub, last }: { lead: ReactNode; title: string; sub: string; last: boolean }) {
  return (
    <li className={`flex min-h-11 items-center gap-3 px-4 py-[5px] ${last ? '' : 'border-b border-gtr-rule'}`}>
      {lead}
      <div className="min-w-0 flex-1">
        <div className="text-[15px] font-semibold leading-[1.3]">{title}</div>
        <div className="text-[13px] leading-[1.35] text-gtr-muted">{sub}</div>
      </div>
    </li>
  );
}

/**
 * After a session: the time (and the guitar time), the week, today's best
 * moment, how ready Sunday's songs are, the skills that moved and tomorrow.
 * `ready` is live: the loops just played can make a song ready.
 */
export function Debrief({ model, ready, readyCount, onDone, doneLabel = 'Done' }: { model: DebriefModel; ready: ReadyRow[]; readyCount: number; onDone: () => void; doneLabel?: string }) {
  const { best } = model;
  return (
    <>
      <div className="flex min-h-12 items-center justify-between gap-3 text-[13px] text-gtr-muted">
        <span className="tabular-nums">
          {model.minutes} {model.minutes === 1 ? 'minute' : 'minutes'}
          {model.guitarMinutes > 0 ? `, ${model.guitarMinutes} on the guitar` : ''}
        </span>
        {model.week ? (
          <span className="tabular-nums">
            {model.week.done} of {model.week.goal} days this week
          </span>
        ) : null}
      </div>
      <h1 className="font-display text-[30px] font-extrabold leading-[1.1]">Session done</h1>

      {best ? (
        <section aria-label="Today’s best" className="mt-3 rounded-tile bg-gtr-card px-4 py-3">
          <div className="text-[13px] font-semibold text-gtr-muted">Today’s best</div>
          <div className="mt-0.5 font-display text-[22px] font-extrabold leading-[1.2]">{best.title}</div>
          {best.ladder ? (
            <div className="mt-2 flex items-center gap-1.5">
              <span role="img" aria-label={`Clean from ${best.ladder.from} up to ${best.ladder.to} BPM`} className="flex gap-1">
                {Array.from({ length: best.ladder.steps }, (_, i) => (
                  <MarkPick key={i} kind="done" size={26} />
                ))}
              </span>
              <span className="ml-1 text-[13px] tabular-nums text-gtr-muted">
                {best.ladder.from} up to {best.ladder.to} BPM
              </span>
            </div>
          ) : best.note ? (
            <div className="mt-0.5 text-[13px] leading-[1.35] text-gtr-muted">{best.note}</div>
          ) : null}
        </section>
      ) : null}

      {ready.length ? (
        <Card label="Ready for Sunday" right={`${readyCount} of ${ready.length} ${ready.length === 1 ? 'song' : 'songs'}`}>
          <ul>
            {ready.map((r, i) => (
              <Row key={`${r.title}:${i}`} lead={<SongPick state={r.state} />} title={r.title} sub={r.sub} last={i === ready.length - 1} />
            ))}
          </ul>
        </Card>
      ) : null}

      {model.moved.length ? (
        <Card label="Skills that moved">
          <ul>
            {model.moved.map((r, i) => (
              <Row key={r.atomId} lead={<StatePick state={r.state} size={24} label={STATE_NAMES[r.state]} />} title={r.title} sub={r.sub} last={i === model.moved.length - 1} />
            ))}
          </ul>
        </Card>
      ) : null}

      {model.tomorrow ? (
        <p className="mt-3 text-[15px] leading-normal text-gtr-text">
          <strong className="font-semibold text-gtr-ink">Tomorrow:</strong> {model.tomorrow}
        </p>
      ) : null}

      <div className="mt-auto pt-5">
        <PrimaryButton onClick={onDone} className="w-full">
          {doneLabel}
        </PrimaryButton>
      </div>
    </>
  );
}
