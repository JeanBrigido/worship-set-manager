import type { RunNote } from '../scaleRuns';
import { type NoteResult, gradeRun, slipSpot, spotText } from '../../listen/runGrade';
import { slotDue } from '../../listen/strumGrade';
import { type TabExercise, isPicked, noteMidi } from './roads';

/**
 * Tab exercises are graded like the scale runs: for each picked note, the
 * app knows when it's due and which pitch, and looks for it. A tremolo note
 * is judged by its first stroke on the beat and the pitch under it; the
 * strokes themselves aren't counted. Legato notes have no pick and pass.
 */

/** The tab as run notes, so the run grading can judge them. Legato notes count as slides. */
export function asRun(ex: TabExercise): RunNote[] {
  return ex.notes.map((t) => ({ string: t.string, fret: t.fret, midi: noteMidi(t), degree: 0, ...(isPicked(t) ? {} : { slide: true }) }));
}

/** The shortest time between two notes, in beats: the search window scales to it. */
export const shortestGap = (ex: TabExercise) =>
  Math.min(
    1,
    ...ex.notes
      .slice(1)
      .map((t, i) => t.beat - ex.notes[i]!.beat)
      .filter((g) => g > 0),
  );

export function gradeTab(input: {
  ex: TabExercise;
  beatTimes: readonly number[];
  countIn: number;
  heard: Parameters<typeof gradeRun>[0]['heard'];
  latency: number;
  beatLen: number;
  /** Grade only the notes due before this beat (while playing). */
  beforeBeat?: number;
}): NoteResult[] {
  const { ex, beatTimes, countIn, heard, latency, beatLen } = input;
  const upTo = input.beforeBeat === undefined ? ex.notes.length : ex.notes.filter((t) => t.beat < input.beforeBeat!).length;
  const notes = asRun(ex).slice(0, upTo);
  const due = ex.notes.slice(0, upTo).map((t) => slotDue(beatTimes, countIn, t.beat, beatLen));
  return gradeRun({ notes, due, heard, latency, beatLen: beatLen * shortestGap(ex) });
}

/** Picked notes heard in time. */
export const tabScore = (r: readonly NoteResult[]) => r.filter((x) => x.mark === 'ok').length;

/** One line on where it slipped, or null. */
export function tabSpot(ex: TabExercise, results: readonly NoteResult[]): { text: string; from: number; to: number } | null {
  const s = slipSpot(asRun(ex), results);
  if (!s || s.slips < 2) return null;
  // Circle just the notes that slipped, not the whole stretch the text names.
  const slipped = results
    .map((r, i) => i)
    .filter((i) => i >= s.from && i <= s.to && results[i]!.mark !== 'ok' && results[i]!.mark !== 'slide');
  return { text: spotText(s), from: slipped[0] ?? s.from, to: slipped.at(-1) ?? s.to };
}
