'use client';

import Link from 'next/link';
import type { ReactNode } from 'react';
import type { ChangeListenerState } from '@/lib/listen/useChangeListener';

export const PRIMARY =
  'gtr-press flex h-16 w-full items-center justify-center gap-2.5 rounded-btn bg-gtr-ink font-display text-[20px] font-extrabold text-white no-underline hover:text-white disabled:opacity-40';

export const SOFT = 'gtr-press flex h-14 w-full items-center justify-center rounded-btn bg-gtr-soft font-display text-[18px] font-extrabold text-gtr-ink';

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
    <button
      type="button"
      onClick={onClick}
      className="flex min-h-11 items-center justify-center text-[15px] font-semibold text-gtr-text underline decoration-gtr-rule2 underline-offset-[3px]"
    >
      {children}
    </button>
  );
}

export function TextLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <Link
      href={href}
      className="flex min-h-11 items-center justify-center text-[15px] font-semibold text-gtr-text underline decoration-gtr-rule2 underline-offset-[3px]"
    >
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
    <div className="flex flex-col gap-1.5">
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
    <p role="alert" className="mt-3 text-[15px] font-semibold text-gtr-mistake">
      {state === 'denied'
        ? 'The browser blocked the mic. Allow it for this site in your browser settings, or play without it.'
        : state === 'no-mic'
          ? 'There’s no mic on this device. Play without it instead.'
          : 'The mic didn’t start. Try again, or play without it.'}
    </p>
  );
}

/** Header: back, the title, and something on the right. */
export function AlongHeader({ title, back, onBack, right }: { title: string; back?: string; onBack?: () => void; right?: ReactNode }) {
  const arrow = (
    <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true">
      <path d="M15 5l-7 7 7 7" />
    </svg>
  );
  return (
    <div className="flex min-h-[52px] items-center gap-2">
      {onBack ? (
        <button type="button" aria-label="Back" onClick={onBack} className="-ml-2.5 flex h-11 w-11 flex-none items-center justify-center text-gtr-ink">
          {arrow}
        </button>
      ) : (
        <Link href={back ?? '/'} aria-label="Back" className="-ml-2.5 flex h-11 w-11 flex-none items-center justify-center text-gtr-ink">
          {arrow}
        </Link>
      )}
      <h1 className="min-w-0 flex-1 truncate font-display text-[22px] font-extrabold">{title}</h1>
      {right}
    </div>
  );
}
