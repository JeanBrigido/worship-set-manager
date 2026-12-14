import { describe, expect, it } from 'vitest';
import { NoteCatcher, judgeNote, verdictText, type HeardNote, type NoteTarget } from '@/lib/listen/noteCheck';
import { OnsetDetector } from '@/lib/listen/onset';
import { detectPitch } from '@/lib/listen/pitch';

const SR = 48000;
const WIN = 4096;
const HOP = 1024;

function rng(seed = 1) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 2 ** 32 - 0.5;
  };
}

function room(sec: number, noise = 0.002): Float32Array {
  const r = rng(5);
  const out = new Float32Array(Math.round(sec * SR));
  for (let i = 0; i < out.length; i++) out[i] = noise * 2 * r();
  return out;
}

/**
 * A picked note with harmonics and a short pick scrape. A new pick on the
 * same string cuts off the old one, so give `until` for that.
 */
function addNote(buf: Float32Array, at: number, midi: number, { amp = 0.2, until = Infinity, decay = 1.5 } = {}) {
  const r = rng(Math.round(midi * 7 + at * 100));
  const hz = 440 * 2 ** ((midi - 69) / 12);
  const s0 = Math.round(at * SR);
  const end = Math.min(buf.length, Math.round(until * SR));
  for (let i = 0; s0 + i < end; i++) {
    const t = i / SR;
    const env = Math.min(1, t / 0.002) * Math.exp(-t / decay);
    let v = 0;
    for (let h = 1; h <= 6; h++) v += (Math.sin(2 * Math.PI * hz * h * t) / h) * Math.exp(-t * h * 0.6);
    buf[s0 + i]! += amp * (env * v * 0.5 + (t < 0.003 ? 0.3 * r() : 0));
  }
}

/** Runs a signal through the same path as the mic hook. */
function listen(signal: Float32Array, armAt = 0, quiet?: [number, number]): HeardNote[] {
  const start = 10;
  const onsets = new OnsetDetector({ sampleRate: SR });
  const catcher = new NoteCatcher({ windowSec: WIN / SR });
  catcher.arm(start + armAt);
  const out: HeardNote[] = [];
  const win = new Float32Array(WIN);
  let filled = 0;
  for (let i = 0; i < signal.length; i += HOP) {
    if (quiet && i / SR >= quiet[0] && (i - HOP) / SR < quiet[0]) catcher.quietUntilTime(start + quiet[1]);
    const block = signal.subarray(i, Math.min(signal.length, i + HOP));
    const end = start + (i + block.length - 1) / SR;
    // The worklet's onset detector sees 128-sample pieces.
    for (let j = 0; j < block.length; j += 128) {
      const piece = block.subarray(j, Math.min(block.length, j + 128));
      for (const o of onsets.push(piece, start + (i + j + piece.length - 1) / SR)) catcher.onset(o.time);
    }
    win.copyWithin(0, block.length);
    win.set(block, WIN - block.length);
    filled += block.length;
    if (filled < WIN) continue;
    const note = catcher.pitch(detectPitch(win, { sampleRate: SR }), end);
    if (note) out.push({ ...note, time: note.time - start });
  }
  return out;
}

describe('NoteCatcher', () => {
  it('hears nothing in a quiet room', () => {
    expect(listen(room(3))).toEqual([]);
  });

  it('names a picked note on each string, once, near the pick', () => {
    for (const midi of [40, 45, 53, 57, 62, 67, 71, 76]) {
      const sig = room(2.5);
      addNote(sig, 0.6, midi);
      const got = listen(sig);
      expect(got.map((n) => n.midi), `midi ${midi}`).toEqual([midi]);
      expect(Math.abs(got[0]!.time - 0.6)).toBeLessThan(0.03);
      expect(Math.abs(got[0]!.cents)).toBeLessThan(10);
    }
  });

  it('catches each new pick, including the same note again', () => {
    const sig = room(4);
    addNote(sig, 0.5, 53, { until: 1.5 });
    addNote(sig, 1.5, 53, { until: 2.5 });
    addNote(sig, 2.5, 52);
    expect(listen(sig).map((n) => n.midi)).toEqual([53, 53, 52]);
  });

  it('ignores a string that was already ringing when the question appeared', () => {
    const sig = room(3);
    addNote(sig, 0.3, 45, { decay: 3 });
    expect(listen(sig, 0.8)).toEqual([]);
  });

  it('ignores picks while the app plays the note itself', () => {
    const sig = room(3);
    addNote(sig, 0.5, 60, { until: 2 });
    addNote(sig, 2, 57);
    const got = listen(sig, 0, [0.4, 1.6]);
    expect(got.map((n) => n.midi)).toEqual([57]);
  });

  it('reads a flat guitar as the note, and says how flat', () => {
    const sig = room(2.5);
    addNote(sig, 0.5, 52.6); // F3 played 40 cents flat
    const [n] = listen(sig);
    expect(n!.midi).toBe(53);
    expect(n!.cents).toBeGreaterThan(-50);
    expect(n!.cents).toBeLessThan(-30);
  });
});

describe('judgeNote and verdictText', () => {
  const heard = (midi: number, cents = 0): HeardNote => ({ midi, hz: 0, cents, time: 0 });
  const fOnA: NoteTarget = { midi: 53, string: 1, fret: 8 };

  it('accepts the exact note', () => {
    const v = judgeNote(heard(53), fOnA);
    expect(v.kind).toBe('right');
    expect(verdictText(v, fOnA)).toEqual({ title: 'Yes, F', detail: 'Fret 8 on the A string.' });
  });

  it('suggests a tune when the right note is well off', () => {
    expect(verdictText(judgeNote(heard(53, -38), fOnA), fOnA).detail).toContain('38 cents flat');
  });

  it('calls the right note in another octave the wrong spot', () => {
    const v = judgeNote(heard(41), fOnA);
    expect(v).toMatchObject({ kind: 'octave', octaves: -1 });
    expect(verdictText(v, fOnA)).toEqual({ title: 'Right note, too low', detail: 'That F was an octave down. Find it on the A string: it’s at fret 8.' });
  });

  it('counts octaves', () => {
    const lowE: NoteTarget = { midi: 40, string: 0, fret: null };
    expect(verdictText(judgeNote(heard(64), lowE), lowE)).toEqual({ title: 'Right note, too high', detail: 'That E was two octaves up. Find it on the low E string: it’s the open string.' });
  });

  it('counts the frets to a near miss', () => {
    const v = judgeNote(heard(52), fOnA);
    expect(v).toMatchObject({ kind: 'wrong', semitones: -1 });
    expect(verdictText(v, fOnA)).toEqual({ title: 'That was E', detail: 'F is one fret higher, toward the body. Try again.' });
    expect(verdictText(judgeNote(heard(55), fOnA), fOnA).detail).toBe('F is two frets lower, toward the head. Try again.');
  });

  it('gives the spot for a far miss, and counts strings for string names', () => {
    expect(verdictText(judgeNote(heard(60), fOnA), fOnA).detail).toBe('F is fret 8 on the A string. Try again.');
    const openD: NoteTarget = { midi: 50, string: 2, fret: null };
    expect(verdictText(judgeNote(heard(45), openD), openD).detail).toBe('D is string 4. From the thickest: E, A, D. Try again.');
  });
});
