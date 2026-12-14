'use client';

import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { FixDrill } from '@/components/guitar/coach/FixDrill';
import { FretStringMap } from '@/components/guitar/coach/FretStringMap';
import { TrickSteps } from '@/components/guitar/coach/TrickSteps';
import { BackLink, Page, PrimaryButton, PrimaryLink } from '@/components/guitar/ui';
import type { WeakSpot } from '@/lib/guitar/practice/coach';
import { usePracticeRecorder } from '@/lib/guitar/practice/log';
import { listText } from '@/lib/guitar/practice/quiz';
import type { StepResult } from '@/lib/guitar/practice/signals';
import { AREA_NAMES, trickFor, whyItMatters } from '@/lib/guitar/practice/tips';
import { useCoach } from '@/lib/guitar/practice/useCoach';
import { useWakeLock } from '@/lib/guitar/useWakeLock';

const FIX_SECONDS = 180;

const FIX_NOTES: Record<WeakSpot['area'], string> = {
  fret: 'Just these notes, with a hint whenever you want one. No guitar needed.',
  keys: 'Just these keys, with hints on for the first three. No guitar needed.',
  capo: 'Just these, with hints on for the first three. No guitar needed.',
  ear: 'Just these two chords, with a listening tip after every miss. Headphones help.',
  tempo: 'One minute of the change at the slower tempo, with the click.',
};
const clock = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;

