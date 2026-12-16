'use client';

import { useState } from 'react';
import { CleanMinutes, type HeardMinute } from '@/components/guitar/course/CleanMinutes';
import { Pick } from '@/components/guitar/Pick';
import { ChangeStrip, LandingRuler } from '@/components/guitar/listen/ChangeStrip';
import type { LadderRow } from '@/lib/guitar/practice/tempo';
import { RUNG } from '@/lib/guitar/practice/tempo';
import { ON_TIME_MS } from '@/lib/listen/barGrade';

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
  const [climbed, setClimbed] = useState<{ heard?: HeardMinute } | null>(null);
  // Held from the start: saving a clean minute moves row.next on.
  const [bpm] = useState(row.next);
  const c = row.change;

  if (climbed) {
    const h = climbed.heard;
    const title = eased ? `Clean at ${bpm} bpm` : `Up a rung: ${bpm} bpm`;
    const next = eased ? 'Next time the ladder tries its next rung again.' : `Next time it starts at ${bpm + RUNG}.`;
    if (!h) {
      return (
        <div className="flex items-start gap-3 rounded-tile bg-gtr-card p-4" role="status">
          <Pick size={40} fill="mint" mark="check" className="gtr-flick" />
          <div className="min-w-0">
            <p className="font-display text-[22px] font-extrabold leading-[1.15]">{title}</p>
            <p className="mt-1 text-[15px] leading-normal text-gtr-text">
              {eased ? `That’s the change built back up. ${next}` : `${row.name} is clean at ${bpm}. ${next}`}
            </p>
          </div>
        </div>
      );
    }
    const s = h.summary;
    const median = [...h.offsets].sort((a, b) => a - b)[Math.floor(h.offsets.length / 2)] ?? 0;
    return (
      <div role="status">
        <div className="flex items-start gap-3">
          <Pick size={40} fill="mint" mark="check" className="gtr-flick" />
          <div className="min-w-0">
            <div className="font-display text-[30px] font-extrabold leading-[1.1]">{title}</div>
            <div className="mt-1 text-[15px] leading-[1.45] text-gtr-text">
              {s.ok === s.bars ? `All ${s.bars} changes landed.` : `${s.ok} of ${s.bars} changes landed.`} {next}
            </div>
          </div>
        </div>
        <div className="mt-4">
          <ChangeStrip marks={h.marks} chords={h.chords} title={`Minute at ${bpm} bpm`} sub={`${s.ok} of ${s.bars}`} label={`${s.ok} of ${s.bars} changes landed`} stagger />
        </div>
        {h.offsets.length >= 3 ? (
          <div className="mt-3 rounded-tile bg-gtr-card p-4">
            <div className="text-[13px] font-semibold text-gtr-muted">Where your changes landed</div>
            <div className="mt-2.5">
              <LandingRuler offsets={h.offsets} windowMs={ON_TIME_MS} />
            </div>
            <p className="mt-2 text-[15px] leading-[1.45] text-gtr-text">{landingNote(median)}</p>
          </div>
        ) : null}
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
      onPassed={(heard) => setClimbed({ heard })}
    />
  );
}

/** What the middle of the landings says about your feel. */
export function landingNote(medianMs: number): string {
  const ms = Math.round(Math.abs(medianMs) / 5) * 5;
  if (ms < 10) return `Most land right on the click. Anything inside ${ON_TIME_MS} ms counts as on time.`;
  return `Most land about ${ms} ms ${medianMs < 0 ? 'before' : 'after'} the click. That’s on time: anything inside ${ON_TIME_MS} counts.`;
}
