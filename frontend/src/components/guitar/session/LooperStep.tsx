'use client';

import { keyName, loopChords, parseKey, progressionNumbers, suggestCapo } from '@wsm/theory';
import { useMemo, useState } from 'react';
import { LoopStage } from '@/components/guitar/LoopStage';
import { Chip, Stepper } from '@/components/guitar/ui';
import { useLoopPlayer } from '@/lib/guitar/audio/useLoopPlayer';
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
  const shape = { chords: chords.length, beatsPerBar: 4, barsPerChord: 1 };
  const capo = suggestCapo(key);

  return (
    <div>
      <h1 className="text-[30px] font-extrabold leading-[1.05] tracking-[-0.8px]">
        {params.progression.name} in {keyName(key, 'unicode')}
      </h1>
      <p className="mt-2 text-base leading-[1.45] text-gtr-text">
        Play along and say each number as it comes. When it feels easy, hide the names and keep going.
      </p>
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

      <p className="mt-5 text-[15px] leading-normal text-gtr-text">
        <strong className="text-gtr-ink">Why this matters.</strong> {params.progression.note}
      </p>

      {loop.error ? <p className="mt-3 text-sm text-gtr-mistake">{loop.error}</p> : null}
      <button
        type="button"
        onClick={loop.toggle}
        className="gtr-press mt-5 h-16 w-full rounded-[14px] bg-gtr-ink text-base font-bold text-white"
      >
        {loop.playing ? 'Stop the loop' : 'Play the loop'}
      </button>
    </div>
  );
}
