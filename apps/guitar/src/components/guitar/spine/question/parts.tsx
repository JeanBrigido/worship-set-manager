'use client';

import { type ReactNode, useCallback, useEffect, useRef } from 'react';
import { JudgmentPick } from '@/components/guitar/Pick';
import { PrimaryButton } from '@/components/guitar/ui';
import { PICK_PATH } from '@/lib/guitar/pick';
import type { ConfusionTag } from '@/lib/guitar/spine/types';

/** What a question reports when the learner commits (or the mic grades). */
export interface AnswerResult {
  correct: boolean;
  /** From the question showing to the commit, ms (0 when not timed). */
  ms: number;
  /** The picked value ('s:f', a choice value, a wheel label, a heard note, 'skipped'). */
  picked?: string;
  /** The picked answer as the learner saw it. */
  pickedLabel?: string;
  confusion?: ConfusionTag;
  /** Tempo it was played at, for guitar questions. */
  bpm?: number;
}

/** Shared by every body: the question, how to report, and what to do after. */
export interface BodyProps {
  commit: (r: Omit<AnswerResult, 'ms'> & { ms?: number }) => void;
  /** Set once committed: the result, for the in-place feedback. */
  result: AnswerResult | null;
  onNext?: () => void;
  nextLabel?: string;
}

/**
 * Time since the question showed, and a guard so `onAnswer` runs once.
 * `commit` fills in `ms` unless the body gives one (0 for untimed checks).
 */
export function useCommit(onAnswer: (r: AnswerResult) => void, setResult: (r: AnswerResult) => void) {
  const shownAt = useRef(0);
  const done = useRef(false);
  useEffect(() => {
    shownAt.current = performance.now();
  }, []);
  return useCallback(
    (r: Omit<AnswerResult, 'ms'> & { ms?: number }) => {
      if (done.current) return;
      done.current = true;
      const full: AnswerResult = { ...r, ms: r.ms ?? Math.max(0, Math.round(performance.now() - shownAt.current)) };
      setResult(full);
      onAnswer(full);
    },
    [onAnswer, setResult],
  );
}

/** The judgment line under a body: a pick, a bold lead, the why, and the time on the right. */
export function Feedback({ ok, lead, children, ms }: { ok: boolean; lead: string; children?: ReactNode; ms?: number }) {
  return (
    <div aria-live="polite" className="mt-3 flex items-start gap-2.5">
      <span className="flex-none pt-0.5">
        <JudgmentPick kind={ok ? 'hit' : 'miss'} size={28} />
      </span>
      <p className="m-0 flex-1 text-[15px] leading-[1.45] text-gtr-text">
        <b className="font-semibold text-gtr-ink">{lead}</b> {children}
      </p>
      {ms ? <span className="flex-none text-[13px] leading-[22px] text-gtr-muted tabular-nums">{(ms / 1000).toFixed(1)} s</span> : null}
    </div>
  );
}

/** The Next button after a right answer, when the runner hands one in. */
export function NextButton({ onNext, label = 'Next', className = 'mt-auto' }: { onNext?: () => void; label?: string; className?: string }) {
  if (!onNext) return null;
  return (
    <PrimaryButton onClick={onNext} className={`${className} flex-none`}>
      {label}
    </PrimaryButton>
  );
}

/** Callout: a card with the 6 px amber edge. */
export function Callout({ lead, children, className = '' }: { lead: string; children: ReactNode; className?: string }) {
  return (
    <p className={`m-0 rounded-tile border-l-[6px] border-gtr-amber bg-gtr-card px-4 py-3 text-[15px] leading-[1.45] text-gtr-text ${className}`}>
      <b className="font-semibold text-gtr-ink">{lead}</b> {children}
    </p>
  );
}

/**
 * A big answer pick: pearloid with an ink number, ink with a white one when
 * chosen, mint when it was right. A real button, so it takes focus and keys.
 */
