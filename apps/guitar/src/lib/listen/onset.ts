import { fft } from './fft';

/**
 * Finds the moments sounds start (a strum, a picked note, a click) in a live
 * mic stream. Spectral flux on short frames finds each attack; the exact start
 * is then read off the loudness envelope at 1 ms resolution, so a click and a
 * strum are both timed from their first sound, not their loudest point.
 */

export interface Onset {
  /** Audio-clock time, in seconds, the sound started. */
  time: number;
  /** How sharp the attack was (spectral flux); bigger is clearer. */
  strength: number;
}

export interface OnsetOptions {
  sampleRate: number;
  /** FFT frame length in samples. */
  frameSize?: number;
  /** Samples between frames. */
  hop?: number;
  /** Two onsets closer than this are one sound. */
  minGapMs?: number;
  /** Frames quieter than this RMS never start a sound. */
  minRms?: number;
  /**
   * Ignore everything above this frequency. Listening checks play a high
   * tick and listen below it, so the tick is never taken for a strum.
   */
  maxHz?: number;
}

const FLUX_HISTORY = 24;
const GAMMA = 10;
const LAG = 3;
/** Minimum rise over the background, so a dead-quiet room doesn't trigger on nothing. */
const FLOOR = 5;
/** Getting this much louder than anything in the last ~100 ms is a new sound. */
const RISE_DB = 3;
/** Frames of loudness history (~100 ms at the default hop). */
const DB_HISTORY = 40;

export class OnsetDetector {
  private readonly sr: number;
  private readonly n: number;
  private readonly hop: number;
  private readonly minGap: number;
  private readonly minRms: number;
  private readonly win: Float32Array;
  private readonly kLo: number;
  private readonly kHi: number;
  /** Last bin used. */
  private readonly kTop: number;
  private readonly banded: boolean;

  /** The last `buf.length` samples; `start` is the absolute index of buf[0]. */
  private buf: Float32Array;
  private start = 0;
  private total = 0;
  /** Audio-clock time of absolute sample 0. */
  private anchor = 0;
  private nextFrameEnd: number;

  /** Recent log spectra, newest last, to compare against a few frames back. */
  private past: Float64Array[] = [];
  /** Recent frame loudness in dB, aligned with `past`. */
  private pastDb: number[] = [];
  private rise: number[] = [];
  /** Frame loudness above 250 Hz in dB, aligned with `flux`. */
  private db: number[] = [];
  private flux: number[] = [];
  private fluxEnd: number[] = [];
  private lastOnsetIdx = -Infinity;

