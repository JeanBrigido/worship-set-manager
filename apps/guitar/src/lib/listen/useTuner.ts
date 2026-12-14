'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { MicError, openMic, type Mic, type MicProblem } from './mic';
import { detectPitch } from './pitch';
import { QUIET, TunerFilter, type TunerReading } from './tuner';

export type TunerState = 'off' | 'starting' | 'listening' | MicProblem;

/**
 * Listens through the microphone and returns a steady tuner reading.
 * The mic only opens on `start()` (it needs a tap) and closes when the page
 * is hidden or the component unmounts.
 */
export function useTuner(target: number | null = null) {
  const [state, setState] = useState<TunerState>('off');
  const [reading, setReading] = useState<TunerReading>(QUIET);
  const mic = useRef<Mic | null>(null);
  const filter = useRef(new TunerFilter({ target }));

  useEffect(() => {
    filter.current.setTarget(target);
  }, [target]);

  const stop = useCallback(() => {
    mic.current?.stop();
    mic.current = null;
    filter.current.reset();
    setReading(QUIET);
    setState('off');
  }, []);

  const start = useCallback(async () => {
    if (mic.current) return;
    setState('starting');
    try {
      mic.current = await openMic(({ samples, sampleRate }) => {
        const pitch = detectPitch(samples, { sampleRate });
        setReading(filter.current.push(pitch, performance.now()));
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

  return { state, reading, start, stop };
}
