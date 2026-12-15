'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { MicError, openMic, type Mic, type MicProblem } from './mic';
import { NoteCatcher, type HeardNote } from './noteCheck';
import { OnsetDetector } from './onset';
import { detectPitch } from './pitch';
import { meterLevel } from './useTuner';

export type NoteListenerState = 'off' | 'starting' | 'listening' | MicProblem;

/**
 * The mic for the "Play it" drills: calls `onNote` once per picked note.
 * Call `arm()` when a question appears, `disarm()` once it is answered, and
 * `quiet(seconds)` while the app plays a note itself. The mic opens on
 * `start()` (it needs a tap) and closes when the page is hidden.
 */
export function useNoteListener(
  onNote: (note: HeardNote) => void,
  /** Picks are only looked for below this, so the high listening click isn't counted as one. */
  opts: { maxHz?: number } = {},
) {
  const maxHz = opts.maxHz;
  const [state, setState] = useState<NoteListenerState>('off');
  const [level, setLevel] = useState(0);
  const mic = useRef<Mic | null>(null);
  const catcher = useRef(new NoteCatcher());
  const handler = useRef(onNote);
  handler.current = onNote;

  const stop = useCallback(() => {
    mic.current?.stop();
    mic.current = null;
    catcher.current.disarm();
    setLevel(0);
    setState('off');
  }, []);

  /** Opens the mic; true once it's listening. */
  const start = useCallback(async (): Promise<boolean> => {
    if (mic.current) return true;
    setState('starting');
    let detector: OnsetDetector | null = null;
    try {
      const opened = await openMic(
        ({ samples, sampleRate, endTime }) => {
          if (!mic.current) return;
          setLevel(meterLevel(samples));
          const note = catcher.current.pitch(detectPitch(samples, { sampleRate }), endTime);
          if (note) handler.current(note);
        },
        {
          windowSize: 4096,
          hop: 1024,
          onBlock: (block, endTime) => {
            if (!mic.current) return;
            detector ??= new OnsetDetector({ sampleRate: mic.current.sampleRate, maxHz });
            for (const o of detector.push(block, endTime)) catcher.current.onset(o.time);
          },
        },
      );
      catcher.current = new NoteCatcher({ windowSec: 4096 / opened.sampleRate });
      mic.current = opened;
      setState('listening');
      return true;
    } catch (err) {
      setState(err instanceof MicError ? err.problem : 'failed');
      return false;
    }
  }, [maxHz]);

  /** Count picks from now on. */
  const arm = useCallback(() => {
    if (mic.current) catcher.current.arm(mic.current.now());
  }, []);
  const disarm = useCallback(() => catcher.current.disarm(), []);
  /** Ignore picks for the next `seconds`, while the app's own sound plays. */
  const quiet = useCallback((seconds: number) => {
    if (mic.current) catcher.current.quietUntilTime(mic.current.now() + seconds);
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

  return { state, level, start, stop, arm, disarm, quiet };
}
