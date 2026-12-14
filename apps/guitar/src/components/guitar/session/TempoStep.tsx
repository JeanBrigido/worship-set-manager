'use client';

import { keyName, parseKey } from '@wsm/theory';
import { useMemo } from 'react';
import { StepGuide, numberMarkup } from '@/components/guitar/course/StepGuide';
import { TempoClimb } from '@/components/guitar/tempo/TempoClimb';
import { loopTimeline, warmupDemo } from '@/lib/guitar/course/demo';
import type { TempoParams } from '@/lib/guitar/practice/plan';
import { type LadderRow, RUNG, START_BPM, changeName, tempoChange } from '@/lib/guitar/practice/tempo';

/** The session's tempo climb: one change, one rung up, one clean minute. */
export function TempoStep({ params, onUpdate }: { params: TempoParams; onUpdate: (r: { change: string; bpm: number; clean: boolean }) => void }) {
  const change = tempoChange(params.change);
  const demo = useMemo(() => (change ? warmupDemo(change, change.key) : null), [change]);
  if (!change || !demo) return null;
  const name = changeName(change);
  const row: LadderRow = {
    change,
    name,
    best: params.bpm > START_BPM ? params.bpm - RUNG : null,
    next: params.bpm,
    first: null,
    attempts: 0,
    lastTried: null,
  };
  return (
    <div>
      <h1 className="text-[30px] font-extrabold leading-[1.05] tracking-[-0.8px]">Tempo climb: {name}</h1>
      <StepGuide
        doText={`Change from ${numberMarkup(change.from)} to ${numberMarkup(change.to)} in ${keyName(parseKey(change.key)!, 'unicode')} on [[beat 1|beat1]], for one minute at ${params.bpm} [[bpm|bpm]]. A clean minute climbs a rung.`}
        why={
          params.eased
            ? 'This change got stuck a rung up, so tonight it’s slower. Clean at this speed builds it faster than pushing.'
            : 'Fast, clean changes are what let you keep up when a song moves. Small steps up, a few each week, get you there without tension.'
        }
        gotIt="A whole minute with no late or fumbled change."
        demo={demo}
        demoSeconds={loopTimeline(demo).seconds}
      />
      <div className="mt-6">
        <TempoClimb row={row} eased={params.eased} onResult={(clean, bpm) => onUpdate({ change: change.id, bpm, clean })} />
      </div>
    </div>
  );
}
