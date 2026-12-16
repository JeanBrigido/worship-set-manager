'use client';

import { type ReactNode, useId } from 'react';
import { CELLULOID, type Celluloid, DARK_PICKS, PICK_PATH, PICK_RATIO, PICK_VIEWBOX, fillTop, pickStill, streakLabel, streakPicks } from '@/lib/guitar/pick';

const INK = '#1E1B2E';
const MUTED = '#615D77';
const DARK = DARK_PICKS;

type Judgment = 'hit' | 'early' | 'late' | 'miss';

/**
 * One pick. Shape carries meaning before color does: upright is a hit, tilted is
 * early (left) or late (right), a dashed outline is a miss or a locked item.
 */
export function Pick({
  size = 40,
  fill,
  outline = true,
  dashed = false,
  tilt,
  mark,
  stroke: strokeColor,
  className = '',
  label,
}: {
  /** Width in px. */
  size?: number;
  fill?: Celluloid | 'none' | 'soft' | 'card';
  outline?: boolean;
  dashed?: boolean;
  tilt?: 'left' | 'right';
  mark?: 'check' | 'cross';
  /** Outline color; ink by default, muted when dashed. */
  stroke?: string;
  className?: string;
  /** Accessible name. Without one the pick is decorative. */
  label?: string;
}) {
  const color = fill === 'none' || fill === undefined ? 'none' : fill === 'soft' ? '#EEEAF3' : fill === 'card' ? '#FFFFFF' : CELLULOID[fill];
  const stroke = strokeColor ?? (dashed ? MUTED : INK);
  return (
    <svg
      width={size}
      height={Math.round(size * PICK_RATIO)}
      viewBox={PICK_VIEWBOX}
      className={`flex-none overflow-visible ${tilt === 'left' ? 'gtr-tilt-l' : tilt === 'right' ? 'gtr-tilt-r' : ''} ${className}`}
      role={label ? 'img' : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
    >
      <path
        d={PICK_PATH}
        fill={color}
        stroke={outline || dashed ? stroke : 'none'}
        strokeWidth={dashed ? 7 : 6}
        strokeDasharray={dashed ? '12 9' : undefined}
        strokeLinejoin="round"
      />
      {mark === 'check' ? (
        <path d="M30 44l14 14 26-28" fill="none" stroke={fill && DARK.has(fill as Celluloid) ? '#FFF6E8' : INK} strokeWidth={10} strokeLinecap="round" strokeLinejoin="round" />
      ) : null}
      {mark === 'cross' ? <path d="M34 28l32 32M66 28L34 60" fill="none" stroke={MUTED} strokeWidth={9} strokeLinecap="round" /> : null}
    </svg>
  );
}

/** The pick for a play-along or check judgment. */
export function JudgmentPick({ kind, size = 40 }: { kind: Judgment; size?: number }) {
  if (kind === 'hit') return <Pick size={size} fill="mint" mark="check" className="gtr-flick" />;
  if (kind === 'miss') return <Pick size={size} fill="soft" dashed mark="cross" />;
  return <Pick size={size} fill="amber" tilt={kind === 'early' ? 'left' : 'right'} />;
}

/**
 * XP as a pick filling with celluloid from the tip up. Children sit on the wide
 * upper half, usually the level number.
 */
export function PickMeter({
  value,
  size = 64,
  fill = 'amber',
  label,
  children,
}: {
  /** 0 to 1. */
  value: number;
  size?: number;
  fill?: Celluloid;
  label: string;
  children?: ReactNode;
}) {
  const id = useId().replace(/:/g, '');
  const top = fillTop(value);
  return (
    <span role="img" aria-label={label} className="relative inline-flex flex-none" style={{ width: size, height: Math.round(size * PICK_RATIO) }}>
      <svg width="100%" height="100%" viewBox={PICK_VIEWBOX} aria-hidden="true" className="overflow-visible">
        <defs>
          <clipPath id={`pm${id}`}>
            <path d={PICK_PATH} />
          </clipPath>
        </defs>
        <path d={PICK_PATH} fill="#FFFFFF" />
        {/* The clip sits on a still group, so only the celluloid moves inside the outline. */}
        <g clipPath={`url(#pm${id})`}>
          <rect x="0" y="0" width="100" height="110" fill={CELLULOID[fill]} className="gtr-meter" style={{ transform: `translateY(${top}px)` }} />
        </g>
        <path d={PICK_PATH} fill="none" stroke={INK} strokeWidth={5} strokeLinejoin="round" />
      </svg>
      {children !== undefined ? (
        <span
          aria-hidden="true"
          className="absolute inset-x-0 flex items-center justify-center font-display font-black leading-none"
          style={{ top: size * 0.1, height: size * 0.46, fontSize: size * 0.42, color: DARK.has(fill) && value >= 0.5 ? '#FFF6E8' : INK }}
        >
          {children}
        </span>
      ) : null}
    </span>
  );
}

/** A streak as picks in a row: a filled pick per practiced day, an outline for a missed one. */
export function PickStreak({ days, max = 10, size = 22 }: { days: readonly boolean[]; max?: number; size?: number }) {
  const picks = streakPicks(days, max);
  return (
    <span role="img" aria-label={streakLabel(days)} className="flex items-center gap-1">
      {picks.map((p, i) => (
        <Pick
          key={p.key}
          size={size}
          fill={p.practiced ? (i === picks.length - 1 ? 'cherry' : 'amber') : 'none'}
          dashed={!p.practiced}
        />
      ))}
    </span>
  );
}

/** A rendered celluloid pick you keep. Locked badges are grayed and say so. */
export function PickBadge({
  kind,
  name,
  sub,
  locked = false,
  size = 96,
}: {
  kind: Celluloid;
  name: string;
  sub?: string;
  locked?: boolean;
  size?: number;
}) {
  return (
    <figure className="m-0 flex flex-col items-center text-center">
      {/* eslint-disable-next-line @next/next/no-img-element -- static, precached render */}
      <img
        src={pickStill(kind)}
        alt=""
        width={size}
        height={size}
        className={`gtr-render ${locked ? 'opacity-35 grayscale' : ''}`}
      />
      <figcaption className="mt-1.5">
        <span className="block text-[15px] font-semibold text-gtr-ink">{name}</span>
        <span className="block text-[13px] text-gtr-muted">{locked ? 'Locked' : sub}</span>
      </figcaption>
    </figure>
  );
}
