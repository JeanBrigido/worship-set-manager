import { STANDARD_TUNING } from '@wsm/theory';
import { A4, centsOff, midiToHz, nearestNote, nearestString, tuningStrings, type GuitarString, type NoteName } from './notes';
import type { PitchReading } from './pitch';

/**
 * Turns raw pitch readings into a steady tuner display: drops unclear
 * readings, smooths with a short median, waits for two readings before
 * switching notes (so a pluck's attack doesn't flicker), and tracks how long
 * the string has stayed in tune.
 */

export interface TunerOptions {
  /** A string to tune to (0 is the low E), or null to follow whichever string is played. */
  target?: number | null;
  tuning?: readonly number[];
  a4?: number;
  /** Within this many cents counts as in tune. */
  tolerance?: number;
  minClarity?: number;
  /** After this long without a clear reading the tuner goes quiet. */
  quietMs?: number;
}

export interface TunerReading {
  status: 'quiet' | 'note';
  hz: number | null;
  /** The nearest note to what you're playing. */
  note: (NoteName & { cents: number }) | null;
  /** The string being tuned: the target, or the nearest open string. */
  string: (GuitarString & { cents: number }) | null;
  /** What the needle shows: cents from the string, or from the nearest note when no string is close. */
  cents: number | null;
  inTune: boolean;
  /** How long it has stayed in tune, in ms. */
  steadyMs: number;
}

export const QUIET: TunerReading = { status: 'quiet', hz: null, note: null, string: null, cents: null, inTune: false, steadyMs: 0 };

const MEDIAN_OF = 5;
const median = (xs: number[]) => {
  const s = [...xs].sort((a, b) => a - b);
  return s[Math.floor(s.length / 2)]!;
};

export class TunerFilter {
  private target: number | null;
  private tuning: readonly number[];
  private readonly a4: number;
  private readonly tolerance: number;
  private readonly minClarity: number;
  private readonly quietMs: number;

  private recent: number[] = [];
  private midi: number | null = null;
  private pendingMidi: number | null = null;
  private lastHeard = -Infinity;
  private inTuneSince: number | null = null;
  private last: TunerReading = QUIET;

  constructor(opts: TunerOptions = {}) {
    this.target = opts.target ?? null;
    this.tuning = opts.tuning ?? STANDARD_TUNING;
    this.a4 = opts.a4 ?? A4;
    this.tolerance = opts.tolerance ?? 5;
    this.minClarity = opts.minClarity ?? 0.9;
    this.quietMs = opts.quietMs ?? 700;
  }

  setTarget(target: number | null): void {
    this.target = target;
    this.inTuneSince = null;
  }

  /** Switches the open strings (standard, requinto, drop D) and starts listening fresh. */
  setTuning(tuning: readonly number[]): void {
    this.tuning = tuning;
    this.reset();
  }

  reset(): void {
    this.recent = [];
    this.midi = null;
    this.pendingMidi = null;
    this.lastHeard = -Infinity;
    this.inTuneSince = null;
    this.last = QUIET;
  }

  /** Feeds one reading (null for silence) heard at time `t` in ms. */
  push(reading: PitchReading | null, t: number): TunerReading {
    const clear = reading && reading.clarity >= this.minClarity ? reading.hz : null;

    if (clear === null) {
      if (t - this.lastHeard > this.quietMs) {
        this.recent = [];
        this.midi = null;
        this.pendingMidi = null;
        this.inTuneSince = null;
        this.last = { ...this.last, status: 'quiet', inTune: false, steadyMs: 0 };
      }
      return this.last;
    }
    this.lastHeard = t;

    const heardMidi = Math.round(69 + 12 * Math.log2(clear / this.a4));
    if (this.midi === null) {
      this.midi = heardMidi;
    } else if (heardMidi !== this.midi) {
      // A different note: switch only when it shows up twice in a row.
      if (this.pendingMidi === heardMidi) {
        this.midi = heardMidi;
        this.recent = [];
        this.pendingMidi = null;
      } else {
        this.pendingMidi = heardMidi;
        return this.last;
      }
    } else {
      this.pendingMidi = null;
    }

    this.recent.push(clear);
    if (this.recent.length > MEDIAN_OF) this.recent.shift();
    const hz = median(this.recent);

    const note = nearestNote(hz, this.a4);
    let string: (GuitarString & { cents: number }) | null;
    if (this.target !== null) {
      const s = tuningStrings(this.tuning)[this.target]!;
      string = { ...s, cents: centsOff(hz, midiToHz(s.midi, this.a4)) };
    } else {
      const s = nearestString(hz, this.tuning, this.a4);
      string = Math.abs(s.cents) <= 100 ? s : null;
    }
    const cents = string ? string.cents : note.cents;
    const inTune = Math.abs(cents) <= this.tolerance;
    if (inTune) this.inTuneSince ??= t;
    else this.inTuneSince = null;

    this.last = { status: 'note', hz, note, string, cents, inTune, steadyMs: inTune ? t - this.inTuneSince! : 0 };
    return this.last;
  }
}
