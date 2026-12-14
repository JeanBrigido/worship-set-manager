import { STRING_LABELS, STRING_LETTERS, pcNames } from '@wsm/theory';
import { hzToMidi } from './notes';
import type { PitchReading } from './pitch';

/**
 * Hears single picked notes for the "Play it" drills. It doesn't try to work
 * out everything you play: the drill knows the note it asked for, so it only
 * has to catch each new pick and name its pitch.
 *
 * A note counts once per pick: an onset (from `OnsetDetector`) opens a short
 * capture, and the first few clear pitch readings that agree name the note.
 * A string still ringing from before, or the app's own sound, has no new
 * onset, so it is never counted twice.
 */

export interface HeardNote {
  /** Nearest whole note. */
  midi: number;
  hz: number;
  /** How far from `midi` it was, in cents: positive is sharp. */
  cents: number;
  /** Audio-clock time of the pick, in seconds. */
  time: number;
}

export interface NoteCatcherOptions {
  /** Length of one pitch window, in seconds; readings are only used once their window is mostly past the pick. */
  windowSec?: number;
  /** How long after a pick to keep looking for a clear pitch. */
  captureSec?: number;
  /** Clear readings that must agree before the note counts. */
  agree?: number;
  minClarity?: number;
}

export class NoteCatcher {
  private readonly windowSec: number;
  private readonly captureSec: number;
  private readonly agree: number;
  private readonly minClarity: number;
  private armedAt = Infinity;
  private quietUntil = -Infinity;
  private pick: number | null = null;
  private readings: number[] = [];

  constructor(opts: NoteCatcherOptions = {}) {
    this.windowSec = opts.windowSec ?? 4096 / 48000;
    this.captureSec = opts.captureSec ?? 0.5;
    this.agree = opts.agree ?? 3;
    this.minClarity = opts.minClarity ?? 0.9;
  }

  /** Start counting picks from `time` on (the moment the question appears). */
  arm(time: number): void {
    this.armedAt = time;
    this.pick = null;
    this.readings = [];
  }

  /** Stop counting until `arm` is called again. */
  disarm(): void {
    this.armedAt = Infinity;
    this.pick = null;
    this.readings = [];
  }

  /** Ignore picks before `time`, for example while the app plays the note itself. */
  quietUntilTime(time: number): void {
    this.quietUntil = Math.max(this.quietUntil, time);
    if (this.pick !== null && this.pick < time) {
      this.pick = null;
      this.readings = [];
    }
  }

  onset(time: number): void {
    if (time < this.armedAt || time < this.quietUntil) return;
    // A new pick replaces one still being captured.
    this.pick = time;
    this.readings = [];
  }

  /** Feeds one pitch reading (null for silence); returns a note when one is caught. */
  pitch(reading: PitchReading | null, endTime: number): HeardNote | null {
    const pick = this.pick;
    if (pick === null) return null;
    if (endTime - pick > this.captureSec + this.windowSec) {
      // Nothing clear came of that pick: a muted string, a knock, a cough.
      this.pick = null;
      this.readings = [];
      return null;
    }
    // Skip windows that still hold mostly the sound from before the pick.
    if (endTime - pick < this.windowSec * 0.75) return null;
    if (!reading || reading.clarity < this.minClarity) return null;

    const m = hzToMidi(reading.hz);
    // Keep only readings that agree with the newest one (within 40 cents).
    this.readings = this.readings.filter((r) => Math.abs(r - m) < 0.4);
    this.readings.push(m);
    if (this.readings.length < this.agree) return null;

    const sorted = [...this.readings].sort((a, b) => a - b);
    const mid = sorted[Math.floor(sorted.length / 2)]!;
    const midi = Math.round(mid);
    this.pick = null;
    this.readings = [];
    return { midi, hz: 440 * 2 ** ((mid - 69) / 12), cents: Math.round((mid - midi) * 100), time: pick };
  }
}

export interface NoteTarget {
  /** The exact note asked for. */
  midi: number;
  string: number;
  /** Null when the drill asks for the open string by name. */
  fret: number | null;
}

export type NoteVerdict =
  | { kind: 'right'; heard: HeardNote }
  /** The right note name, in another octave: the wrong spot on the neck. */
  | { kind: 'octave'; heard: HeardNote; octaves: number }
  /** Another note; `semitones` is heard minus asked (also frets, on the same string). */
  | { kind: 'wrong'; heard: HeardNote; semitones: number };

export function judgeNote(heard: HeardNote, target: NoteTarget): NoteVerdict {
  const d = heard.midi - target.midi;
  if (d === 0) return { kind: 'right', heard };
  if (d % 12 === 0) return { kind: 'octave', heard, octaves: d / 12 };
  return { kind: 'wrong', heard, semitones: d };
}

/** Past this, the guitar is probably out of tune rather than the note being bent. */
export const OUT_OF_TUNE_CENTS = 30;

const name = (midi: number) => pcNames(((midi % 12) + 12) % 12).sharp;
const frets = (n: number) => (n === 1 ? 'one fret' : n === 2 ? 'two frets' : `${n} frets`);

/** What to say after a note is heard. Short: it shows under the neck while you play. */
export function verdictText(v: NoteVerdict, target: NoteTarget): { title: string; detail: string } {
  const want = name(target.midi);
  const where = `the ${STRING_LABELS[target.string]} string`;
  const spot = target.fret === null || target.fret === 0 ? `open on ${where}` : `fret ${target.fret} on ${where}`;
  if (v.kind === 'right') {
    const tune = Math.abs(v.heard.cents) > OUT_OF_TUNE_CENTS ? ` It sounded ${Math.abs(v.heard.cents)} cents ${v.heard.cents < 0 ? 'flat' : 'sharp'}: worth a tune.` : '';
    return { title: `Yes, ${want}`, detail: `${spot[0]!.toUpperCase()}${spot.slice(1)}.${tune}` };
  }
  if (v.kind === 'octave') {
    return {
      title: `Right note, ${v.octaves > 0 ? 'too high' : 'too low'}`,
      detail: `That ${want} was ${Math.abs(v.octaves) === 1 ? 'an octave' : `${Math.abs(v.octaves) === 2 ? 'two' : Math.abs(v.octaves)} octaves`} ${v.octaves > 0 ? 'up' : 'down'}. Find it on ${where}: ${target.fret ? `it’s at fret ${target.fret}` : 'it’s the open string'}.`,
    };
  }
  const heard = name(v.heard.midi);
  const n = Math.abs(v.semitones);
  if (target.fret !== null && target.fret > 0 && n <= 3) {
    return {
      title: `That was ${heard}`,
      detail: `${want} is ${frets(n)} ${v.semitones > 0 ? 'lower, toward the head' : 'higher, toward the body'}. Try again.`,
    };
  }
  if (target.fret === null) {
    // String names: say which string it is, counted the way it's taught.
    const count = STRING_LETTERS.slice(0, target.string + 1).join(', ');
    return { title: `That was ${heard}`, detail: `${want} is string ${6 - target.string}. From the thickest: ${count}. Try again.` };
  }
  return { title: `That was ${heard}`, detail: `${want} is ${spot}. Try again.` };
}
