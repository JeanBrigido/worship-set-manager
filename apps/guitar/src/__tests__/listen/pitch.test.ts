import { describe, expect, it } from 'vitest';
import { fft } from '@/lib/listen/fft';
import { centsOff, midiToHz, nearestNote, nearestString } from '@/lib/listen/notes';
import { detectPitch } from '@/lib/listen/pitch';

const SR = 48000;
const N = 4096;

/** A plucked-string-like tone: harmonics with the given amplitudes, a little decay. */
function tone(hz: number, harmonics: number[] = [1], { sr = SR, n = N, amp = 0.3, phase = 0.3 } = {}) {
  const out = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const t = i / sr;
    let v = 0;
    harmonics.forEach((a, h) => {
      v += a * Math.sin(2 * Math.PI * hz * (h + 1) * t + phase * (h + 1));
    });
    out[i] = amp * v * Math.exp(-t * 1.5);
  }
  return out;
}

/** Deterministic noise so the tests never flake. */
function noise(n: number, amp: number, seed = 1) {
  let s = seed;
  const out = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    s = (s * 1103515245 + 12345) & 0x7fffffff;
    out[i] = amp * ((s / 0x7fffffff) * 2 - 1);
  }
  return out;
}

const OPEN = [40, 45, 50, 55, 59, 64];
// Low strings carry more energy in the 2nd and 3rd harmonics than in the note itself.
const GUITARISH = [0.35, 1, 0.8, 0.5, 0.35, 0.2, 0.12];

describe('fft', () => {
  it('round-trips through the inverse transform', () => {
    const re = new Float64Array([1, 2, 3, 4, 0, -1, 0.5, 2]);
    const im = new Float64Array(8);
    const orig = Array.from(re);
    fft(re, im);
    fft(re, im, true);
    re.forEach((v, i) => expect(v).toBeCloseTo(orig[i]!, 9));
  });

  it('puts a pure cosine in its bin', () => {
    const n = 64;
    const re = new Float64Array(n).map((_, i) => Math.cos((2 * Math.PI * 5 * i) / n));
    const im = new Float64Array(n);
    fft(re, im);
    expect(Math.hypot(re[5]!, im[5]!)).toBeCloseTo(n / 2, 6);
    expect(Math.hypot(re[6]!, im[6]!)).toBeLessThan(1e-9);
  });
});

describe('detectPitch', () => {
  it.each(OPEN)('hears open string midi %i as a sine within 1 cent', (midi) => {
    const hz = midiToHz(midi);
    const r = detectPitch(tone(hz), { sampleRate: SR })!;
    expect(Math.abs(centsOff(r.hz, hz))).toBeLessThan(1);
    expect(r.clarity).toBeGreaterThan(0.95);
  });

  it.each(OPEN)('hears open string midi %i with strong overtones, without octave errors', (midi) => {
    const hz = midiToHz(midi);
    const r = detectPitch(tone(hz, GUITARISH), { sampleRate: SR })!;
    expect(Math.abs(centsOff(r.hz, hz))).toBeLessThan(2);
  });

  it('measures a string 7 cents sharp and one 18 cents flat', () => {
    const a = midiToHz(45);
    const sharp = a * 2 ** (7 / 1200);
    const flat = a * 2 ** (-18 / 1200);
    expect(centsOff(detectPitch(tone(sharp, GUITARISH), { sampleRate: SR })!.hz, a)).toBeCloseTo(7, 0);
    expect(centsOff(detectPitch(tone(flat, GUITARISH), { sampleRate: SR })!.hz, a)).toBeCloseTo(-18, 0);
  });

  it('works at 44.1 kHz too', () => {
    const hz = midiToHz(40);
    const r = detectPitch(tone(hz, GUITARISH, { sr: 44100 }), { sampleRate: 44100 })!;
    expect(Math.abs(centsOff(r.hz, hz))).toBeLessThan(2);
  });

  it('hears drop D and the 12th fret of the high E', () => {
    for (const midi of [38, 76]) {
      const hz = midiToHz(midi);
      expect(Math.abs(centsOff(detectPitch(tone(hz, GUITARISH), { sampleRate: SR })!.hz, hz))).toBeLessThan(2);
    }
  });

  it('still hears the note under room noise', () => {
    const hz = midiToHz(50);
    const sig = tone(hz, GUITARISH);
    const n = noise(N, 0.02);
    const mixed = sig.map((v, i) => v + n[i]!);
    const r = detectPitch(mixed, { sampleRate: SR })!;
    expect(Math.abs(centsOff(r.hz, hz))).toBeLessThan(3);
  });

  it('returns nothing for silence', () => {
    expect(detectPitch(new Float32Array(N), { sampleRate: SR })).toBeNull();
    expect(detectPitch(noise(N, 0.001), { sampleRate: SR })).toBeNull();
  });

  it('gives white noise a low clarity', () => {
    const r = detectPitch(noise(N, 0.2, 7), { sampleRate: SR });
    expect(r === null || r.clarity < 0.9).toBe(true);
  });
});

describe('notes', () => {
  it('names the nearest note with sharps and octave', () => {
    expect(nearestNote(440)).toMatchObject({ name: 'A', octave: 4, midi: 69 });
    expect(nearestNote(midiToHz(61) * 2 ** (10 / 1200))).toMatchObject({ name: 'C♯', octave: 4 });
    expect(nearestNote(midiToHz(61) * 2 ** (10 / 1200)).cents).toBeCloseTo(10, 6);
  });

  it('finds the nearest open string', () => {
    expect(nearestString(midiToHz(45) * 2 ** (-30 / 1200))).toMatchObject({ index: 1, label: 'A' });
    expect(nearestString(midiToHz(64))).toMatchObject({ index: 5, label: 'high E' });
  });
});
