import { STANDARD_TUNING, STRING_LABELS, formatNote, noteFromPc } from '@wsm/theory';
import type { RunNote } from '../scaleRuns';
import { type NoteResult, gradeRun, slipSpot, spotText } from '../../listen/runGrade';
import { slotDue } from '../../listen/strumGrade';
import type { Expected, WrittenResult } from '../../listen/written';
import { type TabExercise, isPicked, noteMidi } from './roads';

/**
 * Tab exercises are graded like the scale runs: for each picked note, the
 * app knows when it's due and which pitch, and looks for it. A tremolo note
 * is judged by its first stroke on the beat and the pitch under it; the
 * strokes themselves aren't counted. Legato notes have no pick and pass.
 */

/** The tab as run notes, so the run grading can judge them. Legato notes count as slides. */
export function asRun(ex: TabExercise): RunNote[] {
  return ex.notes.map((t) => ({ string: t.string, fret: t.fret, midi: (noteMidi(t) + (ex.capo ?? 0)), degree: 0, ...(isPicked(t) ? {} : { slide: true }) }));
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

// ---------------------------------------------------------------- detailed listening

/** The tab's notes with the time each is due, for comparing with the notes written down from a take. */
export function tabExpected(ex: TabExercise, beatTimes: readonly number[], countIn: number, beatLen: number): Expected[] {
  return ex.notes.map((t) => ({ midi: (noteMidi(t) + (ex.capo ?? 0)), due: slotDue(beatTimes, countIn, t.beat, beatLen), ...(isPicked(t) ? {} : { free: true }) }));
}

/** The tab's tremolo notes, for counting strokes. */
export const tremNotes = (ex: TabExercise) =>
  ex.notes.filter((t) => t.tech === 'trem').map((t) => ({ beat: t.beat, beats: t.beats, midi: (noteMidi(t) + (ex.capo ?? 0)), string: t.string }));

/** The fret a pitch sits at on a string, or null when it isn't on that string's first 22 frets. */
export function fretOn(string: number, midi: number): number | null {
  const f = midi - STANDARD_TUNING[string]!;
  return f >= 0 && f <= 22 ? f : null;
}

const pitchName = (midi: number) => formatNote(noteFromPc(midi % 12), 'unicode');

/** What went wrong first, in words: the wrong note named by its fret, or the notes not heard. */
export function writtenSpot(ex: TabExercise, results: readonly WrittenResult[]): { title: string; text: string; from: number; to: number } | null {
  const wrong = results.findIndex((r) => r.mark === 'wrong');
  if (wrong >= 0) {
    const t = ex.notes[wrong]!;
    const played = results[wrong]!.played!;
    const onNeck = fretOn(t.string, played);
    const f = onNeck === null ? null : onNeck - (ex.capo ?? 0);
    const where = `the ${STRING_LABELS[t.string]} string`;
    const after = results[wrong + 1]?.mark === 'missed' ? ' The note after it didn’t sound.' : '';
    return f !== null && Math.abs(f - t.fret) <= 5
      ? { title: `Note ${wrong + 1}: fret ${f}, not ${t.fret}`, text: `You played fret ${f} on ${where} where the tab has ${t.fret}.${after}`, from: wrong, to: wrong + (after ? 1 : 0) }
      : {
          title: `Note ${wrong + 1}: ${pitchName(played)}, not ${pitchName(noteMidi(t) + (ex.capo ?? 0))}`,
          text: `The tab has fret ${t.fret} on ${where}; the app heard ${pitchName(played)}.${after}`,
          from: wrong,
          to: wrong + (after ? 1 : 0),
        };
  }
  const missed = results.findIndex((r) => r.mark === 'missed');
  if (missed >= 0) {
    let end = missed;
    while (results[end + 1]?.mark === 'missed') end++;
    return end > missed
      ? { title: `Notes ${missed + 1} to ${end + 1} weren’t heard`, text: 'Keep each note ringing until the next one, and pick it firmly enough for the mic.', from: missed, to: end }
      : { title: `Note ${missed + 1} wasn’t heard`, text: 'Pick it firmly enough for the mic, and let it ring until the next note.', from: missed, to: missed };
  }
  const slipped = results.map((r, i) => (r.mark === 'early' || r.mark === 'late' ? i : -1)).filter((i) => i >= 0);
  if (slipped.length >= 2) {
    const late = slipped.filter((i) => results[i]!.mark === 'late').length;
    return {
      title: late * 2 >= slipped.length ? `${slipped.length} notes came late` : `${slipped.length} notes came early`,
      text: 'The notes were right; the timing slipped. A few goes a little slower will settle it.',
      from: slipped[0]!,
      to: slipped[slipped.length - 1]!,
    };
  }
  return null;
}

/** The tab as steps for the demo; tremolo notes as quick repeated picks. */
export function tabSteps(ex: TabExercise): Array<{ midi: number[]; beats: number }> {
  const out: Array<{ midi: number[]; beats: number }> = [];
  let t = 0;
  for (const n of ex.notes) {
    if (n.beat > t) out.push({ midi: [], beats: n.beat - t });
    if (n.tech === 'trem') for (let k = 0; k < n.beats * 4; k++) out.push({ midi: [noteMidi(n) + (ex.capo ?? 0)], beats: 0.25 });
    else out.push({ midi: [noteMidi(n) + (ex.capo ?? 0)], beats: n.beats });
    t = n.beat + n.beats;
  }
  return out;
}
