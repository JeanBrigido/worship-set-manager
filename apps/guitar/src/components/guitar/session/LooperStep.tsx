'use client';

import { keyName, loopChords, parseKey, progressionNumbers, suggestCapo } from '@wsm/theory';
import { useMemo, useState } from 'react';
import { LoopStage } from '@/components/guitar/LoopStage';
import { Chip, SecondaryButton, Stepper } from '@/components/guitar/ui';
import { useLoopPlayer } from '@/lib/guitar/audio/useLoopPlayer';
import { StepGuide } from '@/components/guitar/course/StepGuide';
import type { DemoSpec } from '@/lib/guitar/course/course';
import type { LooperParams } from '@/lib/guitar/practice/plan';

/** Play along with today's progression in today's key, then do it without the names. */
export function LooperStep({ params }: { params: LooperParams }) {
  const key = parseKey(params.key)!;
  const chords = useMemo(() => loopChords(progressionNumbers(params.progression), key), [params, key]);
  const [bpm, setBpm] = useState(params.bpm);
  const [names, setNames] = useState(true);
  const config = useMemo(
    () => ({
      chords: chords.map((c) => c.chord),
      bpm,
      beatsPerBar: 4 as const,
      barsPerChord: 1 as const,
      mix: { pad: true, bass: true, drums: true, click: false },
    }),
    [chords, bpm],
  );
  const loop = useLoopPlayer(config);
  const demo = useMemo<DemoSpec>(
    () => ({
      kind: 'loop',
      bpm: params.bpm,
      segments: [{ key: params.key, numbers: [...params.progression.numbers], loops: 3 }],
      captions: [
        `This loop is ${params.progression.numbers.join(', ')}. Each box is one [[bar|bar]], four beats.`,
        'Strum on the beat and say each number out loud as its bar starts.',
        'When the 1 comes round, you’re home. Once it’s easy, hide the names and go by numbers.',
      ],
      homeFrom: 2,
    }),
    [params],
  );
  const shape = { chords: chords.length, beatsPerBar: 4, barsPerChord: 1 };
  const capo = suggestCapo(key);

  return (
    <div>
      <h1 className="font-display text-[30px] font-extrabold leading-[1.1]">
        {params.progression.name} in {keyName(key, 'unicode')}
      </h1>
      <StepGuide
        doText="Play along and say each number out loud as it comes. When that feels easy, tap Hide names and keep going."
        why={params.progression.note}
        gotIt="You can play the whole [[loop|loop]] with the names hidden, without stopping."
        demo={demo}
        onWatch={loop.stop}
      />
      {capo.capo > 0 ? <p className="mt-2 text-[13px] text-gtr-muted">Or capo {capo.capo} and play {keyName(capo.shapeKey, 'unicode')} shapes.</p> : null}

      <div className="mt-6">
        <LoopStage chords={chords} shape={shape} beat={loop.beat} bpm={bpm} showNames={names} size="md" />
      </div>

      <div className="mt-6 grid grid-cols-[1fr_auto] items-center gap-3">
        <Stepper label="bpm" value={bpm} downLabel="Slower" upLabel="Faster" onDown={() => setBpm((b) => Math.max(40, b - 2))} onUp={() => setBpm((b) => Math.min(160, b + 2))} />
        <Chip on={!names} onClick={() => setNames(!names)}>
          Hide names
        </Chip>
      </div>

      {loop.error ? (
        <p role="alert" className="mt-3 rounded-tile border-l-[6px] border-gtr-cherry bg-gtr-card px-4 py-3 text-[15px] leading-normal text-gtr-ink">
          {loop.error}
        </p>
      ) : null}
      <SecondaryButton onClick={loop.toggle} className="mt-5 w-full gap-2">
        <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
          {loop.playing ? <path d="M6 5h4v14H6zM14 5h4v14h-4z" /> : <path d="M7 4l13 8-13 8z" />}
        </svg>
        {loop.playing ? 'Stop the loop' : 'Play the loop'}
      </SecondaryButton>
    </div>
  );
}
