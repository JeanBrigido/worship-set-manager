'use client';

import { playSteps, startAudio, stopAllSound } from '@/lib/guitar/audio/engine';

/**
 * Plays a kept take back, at full speed or slower with the pitch kept (a
 * granular player), alone, with the tab played by the app, or the tab alone.
 */

export type ListenTo = 'take' | 'tab' | 'both';

export interface TakePlayback {
  /** Seconds of the take played so far (in the take's own time). */
  position(): number;
  stop(): void;
  done: Promise<void>;
}

export async function playTake(input: {
  audio: Float32Array;
  audioRate: number;
  rate: number;
  listen: ListenTo;
  /** The tab as steps, from the take's start (a rest first, up to the first beat). */
  steps: Array<{ midi: number[]; beats: number }>;
  bpm: number;
}): Promise<TakePlayback> {
  const { T } = await startAudio();
  stopAllSound();
  const ctx = T.getContext();
  const raw = ctx.rawContext as BaseAudioContext;
  const buf = raw.createBuffer(1, input.audio.length, input.audioRate);
  buf.getChannelData(0).set(input.audio);
  const duration = input.audio.length / input.audioRate;
  const start = T.now() + 0.05;
  let player: { stop: () => void; dispose: () => void } | null = null;

  if (input.listen !== 'tab') {
    if (input.rate === 1) {
      const p = new T.Player(new T.ToneAudioBuffer(buf)).toDestination();
      p.start(start);
      player = p;
    } else {
      const p = new T.GrainPlayer(new T.ToneAudioBuffer(buf)).toDestination();
      p.playbackRate = input.rate;
      p.grainSize = 0.09;
      p.overlap = 0.045;
      p.start(start);
      player = p;
    }
  }
  if (input.listen !== 'take') void playSteps(input.steps, input.bpm * input.rate);

  let stopped = false;
  const stop = () => {
    if (stopped) return;
    stopped = true;
    try {
      player?.stop();
    } catch {
      // Already stopped.
    }
    setTimeout(() => player?.dispose(), 200);
    stopAllSound();
  };
  const length = duration / input.rate;
  const done = new Promise<void>((resolve) => {
    const check = () => {
      if (stopped || T.now() - start >= length) {
        stop();
        resolve();
      } else setTimeout(check, 100);
    };
    setTimeout(check, 100);
  });
  return { position: () => Math.max(0, Math.min(duration, (T.now() - start) * input.rate)), stop, done };
}

/** Peaks for drawing the take: `bars` heights from 0 to 1. */
export function peaks(audio: Float32Array, bars: number): number[] {
  const per = Math.max(1, Math.floor(audio.length / bars));
  const out: number[] = [];
  let top = 0;
  for (let b = 0; b < bars; b++) {
    let m = 0;
    for (let i = b * per; i < Math.min(audio.length, (b + 1) * per); i++) m = Math.max(m, Math.abs(audio[i]!));
    out.push(m);
    top = Math.max(top, m);
  }
  return out.map((m) => (top ? m / top : 0));
}
