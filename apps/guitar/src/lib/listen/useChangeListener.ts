'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import type { HeardChroma } from './barGrade';
import { chromaOf } from './chroma';
import { MicError, openMic, type Mic, type MicProblem } from './mic';
import { OnsetDetector } from './onset';
import { meterLevel } from './useTuner';

export type ChangeListenerState = 'off' | 'starting' | 'listening' | MicProblem;

/** Chroma windows: long enough to tell chords apart, about 170 ms. */
const WINDOW = 8192;
const HOP = 2048;
/** Listening checks play their tick above this, so it never counts as a strum. */
export const TICK_ABOVE_HZ = 2500;
/** Older than this is never graded again. */
const KEEP_SEC = 20;

/**
 * The mic for listening checks: collects strums (onsets) and what the sound
 * was made of (chroma windows), on the same clock as the click. The check
 * grades bars from them with `gradeBars`. The mic needs a tap to open and
 * closes when the page is hidden.
 */
export function useChangeListener() {
  const [state, setState] = useState<ChangeListenerState>('off');
  const [level, setLevel] = useState(0);
  const mic = useRef<Mic | null>(null);
  const onsets = useRef<number[]>([]);
  /** Attack strength of each onset, for accents. */
  const strengths = useRef<number[]>([]);
  const chromas = useRef<HeardChroma[]>([]);
  const windowSec = useRef(WINDOW / 48000);

  const stop = useCallback(() => {
    mic.current?.stop();
    mic.current = null;
    setLevel(0);
    setState('off');
  }, []);

  /** Opens the mic. Resolves true once it is listening. */
  const start = useCallback(async (): Promise<boolean> => {
    if (mic.current) return true;
    setState('starting');
    let detector: OnsetDetector | null = null;
    try {
      const opened = await openMic(
        ({ samples, sampleRate, endTime }) => {
          if (!mic.current) return;
          setLevel(meterLevel(samples));
          chromas.current.push({ time: endTime, chroma: chromaOf(samples, sampleRate) });
          const old = endTime - KEEP_SEC;
          while (chromas.current.length && chromas.current[0]!.time < old) chromas.current.shift();
        },
        {
          windowSize: WINDOW,
          hop: HOP,
          onBlock: (block, endTime) => {
            if (!mic.current) return;
            detector ??= new OnsetDetector({ sampleRate: mic.current.sampleRate, maxHz: TICK_ABOVE_HZ });
            for (const o of detector.push(block, endTime)) {
              onsets.current.push(o.time);
              strengths.current.push(o.strength);
            }
            const old = endTime - KEEP_SEC;
            while (onsets.current.length && onsets.current[0]! < old) {
              onsets.current.shift();
              strengths.current.shift();
            }
          },
        },
      );
      windowSec.current = WINDOW / opened.sampleRate;
      mic.current = opened;
      setState('listening');
      return true;
    } catch (err) {
      setState(err instanceof MicError ? err.problem : 'failed');
      return false;
    }
  }, []);

  /** Forgets everything heard so far, for a fresh minute. */
  const reset = useCallback(() => {
    onsets.current = [];
    strengths.current = [];
    chromas.current = [];
  }, []);

  /** What has been heard, for grading. */
  const heard = useCallback(
    () => ({ onsets: onsets.current.slice(), strengths: strengths.current.slice(), chromas: chromas.current.slice(), windowSec: windowSec.current }),
    [],
  );

  const now = useCallback(() => mic.current?.now() ?? 0, []);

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

  return { state, level, start, stop, reset, heard, now };
}
