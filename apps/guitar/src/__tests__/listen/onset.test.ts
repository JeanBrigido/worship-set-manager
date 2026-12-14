import { describe, expect, it } from 'vitest';
import { OnsetDetector, type Onset } from '@/lib/listen/onset';

const SR = 48000;

/** Deterministic noise so the tests never flake. */
function rng(seed = 1) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 2 ** 32 - 0.5;
  };
}

function silence(sec: number, noise = 0.003, seed = 7): Float32Array {
  const r = rng(seed);
  const out = new Float32Array(Math.round(sec * SR));
  for (let i = 0; i < out.length; i++) out[i] = noise * 2 * r();
  return out;
}

/** The app's click: a 1 kHz sine with a 1 ms attack and a fast decay. */
function addClick(buf: Float32Array, at: number, amp = 0.3, hz = 1000) {
  const s0 = Math.round(at * SR);
  for (let i = 0; i < 0.08 * SR && s0 + i < buf.length; i++) {
    const t = i / SR;
    const env = Math.min(1, t / 0.001) * Math.exp(-t / 0.012);
    buf[s0 + i]! += amp * env * Math.sin(2 * Math.PI * hz * t);
  }
}

/**
 * Strums: six strings a few ms apart, each with harmonics. Striking a string
 * again replaces its old vibration (the pick stops it), as on a real guitar.
 * `pick` adds the pick's short scrape of noise.
 */
function addStrums(buf: Float32Array, times: number[], { spreadMs = 6, amp = 0.12, mutedMs = 0, pick = 0 } = {}) {
  const midi = [40, 45, 52, 55, 59, 64];
  const r = rng(3);
  const decay = mutedMs ? mutedMs / 1000 : 1.2;
  midi.forEach((m, k) => {
    const hz = 440 * 2 ** ((m - 69) / 12);
    const starts = times.map((t) => Math.round((t + (k * spreadMs) / 1000) * SR));
    starts.forEach((s0, j) => {
      const until = Math.min(buf.length, starts[j + 1] ?? buf.length);
      for (let i = 0; s0 + i < until; i++) {
        const t = i / SR;
        const env = Math.min(1, t / 0.002) * Math.exp(-t / decay);
        if (env < 1e-4 && t > 0.01) break;
        let v = 0;
        for (let h = 1; h <= 6; h++) v += Math.sin(2 * Math.PI * hz * h * t) / h;
        const scrape = t < 0.003 ? pick * 2 * r() : 0;
        buf[s0 + i]! += amp * (env * v * 0.5 + scrape);
      }
    });
  });
}

function run(signal: Float32Array, block = 512, startTime = 10): Onset[] {
  const d = new OnsetDetector({ sampleRate: SR });
  const out: Onset[] = [];
  for (let i = 0; i < signal.length; i += block) {
    const b = signal.subarray(i, Math.min(signal.length, i + block));
    out.push(...d.push(b, startTime + (i + b.length - 1) / SR));
  }
  return out;
}

const ms = (o: Onset, startTime: number, at: number) => (o.time - startTime - at) * 1000;

describe('OnsetDetector', () => {
  it('finds nothing in room noise', () => {
    expect(run(silence(3))).toEqual([]);
  });

  it('times clicks consistently', () => {
    const sig = silence(4);
    const times = [0.5, 1.25, 2.0, 2.75, 3.5];
    times.forEach((t) => addClick(sig, t));
    const got = run(sig);
    expect(got).toHaveLength(times.length);
    const err = got.map((o, i) => ms(o, 10, times[i]!));
    // Within a few ms, and nearly the same every time: calibration absorbs a constant.
    err.forEach((e) => expect(Math.abs(e)).toBeLessThan(3));
    expect(Math.max(...err) - Math.min(...err)).toBeLessThan(1);
  });

  it('hears a quiet click from across the room', () => {
    const sig = silence(2, 0.002);
    addClick(sig, 0.7, 0.02);
    const got = run(sig);
    expect(got).toHaveLength(1);
    expect(Math.abs(ms(got[0]!, 10, 0.7))).toBeLessThan(3);
  });

  it('times a strum from its first string', () => {
    const sig = silence(4);
    const times = [0.4, 1.15, 1.9, 2.65];
    addStrums(sig, times);
    const got = run(sig);
    expect(got).toHaveLength(times.length);
    got.forEach((o, i) => expect(Math.abs(ms(o, 10, times[i]!))).toBeLessThan(3));
  });

  it('times muted strums', () => {
    const sig = silence(3);
    const times = [0.3, 1.05, 1.8, 2.55];
    addStrums(sig, times, { mutedMs: 40, spreadMs: 3, pick: 0.5 });
    const got = run(sig);
    expect(got).toHaveLength(times.length);
    got.forEach((o, i) => expect(Math.abs(ms(o, 10, times[i]!))).toBeLessThan(3));
  });

  it('hears fast strumming with the pick', () => {
    const sig = silence(3);
    // Eighth notes at 90 bpm.
    const times = Array.from({ length: 8 }, (_, i) => 0.4 + i / 3);
    addStrums(sig, times, { pick: 0.4 });
    const got = run(sig);
    expect(got).toHaveLength(times.length);
    got.forEach((o, i) => expect(Math.abs(ms(o, 10, times[i]!))).toBeLessThan(3));
  });

  it('counts a strum once, not once per string', () => {
    const sig = silence(1.5);
    addStrums(sig, [0.5], { spreadMs: 12 });
    expect(run(sig)).toHaveLength(1);
  });

  it('gives the same times whatever the block size', () => {
    const sig = silence(3);
    [0.6, 1.4, 2.2].forEach((t) => addClick(sig, t));
    const a = run(sig, 1024).map((o) => o.time);
    const b = run(sig, 300).map((o) => o.time);
    expect(a).toHaveLength(3);
    a.forEach((t, i) => expect(Math.abs(t - b[i]!)).toBeLessThan(0.0005));
  });
});
