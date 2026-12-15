import { type Chord, parseChord } from '@wsm/theory';
import { describe, expect, it } from 'vitest';
import { type Bar, type HeardChroma, gradeBars, slipText, slipTip, summarize } from '@/lib/listen/barGrade';
import { chromaOf } from '@/lib/listen/chroma';
import { OnsetDetector } from '@/lib/listen/onset';

const SR = 48000;
const BEAT = 0.75; // 80 bpm
const T0 = 1;
const LATENCY = 0.12;
const WIN = 8192;
const HOP = 1024;

function rng(seed = 1) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 2 ** 32 - 0.5;
  };
}

const SHAPES: Record<string, number[]> = {
  G: [43, 47, 50, 55, 59, 67],
  C: [48, 52, 55, 60, 64],
  D: [50, 57, 62, 66],
  Em: [40, 47, 52, 55, 59, 64],
};
const chord = (s: string) => parseChord(s)!;

/** The listening click: a 5 kHz tick with a soft edge, louder than the guitar, as from the phone's speaker. */
function addTicks(buf: Float32Array, times: number[], amp = 0.3) {
  for (const at of times) {
    const s0 = Math.round(at * SR);
    for (let i = 0; i < 0.08 * SR && s0 + i < buf.length; i++) {
      const t = i / SR;
      const edge = t < 0.004 ? 0.5 - 0.5 * Math.cos((Math.PI * t) / 0.004) : 1;
      buf[s0 + i] += amp * edge * Math.exp(-t / 0.015) * Math.sin(2 * Math.PI * 5000 * t);
    }
  }
}

/** Strums: each one restarts every string of its shape (the pick stops the old ring). */
function addStrums(buf: Float32Array, strums: Array<{ at: number; shape: string }>) {
  const r = rng(3);
  const strings = new Map<number, Array<{ s0: number; midi: number }>>();
  for (const { at, shape } of strums) {
    SHAPES[shape]!.forEach((midi, k) => {
      const list = strings.get(k) ?? [];
      list.push({ s0: Math.round((at + k * 0.006) * SR), midi });
      strings.set(k, list);
    });
  }
  for (const list of Array.from(strings.values())) {
    list.sort((a, b) => a.s0 - b.s0);
    list.forEach(({ s0, midi }, j) => {
      const until = Math.min(buf.length, list[j + 1]?.s0 ?? buf.length);
      const hz = 440 * 2 ** ((midi - 69) / 12);
      for (let i = 0; s0 + i < until; i++) {
        const t = i / SR;
        let v = 0;
        for (let h = 1; h <= 6; h++) v += (Math.sin(2 * Math.PI * hz * h * t) / h) * Math.exp(-t * h * 0.8);
        buf[s0 + i] += 0.07 * (Math.min(1, t / 0.002) * Math.exp(-t / 1.2) * v + (t < 0.003 ? 0.6 * r() : 0));
      }
    });
  }
}

/** Runs audio through the same path as the app: onsets below 2.5 kHz, chromas over 8192-sample windows. */
function listen(buf: Float32Array) {
  const det = new OnsetDetector({ sampleRate: SR, maxHz: 2500 });
  const onsets: number[] = [];
  for (let i = 0; i < buf.length; i += 128) {
    const piece = buf.subarray(i, Math.min(buf.length, i + 128));
    for (const o of det.push(piece, (i + piece.length - 1) / SR)) onsets.push(o.time);
  }
  const chromas: HeardChroma[] = [];
  for (let end = WIN; end <= buf.length; end += HOP) chromas.push({ time: (end - 1) / SR, chroma: chromaOf(buf.subarray(end - WIN, end), SR) });
  return { onsets, chromas };
}

function song(progression: string[], barsCount: number) {
  const bars: Bar[] = [];
  for (let b = 0; b < barsCount; b++) {
    const at = T0 + b * 4 * BEAT;
    bars.push({ at, end: at + 4 * BEAT, chord: chord(progression[b % progression.length]!) });
  }
  return bars;
}

describe('gradeBars', () => {
  const prog = ['G', 'C', 'D', 'Em'];
  const bars = song(prog, 8);
  const beats = bars.flatMap((b) => [0, 1, 2, 3].map((k) => b.at + k * BEAT));
  const len = Math.round((T0 + 8 * 4 * BEAT + 1) * SR);
  const room = () => {
    const r = rng(11);
    return new Float32Array(len).map(() => 0.002 * r());
  };
  const grade = (buf: Float32Array) => {
    const { onsets, chromas } = listen(buf);
    const results = gradeBars({ bars, chords: prog.map(chord), onsets, chromas, latency: LATENCY, windowSec: WIN / SR });
    return { results, summary: summarize(results, bars) };
  };

  it('takes nothing from the tick alone', () => {
    const buf = room();
    addTicks(buf, beats.map((b) => b + LATENCY));
    const { results } = grade(buf);
    expect(results.map((r) => r.timing)).toEqual(Array(8).fill('missed'));
  });

  it('passes a clean minute, strummed on every beat over the tick', () => {
    const buf = room();
    addTicks(buf, beats.map((b) => b + LATENCY));
    addStrums(buf, beats.map((b, i) => ({ at: b + LATENCY + (i % 3) * 0.01, shape: prog[Math.floor(i / 4) % 4]! })));
    const { results, summary } = grade(buf);
    expect(results.map((r) => `${r.timing} ${r.chord}`)).toEqual(Array(8).fill('on right'));
    expect(summary).toMatchObject({ bars: 7, ok: 7, clean: true });
  });

  it('finds a late change and a bar still on the old chord', () => {
    const buf = room();
    addTicks(buf, beats.map((b) => b + LATENCY));
    const strums = beats.map((b, i) => {
      const bar = Math.floor(i / 4);
      // Bar 4: the change comes 130 ms late. Bar 6: still playing bar 5's chord.
      const late = bar === 3 && i % 4 === 0 ? 0.13 : 0;
      const shape = bar === 5 ? prog[4 % 4]! : prog[bar % 4]!;
      return { at: b + LATENCY + late, shape };
    });
    addStrums(buf, strums);
    const { results, summary } = grade(buf);
    expect(results[3]).toMatchObject({ timing: 'late', ok: false });
    expect(results[3]!.offsetMs).toBeGreaterThan(100);
    expect(results[5]).toMatchObject({ chord: 'wrong', ok: false });
    expect(results[5]!.heard).toEqual(chord('G'));
    expect(results.filter((r, i) => i !== 3 && i !== 5).every((r) => r.ok)).toBe(true);
    expect(summary.clean).toBe(false);
  });

  it('names a repeated slip for the coach', () => {
    const results = [true, false, true, false, true, true].map((ok, i) => ({
      timing: ok ? ('on' as const) : ('late' as const),
      offsetMs: ok ? 5 : 120,
      chord: 'right' as const,
      ok,
    }));
    const b = song(['G', 'C'], 6);
    const p = summarize(results, b).pattern!;
    expect(p).toMatchObject({ kind: 'late', from: 'G', into: 'C', count: 2 });
    expect(slipText(p)).toBe('Late into C, twice.');
    expect(slipTip(p, 4)).toContain('Lift off G on the “and” of 4');
  });
});

// Keeps the Chord type import used for readers of the fixtures above.
export type { Chord };
