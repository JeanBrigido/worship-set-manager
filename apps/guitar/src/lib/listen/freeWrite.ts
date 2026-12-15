import { STANDARD_TUNING } from '@wsm/theory';
import type { WrittenNote } from './transcribe';

/**
 * Free play, written down: notes heard over the loop become tab (placed where
 * a hand would play them), Nashville numbers in the key, and a few plain facts.
 * Not graded: there's nothing to compare against.
 */

export interface FreeNote {
  /** Beats from the first written bar, on a sixteenth grid. */
  beat: number;
  beats: number;
  midi: number;
  string: number;
  fret: number;
  /** Nashville number of the note in the key: "3", "♭7". */
  number: string;
}

const DEGREES = ['1', '♭2', '2', '♭3', '3', '4', '♯4', '5', '♭6', '6', '♭7', '7'];
const mod12 = (n: number) => ((n % 12) + 12) % 12;
const MAX_FRET = 17;

export const degreeOf = (midi: number, tonicPc: number) => DEGREES[mod12(midi - tonicPc)]!;

/**
 * Where to play each note: the path along the neck with the least hand
 * movement, favoring lower frets a little. A small dynamic program over the
 * (at most six) places each note can be played.
 */
export function placeOnNeck(midis: readonly number[]): Array<{ string: number; fret: number }> {
  const options = midis.map((m) => {
    const o: Array<{ string: number; fret: number }> = [];
    STANDARD_TUNING.forEach((open, string) => {
      const fret = m - open;
      if (fret >= 0 && fret <= MAX_FRET) o.push({ string, fret });
    });
    return o.length
      ? o
      : [{ string: m < STANDARD_TUNING[0]! ? 0 : 5, fret: Math.max(0, Math.min(MAX_FRET, m - STANDARD_TUNING[m < 40 ? 0 : 5]!)) }];
  });
  if (!options.length) return [];
  const own = (p: { fret: number }) => p.fret * 0.06 + (p.fret === 0 ? 0.3 : 0);
  let cost = options[0]!.map(own);
  const back: number[][] = [];
  for (let i = 1; i < options.length; i++) {
    const prev = options[i - 1]!;
    const row: number[] = [];
    const from: number[] = [];
    for (const p of options[i]!) {
      let best = Infinity;
      let arg = 0;
      prev.forEach((q, k) => {
        // Open strings need no hand, so moving to or from one is free-ish.
        const move = p.fret === 0 || q.fret === 0 ? 1 : Math.abs(p.fret - q.fret);
        const c = cost[k]! + move + Math.abs(p.string - q.string) * 0.35;
        if (c < best) {
          best = c;
          arg = k;
        }
      });
      row.push(best + own(p));
      from.push(arg);
    }
    cost = row;
    back.push(from);
  }
  let k = cost.indexOf(Math.min(...cost));
  const out: Array<{ string: number; fret: number }> = [];
  for (let i = options.length - 1; i >= 0; i--) {
    out.unshift(options[i]![k]!);
    if (i > 0) k = back[i - 1]![k]!;
  }
  return out;
}

/** Heard notes, onto the bar grid and the neck. */
export function writeFree(input: {
  notes: readonly WrittenNote[];
  /** Audio-clock time of the first written bar's first beat. */
  start: number;
  beatLen: number;
  totalBeats: number;
  latency: number;
  tonicPc: number;
}): FreeNote[] {
  const { start, beatLen, totalBeats, latency, tonicPc } = input;
  const grid: Array<{ beat: number; midi: number; dur: number }> = [];
  for (const n of input.notes) {
    const beat = Math.round(((n.time - latency - start) / beatLen) * 4) / 4;
    if (beat < 0 || beat >= totalBeats) continue;
    // One note per pitch per sixteenth: a ringing note heard twice is one note.
    if (grid.some((g) => g.beat === beat && g.midi === n.midi)) continue;
    grid.push({ beat, midi: n.midi, dur: n.dur / beatLen });
  }
  // Free play is a line, not chords: where notes start together, keep the top one.
  grid.sort((a, b) => a.beat - b.beat || b.midi - a.midi);
  const line = grid.filter((g, i) => i === 0 || g.beat !== grid[i - 1]!.beat);
  const places = placeOnNeck(line.map((g) => g.midi));
  return line.map((g, i) => {
    const next = line[i + 1]?.beat ?? totalBeats;
    // A picked note rings until the next one, up to a beat, unless it was heard ringing longer.
    const beats = Math.max(0.25, Math.min(next - g.beat, Math.max(1, Math.round(g.dur * 4) / 4)));
    return { beat: g.beat, beats, midi: g.midi, ...places[i]!, number: degreeOf(g.midi, tonicPc) };
  });
}

