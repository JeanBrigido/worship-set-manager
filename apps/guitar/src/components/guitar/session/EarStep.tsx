'use client';

import { parseKey } from '@wsm/theory';
import { useEffect, useState } from 'react';
import type { EarParams } from '@/lib/guitar/practice/plan';
import { readEarLevel } from '@/lib/guitar/practice/earLevels';
import { StepGuide } from '../course/StepGuide';
import { courseLesson } from '@/lib/guitar/course/course';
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
      {drill === 'find1' ? (
        <StepGuide
          doText="Play a round, listen to the chords, then pick the note that feels like home: [[the 1|one]]."
          why="When there’s no chart, finding the 1 by ear is how you get your bearings. Everything else is counted from it."
          gotIt="You find the 1 within a few seconds, most rounds."
          demo={courseLesson('hear-1')!.demo}
        />
      ) : (
        <StepGuide
          doText="Play a round of four chords, then name the number of the one that’s hidden. Follow the bass note."
          why="Hearing which number is coming lets you follow a leader who changes the plan."
          gotIt="You name the chord right most rounds without guessing."
          demo={courseLesson('four-chords')!.demo}
        />
      )}
      <div className="mt-4">{drill === 'find1' ? <Find1Drill startKey={key} onAnswer={onAnswer} /> : <ChordDrill startKey={key} onAnswer={onAnswer} />}</div>
    </div>
  );
}
