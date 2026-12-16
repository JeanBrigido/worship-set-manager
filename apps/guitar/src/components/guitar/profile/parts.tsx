'use client';

import { type ReactNode, useEffect, useState } from 'react';
import type { BadgeGlyph, BadgeState } from '@/lib/guitar/practice/badges';
import { CELLULOID, type Celluloid, DARK_PICKS, LEVEL_PICKS, PICK_PATH, PICK_RATIO, PICK_VIEWBOX } from '@/lib/guitar/pick';
import { type SyncStatus, onSyncStatus, syncStatus } from '@/lib/guitar/sync';

const INK = '#1E1B2E';
const CREAM = '#FFF6E8';
const LOCKED = '#8E89A3';

/** The mark inside a badge pick, drawn on the wide upper half. */
function Glyph({ glyph, c }: { glyph: BadgeGlyph; c: string }) {
  const line = { fill: 'none', stroke: c, strokeWidth: 7, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const };
  const text = (t: string, size: number) => (
    <text x="50" y="54" textAnchor="middle" fontFamily="Gabarito Variable, Gabarito, sans-serif" fontWeight={900} fontSize={size} fill={c}>
      {t}
    </text>
  );
  switch (glyph) {
    case 'first':
      return (
        <>
          <path {...line} d="M35 40a15 15 0 1 1 30 0c0 7-5 9-7 13s-2 9-9 9" />
          <path {...line} d="M43 40a7 7 0 0 1 14 0" />
        </>
      );
    case 'hundred':
      return text('100', 25);
    case 'minute':
      return (
        <>
          <circle cx="50" cy="42" r="17" {...line} />
          <path {...line} d="M50 32v10l7 5" />
        </>
      );
    case 'run':
      return <path {...line} d="M30 58l12-12 10 8 18-22" />;
    case 'three':
      return <path {...line} strokeWidth={8} d="M35 44l9 9 21-24" />;
    case 'set':
      return <path {...line} d="M33 28h34M33 42h34M33 56h22" />;
    case 'fast':
      return <path d="M56 22L38 48h14l-4 22 18-28H52z" fill={c} />;
    case 'streak':
      return <path d="M50 20c8 10 16 16 16 28a16 16 0 0 1-32 0c0-7 4-11 7-14 0 6 3 9 6 9-2-9 0-16 3-23z" fill={c} />;
    case 'month':
      return text('30', 30);
    case 'goal':
      return (
        <>
          <rect x="31" y="26" width="38" height="34" rx="6" {...line} />
          <path {...line} d="M40 44l7 7 13-14" />
        </>
      );
    case 'xp':
      return text('1K', 28);
    case 'xp10':
      return text('10K', 23);
  }
}

/** A badge: a celluloid pick with its mark, or a dashed outline while locked. */
export function BadgePick({
  badge,
  size = 48,
  locked,
  className = '',
}: {
  badge: Pick<BadgeState, 'glyph' | 'color'>;
  size?: number;
  locked?: boolean;
  className?: string;
}) {
  const c = locked ? LOCKED : DARK_PICKS.has(badge.color) ? CREAM : INK;
  return (
    <svg
      width={size}
      height={Math.round(size * PICK_RATIO)}
      viewBox={PICK_VIEWBOX}
      aria-hidden="true"
      className={`flex-none overflow-visible ${className}`}
    >
      {locked ? (
        <path d={PICK_PATH} fill="none" stroke={LOCKED} strokeWidth={6} strokeDasharray="12 9" strokeLinejoin="round" />
      ) : (
        <path d={PICK_PATH} fill={CELLULOID[badge.color]} stroke={INK} strokeWidth={6} strokeLinejoin="round" />
      )}
      <g opacity={locked ? 0.5 : 1}>
        <Glyph glyph={badge.glyph} c={c} />
      </g>
    </svg>
  );
}

/** A level's pick with its number; dashed until the level is done. */
export function LevelPick({ n, earned, size = 36 }: { n: number; earned: boolean; size?: number }) {
  const color: Celluloid = LEVEL_PICKS[n - 1] ?? 'amber';
  const num = earned ? (DARK_PICKS.has(color) ? CREAM : INK) : LOCKED;
  return (
    <span className="relative inline-flex flex-none" style={{ width: size, height: Math.round(size * PICK_RATIO) }}>
      <svg width="100%" height="100%" viewBox={PICK_VIEWBOX} aria-hidden="true" className="overflow-visible">
        {earned ? (
          <path d={PICK_PATH} fill={CELLULOID[color]} stroke={INK} strokeWidth={6} strokeLinejoin="round" />
        ) : (
          <path d={PICK_PATH} fill="none" stroke={LOCKED} strokeWidth={7} strokeDasharray="12 9" strokeLinejoin="round" />
        )}
      </svg>
      <span
        aria-hidden="true"
        className="absolute inset-x-0 flex items-center justify-center font-display font-black leading-none"
        style={{ top: size * 0.08, height: size * 0.5, fontSize: size * 0.42, color: num }}
      >
        {n}
      </span>
    </span>
  );
}

/** Mint while saved to the account, amber while it can't be. */
export const syncDot = (s: SyncStatus) => (s === 'offline' || s === 'error' ? '#E0942F' : '#33BFA0');

/** The signed-in person's initial in an ink circle, with the sync dot. */
export function Avatar({
  name,
  size = 40,
  sync,
  tone = 'ink',
}: {
  name: string | null | undefined;
  size?: number;
  sync?: SyncStatus;
  /** Ink with a white letter, or a white disc with an ink letter. */
  tone?: 'ink' | 'card';
}) {
  const initial = (name?.trim()[0] ?? '?').toUpperCase();
  return (
    <span
      className={`relative inline-flex flex-none items-center justify-center rounded-full font-display ${tone === 'ink' ? 'bg-gtr-ink font-black text-white' : 'bg-gtr-card font-extrabold text-gtr-ink'}`}
      style={{ width: size, height: size, fontSize: size * 0.45 }}
    >
      {initial}
      {sync ? (
        <span
          className="absolute rounded-full shadow-[0_0_0_2.5px_#EEEAF3]"
          style={{ right: -1, bottom: -1, width: size * 0.32, height: size * 0.32, background: syncDot(sync) }}
        />
      ) : null}
    </span>
  );
}

/** "Dec 9" */
export const badgeDate = (at: number) => new Date(at).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });

/** A white group of rows, as on the profile. */
export function Rows({ children }: { children: ReactNode }) {
  return <div className="rounded-[22px] bg-gtr-card px-3.5">{children}</div>;
}

/** The sync status, kept current. */
export function useSyncStatus(): SyncStatus {
  const [s, setS] = useState<SyncStatus>('idle');
  useEffect(() => {
    setS(syncStatus());
    return onSyncStatus(setS);
  }, []);
  return s;
}
