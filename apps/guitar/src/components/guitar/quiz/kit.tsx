'use client';

import { type ReactNode, useId } from 'react';
import { PICK_PATH, PICK_VIEWBOX } from '@/lib/guitar/pick';

/**
 * The drill family's shared parts (keys, capo, fretboard, ear, spontaneous):
 * the question card, answer tiles, the pick mark beside feedback, a sliding
 * segmented group, a switch and the status line. Celluloid throughout.
 */

/** The question on a white card: a Gabarito 22 title, a 13 Muted line, then whatever the question shows. */
export function QuestionCard({
  title,
  line,
  lineLive = false,
  children,
  role,
  titleLabel,
  className = '',
}: {
  title: ReactNode;
  line?: ReactNode;
  /** Announce changes to the line (a level moving, a status). */
  lineLive?: boolean;
  children?: ReactNode;
  role?: string;
  /** Accessible name for the title when it's built from big type. */
  titleLabel?: string;
  className?: string;
}) {
  const id = useId();
  return (
    <section role={role} aria-labelledby={id} className={`rounded-tile bg-gtr-card p-4 ${className}`}>
      <h2 id={id} aria-label={titleLabel} className="font-display text-[22px] font-extrabold leading-[1.15]">
        {title}
      </h2>
      {line ? (
        <p aria-live={lineLive ? 'polite' : undefined} className="mt-0.5 text-[13px] leading-[1.4] text-gtr-muted">
          {line}
        </p>
      ) : null}
      {children}
    </section>
  );
}

export type Tone = 'idle' | 'answer' | 'wrong';

/** An answer tile: 64 tall, radius 16. The answer turns Ink; a wrong pick gets a dashed Muted edge on the lining. */
export function toneClass(tone: Tone) {
  return tone === 'answer'
    ? 'border-2 border-gtr-ink bg-gtr-ink text-white'
    : tone === 'wrong'
      ? 'border-2 border-dashed border-gtr-muted bg-gtr-lining text-gtr-ink'
      : 'border-2 border-gtr-rule bg-gtr-card text-gtr-ink';
}

export const answerBase = 'gtr-press flex flex-col items-center justify-center rounded-btn leading-none transition-colors motion-reduce:transition-none';

/** The judgment pick beside a feedback line: a Mint pick with a check, or a dashed outline with a cross. */
export function MarkPick({ kind, size = 28 }: { kind: 'hit' | 'miss'; size?: number }) {
  return (
    <svg width={size} height={Math.round(size * 1.1)} viewBox={PICK_VIEWBOX} aria-hidden="true" className="gtr-mark-in flex-none">
      {kind === 'hit' ? (
        <>
          <path d={PICK_PATH} fill="#33BFA0" stroke="#1E1B2E" strokeWidth={8} strokeLinejoin="round" />
          <path d="M30 44l14 14 26-28" fill="none" stroke="#1E1B2E" strokeWidth={11} strokeLinecap="round" strokeLinejoin="round" />
        </>
      ) : (
        <>
          <path d={PICK_PATH} fill="#EEEAF3" stroke="#615D77" strokeWidth={8} strokeDasharray="10 8" strokeLinejoin="round" />
          <path d="M34 28l32 32M66 28L34 60" fill="none" stroke="#615D77" strokeWidth={10} strokeLinecap="round" />
        </>
      )}
    </svg>
  );
}

/** Feedback under the answers: a pick mark when judged, a 600 Ink lead, then 15 Text. */
export function Feedback({ mark, lead, children, className = 'mt-3' }: { mark?: 'hit' | 'miss' | null; lead?: ReactNode; children?: ReactNode; className?: string }) {
  return (
    <div aria-live="polite" className={`flex min-h-11 items-start gap-2.5 ${className}`}>
      {mark ? <MarkPick key={mark} kind={mark} /> : null}
      <p className="text-[15px] leading-[1.45] text-gtr-text">
        {lead ? <strong className="font-semibold text-gtr-ink">{lead} </strong> : null}
        {children}
      </p>
    </div>
  );
}