const TONE_NAMES: Record<number, string> = { 0: 'root', 3: '3', 4: '3', 7: '5', 10: '7', 11: '7' };

export interface FreeSummary {
  count: number;
  inScale: number;
  /** The last note, and what it is over the chord under it. */
  landed: { number: string; tone: string | null; chordNumber: string } | null;
  frets: [number, number] | null;
  strings: [number, number] | null;
}

/**
 * The plain facts about a fill. `chordAt` gives the chord under a beat: its
 * Nashville number and pitch classes, root first.
 */
export function freeSummary(
  notes: readonly FreeNote[],
  tonicPc: number,
  chordAt: (beat: number) => { number: string; pcs: readonly number[] },
): FreeSummary {
  const scale = [0, 2, 4, 5, 7, 9, 11];
  const inScale = notes.filter((n) => scale.includes(mod12(n.midi - tonicPc))).length;
  const last = notes[notes.length - 1];
  let landed: FreeSummary['landed'] = null;
  if (last) {
    const c = chordAt(last.beat);
    const pc = mod12(last.midi);
    landed = {
      number: last.number,
      tone: c.pcs.includes(pc) ? (TONE_NAMES[mod12(pc - c.pcs[0]!)] ?? null) : null,
      chordNumber: c.number,
    };
  }
  const fretted = notes.filter((n) => n.fret > 0);
  return {
    count: notes.length,
    inScale,
    landed,
    frets: fretted.length ? [Math.min(...fretted.map((n) => n.fret)), Math.max(...fretted.map((n) => n.fret))] : null,
    strings: notes.length ? [Math.min(...notes.map((n) => n.string)), Math.max(...notes.map((n) => n.string))] : null,
  };
}

// ---------------------------------------------------------------- my fills

export interface SavedFill {
  id: string;
  at: number;
  key: string;
  bpm: number;
  beatsPerBar: 3 | 4;
  bars: number;
  /** Chord numbers per bar, for the lanes. */
  lanes: string[];
  notes: FreeNote[];
}

const FILLS = 'gtr-fills-v1';
export const FILLS_EVENT = 'gtr-fills';
const FILLS_KEEP = 40;

export function loadFills(): SavedFill[] {
  try {
    const v = JSON.parse(localStorage.getItem(FILLS) ?? '[]');
    return Array.isArray(v) ? (v as SavedFill[]) : [];
  } catch {
    return [];
  }
}

function storeFills(list: SavedFill[]): void {
  localStorage.setItem(FILLS, JSON.stringify(list.slice(0, FILLS_KEEP)));
  window.dispatchEvent(new Event(FILLS_EVENT));
}

export const saveFill = (f: SavedFill) => storeFills([f, ...loadFills().filter((x) => x.id !== f.id)]);
export const deleteFill = (id: string) => storeFills(loadFills().filter((x) => x.id !== id));

/** A fill as steps for the synth, with rests where nothing was played. */
export function fillSteps(notes: readonly FreeNote[]): Array<{ midi: number[]; beats: number }> {
  const out: Array<{ midi: number[]; beats: number }> = [];
  let at = 0;
  for (const n of notes) {
    if (n.beat > at) out.push({ midi: [], beats: n.beat - at });
    out.push({ midi: [n.midi], beats: n.beats });
    at = n.beat + n.beats;
  }
  return out;
}
