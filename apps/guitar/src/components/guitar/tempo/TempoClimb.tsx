'use client';

import { useState } from 'react';
import { CleanMinutes } from '@/components/guitar/course/CleanMinutes';
import type { LadderRow } from '@/lib/guitar/practice/tempo';
import { RUNG } from '@/lib/guitar/practice/tempo';

/**
 * One climb on the tempo ladder: a minute of the change at the next rung.
 * Each answer is reported, clean or not, so the ladder keeps an honest record.
 */
export function TempoClimb({
  row,
  onResult,
  eased = false,
}: {
  row: LadderRow;
  onResult: (clean: boolean, bpm: number) => void;
  /** Slowed down to rebuild a stuck change: a clean minute builds it rather than climbing. */
  eased?: boolean;
}) {
  const [climbed, setClimbed] = useState(false);
  // Held from the start: saving a clean minute moves row.next on.
  const [bpm] = useState(row.next);
  const c = row.change;

  if (climbed) {
    return (
      <div className="gtr-fill rounded-2xl border-[1.5px] border-gtr-ink p-4" role="status">
        <p className="text-[20px] font-extrabold">{eased ? `Clean at ${bpm} bpm` : `Up a rung: ${bpm} bpm`}</p>
        <p className="mt-1 text-[15px] leading-normal text-gtr-text">
          {eased
            ? `That’s the change built back up. Next time the ladder tries its next rung again.`
            : `${row.name} is clean at ${bpm}. Next time it starts at ${bpm + RUNG}.`}
        </p>
      </div>
    );
  }

  return (
    <CleanMinutes
      key={`${c.id}-${bpm}`}
      songKey={c.key}
      numbers={[c.from, c.to]}
      bpm={bpm}
      need={1}
      startLabel={`Start the click at ${bpm} bpm`}
      onMinute={(clean) => onResult(clean, bpm)}
      onPassed={() => setClimbed(true)}
    />
  );
}
