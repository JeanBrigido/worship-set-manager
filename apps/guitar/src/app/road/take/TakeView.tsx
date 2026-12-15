'use client';

import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useEffect, useMemo, useRef, useState } from 'react';
import { TabView } from '@/components/guitar/roads/TabView';
import { BackLink, Page, Segmented } from '@/components/guitar/ui';
import { skillById } from '@/lib/guitar/roads/roads';
import { tabSteps } from '@/lib/guitar/roads/tabGrade';
import { type ListenTo, type TakePlayback, peaks, playTake } from '@/lib/listen/takePlayer';
import { type StoredTake, getTake } from '@/lib/listen/takes';

const BARS = 96;
const RATES = [
  { value: '1', label: '1×' },
  { value: '0.75', label: '¾×' },
  { value: '0.5', label: '½×' },
] as const;
const LISTEN = [
  { value: 'take', label: 'Your take' },
  { value: 'tab', label: 'The tab' },
  { value: 'both', label: 'Both' },
] as const;

const ago = (at: number) => {
  const min = Math.round((Date.now() - at) / 60000);
  if (min < 1) return 'just now';
  if (min < 60) return `${min} minute${min === 1 ? '' : 's'} ago`;
  const h = Math.round(min / 60);
  return h < 24 ? `${h} hour${h === 1 ? '' : 's'} ago` : new Date(at).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
};

/** A kept take, played back: slower with the pitch kept, alone or with the tab. */
export function TakeView() {
  const id = useSearchParams()?.get('id') ?? '';
  const [take, setTake] = useState<StoredTake | null | undefined>(undefined);
  const [rate, setRate] = useState<'1' | '0.75' | '0.5'>('0.5');
  const [listen, setListen] = useState<ListenTo>('take');
  const [pos, setPos] = useState<number | null>(null);
  const playing = useRef<TakePlayback | null>(null);

  useEffect(() => {
    getTake(id)
      .then((t) => setTake(t ?? null))
      .catch(() => setTake(null));
    return () => playing.current?.stop();
  }, [id]);

  const road = take ? skillById(take.skillId) : undefined;
  const skill = take && (road || take.ex) ? { title: take.title ?? road?.title ?? '', back: take.back ?? `/road/play?id=${take.skillId}` } : undefined;
  const ex = take?.ex ?? (road?.exercise.kind === 'tab' ? road.exercise : null);
  const wave = useMemo(() => (take ? peaks(take.audio, BARS) : []), [take]);

  const stop = () => {
    playing.current?.stop();
    playing.current = null;
    setPos(null);
  };

  const play = async () => {
    if (!take || !ex) return;
    if (playing.current) return stop();
    const lead = take.firstBeat / take.beatLen;
    const p = await playTake({
      audio: take.audio,
      audioRate: take.audioRate,
      rate: Number(rate),
      listen,
      steps: [{ midi: [], beats: lead }, ...tabSteps(ex)],
      bpm: take.bpm,
    });
    playing.current = p;
    const tick = () => {
      if (playing.current !== p) return;
      setPos(p.position());
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
    await p.done;
    if (playing.current === p) stop();
  };

  if (take === undefined) return <Page className="pt-3">{null}</Page>;
  if (!take || !skill || !ex) {
    return (
      <Page className="pt-3">
        <BackLink href="/learn" label="Back to Learn" />
        <p className="mt-4 text-[17px] leading-normal">
          That take isn’t on this phone any more. The app keeps the last 5. <Link href="/learn">See every road</Link>
        </p>
      </Page>
    );
  }

  const duration = take.audio.length / take.audioRate;
  const frac = pos === null ? 0 : pos / duration;
  const beat = pos === null ? null : (pos - take.firstBeat) / take.beatLen;

  return (
    <Page className="flex min-h-[100dvh] flex-col pb-8 pt-3">
      <div className="flex min-h-[52px] items-center justify-between">
        <BackLink href={skill.back} label={`Back to ${skill.title}`} />
        <h1 className="font-display text-[20px] font-extrabold">Your take</h1>
        <span className="w-9" />
      </div>
      <p className="text-[14px] text-gtr-muted">
        {skill.title}, {take.bpm} bpm, {ago(take.at)}
      </p>
      <div className="mt-3 rounded-[24px] bg-gtr-card px-2.5 pb-2 pt-3.5">
        <svg width="100%" viewBox={`0 0 ${BARS * 4} 54`} aria-hidden="true" className="block">
          {wave.map((m, i) => {
            const h = Math.max(3, m * 50);
            return (
              <rect
                key={i}
                x={i * 4}
                y={(54 - h) / 2}
                width={2.5}
                height={h}
                rx={1.2}
                fill={i / BARS <= frac && pos !== null ? '#1E1B2E' : '#C9C2D6'}
              />
            );
          })}
          {pos !== null ? (
            <line x1={frac * BARS * 4} x2={frac * BARS * 4} y1={0} y2={54} stroke="#E0942F" strokeWidth={3} strokeLinecap="round" />
          ) : null}
        </svg>
        <div className="mt-2.5">
          <TabView
            ex={ex}
            written={take.results}
            beat={beat !== null && beat >= 0 ? beat : null}
            label={`${skill.title}: the tab and what you played`}
          />
        </div>
      </div>
      <div className="mt-3 flex items-end gap-3.5">
        <button
          type="button"
          onClick={() => void play()}
          aria-label={pos !== null ? 'Pause' : 'Play your take'}
          className="gtr-press flex h-16 w-16 flex-none items-center justify-center rounded-full bg-gtr-amber text-gtr-ink"
        >
          <svg width={24} height={24} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
            {pos !== null ? (
              <>
                <rect x="7" y="5" width="3.5" height="14" rx="1" />
                <rect x="13.5" y="5" width="3.5" height="14" rx="1" />
              </>
            ) : (
              <path d="M7 4.5v15l12-7.5z" />
            )}
          </svg>
        </button>
        <div className="flex-1">
          <p className="mb-1 text-[12.5px] text-gtr-muted">Speed</p>
          <Segmented
            label="Speed"
            options={RATES}
            value={rate}
            onChange={(v) => {
              stop();
              setRate(v);
            }}
          />
        </div>
      </div>
      <p className="mb-1 mt-3 text-[12.5px] text-gtr-muted">Listen to</p>
      <Segmented
        label="Listen to"
        options={LISTEN}
        value={listen}
        onChange={(v) => {
          stop();
          setListen(v);
        }}
      />
      <p className="mt-3 rounded-[18px] bg-gtr-card px-3.5 py-3 text-[13.5px] leading-normal text-gtr-text">
        Slower keeps the pitch. Your last 5 takes stay on this phone; they aren’t saved to your account.
      </p>
      <div className="mt-auto pt-6">
        <Link
          href={skill.back}
          className="gtr-press flex h-14 w-full items-center justify-center rounded-btn bg-gtr-ink font-display text-[18px] font-extrabold text-white no-underline hover:text-white"
        >
          Go again
        </Link>
      </div>
    </Page>
  );
}
