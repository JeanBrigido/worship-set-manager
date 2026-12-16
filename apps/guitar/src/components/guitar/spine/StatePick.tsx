'use client';

import { useId } from 'react';
import { CELLULOID, PICK_PATH, PICK_RATIO, PICK_VIEWBOX } from '@/lib/guitar/pick';
import type { EffectiveState } from '@/lib/guitar/spine/unlock';

const INK = '#1E1B2E';
const MUTED = '#615D77';

export const STATE_NAMES: Record<EffectiveState, string> = {
  locked: 'Locked',
  new: 'Not started',
  introduced: 'Introduced',
  practicing: 'Practicing',
  fluent: 'Fluent',
  mastered: 'Mastered',
};

/**
 * A skill's state as a pick, the same everywhere (Path map, skill page, Today,
 * debrief): locked is a dashed outline, introduced pearloid, practicing
 * pearloid with the lower half amber, fluent amber, mastered tortoise with a
 * check. Not started (open, never introduced) is a white pick.
 */
export function StatePick({ state, size = 26, label, number }: { state: EffectiveState; size?: number; label?: string; number?: string }) {
  const clip = useId();
  const locked = state === 'locked';
  const fill =
    state === 'fluent' ? CELLULOID.amber : state === 'mastered' ? CELLULOID.tortoise : state === 'introduced' || state === 'practicing' ? CELLULOID.pearloid : locked ? 'none' : '#FFFFFF';
  return (
    <svg
      width={size}
      height={Math.round(size * PICK_RATIO)}
      viewBox={PICK_VIEWBOX}
      className="flex-none overflow-visible"
      role={label ? 'img' : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
    >
      <defs>
        <clipPath id={clip}>
          <path d={PICK_PATH} />
        </clipPath>
      </defs>
      <path d={PICK_PATH} fill={fill} />
      {state === 'practicing' ? <rect x="0" y="55" width="100" height="56" fill={CELLULOID.amber} clipPath={`url(#${clip})`} /> : null}
      <path
        d={PICK_PATH}
        fill="none"
        stroke={locked ? MUTED : INK}
        strokeWidth={locked ? 7 : 6}
        strokeDasharray={locked ? '10 8' : undefined}
        strokeLinejoin="round"
      />
      {state === 'mastered' ? <path d="M30 44l14 14 26-28" fill="none" stroke="#FFFFFF" strokeWidth={10} strokeLinecap="round" strokeLinejoin="round" /> : null}
      {number ? (
        <text x="50" y="60" textAnchor="middle" fontFamily="Gabarito Variable, Gabarito, sans-serif" fontWeight={800} fontSize="44" fill={locked ? MUTED : state === 'mastered' ? '#FFFFFF' : INK}>
          {number}
        </text>
      ) : null}
    </svg>
  );
}

/** The five states in a row, for the Path legend and the skill page. */
export const STATE_ORDER: readonly EffectiveState[] = ['locked', 'introduced', 'practicing', 'fluent', 'mastered'];
