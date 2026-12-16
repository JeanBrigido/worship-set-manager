'use client';

import type { Chord } from '@wsm/theory';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useLoopPlayer } from '@/lib/guitar/audio/useLoopPlayer';
import { type Bar, type BarResult, gradeBars } from '@/lib/listen/barGrade';
import { loadLatency } from '@/lib/listen/latency';
import { useChangeListener } from '@/lib/listen/useChangeListener';

export type ClickPhase = 'ready' | 'playing' | 'grading' | 'done';

/**
 * A graded pass over the click: the mic opens first (iOS won't record once
 * sound is playing), then a count-in and `bars` bars at `bpm`. While grading
 * only the high listening tick sounds, so the mic hears the guitar alone.
 * With `backingAfter`, the loop carries on with pad, bass and drums once the
 * pass is graded, for another go just for fun.
 */
export function useClickCheck(opts: { chords: Chord[]; bpm: number; beatsPerBar: 3 | 4; bars: number; countInBars: number; backingAfter?: boolean; clickBeats?: number[] }) {
  const { chords, bpm, beatsPerBar, bars, countInBars, backingAfter = false, clickBeats } = opts;
  const clickKey = clickBeats?.join(',') ?? '';
  const listener = useChangeListener();
  const { start: micStart, stop: micStop, reset: micReset, heard } = listener;
  const [phase, setPhase] = useState<ClickPhase>('ready');
  const [after, setAfter] = useState(false);
  const countIn = countInBars * beatsPerBar;
  const config = useMemo(
    () => ({
      chords: chords.length ? chords : [{ root: { letter: 'C', accidental: 0 }, suffix: '' } as Chord],
      bpm,
      beatsPerBar,
      barsPerChord: 1 as const,
      mix: after ? { pad: true, bass: true, drums: true, click: false } : { pad: false, bass: false, drums: false, click: true },
      listenTick: !after,
      countIn,
      ...(clickKey ? { clickBeats: clickKey.split(',').map(Number) } : {}),
    }),
    [chords, bpm, beatsPerBar, after, countIn, clickKey],
  );
  const beatTimes = useRef<Array<{ time: number; len: number }>>([]);
  const loop = useLoopPlayer(config, undefined, (count, time, len) => {
    beatTimes.current[count] = { time, len };
  });
  const { start: loopStart, stop: loopStop } = loop;
  const [latency, setLatency] = useState(0);
  const [canListen, setCanListen] = useState(true);
  useEffect(() => {
    setCanListen(typeof navigator !== 'undefined' && !!navigator.mediaDevices?.getUserMedia);
    setLatency((loadLatency()?.ms ?? 0) / 1000);
  }, []);

  /** Bar k of the pass (0-based, after the count-in), once its beat 1 is scheduled. */
  const barAt = useCallback(
    (k: number): Bar | null => {
      const b = beatTimes.current[countIn + k * beatsPerBar];
      if (!b) return null;
      return { at: b.time, end: b.time + beatsPerBar * b.len, chord: config.chords[k % config.chords.length]! };
    },
    [countIn, beatsPerBar, config.chords],
  );

  /** Grades bars [from, to) from what the mic has heard. */
  const gradeRange = useCallback(
    (from: number, to: number): BarResult[] => {
      const h = heard();
      const out: BarResult[] = [];
      for (let k = from; k < to; k++) {
        const bar = barAt(k);
        if (!bar) break;
        out.push(gradeBars({ bars: [bar], chords: config.chords, onsets: h.onsets, chromas: h.chromas, windowSec: h.windowSec, latency })[0]!);
      }
      return out;
    },
    [barAt, config.chords, heard, latency],
  );

  const start = useCallback(async () => {
    setAfter(false);
    beatTimes.current = [];
    const ok = await micStart();
    if (!ok) return false;
    micReset();
    setPhase('playing');
    void loopStart();
    return true;
  }, [micStart, micReset, loopStart]);

  /** Stops everything; a pass not yet graded goes back to ready. */
  const stop = useCallback(() => {
    loopStop();
    micStop();
    setAfter(false);
    setPhase((p) => (p === 'done' ? 'done' : 'ready'));
  }, [loopStop, micStop]);

  /** Beats of the pass played so far (count-in excluded), or null before. */
  const passBeat = loop.beat === null ? null : loop.beat - countIn;
  const endBeat = bars * beatsPerBar;

  // The pass is over: a beat later its last sound has come in; then it's graded.
  useEffect(() => {
    if (phase !== 'playing' || passBeat === null || passBeat < endBeat) return;
    setPhase('grading');
    if (!backingAfter) loopStop();
  }, [phase, passBeat, endBeat, backingAfter, loopStop]);

  /** Call once the pass is graded: closes the mic and, with backingAfter, brings the band in. */
  const finish = useCallback(() => {
    micStop();
    if (backingAfter) setAfter(true);
    setPhase('done');
  }, [micStop, backingAfter]);

  return {
    phase,
    finish,
    start,
    stop,
    playing: loop.playing,
    beat: loop.beat,
    passBeat,
    countIn,
    beatTimes,
    heard,
    latency,
    gradeRange,
    canListen,
    mic: listener,
    loopError: loop.error,
  };
}
