'use client';

import { useId } from 'react';
import { StatePick } from '@/components/guitar/spine/StatePick';
import { CELLULOID, PICK_PATH, PICK_RATIO, PICK_VIEWBOX } from '@/lib/guitar/pick';
import type { SongState } from '@/lib/guitar/sunday/types';

const INK = '#1E1B2E';
const MUTED = '#615D77';

/**
 * A check's mark as a pick: done is amber with an ink check, partial is
 * pearloid half amber, current is pearloid (the one being asked), to do is a
 * dashed white outline.
 */
export function MarkPick({ kind, size = 24, label }: { kind: 'done' | 'partial' | 'current' | 'todo'; size?: number; label?: string }) {
  const clip = useId();
  const fill = kind === 'done' ? CELLULOID.amber : kind === 'todo' ? '#FFFFFF' : CELLULOID.pearloid;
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
      {kind === 'partial' ? <rect x="0" y="55" width="100" height="56" fill={CELLULOID.amber} clipPath={`url(#${clip})`} /> : null}
      <path
        d={PICK_PATH}
        fill="none"
        stroke={kind === 'todo' ? MUTED : INK}
        strokeWidth={kind === 'todo' ? 8 : 6}
        strokeDasharray={kind === 'todo' ? '12 9' : undefined}
        strokeLinejoin="round"
      />
      {kind === 'done' ? <path d="M30 46l14 14 26-28" fill="none" stroke={INK} strokeWidth={12} strokeLinecap="round" strokeLinejoin="round" /> : null}
    </svg>
  );
}

const SONG_PICK = { mastered: 'mastered', ready: 'fluent', practicing: 'practicing', new: 'introduced', missing: 'locked' } as const;
const SONG_NAMES: Record<SongState, string> = { mastered: 'Mastered', ready: 'Ready', practicing: 'Practicing', new: 'Not started', missing: 'Not in your songs' };

/** A Sunday song's state as the same picks skills use: ready is amber, mastered tortoise. */
export function SongPick({ state, size = 24 }: { state: SongState; size?: number }) {
  return <StatePick state={SONG_PICK[state]} size={size} label={SONG_NAMES[state]} />;
}
