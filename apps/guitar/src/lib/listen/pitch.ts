import { fft, nextPow2 } from './fft';

/**
 * Single-note pitch detection with the McLeod pitch method (MPM).
 *
 * MPM looks for the first strong repeat of the waveform (the normalized square
 * difference function), not the loudest frequency. A guitar's low strings put
 * more energy in their overtones than in the note itself, and MPM still finds
 * the note, without the octave jumps a plain FFT peak gives.
 */

export interface PitchOptions {
  sampleRate: number;
  /** Lowest pitch to look for. 60 Hz leaves room for drop D (73 Hz). */
  minHz?: number;
  /** Highest pitch to look for: about the 20th fret on the high E. */
  maxHz?: number;
  /** Below this RMS level the window counts as silence. */
  minRms?: number;
  /** How close to the strongest repeat a peak must be to be chosen (MPM's k). */
  threshold?: number;
}

export interface PitchReading {
  hz: number;
  /** 0 to 1: how cleanly the waveform repeats. Above about 0.9 is a clear note. */
  clarity: number;
  rms: number;
}

/** Detects the pitch of one window of mono samples, or null for silence or noise. */
export function detectPitch(samples: ArrayLike<number>, opts: PitchOptions): PitchReading | null {
  const { sampleRate, minHz = 60, maxHz = 1400, minRms = 0.004, threshold = 0.9 } = opts;
  const n = samples.length;

  let energy = 0;
  let mean = 0;
  for (let i = 0; i < n; i++) mean += samples[i]!;
  mean /= n;
  const x = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    const v = samples[i]! - mean;
    x[i] = v;
    energy += v * v;
  }
  const rms = Math.sqrt(energy / n);
  if (rms < minRms) return null;

  const maxLag = Math.min(n - 1, Math.floor(sampleRate / minHz));
  const minLag = Math.max(2, Math.floor(sampleRate / maxHz));
  if (maxLag <= minLag) return null;

  // Autocorrelation r(tau) through the FFT: zero-pad to avoid wrap-around.
  const size = nextPow2(2 * n);
  const re = new Float64Array(size);
  const im = new Float64Array(size);
  re.set(x);
  fft(re, im);
  for (let i = 0; i < size; i++) {
    re[i] = re[i]! * re[i]! + im[i]! * im[i]!;
    im[i] = 0;
  }
  fft(re, im, true);

  // NSDF n'(tau) = 2 r(tau) / m(tau), with m(tau) the energy of both overlapping parts.
  const nsdf = new Float64Array(maxLag + 2);
  let m = 2 * energy;
  for (let tau = 0; tau <= maxLag + 1 && tau < n; tau++) {
    if (tau > 0) m -= x[tau - 1]! * x[tau - 1]! + x[n - tau]! * x[n - tau]!;
    nsdf[tau] = m > 1e-12 ? (2 * re[tau]!) / m : 0;
  }

  // Key maxima: the highest point between each upward and downward zero crossing.
  const peaks: number[] = [];
  let tau = 1;
  while (tau <= maxLag && nsdf[tau]! > 0) tau++; // skip the lag-0 lobe
  while (tau <= maxLag) {
    while (tau <= maxLag && nsdf[tau]! <= 0) tau++;
    let best = -1;
    while (tau <= maxLag && nsdf[tau]! > 0) {
      if (tau >= minLag && (best < 0 || nsdf[tau]! > nsdf[best]!)) best = tau;
      tau++;
    }
    if (best > 0) peaks.push(best);
  }
  if (!peaks.length) return null;

  const highest = Math.max(...peaks.map((p) => nsdf[p]!));
  const chosen = peaks.find((p) => nsdf[p]! >= threshold * highest)!;

  // Parabolic interpolation around the chosen peak for sub-sample accuracy.
  const a = nsdf[chosen - 1]!;
  const b = nsdf[chosen]!;
  const c = nsdf[chosen + 1] ?? b;
  const denom = a - 2 * b + c;
  const shift = denom !== 0 ? (0.5 * (a - c)) / denom : 0;
  const lag = chosen + shift;
  const clarity = Math.min(1, b - 0.25 * (a - c) * shift);

  return { hz: sampleRate / lag, clarity, rms };
}
