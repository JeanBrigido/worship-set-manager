'use client';

import { type LoopChord, type LoopShape, loopBeats, loopPosition } from '@wsm/theory';
import type { CSSProperties } from 'react';
import { NumberLabel, numberSpeech } from './Chart';

/**
 * The looper's stage: the chord now playing, very large, as a number with its
 * name; the next chord to its right; and the loop as a row of bars with a
 * playhead that travels in time with the sound.
 */
export function LoopStage({
  chords,
  shape,
  beat,
  bpm,
  showNames = true,
  size = 'lg',
}: {
  chords: LoopChord[];
  shape: LoopShape;
  /** Beats since Play, or null when stopped. */
  beat: number | null;
  bpm: number;
  showNames?: boolean;
  size?: 'lg' | 'md';
}) {
  const pos = beat === null ? null : loopPosition(beat, shape);
  const nowIdx = pos?.chord ?? 0;
  const now = chords[nowIdx];
  const next = chords[pos ? pos.next : 1 % Math.max(1, chords.length)];
  const total = loopBeats(shape);
  const inLoop = beat === null ? 0 : ((beat % total) + total) % total;
  const lap = beat === null ? 0 : Math.floor(beat / total);
  const long = (now?.numberText.length ?? 1) > 2;
  const big = size === 'lg' ? (long ? 'text-[112px] tracking-[-4px]' : 'text-[180px] tracking-[-8px]') : long ? 'text-[84px] tracking-[-3px]' : 'text-[132px] tracking-[-5px]';
  const height = size === 'lg' ? 'h-[146px]' : 'h-[106px]';

  if (!now) return null;

  return (
    <div>
      <div aria-live="polite" className="flex items-end justify-between gap-4">
        <div className="min-w-0">
          <div className={`${height} overflow-hidden font-black leading-[0.8] ${big}`}>
            <span key={`${nowIdx}-${lap}`} className={beat === null ? '' : 'gtr-rise'} aria-label={numberSpeech(now.number)}>
              <NumberLabel chord={now.number} />
            </span>
          </div>
          <div className="mt-3 h-8 text-2xl font-bold">
            {showNames ? (
              <span key={`${nowIdx}-${lap}-n`} className={beat === null ? '' : 'gtr-rise'}>
                {now.name}
              </span>
            ) : (
              <span className="text-gtr-faint" aria-label="Chord names hidden">
                ?
              </span>
            )}
          </div>
        </div>
        {next && chords.length > 1 ? (
          <div className="pb-1 text-right text-gtr-muted">
            <div className="text-sm">then</div>
            <div className="text-[44px] font-extrabold leading-none tracking-[-1px] text-gtr-faint">
              <NumberLabel chord={next.number} />
            </div>
            <div className="h-5 text-[15px] font-semibold">{showNames ? next.name : ''}</div>
          </div>
        ) : null}
      </div>

      <div
        role="img"
        aria-label={`Loop: ${chords.map((c) => c.numberText).join(', ')}${pos ? `. Now on chord ${nowIdx + 1}` : ''}`}
        className="relative mt-6 grid h-[76px] border-r-[5px] border-gtr-ink"
        style={{ gridTemplateColumns: `repeat(${chords.length}, minmax(0, 1fr))` }}
      >
        {chords.map((c, i) => {
          const on = pos !== null && i === nowIdx;
          return (
            <span
              key={i}
              className={`flex min-w-0 flex-col justify-center border-l-2 border-gtr-ink pl-3 transition-colors duration-200 ${on ? 'bg-gtr-ink text-white' : ''}`}
            >
              <span className="truncate text-[26px] font-extrabold leading-none">
                <NumberLabel chord={c.number} />
              </span>
              <span className={`truncate text-[13px] ${on ? 'text-gtr-wire' : 'text-gtr-muted'}`}>{showNames ? c.name : ' '}</span>
            </span>
          );
        })}
        {beat !== null ? (
          <span
            key={beat}
            aria-hidden="true"
            className="gtr-head absolute -bottom-2 -top-2 w-[3px] rounded-sm bg-gtr-cobalt"
            style={
              {
                '--from': `${(inLoop / total) * 100}%`,
                '--to': `${((inLoop + 1) / total) * 100}%`,
                '--beat': `${60 / bpm}s`,
              } as CSSProperties
            }
          />
        ) : null}
      </div>
    </div>
  );
}
