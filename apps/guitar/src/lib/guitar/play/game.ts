import { type Key, type NumberChord, chordToNumber, keyName, parseChord } from '@wsm/theory';
import type { Skill, StrumExercise } from '@/lib/guitar/roads/roads';
import { SKILLS } from '@/lib/guitar/roads/roads';
import { STRUM_ON_TIME_MS } from '@/lib/listen/strumGrade';

/**
 * The play-along game: a groove's bass notes and strums slide down two lanes
 * to the ring, and each one is judged as it lands, from what the mic hears
 * (or a tap). Only timing is graded: the app can't tell a bass note from a
 * strum, so the lanes say what to play and the clock says how it went.
 */

export type Lane = 'bass' | 'strum';
export type HitKind = 'hit' | 'late' | 'early' | 'miss';

export interface GameNote {
  i: number;
  /** Song beat it's due on, from 0 (after the count-in). */
  beat: number;
  lane: Lane;
  /** Which go of the pattern (a bar) it's in. */
  go: number;
  /** First note of a go whose chord differs from the go before. */
  change: boolean;
}

export interface NoteResult {
  kind: HitKind;
  /** How far off, in ms (positive is late); null for a miss. */
  ms: number | null;
}

/** On the beat: the same window the strum patterns use, since a strum smears over ~30 ms. */
export const HIT_MS = STRUM_ON_TIME_MS;

/** The pattern is played this many times through, so a run lasts about half a minute. */
export const PASSES = 2;

export interface Groove {
  skill: Skill;
  ex: StrumExercise;
  bpm: number;
  /** One chord name per go. */
  chords: string[];
  numbers: NumberChord[];
  keyText: string;
  notes: GameNote[];
}

/** The strum patterns from the roads, which are what the game plays. */
export const GROOVE_SKILLS: readonly Skill[] = SKILLS.filter((s) => s.exercise.kind === 'strum');

export function grooveOf(skill: Skill, bpm = skill.bpm.start): Groove | null {
  const ex = skill.exercise;
  if (ex.kind !== 'strum') return null;
  const chords = Array.from({ length: PASSES }, () => ex.chords).flat();
  const first = parseChord(chords[0]!);
  // The first chord is home: these patterns start on the 1.
  const key: Key | null = first ? { tonic: first.root, mode: 'major' } : null;
  const numbers = chords.map((c) => {
    const parsed = parseChord(c);
    return parsed && key ? chordToNumber(parsed, key) : ({ degree: 1, accidental: 0, suffix: '' } as NumberChord);
  });
  const notes: GameNote[] = [];
  chords.forEach((chord, go) => {
    ex.slots.forEach((slot, k) => {
      notes.push({
        i: notes.length,
        beat: go * ex.cycleBeats + slot.at,
        lane: slot.kind === 'b' ? 'bass' : 'strum',
        go,
        change: k === 0 && go > 0 && chord !== chords[go - 1],
      });
    });
  });
  return { skill, ex, bpm, chords, numbers, keyText: key ? keyName(key, 'unicode') : chords[0]!, notes };
}

/** How far either side of its beat a sound can land and still count for a note, in seconds. */
export function windowOf(notes: readonly GameNote[], i: number, beatLen: number): number {
  const n = notes[i]!;
  const prev = notes[i - 1];
  const next = notes[i + 1];
  const gaps = [prev ? n.beat - prev.beat : Infinity, next ? next.beat - n.beat : Infinity];
  return Math.min(0.25, Math.min(...gaps) * beatLen * 0.45);
}

export const kindOf = (ms: number): HitKind => (Math.abs(ms) <= HIT_MS ? 'hit' : ms < 0 ? 'early' : 'late');

/**
 * Judges every note due so far against the sounds heard. Each sound counts
 * for one note at most; a note with nothing near it is missed once its
 * window has passed. Notes still to come are null.
 */