export function PickButton({
  label,
  aria,
  size,
  state = 'idle',
  onClick,
  disabled,
  role,
}: {
  label: string;
  aria?: string;
  size: number;
  state?: 'idle' | 'on' | 'hit' | 'miss';
  onClick: () => void;
  disabled?: boolean;
  role?: 'radio';
}) {
  const h = Math.round(size * 1.115);
  const fill = state === 'on' ? '#1E1B2E' : state === 'hit' ? '#33BFA0' : state === 'miss' ? '#EEEAF3' : '#F6F1EA';
  const ink = state === 'on' ? '#FFFFFF' : '#1E1B2E';
  const fs = label.length > 2 ? 30 : label.length > 1 ? 38 : 44;
  return (
    <button
      type="button"
      role={role}
      aria-checked={role ? state === 'on' : undefined}
      aria-pressed={role ? undefined : state === 'on' || undefined}
      aria-label={aria ?? label}
      onClick={onClick}
      disabled={disabled}
      className="gtr-press block flex-none rounded-btn border-0 bg-transparent p-0 disabled:cursor-default"
      style={{ width: size, height: h }}
    >
      <svg width={size} height={h} viewBox="-2 -2 104 116" aria-hidden="true" className="block overflow-visible">
        <path d={PICK_PATH} fill="#00000022" transform="translate(0 4)" />
        <path d={PICK_PATH} fill={fill} stroke={state === 'miss' ? '#615D77' : '#1E1B2E'} strokeWidth={4} strokeDasharray={state === 'miss' ? '10 8' : undefined} />
        <text x="50" y={fs > 40 ? 66 : 60} textAnchor="middle" fontFamily="Gabarito Variable, Gabarito, sans-serif" fontWeight={800} fontSize={fs} fill={ink}>
          {label}
        </text>
      </svg>
    </button>
  );
}

/** A list answer: a 56 tall card button, ink when chosen. */
export function ChoiceRow({ label, on, mark, onClick, disabled, radio = true }: { label: string; on: boolean; mark?: 'hit' | 'miss'; onClick: () => void; disabled?: boolean; radio?: boolean }) {
  return (
    <button
      type="button"
      role={radio ? 'radio' : undefined}
      aria-checked={radio ? on : undefined}
      onClick={onClick}
      disabled={disabled}
      className={`gtr-press flex min-h-14 w-full items-center gap-3 rounded-btn border-2 px-4 py-2 text-left text-[15px] font-semibold disabled:cursor-default ${
        on && !mark ? 'border-gtr-ink bg-gtr-ink text-white' : 'border-gtr-rule bg-gtr-card text-gtr-ink'
      }`}
    >
      <span className="flex-1">{label}</span>
      {mark ? <JudgmentPick kind={mark} size={24} /> : null}
    </button>
  );
}

/** The mic's state on a white card: lining pill, three level bars, "Listening". */
export function MicPill({ on, level, label = 'Listening' }: { on: boolean; level: number; label?: string }) {
  return (
    <span role="status" className="flex h-9 items-center gap-2 whitespace-nowrap rounded-full bg-gtr-lining px-3 text-[13px] font-semibold text-gtr-ink">
      <span aria-hidden="true" className="flex h-3.5 items-end gap-[2px]">
        {[0.5, 1, 0.75].map((k, i) => {
          const h = on ? Math.max(4, Math.round(14 * Math.min(1, 0.45 + level * k * 1.4))) : 4;
          return <span key={i} className={`w-[3px] rounded-[2px] ${on ? 'bg-gtr-mint' : 'bg-gtr-rule'}`} style={{ height: h }} />;
        })}
      </span>
      {on ? label : 'Mic off'}
    </span>
  );
}

/** A small pill with an icon and a line of help; tapping shows more when there is more. */
export function HelpPill({ text, more, open, onToggle }: { text: string; more?: string; open: boolean; onToggle: () => void }) {
  return (
    <div className="mt-3">
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={more ? open : undefined}
        className="gtr-press flex min-h-11 items-center gap-2 rounded-full border-2 border-gtr-rule bg-gtr-card py-1.5 pl-3 pr-[18px] text-left text-[13px] font-semibold text-gtr-ink"
      >
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true" className="flex-none">
          <circle cx="12" cy="12" r="9" />
          <path d="M12 11v5M12 7.5v.5" />
        </svg>
        {text}
      </button>
      {more && open ? <p className="mt-2 text-[13px] leading-[1.4] text-gtr-muted">{more}</p> : null}
    </div>
  );
}

/** Mic problems in plain words. */
export function micProblemText(state: string): string | null {
  if (state === 'denied') return 'The mic is blocked for this site. Allow it in the browser settings to have this one checked.';
  if (state === 'no-mic') return 'No mic found on this device.';
  if (state === 'unsupported') return 'This browser can’t listen. Try Safari or Chrome.';
  if (state === 'failed') return 'The mic didn’t start. Try again.';
  return null;
}
