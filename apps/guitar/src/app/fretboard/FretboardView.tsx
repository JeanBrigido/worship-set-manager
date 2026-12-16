'use client';

import { useState } from 'react';
import { FretDrill, type FretMic } from '@/components/guitar/FretDrill';
import { ListeningPill } from '@/components/guitar/ListeningPill';
import { Header, Page, Tip } from '@/components/guitar/ui';
import { useWakeLock } from '@/lib/guitar/useWakeLock';

export function FretboardView() {
  const [mic, setMic] = useState<FretMic | null>(null);
  useWakeLock(true);
  return (
    <Page className="min-h-[100dvh] pb-5">
      <Header
        back="/"
        backLabel="Back to today"
        title="Fretboard"
        right={mic?.mode === 'play' ? <ListeningPill on={mic.state === 'listening'} level={mic.level} /> : undefined}
      />
      <div className="mt-3 flex flex-1 flex-col">
        <FretDrill
          playable
          onMic={setMic}
          aside={
            <Tip lead="Why this matters.">
              Knowing where the notes are is what lets you find a chord, a fill or the 1 anywhere on the neck instead of only where the chart puts it.
            </Tip>
          }
        />
      </div>
    </Page>
  );
}
