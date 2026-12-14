'use client';

import { useState } from 'react';
import { FretDrill, type FretMic } from '@/components/guitar/FretDrill';
import { ListeningPill } from '@/components/guitar/ListeningPill';
import { BackLink, Page, Tip } from '@/components/guitar/ui';
import { useWakeLock } from '@/lib/guitar/useWakeLock';

export function FretboardView() {
  const [mic, setMic] = useState<FretMic | null>(null);
  useWakeLock(true);
  return (
    <Page className="pb-10 pt-3">
      <div className="flex min-h-[52px] items-center justify-between">
        <BackLink href="/" label="Back to today" />
        <h1 className="font-display text-[22px] font-extrabold">Fretboard</h1>
        {mic?.mode === 'play' ? <ListeningPill on={mic.state === 'listening'} level={mic.level} /> : <span className="w-11" />}
      </div>
      <FretDrill playable onMic={setMic} />
      <div className="mt-8">
        <Tip lead="Why this matters.">
          Knowing where the notes are is what lets you find a chord, a fill or the 1 anywhere on the neck instead of only
          where the chart puts it.
        </Tip>
      </div>
    </Page>
  );
}