/** A small pill that shows the hint. */
export function HintButton({ onClick, className = '' }: { onClick: () => void; className?: string }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`gtr-press inline-flex h-11 items-center gap-2 self-start rounded-full border-2 border-gtr-rule bg-gtr-card px-4 text-[15px] font-semibold text-gtr-ink hover:border-gtr-ink ${className}`}
    >
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M9 18h6M10 21h4M12 3a6 6 0 0 0-3.5 10.9c.6.5 1 1.2 1 2.1h5c0-.9.4-1.6 1-2.1A6 6 0 0 0 12 3z" />
      </svg>
      Show a hint
    </button>
  );
}

export interface SlideOption<T extends string> {
  value: T;
  label: ReactNode;
  disabled?: boolean;
}

/**
 * A sliding segmented group, 48 tall on Rule with a white pill. `kind` sets
 * the semantics: tabs, a radio group, or a list of levels (steps).
 */
export function SlideGroup<T extends string>({
  label,
  kind,
  options,
  value,
  onChange,
  className = '',
  textClass = 'text-[15px]',
}: {
  label: string;
  kind: 'tab' | 'radio' | 'step';
  options: ReadonlyArray<SlideOption<T>>;
  value: T;
  onChange: (v: T) => void;
  className?: string;
  textClass?: string;
}) {
  const index = Math.max(0, options.findIndex((o) => o.value === value));
  const n = options.length;
  const pill = (
    <span
      aria-hidden="true"
      className="absolute bottom-1 left-1 top-1 rounded-full bg-gtr-card transition-transform duration-[260ms] ease-flick"
      style={{ width: `calc((100% - 8px) / ${n})`, transform: `translateX(${index * 100}%)` }}
    />
  );
  const cls = `relative grid h-12 list-none rounded-full bg-gtr-rule p-1 ${className}`;
  const style = { gridTemplateColumns: `repeat(${n}, minmax(0, 1fr))` };
  const button = (o: SlideOption<T>) => {
    const on = o.value === value;
    return (
      <button
        key={o.value}
        type="button"
        role={kind === 'step' ? undefined : kind}
        aria-selected={kind === 'tab' ? on : undefined}
        aria-checked={kind === 'radio' ? on : undefined}
        aria-current={kind === 'step' && on ? 'step' : undefined}
        disabled={o.disabled}
        onClick={() => onChange(o.value)}
        className={`relative flex h-full w-full min-w-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-full px-1 font-semibold ${textClass} ${
          o.disabled ? 'cursor-default text-gtr-muted' : 'text-gtr-ink'
        }`}
      >
        {o.label}
      </button>
    );
  };
  if (kind === 'step') {
    return (
      <ol aria-label={label} className={cls} style={style}>
        {pill}
        {options.map((o) => (
          <li key={o.value} className="relative flex">
            {button(o)}
          </li>
        ))}
      </ol>
    );
  }
  return (
    <div role={kind === 'tab' ? 'tablist' : 'radiogroup'} aria-label={label} className={cls} style={style}>
      {pill}
      {options.map(button)}
    </div>
  );
}

/** Switch: 60 by 36, Mint when on, Rule when off, a white 28 knob. */
export function Switch({ on, onChange, labelledBy }: { on: boolean; onChange: (on: boolean) => void; labelledBy: string }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      aria-labelledby={labelledBy}
      onClick={() => onChange(!on)}
      className={`relative h-9 w-[60px] flex-none rounded-full transition-colors duration-[260ms] ${on ? 'bg-gtr-mint' : 'bg-gtr-rule'}`}
    >
      <span
        aria-hidden="true"
        className="absolute left-1 top-1 h-7 w-7 rounded-full bg-gtr-card shadow-[0_2px_0_#00000022] transition-transform duration-[260ms] ease-flick"
        style={{ transform: on ? 'translateX(24px)' : 'none' }}
      />
    </button>
  );
}

/** Status line: 13 Muted with a small stroke icon. For errors too: no red text. */
export function StatusLine({ children, className = '' }: { children: ReactNode; className?: string }) {
  return (
    <p role="status" className={`flex items-start gap-1.5 text-[13px] leading-[1.4] text-gtr-muted ${className}`}>
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="mt-px flex-none">
        <circle cx="12" cy="12" r="9" />
        <path d="M12 7.5v5.5M12 16.5v.01" />
      </svg>
      <span>{children}</span>
    </p>
  );
}

/** The bottom thumb zone, pushed to the foot of the screen: the primary (give it self-stretch) and a pill under it. */
export function BottomZone({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <div className={`mt-auto flex flex-col items-center gap-2 pt-6 ${className}`}>{children}</div>;
}
