import { type Chord, chordPitchClasses, formatChord } from './chords';
import { type Key } from './keys';
import { type NumberChord, formatNumber, numberToChord, parseNumber } from './nashville';
import { mod12, noteToPc } from './notes';

/**
 * Pure helpers behind the looper: what to play when, and which chord is
 * sounding at a given beat. The audio engine only turns these into sound.
 */

export interface LoopChord {
  number: NumberChord;
  chord: Chord;
  /** "6m", "5/7" */
  numberText: string;
  /** "F♯m", "D/F♯" */
  name: string;
}

/** "1 5 6m 4", "1-5-6m-4" or "1,5,6m,4" → numbers. Null if any token isn't a number. */
export function parseProgression(text: string): NumberChord[] | null {
  const tokens = text
    .trim()
    .split(/[\s,–—|]+|(?<=\S)-(?=\S)/)
    .filter(Boolean);
  if (!tokens.length || tokens.length > 16) return null;
  const out: NumberChord[] = [];
  for (const t of tokens) {
    const n = parseNumber(t);
    if (!n) return null;
    out.push(n);
  }
  return out;
}

export function loopChords(numbers: readonly NumberChord[], key: Key): LoopChord[] {
  return numbers.map((number) => {
    const chord = numberToChord(number, key);
    return { number, chord, numberText: formatNumber(number, 'unicode'), name: formatChord(chord, 'unicode') };
  });
}

export interface LoopShape {
  chords: number;
  beatsPerBar: number;
  barsPerChord: number;
}

export const loopBeats = (s: LoopShape): number => s.chords * s.beatsPerBar * s.barsPerChord;

export interface LoopPosition {
  /** Index into the chord list. */
  chord: number;
  next: number;
  /** 0-based beat within the bar. */
  beat: number;
  /** 0-based beat within the current chord (spans several bars when barsPerChord > 1). */
  beatInChord: number;
  /** Fraction of the whole loop elapsed at the start of this beat, 0..1. */
  progress: number;
}

/** Where the loop is at a given beat count since it started. */
export function loopPosition(beatCount: number, s: LoopShape): LoopPosition {
  const total = loopBeats(s);
  const b = ((beatCount % total) + total) % total;
  const perChord = s.beatsPerBar * s.barsPerChord;
  const chord = Math.floor(b / perChord);
  return {
    chord,
    next: (chord + 1) % s.chords,
    beat: b % s.beatsPerBar,
    beatInChord: b % perChord,
    progress: b / total,
  };
}

// ---------------------------------------------------------------- voicings

/** Places a pitch class at the first MIDI note at or above `low`. */
const placeAbove = (pc: number, low: number): number => low + mod12(pc - low);

/**
 * A soft close-position pad voicing between G3 and F♯4, so every chord sits
 * in the same register and changes don't jump. Returns MIDI numbers, low to high.
 */
export function padVoicing(chord: Chord): number[] {
  const pcs = chordPitchClasses(chord);
  return Array.from(new Set(pcs.map((pc) => placeAbove(pc, 55)))).sort((a, b) => a - b);
}

/** The bass note (the root, or the slash bass), between C2 and B2. */
export function bassMidi(chord: Chord): number {
  const pc = noteToPc(chord.bass ?? chord.root);
  return placeAbove(pc, 36);
}

/** The root an octave above the bass, for a fuller bass part. */
export function bassOctave(chord: Chord): number {
  return bassMidi(chord) + 12;
}

// ---------------------------------------------------------------- drums

export type DrumVoice = 'kick' | 'snare' | 'hat';

export interface DrumHit {
  voice: DrumVoice;
  /** Position in eighth notes from the start of the bar. */
  eighth: number;
  /** 0..1 */
  velocity: number;
}

/**
 * A simple, unobtrusive groove, in eighth notes from the start of the bar.
 * 4/4: kick on 1 and 3, snare on 2 and 4, hats on every eighth.
 * 3/4: kick on 1, soft snare on 3, hats on the beats.
 */
export function drumBar(beatsPerBar: 3 | 4): DrumHit[] {
  const hits: DrumHit[] = [];
  if (beatsPerBar === 3) {
    for (let beat = 0; beat < 3; beat++) hits.push({ voice: 'hat', eighth: beat * 2, velocity: 0.4 });
    hits.push({ voice: 'kick', eighth: 0, velocity: 0.9 }, { voice: 'snare', eighth: 4, velocity: 0.45 });
    return hits;
  }
  for (let e = 0; e < 8; e++) hits.push({ voice: 'hat', eighth: e, velocity: e % 2 ? 0.25 : 0.45 });
  hits.push(
    { voice: 'kick', eighth: 0, velocity: 0.95 },
    { voice: 'snare', eighth: 2, velocity: 0.6 },
    { voice: 'kick', eighth: 4, velocity: 0.8 },
    { voice: 'snare', eighth: 6, velocity: 0.6 },
  );
  return hits;
}
