'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { startAudio } from '@/lib/guitar/audio/engine';
import { measureOffset, saveLatency, type CalibrationMethod, type CalibrationResult } from './latency';
import { MicError, openMic, type Mic, type MicProblem } from './mic';
import { OnsetDetector } from './onset';
import { meterLevel } from './useTuner';

/** 80 bpm: slow enough that a 450 ms Bluetooth delay can't reach the next click. */
export const BEAT_S = 0.75;
export const CLICKS = 8;
/** Play-along gets a bar to count in; those clicks aren't measured. */
export const COUNT_IN = 4;

export type CalibrationState = 'off' | 'starting' | 'running' | 'done' | MicProblem;

export interface CalibrationRun {
  state: CalibrationState;
  method: CalibrationMethod;
  /** Click being played now: negative during the count-in, null before and after. */
  beat: number | null;
  /** Live, per measured click: delay of the first sound heard near it, ms, or null. */
  live: Array<number | null>;
  /** Input loudness, 0 to 1, for the "listening" meter. */
  level: number;
  result: CalibrationResult | null;
  start: (method: CalibrationMethod) => Promise<void>;
  cancel: () => void;
}

/** Plays clicks, listens for them (or for you), and measures the delay between. */
export function useCalibration(): CalibrationRun {
  const [state, setState] = useState<CalibrationState>('off');
  const [method, setMethod] = useState<CalibrationMethod>('speaker');
  const [beat, setBeat] = useState<number | null>(null);
  const [live, setLive] = useState<Array<number | null>>([]);
  const [level, setLevel] = useState(0);
  const [result, setResult] = useState<CalibrationResult | null>(null);
  const mic = useRef<Mic | null>(null);
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);
  const run = useRef(0);

  const halt = useCallback(() => {
    run.current++;
    if (timer.current) clearInterval(timer.current);
    timer.current = null;
    mic.current?.stop();
    mic.current = null;
    setBeat(null);
    setLevel(0);
  }, []);

  const cancel = useCallback(() => {
    halt();
    setState('off');
  }, [halt]);

  const start = useCallback(
    async (m: CalibrationMethod) => {
      halt();
      const id = run.current;
      setMethod(m);
      setResult(null);
      setLive(Array<number | null>(CLICKS).fill(null));
      setState('starting');
      try {
        const { kit } = await startAudio();
        const onsets: number[] = [];
        let clicks: number[] = [];
        let detector: OnsetDetector | null = null;
        let blocks = 0;
        const opened = await openMic(() => {}, {
          windowSize: 512,
          hop: 512,
          onBlock: (block, endTime) => {
            detector ??= new OnsetDetector({ sampleRate: opened.sampleRate });
            // The meter only needs ~20 updates a second.
            if (++blocks % 4 === 0) setLevel(meterLevel(block));
            for (const o of detector.push(block, endTime)) {
              onsets.push(o.time);
              const i = clicks.findIndex((c) => o.time - c > -0.15 && o.time - c < 0.45);
              if (i >= 0) {
                const d = (o.time - clicks[i]!) * 1000;
                setLive((l) => (l[i] !== null ? l : l.map((v, j) => (j === i ? d : v))));
              }
            }
          },
        });
        if (id !== run.current) {
          opened.stop();
          return;
        }
        mic.current = opened;

        // Let the mic settle, then a bar of count-in (play-along) and the measured clicks.
        const lead = m === 'play-along' ? COUNT_IN : 0;
        const t0 = opened.now() + 0.8;
        const all = Array.from({ length: lead + CLICKS }, (_, i) => t0 + i * BEAT_S);
        all.forEach((t, i) => {
          const accent = m === 'play-along' && (i - lead) % 4 === 0;
          kit.click.triggerAttackRelease(accent ? 1600 : 1000, 0.03, t, accent ? 1 : 0.7);
        });
        clicks = all.slice(lead);
        setState('running');

        const end = clicks[clicks.length - 1]! + 0.6;
        timer.current = setInterval(() => {
          if (id !== run.current) return;
          const now = opened.now();
          const i = Math.floor((now - t0) / BEAT_S + 0.02);
          setBeat(now < t0 - 0.05 || now > end - 0.4 ? null : i - lead);
          if (now < end) return;
          const r = measureOffset(clicks, onsets, { method: m });
          halt();
          if (r.ok) saveLatency({ ms: Math.round(r.offsetMs * 10) / 10, method: m, at: new Date().toISOString() });
          setResult(r);
          setState('done');
        }, 30);
      } catch (err) {
        if (id !== run.current) return;
        halt();
        setState(err instanceof MicError ? err.problem : 'failed');
      }
    },
    [halt],
  );

  // A hidden page can't hear or keep time: stop and start over when back.
  useEffect(() => {
    const onHide = () => {
      if (document.visibilityState === 'hidden' && mic.current) cancel();
    };
    document.addEventListener('visibilitychange', onHide);
    return () => {
      document.removeEventListener('visibilitychange', onHide);
      halt();
    };
  }, [cancel, halt]);

  return { state, method, beat, live, level, result, start, cancel };
}
