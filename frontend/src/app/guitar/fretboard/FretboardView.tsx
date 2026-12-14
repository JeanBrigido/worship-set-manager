'use client';

import { useState } from 'react';
import { FretDrill } from '@/components/guitar/FretDrill';
import { BackLink, Page, Tip } from '@/components/guitar/ui';
import { useWakeLock } from '@/lib/guitar/useWakeLock';

export function FretboardView() {
  const [streak, setStreak] = useState(0);
  useWakeLock(true);
  return (
    <Page className="pb-10 pt-5">
      <div className="flex items-center justify-between">
        <BackLink href="/guitar" label="Back to today" />
        <h1 className="text-[15px] font-bold">Fretboard</h1>
        <span className="whitespace-nowrap text-right text-sm font-semibold" aria-live="polite">
          {streak} in a row
        </span>
      </div>
      <FretDrill onStreak={setStreak} />
      <div className="mt-8">
        <Tip lead="Why this matters.">
          Knowing where the notes are is what lets you find a chord, a fill or the 1 anywhere on the neck instead of only
          where the chart puts it.
        </Tip>
      </div>
    </Page>
  );
}
