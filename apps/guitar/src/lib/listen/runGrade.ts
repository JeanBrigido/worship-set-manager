import type { RunNote } from '@/lib/guitar/scaleRuns';
import { stringName } from '@/lib/guitar/scaleRuns';
import type { HeardNote } from './noteCheck';

/**
 * Grades a scale run note by note. The app knows which note is due on each
 * beat, so for every one it looks for a pick near that beat and checks its
 * pitch: verify, don't transcribe.
 */

export type NoteMark = 'ok' | 'early' | 'late' | 'wrong' | 'missed' | 'slide';

export interface NoteResult {
  mark: NoteMark;
  /** Heard minus due, in ms; null when nothing was heard. */
  offsetMs: number | null;
  /** The note heard, when it was the wrong one. */
  heardMidi: number | null;
}

/** Within this of the beat counts as in time. Single picks have a sharp start, so this can be tight. */
export const NOTE_ON_TIME_MS = 90;

/** How far from the beat to look for a pick: most of half a beat, at most 300 ms. */
export const searchSec = (beatLen: number) => Math.min(0.3, beatLen * 0.45);

/**
 * The right note, or the same note an octave away. Pitch trackers sometimes
 * jump an octave on a low string, and the box only has one of each note in
 * reach anyway, so an octave miss isn't held against you.
 */
export const samePitch = (heard: number, want: number) => heard === want || Math.abs(heard - want) === 12;

export function gradeRun(input: {
  notes: readonly RunNote[];
  /** Audio-clock time each note is due, from the click. */
  due: readonly number[];
  heard: readonly HeardNote[];
  /** This phone's mic delay, in seconds. */
  latency: number;
  beatLen: number;
}): NoteResult[] {
  const { notes, due, heard, latency, beatLen } = input;
  const used = new Set<number>();
  const search = searchSec(beatLen);
  return notes.map((n, i) => {
    if (n.slide) return { mark: 'slide', offsetMs: null, heardMidi: null };
    const at = due[i]! + latency;
    let right: number | null = null;
    let other: number | null = null;
    heard.forEach((h, j) => {
      if (used.has(j)) return;
      const d = h.time - at;
      if (Math.abs(d) > search) return;
      if (samePitch(h.midi, n.midi)) {
        if (right === null || Math.abs(d) < Math.abs(heard[right]!.time - at)) right = j;
      } else if (other === null || Math.abs(d) < Math.abs(heard[other]!.time - at)) other = j;
    });
    if (right !== null) {
      used.add(right);
      const ms = Math.round((heard[right]!.time - at) * 1000);
      return { mark: Math.abs(ms) <= NOTE_ON_TIME_MS ? 'ok' : ms < 0 ? 'early' : 'late', offsetMs: ms, heardMidi: null };
    }
    if (other !== null) {
      used.add(other);
      return { mark: 'wrong', offsetMs: Math.round((heard[other]!.time - at) * 1000), heardMidi: heard[other]!.midi };
    }
    return { mark: 'missed', offsetMs: null, heardMidi: null };
  });
}

export const inTime = (results: readonly NoteResult[]) => results.filter((r) => r.mark === 'ok').length;

/** The spot where most slips happened: a jump between two strings, or one string. */
export interface RunSpot {
  /** Run index of the first and last note of the spot, for a slow fix. */
  from: number;
  to: number;
  /** "the jump between the G and B strings" or "the B string". */
  where: string;
  slips: number;
}

const slipped = (r: NoteResult) => r.mark !== 'ok' && r.mark !== 'slide';

export function slipSpot(notes: readonly RunNote[], results: readonly NoteResult[]): RunSpot | null {
  const spots = new Map<string, { where: string; at: number[] }>();
  results.forEach((r, i) => {
    if (!slipped(r)) return;
    const n = notes[i]!;
    const prev = notes[i - 1];
    // A slip on the first note of a string counts toward the jump onto it.
    const pair = prev && prev.string !== n.string ? [Math.min(prev.string, n.string), Math.max(prev.string, n.string)] : null;
    const id = pair ? `${pair[0]}-${pair[1]}` : `${n.string}`;
    const where = pair ? `the jump between the ${stringName(pair[0]!)} and ${stringName(pair[1]!)} strings` : `the ${stringName(n.string)} string`;
    const s = spots.get(id) ?? { where, at: [] };
    s.at.push(i);
    spots.set(id, s);
  });
  let best: { where: string; at: number[] } | null = null;
  for (const s of Array.from(spots.values())) if (!best || s.at.length > best.at.length) best = s;
  if (!best) return null;
  const first = Math.min(...best.at);
  const last = Math.max(...best.at);
  // Two notes either side, so the fix plays the spot in context. A spot
  // that slipped both ways (going up and coming down) keeps both.
  return { from: Math.max(0, first - 2), to: Math.min(notes.length - 1, last + 2), where: best.where, slips: best.at.length };
}

const times = (n: number) => (n === 1 ? 'once' : n === 2 ? 'twice' : `${n} times`);

/** One line on the spot, for the result card. */
export function spotText(spot: RunSpot): string {
  const w = spot.where[0]!.toUpperCase() + spot.where.slice(1);
  return `${w} slipped ${times(spot.slips)}.`;
}

/** What to say about the last graded note, while the run plays. */
export function noteText(n: RunNote, r: NoteResult): string {
  const name = `The ${n.degree} on the ${stringName(n.string)} string`;
  switch (r.mark) {
    case 'ok':
      return `${name}. Right on the beat.`;
    case 'early':
      return `${name}, a little early.`;
    case 'late':
      return `${name}, a little late.`;
    case 'wrong':
      return `That wasn’t the ${n.degree}. It’s fret ${n.fret} on the ${stringName(n.string)} string.`;
    case 'missed':
      return `Didn’t hear the ${n.degree} on the ${stringName(n.string)} string.`;
    case 'slide':
      return `Slide up to the ${n.degree}.`;
  }
}
