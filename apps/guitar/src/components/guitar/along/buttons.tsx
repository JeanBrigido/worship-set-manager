'use client';

import Link from 'next/link';
import type { ReactNode } from 'react';
import type { ChangeListenerState } from '@/lib/listen/useChangeListener';

/** The one primary action: 64 tall, Ink, Gabarito 22, in the thumb zone. */
export const PRIMARY =
  'gtr-press flex h-16 w-full items-center justify-center gap-2.5 rounded-btn bg-gtr-ink px-6 font-display text-[22px] font-extrabold text-white no-underline hover:bg-gtr-text hover:text-white disabled:opacity-40';

/** A secondary action: 64 tall, Card with a 2 px Rule border, Lexend 15/600. */
export const SOFT =
  'gtr-press flex h-16 w-full items-center justify-center gap-2 rounded-btn border-2 border-gtr-rule bg-gtr-card px-4 text-[15px] font-semibold text-gtr-ink no-underline hover:border-gtr-ink hover:text-gtr-ink disabled:opacity-40';

/** A lesser action: a 44 pill, centered under the primary. */
const LESSER =
  'gtr-press inline-flex h-11 items-center justify-center self-center rounded-full border-2 border-gtr-rule bg-gtr-card px-4 text-[15px] font-semibold text-gtr-ink no-underline hover:border-gtr-ink hover:text-gtr-ink';

export function MicIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true">
      <rect x="9" y="3" width="6" height="11" rx="3" />
      <path d="M5 11a7 7 0 0 0 14 0M12 18v3" />
    </svg>
  );
}

export function TextButton({ onClick, children }: { onClick: () => void; children: ReactNode }) {
  return (
    <button type="button" onClick={onClick} className={LESSER}>
      {children}
    </button>
  );
}

export function TextLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <Link href={href} className={LESSER}>
      {children}
    </Link>
  );
}

/** Listen with the mic (or set up timing first), or play without it. */
export function ListenButtons({
  canListen,
  latencyMs,
  micState,
  label,
  onMic,
  onSelf,
  disabled = false,
}: {
  canListen: boolean;
  latencyMs: number | null;
  micState: ChangeListenerState;
  label: string;
  onMic: () => void;
  onSelf: () => void;
  disabled?: boolean;
}) {
  if (!canListen) {
    return (
      <button type="button" onClick={onSelf} disabled={disabled} className={PRIMARY}>
        {label.replace(', and listen', '')}
      </button>
    );
  }
  return (
    <div className="flex flex-col gap-3">
      {latencyMs === null ? (
        <Link href="/timing" className={PRIMARY}>
          Set up timing first
        </Link>
      ) : (
        <button type="button" onClick={onMic} disabled={disabled || micState === 'starting'} className={PRIMARY}>
          <MicIcon />
          {micState === 'starting' ? 'Opening the mic…' : label}
        </button>
      )}
      <TextButton onClick={onSelf}>Play without the mic</TextButton>
    </div>
  );
}

/** Why the mic didn't open, if it didn't. */
export function MicProblem({ state }: { state: ChangeListenerState }) {
  if (state !== 'denied' && state !== 'no-mic' && state !== 'unsupported' && state !== 'failed') return null;
  return (
    <p role="alert" className="mt-3 rounded-tile border-l-[6px] border-gtr-amber bg-gtr-card px-4 py-3 text-[15px] leading-normal text-gtr-ink">
      {state === 'denied'
        ? 'The browser blocked the mic. Allow it for this site in your browser settings, or play without it.'
        : state === 'no-mic'
          ? 'There’s no mic on this device. Play without it instead.'
          : 'The mic didn’t start. Try again, or play without it.'}
    </p>
  );
}

/** Header: back as a 48 round target, a centered Gabarito 22 title, and something on the right. */
export function AlongHeader({
  title,
  back,
  onBack,
  right,
  backLabel = 'Back',
}: {
  title: string;
  back?: string;
  onBack?: () => void;
  right?: ReactNode;
  backLabel?: string;
}) {
  const arrow = (
    <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M15 5l-7 7 7 7" />
    </svg>
  );
  const cls = '-ml-3 flex h-12 w-12 flex-none items-center justify-center rounded-full text-gtr-ink';
  return (
    <div className="grid min-h-12 grid-cols-[minmax(48px,auto)_1fr_minmax(48px,auto)] items-center gap-2">
      {onBack ? (
        <button type="button" aria-label={backLabel} onClick={onBack} className={cls}>
          {arrow}
        </button>
      ) : (
        <Link href={back ?? '/'} aria-label={backLabel} className={cls}>
          {arrow}
        </Link>
      )}
      <h1 className="min-w-0 truncate text-center font-display text-[22px] font-extrabold">{title}</h1>
      <span className="flex justify-end">{right}</span>
    </div>
  );
}