export function judge(input: {
  notes: readonly GameNote[];
  /** Audio-clock time each song beat is due. */
  due: (beat: number) => number;
  /** Audio-clock times sounds started. */
  onsets: readonly number[];
  /** This phone's mic delay, in seconds. */
  latency: number;
  beatLen: number;
  now: number;
}): (NoteResult | null)[] {
  const { notes, due, onsets, latency, beatLen, now } = input;
  const used = new Set<number>();
  return notes.map((n) => {
    const at = due(n.beat) + latency;
    const w = windowOf(notes, n.i, beatLen);
    if (at - w > now) return null;
    let best: number | null = null;
    onsets.forEach((t, j) => {
      if (used.has(j) || t > now || Math.abs(t - at) > w) return;
      if (best === null || Math.abs(t - at) < Math.abs(onsets[best]! - at)) best = j;
    });
    if (best !== null) {
      used.add(best);
      const ms = Math.round((onsets[best]! - at) * 1000);
      return { kind: kindOf(ms), ms };
    }
    return now > at + w ? { kind: 'miss', ms: null } : null;
  });
}

export interface Tally {
  score: number;
  combo: number;
  best: number;
  hits: number;
  judged: number;
  /** The newest judged note. */
  last: { i: number; result: NoteResult } | null;
}

/** Points multiply every 8 hits in a row, up to ×5. */
export const multiplier = (combo: number) => 1 + Math.min(4, Math.floor(combo / 8));

/** Score, combo and hits from the results so far, in order. Late or early keeps the combo; a miss ends it. */
export function tally(results: readonly (NoteResult | null)[]): Tally {
  const t: Tally = { score: 0, combo: 0, best: 0, hits: 0, judged: 0, last: null };
  results.forEach((r, i) => {
    if (!r) return;
    t.judged++;
    t.last = { i, result: r };
    if (r.kind === 'hit') {
      t.combo++;
      t.hits++;
      t.score += 100 * multiplier(t.combo);
    } else if (r.kind === 'miss') {
      t.combo = 0;
    } else {
      t.score += 50;
    }
    t.best = Math.max(t.best, t.combo);
  });
  return t;
}

/** On time as a whole percentage of what's been judged, or null before anything is. */
export const onTimePercent = (t: Tally) => (t.judged ? Math.round((100 * t.hits) / t.judged) : null);

/**
 * The demo player: steady, but late on chord changes (the weak spot most
 * players have), now and then early, and one miss a pass.
 */
export function demoOffsetMs(n: GameNote): number | null {
  if (n.i % 23 === 11) return null;
  if (n.change) return 96 + ((n.i * 7) % 20);
  const jitter = [8, -12, 14, -4, 21, 9, -18, 6, 3, -9, 12, 4];
  if (n.i % 13 === 4) return -104;
  return jitter[n.i % jitter.length]!;
}

/** What the last judgment says, in a line or two. */
export function feedbackText(n: GameNote, r: NoteResult, numberText: string, heardBy: 'mic' | 'tap'): { title: string; sub: string } {
  if (r.kind === 'hit') return { title: 'Hit', sub: 'On the beat.' };
  if (r.kind === 'miss') return { title: 'Missed', sub: heardBy === 'mic' ? 'Nothing heard on that beat.' : 'No tap on that beat.' };
  const ms = Math.abs(r.ms ?? 0);
  if (r.kind === 'late') {
    return { title: `Late ${ms} ms`, sub: n.change ? `Behind the beat, on the change to the ${numberText}.` : 'Behind the beat.' };
  }
  return { title: `Early ${ms} ms`, sub: n.lane === 'bass' ? 'Ahead of the beat. Let the bass note breathe.' : 'Ahead of the beat. Wait for it.' };
}

// ---------------------------------------------------------------- records

export interface GrooveBest {
  score: number;
  onTime: number;
  bpm: number;
  at: number;
}

const KEY = 'gtr-groove-best';

export function loadGrooveBests(): Record<string, GrooveBest> {
  if (typeof localStorage === 'undefined') return {};
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? '{}');
    return v && typeof v === 'object' ? v : {};
  } catch {
    return {};
  }
}

/** Keeps a run if it beats the best for that groove. Returns true when it's a new best. */
export function saveGrooveRun(id: string, run: GrooveBest): boolean {
  const all = loadGrooveBests();
  const prev = all[id];
  if (prev && prev.score >= run.score) return false;
  all[id] = run;
  try {
    localStorage.setItem(KEY, JSON.stringify(all));
  } catch {
    // Storage full or blocked: the run still counted on screen.
  }
  return true;
}
