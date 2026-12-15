import { NOTE_ON_TIME_MS } from './runGrade';
import type { WrittenNote } from './transcribe';

/**
 * Detailed listening, the pure part: compares the notes written down from a
 * take with what the tab asked for, note by note, and counts tremolo strokes
 * beat by beat. Times are on the audio clock, in seconds.
 */

/** Overtones the model sometimes writes as notes of their own: an octave, a twelfth and two octaves up. */
const OVERTONES = new Set([12, 19, 24]);
const TOGETHER_SEC = 0.045;

/** Drops overtone ghosts: a note starting with a louder-or-equal note an octave, a twelfth or two octaves below. */
export function dropOvertones(notes: readonly WrittenNote[]): WrittenNote[] {
  return notes.filter(
    (n) =>
      !notes.some((m) => m !== n && OVERTONES.has(n.midi - m.midi) && Math.abs(m.time - n.time) <= TOGETHER_SEC && m.amp >= n.amp * 0.6),
  );
}

export type WrittenMark = 'ok' | 'early' | 'late' | 'wrong' | 'missed' | 'free';

export interface WrittenResult {
  mark: WrittenMark;
  /** The note heard instead, for a wrong note. */
  played: number | null;
  offsetMs: number | null;
}

export interface Expected {
  midi: number;
  /** Audio-clock time it's due, before the phone's delay. */
  due: number;
  /** A hammer-on, pull-off or slide: not picked, so not graded. */
  free?: boolean;
}

/**
 * Each expected note against the written notes: the right pitch near its time
 * is in time (or early or late); another pitch there is a wrong note, and the
 * one heard is kept; nothing there is missed. An octave off counts as right:
 * the model, not the player, is the likelier one to be wrong.
 */
export function compareWritten(input: { expected: readonly Expected[]; notes: readonly WrittenNote[]; latency: number }): {
  results: WrittenResult[];
  extras: WrittenNote[];
} {
  const { expected, notes, latency } = input;
  const used = new Set<number>();
  const results = expected.map((e, i) => {
    const at = e.due + latency;
    const gapBefore = i > 0 ? e.due - expected[i - 1]!.due : 1;
    const gapAfter = i + 1 < expected.length ? expected[i + 1]!.due - e.due : 1;
    const search = Math.min(0.2, Math.max(0.05, Math.min(gapBefore, gapAfter) * 0.5));
    let right = -1;
    let other = -1;
    notes.forEach((n, j) => {
      if (used.has(j)) return;
      const d = Math.abs(n.time - at);
      if (d > search) return;
      const same = n.midi % 12 === e.midi % 12 && Math.abs(n.midi - e.midi) <= 12;
      if (same) {
        if (right < 0 || d < Math.abs(notes[right]!.time - at)) right = j;
      } else if (other < 0 || d < Math.abs(notes[other]!.time - at)) other = j;
    });
    if (right >= 0) {
      used.add(right);
      if (e.free) return { mark: 'free' as const, played: null, offsetMs: null };
      const ms = Math.round((notes[right]!.time - at) * 1000);
      return { mark: (Math.abs(ms) <= NOTE_ON_TIME_MS ? 'ok' : ms < 0 ? 'early' : 'late') as WrittenMark, played: null, offsetMs: ms };
    }
    if (e.free) return { mark: 'free' as const, played: null, offsetMs: null };
    if (other >= 0) {
      used.add(other);
      return { mark: 'wrong' as const, played: notes[other]!.midi, offsetMs: Math.round((notes[other]!.time - at) * 1000) };
    }
    return { mark: 'missed' as const, played: null, offsetMs: null };
  });
  const first = expected[0] ? expected[0].due + latency - 0.2 : -Infinity;
  const last = expected.length ? expected[expected.length - 1]!.due + latency + 0.4 : Infinity;
  const extras = notes.filter((n, j) => !used.has(j) && n.time >= first && n.time <= last);
  return { results, extras };
}

export const writtenScore = (r: readonly WrittenResult[]) => r.filter((x) => x.mark === 'ok').length;

// ---------------------------------------------------------------- tremolo

export interface StrokeBeat {
  /** Beat number in the exercise, from 0. */
  beat: number;
  strokes: number;
  /** The string the tremolo is on during this beat. */
  string: number;
}

/**
 * Strokes in each beat of the tremolo notes: every written note that starts
 * within the beat at (or an octave from) the tremolo's pitch is a stroke.
 */
export function countStrokes(input: {
  /** Tremolo notes: their first beat, length in beats, pitch and string. */
  trem: ReadonlyArray<{ beat: number; beats: number; midi: number; string: number }>;
  beatTime: (beat: number) => number;
  notes: readonly WrittenNote[];
  latency: number;
}): StrokeBeat[] {
  const out: StrokeBeat[] = [];
  for (const t of input.trem) {
    for (let b = 0; b < t.beats; b++) {
      const beat = t.beat + b;
      // A little early is fine: the first stroke of a beat often lands just before it.
      const from = input.beatTime(beat) + input.latency - 0.04;
      const to = input.beatTime(beat + 1) + input.latency - 0.04;
      const strokes = input.notes.filter((n) => n.time >= from && n.time < to && n.midi % 12 === t.midi % 12).length;
      out.push({ beat, strokes, string: t.string });
    }
  }
  return out;
}

export interface StrokeSummary {
  perBeat: number;
  steady: number;
  of: number;
  /** Steady means within this band of the go's own typical rate. */
  band: [number, number];
  /** The longest stretch of thin beats, if any. */
  thin: { from: number; to: number; crossing: boolean } | null;
}

const median = (xs: number[]) => {
  const s = [...xs].sort((a, b) => a - b);
  return s.length ? (s.length % 2 ? s[(s.length - 1) / 2]! : (s[s.length / 2 - 1]! + s[s.length / 2]!) / 2) : 0;
};

export function strokeSummary(beats: readonly StrokeBeat[]): StrokeSummary {
  const counts = beats.map((b) => b.strokes);
  const mid = median(counts);
  const low = Math.max(2, Math.round(mid * 0.75 * 2) / 2);
  const band: [number, number] = [low, Math.max(low + 1, Math.round(mid * 1.3 * 2) / 2)];
  const isSteady = (n: number) => n >= band[0] && n <= band[1];
  let thin: StrokeSummary['thin'] = null;
  let i = 0;
  while (i < beats.length) {
    if (beats[i]!.strokes < band[0]) {
      let j = i;
      while (j + 1 < beats.length && beats[j + 1]!.strokes < band[0]) j++;
      if (!thin || j - i > thin.to - thin.from) {
        const strings = new Set(beats.slice(Math.max(0, i - 1), j + 2).map((b) => b.string));
        thin = { from: beats[i]!.beat, to: beats[j]!.beat, crossing: strings.size > 1 };
      }
      i = j + 1;
    } else i++;
  }
  return {
    perBeat: counts.length ? Math.round((counts.reduce((a, b) => a + b, 0) / counts.length) * 10) / 10 : 0,
    steady: counts.filter(isSteady).length,
    of: counts.length,
    band,
    thin,
  };
}
