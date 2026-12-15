'use client';

import { addMicTap } from './mic';

/** A stretch of mic audio, and the audio-clock time of its first sample. */
export interface Take {
  samples: Float32Array;
  sampleRate: number;
  startTime: number;
}

/**
 * Records what the open mic hears, for the detailed listening that runs after
 * a go. Keeps at most `maxSec` seconds; older audio is dropped from the front.
 */
export class TakeRecorder {
  private blocks: Float32Array[] = [];
  private times: number[] = [];
  private length = 0;
  private rate = 48000;
  private untap: (() => void) | null = null;

  constructor(private readonly maxSec = 90) {}

  start(): void {
    this.stop();
    this.blocks = [];
    this.times = [];
    this.length = 0;
    this.untap = addMicTap((block, endTime, sampleRate) => {
      this.rate = sampleRate;
      this.blocks.push(block.slice());
      this.times.push(endTime);
      this.length += block.length;
      while (this.blocks.length > 1 && this.length - this.blocks[0]!.length > this.maxSec * sampleRate) {
        this.length -= this.blocks.shift()!.length;
        this.times.shift();
      }
    });
  }

  stop(): void {
    this.untap?.();
    this.untap = null;
  }

  /** The audio between two audio-clock times (or all of it), joined into one buffer. */
  take(from = -Infinity, to = Infinity): Take | null {
    if (!this.blocks.length) return null;
    const first = this.times[0]! - this.blocks[0]!.length / this.rate;
    const all = new Float32Array(this.length);
    let at = 0;
    for (const b of this.blocks) {
      all.set(b, at);
      at += b.length;
    }
    const start = Math.max(0, Math.round((from - first) * this.rate));
    const end = Math.min(all.length, Math.round((to - first) * this.rate));
    if (end - start < this.rate * 0.25) return null;
    return { samples: all.slice(start, end), sampleRate: this.rate, startTime: first + start / this.rate };
  }
}
