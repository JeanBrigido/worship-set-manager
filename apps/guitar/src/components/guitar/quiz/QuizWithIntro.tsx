'use client';

import { type ReactNode, useEffect, useState } from 'react';
import { PillButton } from '@/components/guitar/ui';
import { introSeen, markIntroSeen } from '@/lib/guitar/practice/intros';
import type { QuizDrillId } from '@/lib/guitar/practice/quiz';
import { WALKTHROUGHS } from '@/lib/guitar/practice/tips';
import { DrillIntro } from './DrillIntro';
import { QuizDrill, type QuizResult } from './QuizDrill';

/**
 * A no-guitar drill that opens with its walkthrough the first time, and after
 * that goes straight to questions, with a link back to the walkthrough.
 * `aside` (a coach note) sits above the thumb zone in both modes.
 */
export function QuizWithIntro({
  drill,
  items,
  embedded = false,
  onResult,
  aside,
}: {
  drill: QuizDrillId;
  items?: readonly string[];
  embedded?: boolean;
  onResult?: (r: QuizResult) => void;
  aside?: ReactNode;
}) {
  const [mode, setMode] = useState<'loading' | 'intro' | 'drill'>('loading');
  const [hints, setHints] = useState(0);
  const [round, setRound] = useState(0);

  useEffect(() => setMode(introSeen(drill) ? 'drill' : 'intro'), [drill]);

  if (mode === 'loading') return <div className="h-[520px]" aria-busy="true" />;
  if (mode === 'intro') {
    return (
      <DrillIntro
        walk={WALKTHROUGHS[drill]}
        embedded={embedded}
        aside={aside}
        onStart={(withHints) => {
          markIntroSeen(drill);
          setHints(withHints ? 3 : 0);
          setRound((r) => r + 1);
          setMode('drill');
        }}
      />
    );
  }
  return (
    <QuizDrill
      key={round}
      drill={drill}
      items={items}
      hintsFirst={hints}
      embedded={embedded}
      onResult={onResult}
      aside={aside}
      footer={<PillButton onClick={() => setMode('intro')}>How it works</PillButton>}
    />
  );
}