/** One weak spot: what the coach noticed, why it matters, the trick, then a three-minute fix. */
export function FixView() {
  const params = useSearchParams();
  const id = params?.get('id') ?? '';
  const coach = useCoach();
  // Held from the first look: fixing the spot changes the coach's list.
  const [spot, setSpot] = useState<WeakSpot | null | undefined>(undefined);
  const [step, setStep] = useState(0);
  const [phase, setPhase] = useState<'look' | 'fix' | 'done'>('look');
  const [left, setLeft] = useState(FIX_SECONDS);
  const [result, setResult] = useState<StepResult | null>(null);
  const recorder = usePracticeRecorder('session');
  const resultRef = useRef<StepResult | null>(null);

  useWakeLock(phase === 'fix');

  useEffect(() => {
    if (coach.ready && spot === undefined) setSpot(coach.spots.find((s) => s.id === id) ?? null);
  }, [coach.ready, coach.spots, id, spot]);

  useEffect(() => {
    if (phase !== 'fix') return;
    const t = setInterval(() => {
      if (document.visibilityState === 'visible') setLeft((l) => Math.max(0, l - 1));
    }, 1000);
    return () => clearInterval(t);
  }, [phase]);

  if (spot === undefined) return <Page className="pt-8">{null}</Page>;

  if (spot === null) {
    return (
      <Page className="pb-10 pt-5">
        <BackLink href="/guitar" label="Back to today" />
        <h1 className="mt-2 text-[34px] font-extrabold leading-[1.05] tracking-[-1px]">Nothing to fix here now.</h1>
        <p className="mt-3 text-base leading-normal text-gtr-text">This one isn’t on your list any more: recent practice says it’s fine. Today shows what to work on next.</p>
        <PrimaryLink href="/guitar" className="mt-6">
          Back to today
        </PrimaryLink>
      </Page>
    );
  }

  const steps = trickFor(spot);
  const area = AREA_NAMES[spot.area].name;

  const save = (patch: Partial<StepResult>) => {
    const prev = resultRef.current ?? { kind: 'fix' as const, seconds: 0, spot: spot.id, area: spot.area };
    const next = { ...prev, ...patch, seconds: FIX_SECONDS - left };
    resultRef.current = next;
    setResult(next);
    recorder.setDetails({ minutes: 3, steps: [next] });
  };

  const onAnswer = (a: { correct: boolean; label: string }) => {
    const r = resultRef.current;
    save({
      answered: (r?.answered ?? 0) + 1,
      correct: (r?.correct ?? 0) + (a.correct ? 1 : 0),
      missed: a.correct ? r?.missed : [...(r?.missed ?? []), a.label].slice(-6),
    });
  };

  const finish = () => {
    save({});
    recorder.setRunning(false);
    setPhase('done');
  };

  if (phase === 'done') {
    const r = result;
    const missed = Array.from(new Set(r?.missed ?? [])).slice(0, 3);
    return (
      <Page className="pb-10 pt-8">
        <h1 className="text-[36px] font-extrabold leading-[1.05] tracking-[-1px]">
          {r?.answered ? `${r.correct} of ${r.answered} right.` : r?.clean ? 'Clean.' : 'Done.'}
        </h1>
        <p className="mt-3 text-base leading-normal text-gtr-text">
          Before: {spot.why.charAt(0).toLowerCase()}
          {spot.why.slice(1)}
        </p>
        {missed.length ? <p className="mt-2 text-base leading-normal text-gtr-text">Still missing {listText(missed)}. {missed.length > 1 ? 'Those come' : 'It comes'} back first next time.</p> : null}
        <p className="mt-2 text-base leading-normal text-gtr-text">Saved to your log. Today’s list updates as the stats do.</p>
        <PrimaryLink href="/guitar" className="mt-7">
          Back to today
        </PrimaryLink>
        <button
          type="button"
          onClick={() => {
            resultRef.current = null;
            setResult(null);
            setLeft(FIX_SECONDS);
            setPhase('fix');
            recorder.setRunning(true);
          }}
          className="mx-auto mt-2 flex h-11 items-center text-[15px] font-semibold text-gtr-text"
        >
          Three more minutes
        </button>
      </Page>
    );
  }

  if (phase === 'fix') {
    return (
      <Page className="pb-10 pt-5">
        <div className="flex items-center justify-between">
          <button type="button" onClick={finish} aria-label="Finish" className="-ml-2.5 flex h-11 w-11 items-center justify-center">
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true">
              <path d="M6 6l12 12M18 6L6 18" />
            </svg>
          </button>
          <span className="truncate px-2 text-[15px] font-bold">{spot.title}</span>
          <span className="text-sm tabular-nums text-gtr-muted">{clock(left)}</span>
        </div>
        <div className="mt-4">
          <FixDrill spot={spot} onAnswer={onAnswer} onTempo={(t) => save({ change: t.change, bpm: t.bpm, clean: t.clean })} />
        </div>
        <div className="mt-8">
          {left === 0 ? <p className="mb-2 text-center text-sm font-semibold text-gtr-cobalt">Three minutes. Finish when you’re ready.</p> : null}
          <PrimaryButton className="w-full" onClick={finish}>
            Done
          </PrimaryButton>
        </div>
      </Page>
    );
  }

  return (
    <Page className="pb-10 pt-5">
      <BackLink href="/guitar" label="Back to today" />
      <p className="mt-1 text-[15px] text-gtr-muted">{area} weak spot</p>
      <h1 className="mt-1 text-[34px] font-extrabold leading-[1.05] tracking-[-1px]">{spot.title}</h1>

      <h2 className="mt-6 text-[17px] font-extrabold">What I noticed</h2>
      {spot.area === 'fret' && spot.string !== undefined ? (
        <div className="mt-2.5">
          <FretStringMap string={spot.string} stats={coach.stats} marks={steps[step]?.marks ?? []} />
        </div>
      ) : null}
      <p className="mt-2.5 text-[15px] leading-normal text-gtr-text">{spot.why}</p>

      <h2 className="mt-6 text-[17px] font-extrabold">Why it matters</h2>
      <p className="mt-1.5 text-[15px] leading-normal text-gtr-text">{whyItMatters(spot)}</p>

      <h2 className="mt-6 text-[17px] font-extrabold">The trick</h2>
      <div className="mt-2">
        <TrickSteps steps={steps} step={step} onStep={setStep} />
      </div>

      <PrimaryButton
        className="mt-6 w-full"
        onClick={() => {
          setPhase('fix');
          recorder.setRunning(true);
          recorder.setDetails({ minutes: 3, steps: [] });
        }}
      >
        Fix it: 3 minutes
      </PrimaryButton>
      <p className="mt-2.5 text-center text-sm text-gtr-muted">
        {FIX_NOTES[spot.area]}
      </p>
      <Link href="/guitar" className="mx-auto mt-3 flex h-11 items-center text-[15px] font-semibold">
        Not now
      </Link>
    </Page>
  );
}
