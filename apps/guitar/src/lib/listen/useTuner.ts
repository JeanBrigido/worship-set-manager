'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { MicError, openMic, type Mic, type MicProblem } from './mic';
import { detectPitch } from './pitch';
import { QUIET, TunerFilter, type TunerReading } from './tuner';
import { STANDARD_TUNING } from '@wsm/theory';

export type TunerState = 'off' | 'starting' | 'listening' | MicProblem;

/** Loudness of the newest part of a window as 0 to 1 (−60 dB to −10 dB). */
export function meterLevel(samples: Float32Array): number {
  const n = Math.min(samples.length, 1024);
  let sum = 0;
  for (let i = samples.length - n; i < samples.length; i++) sum += samples[i]! * samples[i]!;
  const db = 20 * Math.log10(Math.sqrt(sum / n) + 1e-9);
  return Math.max(0, Math.min(1, (db + 60) / 50));
}

/**
 * Listens through the microphone and returns a steady tuner reading.
 * The mic only opens on `start()` (it needs a tap) and closes when the page
 * is hidden or the component unmounts.
 */
export function useTuner(target: number | null = null, tuning: readonly number[] = STANDARD_TUNING) {
  const [state, setState] = useState<TunerState>('off');
  const [reading, setReading] = useState<TunerReading>(QUIET);
  /** Input loudness, 0 to 1, for the "listening" meter. */
  const [level, setLevel] = useState(0);
  const mic = useRef<Mic | null>(null);
  const filter = useRef(new TunerFilter({ target }));

  useEffect(() => {
    filter.current.setTarget(target);
  }, [target]);

  useEffect(() => {
    filter.current.setTuning(tuning);
    setReading(QUIET);
  }, [tuning]);

  /** Drops the current reading so the next pluck is heard fresh. */
  const listenAgain = useCallback(() => {
    filter.current.reset();
    setReading(QUIET);
  }, []);

  const stop = useCallback(() => {
    mic.current?.stop();
    mic.current = null;
    filter.current.reset();
    setReading(QUIET);
    setLevel(0);
    setState('off');
  }, []);

  const start = useCallback(async () => {
    if (mic.current) return;
    setState('starting');
    try {
      mic.current = await openMic(({ samples, sampleRate }) => {
        const pitch = detectPitch(samples, { sampleRate });
        setReading(filter.current.push(pitch, performance.now()));
        setLevel(meterLevel(samples));
      });
      setState('listening');
    } catch (err) {
      setState(err instanceof MicError ? err.problem : 'failed');
    }
  }, []);

  useEffect(() => {
    const onHide = () => {
      if (document.visibilityState === 'hidden') stop();
    };
    document.addEventListener('visibilitychange', onHide);
    return () => {
      document.removeEventListener('visibilitychange', onHide);
      mic.current?.stop();
      mic.current = null;
    };
  }, [stop]);

  return { state, reading, level, start, stop, listenAgain };
}
