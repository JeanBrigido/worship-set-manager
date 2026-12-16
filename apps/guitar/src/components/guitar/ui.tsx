'use client';

import Link from 'next/link';
import { type ComponentProps, type ReactNode, useEffect, useRef } from 'react';

/** Page column: mobile-first, comfortable on a tablet on a music stand. */
export function Page({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <main className={`mx-auto flex max-w-2xl flex-col px-5 pb-8 pt-3 ${className}`}>{children}</main>;
}

export function BackLink({ href, label }: { href: string; label: string }) {
  return (
    <Link href={href} aria-label={label} className="-ml-3 flex h-12 w-12 flex-none items-center justify-center rounded-full text-gtr-ink">
      <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true">
        <path d="M15 5l-7 7 7 7" />
      </svg>
    </Link>
  );
}

export function PageTitle({ children, sub }: { children: ReactNode; sub?: ReactNode }) {
  return (
    <header>
      <h1 className="mt-2 font-display text-[30px] font-extrabold leading-[1.1]">{children}</h1>
      {sub ? <p className="mt-2 text-[15px] leading-normal text-gtr-text">{sub}</p> : null}
    </header>
  );
}

/**
 * The Celluloid header row: back as a 48 round target, then a centered
 * Gabarito 22 title, with an optional slot on the right (a tally, a pill).
 */
export function Header({ back, backLabel, title, right }: { back: string; backLabel: string; title: ReactNode; right?: ReactNode }) {
  return (
    <div className="grid min-h-12 grid-cols-[minmax(48px,auto)_1fr_minmax(48px,auto)] items-center gap-2">
      <BackLink href={back} label={backLabel} />
      <h1 className="truncate text-center font-display text-[22px] font-extrabold">{title}</h1>
      <span className="flex justify-end">{right}</span>
    </div>
  );
}

/** The other header: back, then a 13 Muted step label over a 30 h1. */
export function StepHeader({ back, backLabel, label, title, sub }: { back: string; backLabel: string; label?: ReactNode; title: ReactNode; sub?: ReactNode }) {
  return (
    <header>
      <BackLink href={back} label={backLabel} />
      {label ? <p className="mt-1 text-[13px] text-gtr-muted">{label}</p> : null}
      <h1 className={`${label ? 'mt-0.5' : 'mt-1'} font-display text-[30px] font-extrabold leading-[1.1]`}>{title}</h1>
      {sub ? <p className="mt-2 text-[15px] leading-normal text-gtr-text">{sub}</p> : null}
    </header>
  );
}

// Primary: 64 tall in the thumb's reach, ink with Gabarito. Secondary: a white card button.
const primary =
  'gtr-press flex h-16 items-center justify-center gap-2.5 rounded-btn bg-gtr-ink px-6 font-display text-[22px] font-extrabold text-white hover:bg-gtr-text disabled:opacity-40 disabled:active:scale-100';
const secondary =
  'gtr-press flex h-16 items-center justify-center gap-2 rounded-btn border-2 border-gtr-rule bg-gtr-card px-4 text-[15px] font-semibold text-gtr-ink hover:border-gtr-ink disabled:opacity-40';
const pill =
  'gtr-press inline-flex h-11 items-center justify-center gap-1.5 rounded-full border-2 border-gtr-rule bg-gtr-card px-4 text-[15px] font-semibold text-gtr-ink no-underline hover:border-gtr-ink hover:text-gtr-ink disabled:opacity-40';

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

/** Small pill button: 44 tall, for the lesser actions (Hear it, Not now, Done). */
export function PillButton(props: ComponentProps<'button'>) {
  return <button type="button" {...props} className={`${pill} ${props.className ?? ''}`} />;
}

export function PillLink(props: ComponentProps<typeof Link>) {
  return <Link {...props} className={`${pill} ${props.className ?? ''}`} />;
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
      className={`relative grid h-12 rounded-full bg-gtr-rule p-1 ${className}`}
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
      className={`h-11 rounded-full border-2 px-4 text-[15px] font-semibold ${on ? 'border-gtr-ink bg-gtr-ink text-white' : 'border-gtr-rule bg-gtr-card text-gtr-ink'} ${props.className ?? ''}`}
    >
      {children}
    </button>
  );
}

/** Coach note / callout: a card with a 6 px Amber left border and a 600 Ink lead word. */
export function Tip({ lead, children, className = '' }: { lead?: string; children: ReactNode; className?: string }) {
  return (
    <p className={`rounded-tile border-l-[6px] border-gtr-amber bg-gtr-card px-4 py-3 text-[15px] leading-normal text-gtr-text ${className}`}>
      {lead ? <strong className="font-semibold text-gtr-ink">{lead} </strong> : null}
      {children}
    </p>
  );
}

