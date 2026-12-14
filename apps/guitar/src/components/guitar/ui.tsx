'use client';

import Link from 'next/link';
import { type ComponentProps, type ReactNode, useEffect, useRef } from 'react';

/** Page column: mobile-first, comfortable on a tablet on a music stand. */
export function Page({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <main className={`mx-auto flex max-w-2xl flex-col px-6 pb-8 pt-5 ${className}`}>{children}</main>;
}

export function BackLink({ href, label }: { href: string; label: string }) {
  return (
    <Link href={href} aria-label={label} className="-ml-2.5 flex h-11 w-11 items-center justify-center text-gtr-ink">
      <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true">
        <path d="M15 5l-7 7 7 7" />
      </svg>
    </Link>
  );
}

export function PageTitle({ children, sub }: { children: ReactNode; sub?: ReactNode }) {
  return (
    <header>
      <h1 className="mt-2 font-display text-[34px] font-extrabold leading-none tracking-[-0.6px]">{children}</h1>
      {sub ? <p className="mt-2 text-[15px] text-gtr-muted">{sub}</p> : null}
    </header>
  );
}

// Primary: 64 tall in the thumb's reach, ink with Gabarito. Secondary: a white card button.
const primary =
  'gtr-press flex h-16 items-center justify-center gap-2.5 rounded-btn bg-gtr-ink px-6 font-display text-[20px] font-extrabold text-white hover:bg-gtr-text disabled:opacity-40 disabled:active:scale-100';
const secondary =
  'gtr-press flex h-12 items-center justify-center gap-2 rounded-btn border-2 border-gtr-rule bg-gtr-card px-4 text-[15px] font-semibold text-gtr-ink hover:border-gtr-ink disabled:opacity-40';

export function PrimaryButton(props: ComponentProps<'button'>) {
  return <button type="button" {...props} className={`${primary} ${props.className ?? ''}`} />;
}

export function PrimaryLink(props: ComponentProps<typeof Link>) {
  return <Link {...props} className={`${primary} ${props.className ?? ''}`} />;
}

export function SecondaryButton(props: ComponentProps<'button'>) {
  return <button type="button" {...props} className={`${secondary} ${props.className ?? ''}`} />;
}

export function SecondaryLink(props: ComponentProps<typeof Link>) {
  return <Link {...props} className={`${secondary} ${props.className ?? ''}`} />;
}

/** Bottom action that floats over the page, fading the content beneath it. */
export function BottomAction({ children }: { children: ReactNode }) {
  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-0 z-10 bg-gradient-to-b from-gtr-lining/0 via-gtr-lining via-30% to-gtr-lining pb-[calc(20px+env(safe-area-inset-bottom))] pt-3">
      <div className="pointer-events-auto mx-auto max-w-2xl px-6">{children}</div>
    </div>
  );
}

/**
 * Sliding segmented control. The white pill flicks under the active option.
 */
export function Segmented<T extends string>({
  label,
  options,
  value,
  onChange,
  className = '',
}: {
  label: string;
  options: ReadonlyArray<{ value: T; label: string }>;
  value: T;
  onChange: (v: T) => void;
  className?: string;
}) {
  const index = Math.max(0, options.findIndex((o) => o.value === value));
  return (
    <div
      role="group"
      aria-label={label}
      className={`relative grid h-[52px] rounded-full bg-gtr-rule p-1 ${className}`}
      style={{ gridTemplateColumns: `repeat(${options.length}, minmax(0, 1fr))` }}
    >
      <span
        aria-hidden="true"
        className="absolute bottom-1 left-1 top-1 rounded-full bg-gtr-card transition-transform duration-[260ms] ease-flick"
        style={{
          width: `calc((100% - 8px) / ${options.length})`,
          transform: `translateX(${index * 100}%)`,
        }}
      />
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          aria-pressed={o.value === value}
          onClick={() => onChange(o.value)}
          className="relative rounded-full text-[15px] font-semibold text-gtr-ink"
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

/** Toggle chip: an ink pill when on, a white one when off. */
export function Chip({ on, children, ...props }: ComponentProps<'button'> & { on: boolean }) {
  return (
    <button
      type="button"
      aria-pressed={on}
      {...props}
      className={`h-11 rounded-full border-2 px-4 text-sm font-semibold ${on ? 'border-gtr-ink bg-gtr-ink text-white' : 'border-gtr-rule bg-gtr-card text-gtr-ink'} ${props.className ?? ''}`}
    >
      {children}
    </button>
  );
}

/** "Why this matters." style tip: plain text with a bold ink lead-in. */
export function Tip({ lead, children }: { lead?: string; children: ReactNode }) {
  return (
    <p className="text-[15px] leading-normal text-gtr-text">
      {lead ? <strong className="font-bold text-gtr-ink">{lead} </strong> : null}
      {children}
    </p>
  );
}

/** A white tile on the lining: the one card shape, radius 20. */
export function Tile({ children, className = '', as: As = 'div' }: { children: ReactNode; className?: string; as?: 'div' | 'section' | 'li' }) {
  return <As className={`rounded-tile bg-gtr-card p-4 ${className}`}>{children}</As>;
}

export function SectionHeading({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <h2 className={`font-display text-[22px] font-extrabold ${className}`}>{children}</h2>;
}

export function TextField({ label, hint, ...props }: ComponentProps<'input'> & { label: string; hint?: string }) {
  return (
    <label className="flex flex-col gap-1.5">
      <span className="text-[15px] font-bold">{label}</span>
      <input
        {...props}
        className={`h-12 rounded-btn border-2 border-gtr-rule bg-gtr-card px-3.5 text-[17px] text-gtr-ink placeholder:text-gtr-faint focus:border-gtr-ink focus:outline-none ${props.className ?? ''}`}
      />
      {hint ? <span className="text-sm text-gtr-muted">{hint}</span> : null}
    </label>
  );
}

/**
 * − value + control. Holding a button repeats, so tempo can be swept with
 * one thumb.
 */
export function Stepper({
  label,
  value,
  onDown,
  onUp,
  downLabel,
  upLabel,
  className = '',
}: {
  label: string;
  value: ReactNode;
  onDown: () => void;
  onUp: () => void;
  downLabel: string;
  upLabel: string;
  className?: string;
}) {
  return (
    <div className={`flex h-14 items-center justify-between rounded-btn bg-gtr-card ${className}`}>
      <HoldButton label={downLabel} onStep={onDown}>
        −
      </HoldButton>
      <span className="text-center leading-tight">
        <span className="block text-xs text-gtr-muted">{label}</span>
        <span className="text-xl font-extrabold tabular-nums">{value}</span>
      </span>
      <HoldButton label={upLabel} onStep={onUp}>
        +
      </HoldButton>
    </div>
  );
}

function HoldButton({ label, onStep, children }: { label: string; onStep: () => void; children: ReactNode }) {
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const step = useRef(onStep);
  step.current = onStep;
  const stop = () => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
  };
  const repeat = (delay: number) => {
    timer.current = setTimeout(() => {
      step.current();
      repeat(90);
    }, delay);
  };
  useEffect(() => stop, []);
  return (
    <button
      type="button"
      aria-label={label}
      className="h-full w-12 text-[22px] text-gtr-ink"
      onPointerDown={(e) => {
        if (e.button !== 0) return;
        step.current();
        repeat(450);
      }}
      onPointerUp={stop}
      onPointerLeave={stop}
      onPointerCancel={stop}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          step.current();
        }
      }}
    >
      {children}
    </button>
  );
}