  constructor(opts: OnsetOptions) {
    this.sr = opts.sampleRate;
    this.n = opts.frameSize ?? 512;
    this.hop = opts.hop ?? 128;
    this.minGap = Math.round(((opts.minGapMs ?? 70) / 1000) * this.sr);
    this.minRms = opts.minRms ?? 0.0005;
    this.win = new Float32Array(this.n);
    for (let i = 0; i < this.n; i++) this.win[i] = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / (this.n - 1));
    this.kLo = Math.max(1, Math.floor((60 * this.n) / this.sr));
    this.kHi = Math.ceil((250 * this.n) / this.sr);
    this.banded = !!opts.maxHz;
    this.kTop = opts.maxHz ? Math.min(this.n / 2, Math.floor((opts.maxHz * this.n) / this.sr)) : this.n / 2;
    this.buf = new Float32Array(Math.max(this.n * 3, Math.round(0.12 * this.sr)));
    this.nextFrameEnd = this.n - 1;
  }

  reset(): void {
    this.buf.fill(0);
    this.start = 0;
    this.total = 0;
    this.nextFrameEnd = this.n - 1;
    this.past = [];
    this.pastDb = [];
    this.rise = [];
    this.db = [];
    this.flux = [];
    this.fluxEnd = [];
    this.lastOnsetIdx = -Infinity;
  }

  private timeOf(idx: number): number {
    return this.anchor + idx / this.sr;
  }

  private sample(idx: number): number {
    return this.buf[idx - this.start] ?? 0;
  }

  /** Adds contiguous new samples whose last one is at `endTime`; returns onsets found so far. */
  push(block: Float32Array, endTime: number): Onset[] {
    // Append to the history buffer.
    const len = this.buf.length;
    if (block.length >= len) {
      this.buf.set(block.subarray(block.length - len));
    } else {
      this.buf.copyWithin(0, block.length);
      this.buf.set(block, len - block.length);
    }
    this.total += block.length;
    this.start = this.total - len;
    this.anchor = endTime - (this.total - 1) / this.sr;

    const found: Onset[] = [];
    while (this.nextFrameEnd < this.total) {
      const o = this.frame(this.nextFrameEnd);
      if (o) found.push(o);
      this.nextFrameEnd += this.hop;
    }
    return found;
  }

  private frame(end: number): Onset | null {
    const n = this.n;
    const re = new Float64Array(n);
    const im = new Float64Array(n);
    let sq = 0;
    for (let i = 0; i < n; i++) {
      const s = this.sample(end - n + 1 + i);
      sq += s * s;
      re[i] = s * this.win[i]!;
    }
    let rms = Math.sqrt(sq / n);
    fft(re, im);
    const bins = n / 2 + 1;
    const mag = new Float64Array(bins);
    let hiPower = 0;
    let bandPower = 0;
    for (let k = 0; k < bins; k++) {
      const p = re[k]! * re[k]! + im[k]! * im[k]!;
      if (k >= this.kHi && k <= this.kTop) hiPower += p;
      if (k >= this.kLo && k <= this.kTop) bandPower += p;
      mag[k] = Math.log1p(GAMMA * Math.sqrt(p));
    }
    // With a top frequency, loudness is judged in the band too, so a loud tick
    // above it can't make the band's quiet leakage look like a strum.
    // (Parseval, with the Hann window's power gain of 0.375.)
    if (this.banded) rms = Math.sqrt((2 * bandPower) / (n * n * 0.375));
    // SuperFlux: rise over the spectrum LAG frames back, widened across
    // neighboring bins, so ringing strings beating or bending don't count.
    let f = 0;
    if (this.past.length >= LAG) {
      const ref = this.past[this.past.length - LAG]!;
      for (let k = this.kLo; k < Math.min(bins - 1, this.kTop); k++) {
        const r = Math.max(ref[k - 1]!, ref[k]!, ref[k + 1]!);
        f += Math.max(0, mag[k]! - r);
      }
    }
    // Loudness above 250 Hz: a 10 ms frame is shorter than one cycle of the
    // low E, so full-band loudness wobbles with the wave's phase.
    const db = 10 * Math.log10(hiPower + 1e-12);
    // Rise over the loudest moment of the last ~100 ms (before the last few
    // frames): climbing back out of a beat's dip never counts, a new strike does.
    let ref = -Infinity;
    for (let i = 0; i <= this.pastDb.length - LAG; i++) ref = Math.max(ref, this.pastDb[i]!);
    const riseDb = Number.isFinite(ref) ? db - ref : 0;
    const warm = this.past.length >= LAG;
    this.past.push(mag);
    this.pastDb.push(db);
    if (this.past.length > LAG) this.past.shift();
    if (this.pastDb.length > DB_HISTORY) this.pastDb.shift();
    if (!warm) return null;
    if (rms < this.minRms) f = 0;

    this.flux.push(f);
    this.fluxEnd.push(end);
    this.rise.push(rms < this.minRms * 4 ? 0 : riseDb);
    this.db.push(db);
    if (this.flux.length > FLUX_HISTORY + 3) {
      this.flux.shift();
      this.fluxEnd.shift();
      this.rise.shift();
      this.db.shift();
    }
    const L = this.flux.length;
    // Wait for enough background to judge against.
    if (L < 12) return null;

    // Is the previous frame a peak, either in spectral flux above the recent
    // background, or in a sudden jump in loudness (a chord struck again while
    // it still rings barely changes the spectrum's shape, but it gets louder)?
    if (!this.fluxPeak(L) && !this.risePeak(L)) return null;

    const at = this.attackStart(L);
    if (at - this.lastOnsetIdx < this.minGap) return null;
    this.lastOnsetIdx = at;
    return { time: this.timeOf(at), strength: this.flux[L - 2]! };
  }

  private fluxPeak(L: number): boolean {
    const a = this.flux[L - 3]!;
    const b = this.flux[L - 2]!;
    const c = this.flux[L - 1]!;
    if (!(b > a && b >= c)) return false;
    const hist = this.flux.slice(0, L - 2).sort((x, y) => x - y);
    const med = hist[Math.floor(hist.length / 2)]!;
    const mad = hist.map((x) => Math.abs(x - med)).sort((x, y) => x - y)[Math.floor(hist.length / 2)]!;
    return b >= med + 4 * mad + FLOOR && b >= 2 * med;
  }

  private risePeak(L: number): boolean {
    const a = this.rise[L - 3]!;
    const b = this.rise[L - 2]!;
    const c = this.rise[L - 1]!;
    return b > a && b >= c && b >= RISE_DB;
  }

  /**
   * When the attack began, in (fractional) samples: where the frame loudness
   * crossed halfway (in dB) from the background to the attack's level,
   * interpolated between frames and taken at the frame's center.
   */
  private attackStart(L: number): number {
    const p = L - 2;
    const peakDb = Math.max(this.db[p]!, this.db[L - 1]!);
    let bgDb = Infinity;
    for (let i = Math.max(0, p - 14); i <= p - LAG - 1; i++) bgDb = Math.min(bgDb, this.db[i]!);
    if (!Number.isFinite(bgDb)) bgDb = this.db[0]!;
    const half = bgDb + 0.5 * (peakDb - bgDb);
    let k = p;
    while (k > 0 && k > p - LAG - 2 && this.db[k - 1]! >= half) k--;
    let pos = this.fluxEnd[k]!;
    if (k > 0 && this.db[k]! > this.db[k - 1]!) {
      const frac = (half - this.db[k - 1]!) / (this.db[k]! - this.db[k - 1]!);
      pos = this.fluxEnd[k - 1]! + Math.max(0, Math.min(1, frac)) * (this.fluxEnd[k]! - this.fluxEnd[k - 1]!);
    }
    return pos - this.n / 2;
  }
}
