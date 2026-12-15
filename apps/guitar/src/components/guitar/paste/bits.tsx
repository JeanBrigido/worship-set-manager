'use client';

import { type Chord, type Key, chordToNumber, formatChord } from '@wsm/theory';
import type { ComponentProps, ReactNode } from 'react';
import { numberText } from '@/lib/guitar/pasteDraft';
import { NumberLabel } from '../Chart';
import { Pick } from '../Pick';

/** A chord's number as the rest of the app shows it: extensions raised, "5⁷" not "5(7)". */
export const Num = ({ chord, songKey }: { chord: Chord; songKey: Key }) => <NumberLabel chord={chordToNumber(chord, songKey)} />;

/** Celluloid buttons for the importer: 64 tall, primary in Gabarito 22. */
export const PRIMARY =
  'gtr-press flex h-16 w-full items-center justify-center rounded-btn bg-gtr-ink px-7 font-display text-[22px] font-extrabold text-white disabled:opacity-40';
export const SECONDARY =
  'gtr-press flex h-16 w-full items-center justify-center rounded-btn border-2 border-gtr-rule bg-gtr-card px-6 text-[15px] font-semibold text-gtr-ink disabled:opacity-40';
const PILL =
  'gtr-press inline-flex h-11 items-center gap-1.5 rounded-full border-2 border-gtr-rule bg-gtr-card px-3.5 text-[13px] font-semibold text-gtr-ink';

export function Primary(props: ComponentProps<'button'>) {
  return <button type="button" {...props} className={`${PRIMARY} ${props.className ?? ''}`} />;
}

export function Secondary(props: ComponentProps<'button'>) {
  return <button type="button" {...props} className={`${SECONDARY} ${props.className ?? ''}`} />;
}

export function Pill({ icon, children, ...props }: ComponentProps<'button'> & { icon?: ReactNode }) {
  return (
    <button type="button" {...props} className={`${PILL} ${props.className ?? ''}`}>
      {icon}
      {children}
    </button>
  );
}

export function Icon({ d, size = 16 }: { d: string; size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.4"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d={d} />
    </svg>
  );
}

export const PEN = 'M4 20h4L19 9l-4-4L4 16z';
export const PLUS = 'M12 5v14M5 12h14';
export const MINUS = 'M5 12h14';
export const PASTE = 'M8 4h8v3H8zM6 5.5H5v15h14v-15h-1';

/** "Look at this": amber and tilted, like an early or late mark. */
export const FlagPick = ({ size = 18 }: { size?: number }) => <Pick size={size} fill="amber" tilt="right" />;
/** Waiting to be named: a dashed outline, like a missed mark. */
export const UnsurePick = ({ size = 18 }: { size?: number }) => <Pick size={size} fill="none" dashed stroke="#615D77" />;
export const OkPick = ({ size = 18 }: { size?: number }) => <Pick size={size} fill="mint" mark="check" className="gtr-flick" />;

/** A chord with its number under it. Amber with a tilted pick when it needs a look. */
export function ChordTile({
  chord,
  songKey,
  flag = false,
  width = 56,
  onClick,
  pressed,
  label,
}: {
  chord: Chord;
  songKey: Key;
  flag?: boolean;
  width?: number;
  onClick?: () => void;
  pressed?: boolean;
  label?: string;
}) {
  const letter = formatChord(chord, 'unicode');
  const num = numberText(chord, songKey);
  const on = pressed === true;
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={pressed}
      aria-label={label ?? `${letter}, the ${num}${flag ? ', needs a look' : ''}`}
      style={{ minWidth: width }}
      className={`gtr-press relative inline-flex h-14 flex-col items-center justify-center gap-px rounded-btn px-2 ${
        on ? 'bg-gtr-ink text-white' : flag ? 'bg-gtr-amber text-gtr-ink' : 'bg-gtr-lining text-gtr-ink'
      }`}
    >
      <span className="font-display text-[18px] font-extrabold leading-none">{letter}</span>
      <span
        className={`font-display text-[15px] font-bold leading-none tabular-nums ${on ? 'text-white' : flag ? 'text-gtr-ink' : 'text-gtr-text'}`}
      >
        <Num chord={chord} songKey={songKey} />
      </span>
      {flag ? (
        <span className="absolute -right-1 -top-2">
          <FlagPick size={16} />
        </span>
      ) : null}
    </button>
  );
}

/** Coach-note callout: white, an amber edge, a bold lead word. */
export function Note({ lead, children, className = '' }: { lead: string; children: ReactNode; className?: string }) {
  return (
    <div
      className={`rounded-tile border-l-[6px] border-gtr-amber bg-gtr-card px-3.5 py-2.5 text-[15px] leading-snug text-gtr-text ${className}`}
    >
      <b className="font-semibold text-gtr-ink">{lead}</b> {children}
    </div>
  );
}

export const Label = ({ children, className = '' }: { children: ReactNode; className?: string }) => (
  <span className={`text-[13px] font-semibold text-gtr-muted ${className}`}>{children}</span>
);
