'use client';

import { keyName, loopChords, loopPosition, parseKey, parseProgression } from '@wsm/theory';
import { useEffect, useMemo, useRef, useState } from 'react';
import { NumberLabel } from '@/components/guitar/Chart';
import { useLoopPlayer } from '@/lib/guitar/audio/useLoopPlayer';
import { RichText } from '@/components/guitar/course/Explain';
import { StepGuide, numberMarkup } from '@/components/guitar/course/StepGuide';
import { loopTimeline, warmupDemo } from '@/lib/guitar/course/demo';
import type { WarmupParams } from '@/lib/guitar/practice/plan';

/**
 * One-minute changes: a click at 60 bpm, two chords, switch on beat 1 of
 * every bar. Each clean minute earns a tap on +.
 */
export function WarmupStep({ params, onUpdate }: { params: WarmupParams; onUpdate: (r: { reps: number }) => void }) {
  const key = parseKey(params.key)!;
  const chords = useMemo(() => loopChords(parseProgression(`${params.pair.from} ${params.pair.to}`)!, key), [params, key]);
  const config = useMemo(
    () => ({
      chords: chords.map((c) => c.chord),
      bpm: params.bpm,
      beatsPerBar: 4 as const,
      barsPerChord: 1 as const,
      mix: { pad: false, bass: false, drums: false, click: true },
    }),
    [chords, params.bpm],
  );
  const loop = useLoopPlayer(config);
  const demo = useMemo(() => warmupDemo(params.pair, params.key), [params]);
  const demoSeconds = useMemo(() => loopTimeline(demo).seconds, [demo]);
  const [reps, setReps] = useState(0);
  const [seconds, setSeconds] = useState(0);
  const tick = useRef<ReturnType<typeof setInterval> | null>(null);

  useEffect(() => {
    if (!loop.playing) return;
    tick.current = setInterval(() => setSeconds((s) => s + 1), 1000);
    return () => {
      if (tick.current) clearInterval(tick.current);
    };
  }, [loop.playing]);

  const pos = loop.beat === null ? null : loopPosition(loop.beat, { chords: 2, beatsPerBar: 4, barsPerChord: 1 });
  const left = 60 - (seconds % 60);
  const clock = left === 60 ? '1:00' : `0:${String(left).padStart(2, '0')}`;

  return (
    <div>
      <h1 className="text-[30px] font-extrabold leading-[1.05] tracking-[-0.8px]">
        Switching from {params.pair.from} to {params.pair.to}
      </h1>
      <StepGuide
        doText={`Change from ${numberMarkup(params.pair.from)} to ${numberMarkup(params.pair.to)} in ${keyName(key, 'unicode')} on [[beat 1|beat1]] of every bar, for one minute. Keep your eyes off your fretting hand.`}
        why={params.pair.why}
        gotIt="A whole minute with no late or fumbled change."
        demo={demo}
        demoSeconds={demoSeconds}
        onWatch={loop.stop}
      />

      <div className="mt-7 flex items-end gap-5">
        {chords.map((c, i) => {
          const active = pos === null || pos.chord === i;
          return (
            <div key={i} className="flex items-end gap-5">
              {i === 1 ? (
                <svg width="54" height="24" viewBox="0 0 54 24" fill="none" stroke="#9AA0AB" strokeWidth="2" strokeLinecap="round" aria-label="then" className="mb-[56px]">
                  <path d="M2 12h48M42 4l8 8-8 8" />
                </svg>
              ) : null}
              <div className={`transition-colors duration-150 ${active ? 'text-gtr-ink' : 'text-gtr-rule2'}`}>
                <div className="text-[104px] font-black leading-[0.8] tracking-[-4px]">
                  <NumberLabel chord={c.number} />
                </div>
                <div className="mt-2.5 text-xl font-bold">{c.name}</div>
              </div>
            </div>
          );
        })}
      </div>

      <div className="mt-7 flex items-center justify-between">
        <span className="text-[46px] font-extrabold tabular-nums tracking-[-1.4px]">{clock}</span>
        <span aria-hidden="true" className="flex items-center gap-3">
          {[0, 1, 2, 3].map((b) => (
            <span
              key={b}
              className="h-[30px] w-1 rotate-[22deg] rounded-sm transition-colors duration-75"
              style={{ background: pos && pos.beat === b ? '#2C46F0' : '#D5D8DF' }}
            />
          ))}
        </span>
      </div>
      <p className="text-sm text-gtr-muted">A click at {params.bpm} bpm. The marks show the beat.</p>

      {loop.error ? <p className="mt-3 text-sm text-gtr-mistake">{loop.error}</p> : null}
      <div className="mt-6 grid grid-cols-2 gap-2.5">
        <button
          type="button"
          onClick={loop.toggle}
          className={`gtr-press h-16 rounded-[14px] text-base font-bold ${loop.playing ? 'border-[1.5px] border-gtr-rule2 bg-white text-gtr-ink' : 'bg-gtr-ink text-white'}`}
        >
          {loop.playing ? 'Pause' : seconds ? 'Resume' : 'Start the click'}
        </button>
        <button
          type="button"
          aria-label={`Count a clean minute, ${reps} so far`}
          onClick={() => {
            setReps(reps + 1);
            onUpdate({ reps: reps + 1 });
          }}
          className="gtr-press flex h-16 flex-col items-center justify-center rounded-[14px] border-[1.5px] border-gtr-rule2 bg-white"
        >
          <span className="text-base font-bold">+ Clean minute</span>
          <span className="text-[13px] text-gtr-muted">{reps} so far</span>
        </button>
      </div>
      <p className="mt-2.5 text-center text-[13px] leading-normal text-gtr-muted">
        <RichText text="Tap after each [[clean minute|cleanMinute]]. It decides which change you drill next." />
      </p>
    </div>
  );
}