/** A list: one white card, rows split by 1 px Rule. */
export function ListCard({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <div className={`overflow-hidden rounded-tile bg-gtr-card ${className}`}>{children}</div>;
}

/**
 * A list row: optional state mark on the left (a small pick), title 15/600,
 * sub 13 Muted, meta or a chevron on the right. A link when href is given.
 */
export function ListRow({
  title,
  sub,
  lead,
  meta,
  href,
  onClick,
  last,
  chevron,
}: {
  title: ReactNode;
  sub?: ReactNode;
  lead?: ReactNode;
  meta?: ReactNode;
  href?: string;
  onClick?: () => void;
  last?: boolean;
  /** Defaults to on for links and buttons. */
  chevron?: boolean;
}) {
  const nav = Boolean(href || onClick);
  const body = (
    <>
      {lead ? <span className="flex flex-none items-center">{lead}</span> : null}
      <span className="min-w-0 flex-1 text-left">
        <span className="block text-[15px] font-semibold leading-[1.3] text-gtr-ink">{title}</span>
        {sub ? <span className="mt-0.5 block text-[13px] leading-[1.35] text-gtr-muted">{sub}</span> : null}
      </span>
      {meta ? <span className="flex-none text-right text-[13px] text-gtr-muted">{meta}</span> : null}
      {(chevron ?? nav) ? (
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="flex-none text-gtr-muted">
          <path d="M9 5l7 7-7 7" />
        </svg>
      ) : null}
    </>
  );
  const cls = `flex min-h-[56px] w-full items-center gap-3 px-4 py-2.5 text-gtr-ink no-underline hover:text-gtr-ink ${last ? '' : 'border-b border-gtr-rule'}`;
  if (href)
    return (
      <Link href={href} className={`gtr-press ${cls}`}>
        {body}
      </Link>
    );
  if (onClick)
    return (
      <button type="button" onClick={onClick} className={`gtr-press ${cls}`}>
        {body}
      </button>
    );
  return <div className={cls}>{body}</div>;
}

/** Stat tile: a card with a 13 Muted label and a Gabarito 30 value. */
export function StatTile({ label, value, sub, className = '' }: { label: ReactNode; value: ReactNode; sub?: ReactNode; className?: string }) {
  return (
    <div className={`rounded-tile bg-gtr-card px-4 py-3 ${className}`}>
      <span className="block text-[13px] text-gtr-muted">{label}</span>
      <span className="block font-display text-[30px] font-extrabold leading-[1.1] tabular-nums">{value}</span>
      {sub ? <span className="block text-[13px] text-gtr-muted">{sub}</span> : null}
    </div>
  );
}

/** A section label above a group: Lexend 15/600 with a 13 Muted note on the right. */
export function GroupLabel({ children, note, className = '' }: { children: ReactNode; note?: ReactNode; className?: string }) {
  return (
    <div className={`mb-2 mt-6 flex items-baseline justify-between gap-3 ${className}`}>
      <h2 className="text-[15px] font-semibold">{children}</h2>
      {note ? <span className="text-[13px] text-gtr-muted">{note}</span> : null}
    </div>
  );
}

/** Something isn't here (a deleted part, a passed set): say so, and offer the way back. */
export function Missing({ back, backLabel, title, body, action }: { back: string; backLabel: string; title: string; body: ReactNode; action: { href: string; label: string } }) {
  return (
    <Page className="min-h-[100dvh] pb-5">
      <BackLink href={back} label={backLabel} />
      <h1 className="mt-1 font-display text-[30px] font-extrabold leading-[1.1]">{title}</h1>
      <p className="mt-2 text-[15px] leading-normal text-gtr-text">{body}</p>
      <div className="mt-auto pt-8">
        <SecondaryLink href={action.href}>{action.label}</SecondaryLink>
      </div>
    </Page>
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
      <span className="text-[13px] font-semibold text-gtr-muted">{label}</span>
      <input
        {...props}
        className={`h-12 rounded-btn border-2 border-gtr-rule bg-gtr-card px-3.5 text-[18px] font-medium text-gtr-ink placeholder:text-gtr-faint focus:border-gtr-ink focus:outline-none ${props.className ?? ''}`}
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
    <div className={`rounded-tile bg-gtr-card px-3 pb-3 pt-2.5 ${className}`}>
      <div className="text-center text-[13px] text-gtr-muted">{label}</div>
      <div className="mt-1 flex items-center justify-between gap-1">
        <HoldButton label={downLabel} onStep={onDown}>
          <path d="M5 12h14" />
        </HoldButton>
        <span aria-live="polite" className="font-display text-[30px] font-extrabold leading-none tabular-nums">
          {value}
        </span>
        <HoldButton label={upLabel} onStep={onUp}>
          <path d="M5 12h14M12 5v14" />
        </HoldButton>
      </div>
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
      className="gtr-press flex h-12 w-12 flex-none items-center justify-center rounded-full bg-gtr-lining text-[24px] leading-none text-gtr-ink"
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
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true">
        {children}
      </svg>
    </button>
  );
}
