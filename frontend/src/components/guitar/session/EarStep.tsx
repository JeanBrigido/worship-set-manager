'use client';

import { parseKey } from '@wsm/theory';
import { useEffect, useState } from 'react';
import type { EarParams } from '@/lib/guitar/practice/plan';
import { readEarLevel } from '@/lib/guitar/practice/earLevels';
import { ChordDrill } from '../ear/ChordDrill';
import { Find1Drill } from '../ear/Find1Drill';

/**
 * The session's ear step: finding the 1 until that's solid (level 3), then
 * chord numbers on alternate days, so both keep moving.
 */
export function EarStep({ params, onUpdate }: { params: EarParams; onUpdate: (r: { answered: number; correct: number; key: string }) => void }) {
  const [drill, setDrill] = useState<'find1' | 'chords' | null>(null);
  const [tally, setTally] = useState({ answered: 0, correct: 0 });

  useEffect(() => {
    const day = Math.floor(Date.now() / 86_400_000);
    setDrill(readEarLevel('find1') >= 3 && day % 2 === 1 ? 'chords' : 'find1');
  }, []);

  const key = parseKey(params.key) ?? parseKey('G')!;
  const onAnswer = (correct: boolean, _level: number, k: string) => {
    const t = { answered: tally.answered + 1, correct: tally.correct + (correct ? 1 : 0) };
    setTally(t);
    onUpdate({ ...t, key: k });
  };

  if (!drill) return null;
  return (
    <div>
      <h1 className="text-[30px] font-extrabold leading-[1.05] tracking-[-0.8px]">{drill === 'find1' ? 'Find the 1' : 'Chord numbers'}</h1>
      {drill === 'find1' ? <Find1Drill startKey={key} onAnswer={onAnswer} /> : <ChordDrill startKey={key} onAnswer={onAnswer} />}
      <p className="mt-6 text-[15px] leading-normal text-gtr-text">
        <strong className="text-gtr-ink">Why this matters.</strong>{' '}
        {drill === 'find1'
          ? 'When there’s no chart, finding the 1 by ear is how you get your bearings. Everything else is counted from it.'
          : 'Hearing which number is coming lets you follow a leader who changes the plan.'}
      </p>
    </div>
  );
}
