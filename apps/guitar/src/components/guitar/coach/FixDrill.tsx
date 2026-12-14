'use client';

import { FretDrill } from '@/components/guitar/FretDrill';
import { PairDrill } from '@/components/guitar/ear/PairDrill';
import { QuizDrill } from '@/components/guitar/quiz/QuizDrill';
import { TempoClimb } from '@/components/guitar/tempo/TempoClimb';
import type { WeakSpot } from '@/lib/guitar/practice/coach';
import { type LadderRow, RUNG, START_BPM, changeName, tempoChange } from '@/lib/guitar/practice/tempo';

export interface FixAnswer {
  correct: boolean;
  label: string;
}

/**
 * The drill that fixes a weak spot: the same drill as always, narrowed to the
 * items you miss, with hints on for the first few.
 */
export function FixDrill({
  spot,
  onAnswer,
  onTempo,
}: {
  spot: WeakSpot;
  onAnswer?: (a: FixAnswer) => void;
  onTempo?: (r: { change: string; bpm: number; clean: boolean }) => void;
}) {
  switch (spot.area) {
    case 'fret':
      return <FretDrill embedded items={spot.items} onResult={(r) => onAnswer?.({ correct: r.correct, label: r.label })} />;
    case 'keys':
    case 'capo':
      return <QuizDrill embedded drill={spot.area} items={spot.items} hintsFirst={3} onResult={(r) => onAnswer?.({ correct: r.correct, label: r.label })} />;
    case 'ear':
      return <PairDrill pair={spot.pair!} onAnswer={(correct, label) => onAnswer?.({ correct, label })} />;
    case 'tempo': {
      const change = tempoChange(spot.change!);
      if (!change) return null;
      const bpm = spot.bpm ?? START_BPM;
      const row: LadderRow = { change, name: changeName(change), best: bpm > START_BPM ? bpm - RUNG : null, next: bpm, first: null, attempts: 0, lastTried: null };
      return <TempoClimb row={row} eased onResult={(clean, b) => onTempo?.({ change: change.id, bpm: b, clean })} />;
    }
  }
}
