'use client';

import { loadTone, setMicOpen } from '@/lib/guitar/audio/engine';

/**
 * Microphone capture for listening features. It uses the same audio clock as
 * the app's sounds (Tone.js), so a heard note and a played click can be
 * compared directly. The phone's voice processing (echo cancellation, noise
 * suppression, automatic gain) is switched off: it is tuned for speech and
 * smears or mutes sustained notes.
 */

export type MicProblem = 'denied' | 'no-mic' | 'unsupported' | 'failed';

export class MicError extends Error {
  constructor(readonly problem: MicProblem, message?: string) {
    super(message ?? problem);
  }
}

/** Keeps the latest `size` samples and hands back a full window after each hop. */
export class WindowBuffer {
  private readonly buf: Float32Array;
  private filled = 0;

  constructor(readonly size: number) {
    this.buf = new Float32Array(size);
  }

  /** Adds a block; returns the current window once at least `size` samples have arrived. */
  push(block: Float32Array): Float32Array | null {
    const keep = this.size - block.length;
    if (keep > 0) {
      this.buf.copyWithin(0, block.length);
      this.buf.set(block, keep);
    } else {
      this.buf.set(block.subarray(block.length - this.size));
    }
    this.filled = Math.min(this.size, this.filled + block.length);
    return this.filled >= this.size ? this.buf : null;
  }

  clear(): void {
    this.buf.fill(0);
    this.filled = 0;
  }
}

export interface MicWindow {
  samples: Float32Array;
  sampleRate: number;
  /** Audio-clock time, in seconds, of the window's last sample. */
  endTime: number;
}

export interface MicOptions {
  /** Samples per analysis window. 4096 holds several periods of the low E. */
  windowSize?: number;
  /** Samples between windows. */
  hop?: number;
  /** Also called with each new block of samples as it arrives, and its last sample's time. */
  onBlock?: (block: Float32Array, endTime: number) => void;
}

export interface Mic {
  sampleRate: number;
  /** The shared audio clock, in seconds (the same clock as `MicWindow.endTime`). */
  now(): number;
  stop(): void;
}

type Tap = (block: Float32Array, endTime: number, sampleRate: number) => void;
const taps = new Set<Tap>();

/**
 * Hears every block from whichever mic is open, alongside its listener: the
 * take recorder uses this. Returns a function that removes the tap.
 */
export function addMicTap(tap: Tap): () => void {
  taps.add(tap);
  return () => taps.delete(tap);
}

function problemFor(err: unknown): MicProblem {
  const name = (err as { name?: string })?.name;
  if (name === 'NotAllowedError' || name === 'SecurityError') return 'denied';
  if (name === 'NotFoundError' || name === 'OverconstrainedError') return 'no-mic';
  return 'failed';
}

/** Opens the microphone and calls `onWindow` with each analysis window. Call from a tap. */
export async function openMic(onWindow: (w: MicWindow) => void, opts: MicOptions = {}): Promise<Mic> {
  const { windowSize = 4096, hop = 1024, onBlock } = opts;
  if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia || typeof AudioWorkletNode === 'undefined') {
    throw new MicError('unsupported');
  }

  // iOS refuses the mic while the page's audio is set to playback only.
  setMicOpen(true);
  let stream: MediaStream;
  try {
    stream = await navigator.mediaDevices.getUserMedia({
      audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false, channelCount: 1 },
    });
  } catch (err) {
    setMicOpen(false);
    throw new MicError(problemFor(err), String(err));
  }

  try {
    const T = await loadTone();
    await T.start();
    // Tone wraps the browser's audio context; nodes must come from the wrapper.
    const context = T.getContext();
    await context.addAudioWorkletModule('/listen-worklet.js');

    const source = context.createMediaStreamSource(stream);
    const node = context.createAudioWorkletNode('wsm-capture', { processorOptions: { hop }, numberOfOutputs: 1 });
    // Some browsers only run a node that reaches the speakers: route it through silence.
    const mute = context.createGain();
    mute.gain.value = 0;
    source.connect(node);
    node.connect(mute);
    mute.connect(context.rawContext.destination);

    const windows = new WindowBuffer(windowSize);
    const sampleRate = context.sampleRate;
    node.port.onmessage = (e: MessageEvent<{ samples: Float32Array; endFrame: number }>) => {
      const endTime = e.data.endFrame / sampleRate;
      onBlock?.(e.data.samples, endTime);
      for (const t of Array.from(taps)) t(e.data.samples, endTime, sampleRate);
      const w = windows.push(e.data.samples);
      if (w) onWindow({ samples: w, sampleRate, endTime });
    };

    let stopped = false;
    return {
      sampleRate,
      now: () => context.currentTime,
      stop() {
        if (stopped) return;
        stopped = true;
        node.port.onmessage = null;
        source.disconnect();
        node.disconnect();
        mute.disconnect();
        stream.getTracks().forEach((t) => t.stop());
        setMicOpen(false);
      },
    };
  } catch (err) {
    stream.getTracks().forEach((t) => t.stop());
    setMicOpen(false);
    throw err instanceof MicError ? err : new MicError('failed', String(err));
  }
}
