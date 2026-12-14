import type { TunerReading } from './tuner';

/** Holding in tune this long marks a string as tuned. */
export const TUNED_AFTER_MS = 700;

export interface TunerWords {
  /** The big line: "12 cents flat", "In tune". */
  main: string;
  /** What to do about it. */
  advice: string;
  /** Held in tune long enough to count. */
  done: boolean;
}

/** What the tuner says about a reading, in plain words. */
export function tunerWords(r: TunerReading): TunerWords {
  if (r.status === 'quiet' || r.cents === null) {
    return { main: r.note ? 'Play it again' : 'Play a string', advice: 'Pluck one string and let it ring.', done: false };
  }
  const c = r.cents;
  const off = Math.round(Math.abs(c));
  if (r.inTune) {
    return r.steadyMs >= TUNED_AFTER_MS
      ? { main: 'In tune', advice: 'Next string.', done: true }
      : { main: 'Almost there', advice: 'Let it ring a moment.', done: false };
  }
  const flat = c < 0;
  if (off > 50) {
    return {
      main: flat ? 'Way flat' : 'Way sharp',
      advice: flat ? 'More than a half step low. Tighten the string.' : 'More than a half step high. Loosen the string.',
      done: false,
    };
  }
  const advice = flat
    ? off > 20 ? 'Tighten the string: turn the peg to raise it.' : 'Tighten it a little.'
    : off > 20 ? 'Loosen the string: turn the peg to lower it.' : 'Loosen it a little.';
  return { main: `${off} ${off === 1 ? 'cent' : 'cents'} ${flat ? 'flat' : 'sharp'}`, advice, done: false };
}
