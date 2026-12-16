'use client';

import { CHORD_LEVELS, SPONTANEOUS_FROM_LEVEL, parseKey } from '@wsm/theory';
import { useRouter, useSearchParams } from 'next/navigation';
import { useEffect, useState } from 'react';
import { ChordDrill } from '@/components/guitar/ear/ChordDrill';
import { Find1Drill } from '@/components/guitar/ear/Find1Drill';
import { KeyDrill } from '@/components/guitar/ear/KeyDrill';
import { SlideGroup } from '@/components/guitar/quiz/kit';
import { Header, ListCard, ListRow, Page, Tip } from '@/components/guitar/ui';
import { type EarDrillId, addToTally, emptyTally, readEarLevel } from '@/lib/guitar/practice/earLevels';
import { usePracticeRecorder } from '@/lib/guitar/practice/log';
import { useWakeLock } from '@/lib/guitar/useWakeLock';

type Tab = 'find1' | 'chords' | 'key';

const TABS: Array<{ id: Tab; label: string }> = [
  { id: 'find1', label: 'Find the 1' },
  { id: 'chords', label: 'Chord numbers' },
  { id: 'key', label: 'Name the key' },
];

const WHY: Record<Tab, string> = {
  find1: 'When there’s no chart, finding the 1 by ear is how you get your bearings. Everything else is counted from it.',
  chords: 'Most worship songs use the same handful of numbers. Hearing which one is coming lets you follow a leader who changes the plan.',
  key: 'When someone starts a song you didn’t rehearse, you have a few seconds to find the key. This is that moment, practiced.',
};

export function EarView() {
  const params = useSearchParams();
  const router = useRouter();
  const tab = (TABS.find((t) => t.id === params.get('drill'))?.id ?? 'find1') as Tab;
  const [tally, setTally] = useState(emptyTally);
  const recorder = usePracticeRecorder('ear');
  useWakeLock(true);

  const onAnswer = (id: EarDrillId) => (correct: boolean, level: number, key: string) => {
    const t = addToTally(tally, id, correct, level);
    setTally(t);
    recorder.activity();
    recorder.setDetails({ ...t, key });
  };

  const [chordLevel, setChordLevel] = useState(1);
  useEffect(() => setChordLevel(readEarLevel('chords')), [tally]);
  const ready = chordLevel >= SPONTANEOUS_FROM_LEVEL;
  const startKey = parseKey('G')!;

  const aside = (
    <>
      <Tip lead="Why this matters.">{WHY[tab]}</Tip>
      <ListCard className="mt-3">
        <ListRow
          href="/spontaneous"
          title="Spontaneous worship drill"
          sub={ready ? 'Ready when you are' : `Best from chord numbers level ${SPONTANEOUS_FROM_LEVEL} of ${CHORD_LEVELS.length}`}
          last
        />
      </ListCard>
    </>
  );

  return (
    <Page className="min-h-[100dvh] pb-5">
      <Header
        back="/"
        backLabel="Back to today"
        title="Ear training"
        right={
          <span className="text-[13px] tabular-nums text-gtr-muted" aria-live="polite">
            {tally.answered ? `${tally.correct} of ${tally.answered}` : ''}
          </span>
        }
      />

      <SlideGroup
        label="Drill"
        kind="tab"
        className="mt-3"
        textClass="text-[14px]"
        value={tab}
        onChange={(id) => router.replace(`/ear?drill=${id}`, { scroll: false })}
        options={TABS.map((t) => ({ value: t.id, label: t.label }))}
      />

      <div role="tabpanel" aria-label={TABS.find((t) => t.id === tab)!.label} className="mt-3 flex flex-1 flex-col">
        {tab === 'find1' ? <Find1Drill key="find1" startKey={startKey} onAnswer={onAnswer('find1')} aside={aside} /> : null}
        {tab === 'chords' ? <ChordDrill key="chords" startKey={startKey} onAnswer={onAnswer('chords')} aside={aside} /> : null}
        {tab === 'key' ? <KeyDrill key="key" onAnswer={onAnswer('key')} aside={aside} /> : null}
      </div>
    </Page>
  );
}
