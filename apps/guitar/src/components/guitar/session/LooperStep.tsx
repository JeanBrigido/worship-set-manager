'use client';

import { keyName, loopChords, parseKey, progressionNumbers, suggestCapo } from '@wsm/theory';
import { useMemo, useState } from 'react';
import { LoopStage } from '@/components/guitar/LoopStage';
import { Chip, Stepper } from '@/components/guitar/ui';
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
      <h1 className="text-[30px] font-extrabold leading-[1.05] tracking-[-0.8px]">
        {params.progression.name} in {keyName(key, 'unicode')}
      </h1>
      <StepGuide
        doText="Play along and say each number out loud as it comes. When that feels easy, tap Hide names and keep going."
        why={params.progression.note}
        gotIt="You can play the whole [[loop|loop]] with the names hidden, without stopping."
        demo={demo}
        onWatch={loop.stop}
      />
      {capo.capo > 0 ? <p className="mt-1 text-sm text-gtr-muted">Or capo {capo.capo} and play {keyName(capo.shapeKey, 'unicode')} shapes.</p> : null}

      <div className="mt-6">
        <LoopStage chords={chords} shape={shape} beat={loop.beat} bpm={bpm} showNames={names} size="md" />
      </div>

      <div className="mt-6 grid grid-cols-[1fr_auto] items-center gap-3">
        <Stepper label="bpm" value={bpm} downLabel="Slower" upLabel="Faster" onDown={() => setBpm((b) => Math.max(40, b - 2))} onUp={() => setBpm((b) => Math.min(160, b + 2))} />
        <Chip on={!names} onClick={() => setNames(!names)} className="h-14 px-4">
          Hide names
        </Chip>
      </div>


      {loop.error ? <p className="mt-3 text-sm text-gtr-mistake">{loop.error}</p> : null}
      <button
        type="button"
        onClick={loop.toggle}
        className="gtr-press mt-5 h-16 w-full rounded-btn bg-gtr-ink text-base font-display font-extrabold text-white"
      >
        {loop.playing ? 'Stop the loop' : 'Play the loop'}
      </button>
    </div>
  );
}
