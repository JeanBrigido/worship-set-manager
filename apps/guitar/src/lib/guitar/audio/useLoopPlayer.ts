'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { useWakeLock } from '../useWakeLock';
import { type LoopConfig, LoopPlayer } from './engine';

/**
 * React handle on the loop player. `beat` is the number of beats played
 * since Play (null when stopped); config changes apply live. The screen
 * stays on while it plays, and leaving the page stops the sound.
 */
export function useLoopPlayer(
  config: LoopConfig,
  onRunningChange?: (running: boolean) => void,
  /** Each beat's audio-clock time as it is scheduled, for grading what the mic hears. */
  onSchedule?: (beatCount: number, time: number, beatLen: number) => void,
) {
  const [beat, setBeat] = useState<number | null>(null);
  const [playing, setPlaying] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const player = useRef<LoopPlayer | null>(null);
  const runningCb = useRef(onRunningChange);
  runningCb.current = onRunningChange;
  const scheduleCb = useRef(onSchedule);
  scheduleCb.current = onSchedule;

  useWakeLock(playing);

  if (!player.current && typeof window !== 'undefined') {
    player.current = new LoopPlayer(config, (b) => setBeat(b));
    player.current.onSchedule = (b, t, len) => scheduleCb.current?.(b, t, len);
  }

  useEffect(() => {
    player.current?.update(config);
  }, [config]);

  const stop = useCallback(() => {
    player.current?.stop();
    setPlaying(false);
    setBeat(null);
    runningCb.current?.(false);
  }, []);

  const start = useCallback(async () => {
    setError(null);
    try {
      await player.current?.start();
      setPlaying(true);
      runningCb.current?.(true);
    } catch (err) {
      console.warn('Audio failed to start', err);
      setError('Sound didn’t start. Tap Play again.');
    }
  }, []);

  const toggle = useCallback(() => (player.current?.playing ? stop() : void start()), [start, stop]);

  useEffect(() => () => player.current?.stop(), []);

  return { beat, playing, start, stop, toggle, error };
}
