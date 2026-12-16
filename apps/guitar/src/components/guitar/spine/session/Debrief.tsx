'use client';

import Link from 'next/link';
import { STATE_NAMES, StatePick } from '@/components/guitar/spine/StatePick';
import { PrimaryButton } from '@/components/guitar/ui';
import { PICK_PATH } from '@/lib/guitar/pick';
import { FLUENT_DAYS } from '@/lib/guitar/spine/mastery';
import type { DebriefRow, TomorrowPreview } from './runner';

/** Days at target toward Fluent: amber picks for the days done, dashed for the rest. */
export function DayPicks({ days, of = FLUENT_DAYS }: { days: number; of?: number }) {
  return (
    <svg role="img" aria-label={`Day ${days} of ${of} at target`} width={of * 21 - 1} height="22" viewBox={`0 0 ${of * 21 - 1} 22`} className="flex-none">
      {Array.from({ length: of }, (_, i) => (
        <g key={i} transform={`translate(${1 + i * 21} 1) scale(0.18)`}>
          {i < days ? (
            <path d={PICK_PATH} fill="#E0942F" stroke="#1E1B2E" strokeWidth="9" />
          ) : (
            <path d={PICK_PATH} fill="none" stroke="#615D77" strokeWidth="9" strokeDasharray="12 9" />
          )}
        </g>
      ))}
    </svg>
  );
}

export interface DebriefModel {
  /** 'Wednesday, 5 of 5 parts' */
  label: string;
  minutes: number;
  /** Days in a row, null while the log loads. */
  streak: number | null;
  stage: { id: number; fluent: number; total: number };
  moved: DebriefRow[];
  fading: DebriefRow[];
  tomorrow: TomorrowPreview;
}

/** After a session: the time, the streak, what moved, what's fading and tomorrow's plan. */
export function Debrief({ model, onDone, doneLabel = 'Done' }: { model: DebriefModel; onDone: () => void; doneLabel?: string }) {
  const { streak } = model;
  return (
    <>
      <div className="flex min-h-12 items-center gap-2.5">
        <Link href="/" aria-label="Close" className="-ml-3 flex h-12 w-12 flex-none items-center justify-center rounded-full text-gtr-ink">
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true">
            <path d="M6 6l12 12M18 6L6 18" />
          </svg>
        </Link>
        <span className="flex-1 text-[13px] text-gtr-muted">{model.label}</span>
      </div>
      <div className="mt-1 flex items-baseline justify-between gap-3">
        <h1 className="font-display text-[30px] font-extrabold leading-[1.1]">Session done</h1>
        <span className="font-display text-[22px] font-extrabold tabular-nums">{model.minutes} min</span>
      </div>

      <div className="mt-3 grid grid-cols-2 gap-3">
        <div className="rounded-tile bg-gtr-card px-4 py-2.5">
          <div className="font-display text-[30px] font-extrabold leading-[1.1] tabular-nums">{streak === null ? ' ' : `${streak} ${streak === 1 ? 'day' : 'days'}`}</div>
          <div className="text-[13px] text-gtr-muted">{streak === 1 ? 'Streak started' : 'In a row'}</div>
        </div>
        <div className="rounded-tile bg-gtr-card px-4 py-2.5">
          <div className="font-display text-[30px] font-extrabold leading-[1.1] tabular-nums">
            {model.stage.fluent} of {model.stage.total}
          </div>
          <div className="text-[13px] text-gtr-muted">Stage {model.stage.id} skills Fluent</div>
        </div>
      </div>

      {model.moved.length ? (
        <>
          <h2 className="mt-4 text-[15px] font-semibold">What moved</h2>
          <ul className="mt-2 overflow-hidden rounded-tile bg-gtr-card">
            {model.moved.map((r, i) => (
              <li key={r.atomId} className={`flex items-center gap-3 px-4 py-2.5 ${i < model.moved.length - 1 ? 'border-b border-gtr-rule' : ''}`}>
                <StatePick state={r.state} label={STATE_NAMES[r.state]} />
                <div className="min-w-0 flex-1">
                  <div className="text-[15px] font-semibold leading-[1.3]">{r.title}</div>
                  <div className="text-[13px] leading-[1.35] text-gtr-muted">{r.sub}</div>
                </div>
                {r.days !== undefined ? <DayPicks days={r.days} /> : null}
              </li>
            ))}
          </ul>
        </>
      ) : null}

      {model.fading.length ? (
        <>
          <h2 className="mt-4 text-[15px] font-semibold">Fading</h2>
          <ul className="mt-2 overflow-hidden rounded-tile bg-gtr-card">
            {model.fading.map((r, i) => (
              <li
                key={r.atomId}
                className={`flex items-center gap-3 border-l-[6px] border-gtr-amber py-2.5 pl-2.5 pr-4 ${i < model.fading.length - 1 ? 'border-b border-b-gtr-rule' : ''}`}
              >
                <StatePick state={r.state} label={STATE_NAMES[r.state]} />
                <div className="min-w-0 flex-1">
                  <div className="text-[15px] font-semibold leading-[1.3]">{r.title}</div>
                  <div className="text-[13px] leading-[1.35] text-gtr-muted">{r.sub}</div>
                </div>
              </li>
            ))}
          </ul>
        </>
      ) : null}

      <h2 className="mt-4 text-[15px] font-semibold">Tomorrow</h2>
      <div className="mt-2 flex items-center gap-3 rounded-tile bg-gtr-card px-4 py-3">
        <div className="min-w-0 flex-1">
          <div className="text-[15px] font-semibold leading-[1.3]">{model.tomorrow.title}</div>
          {model.tomorrow.sub ? <div className="text-[13px] leading-[1.35] text-gtr-muted">{model.tomorrow.sub}</div> : null}
        </div>
        <span className="whitespace-nowrap font-display text-[22px] font-extrabold tabular-nums">{model.tomorrow.minutes} min</span>
      </div>

      <div className="mt-auto pt-5">
        <PrimaryButton onClick={onDone} className="w-full">
          {doneLabel}
        </PrimaryButton>
      </div>
    </>
  );
}
