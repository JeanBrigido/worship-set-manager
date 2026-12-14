'use client';

import { CHORD_LEVELS, SPONTANEOUS_FROM_LEVEL, parseKey } from '@wsm/theory';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useEffect, useState } from 'react';
import { ChordDrill } from '@/components/guitar/ear/ChordDrill';
import { Find1Drill } from '@/components/guitar/ear/Find1Drill';
import { KeyDrill } from '@/components/guitar/ear/KeyDrill';
import { BackLink, Page, Tip } from '@/components/guitar/ui';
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

  return (
    <Page className="pb-10 pt-5">
      <div className="flex items-center justify-between">
        <BackLink href="/guitar" label="Back to today" />
        <h1 className="text-[15px] font-bold">Ear training</h1>
        <span className="min-w-[44px] text-right text-sm text-gtr-muted" aria-live="polite">
          {tally.answered ? `${tally.correct} of ${tally.answered}` : ''}
        </span>
      </div>

      <div role="tablist" aria-label="Drill" className="mt-2.5 flex gap-[22px] border-b border-gtr-rule">
        {TABS.map((t) => {
          const on = t.id === tab;
          return (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={on}
              onClick={() => router.replace(`/guitar/ear?drill=${t.id}`, { scroll: false })}
              className={`h-11 text-[15px] ${on ? 'font-extrabold text-gtr-ink shadow-[inset_0_-3px_0_#2C46F0]' : 'font-semibold text-gtr-muted'}`}
            >
              {t.label}
            </button>
          );
        })}
      </div>

      <div role="tabpanel">
        {tab === 'find1' ? <Find1Drill key="find1" startKey={startKey} onAnswer={onAnswer('find1')} /> : null}
        {tab === 'chords' ? <ChordDrill key="chords" startKey={startKey} onAnswer={onAnswer('chords')} /> : null}
        {tab === 'key' ? <KeyDrill key="key" onAnswer={onAnswer('key')} /> : null}
      </div>

      <div className="mt-8">
        <Tip lead="Why this matters.">{WHY[tab]}</Tip>
      </div>

      <Link href="/guitar/spontaneous" className="mt-6 flex min-h-[56px] items-center justify-between gap-3 border-t border-gtr-rule text-[15px] font-bold text-gtr-ink">
        Spontaneous worship drill
        <span className="text-right text-[13px] font-medium text-gtr-muted">
          {ready ? 'Ready when you are' : `Best from chord numbers level ${SPONTANEOUS_FROM_LEVEL} of ${CHORD_LEVELS.length}`}
        </span>
      </Link>
    </Page>
  );
}
