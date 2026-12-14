/**
 * Progressions: the chord loops a song is built from.
 * "Verse: 1-5-6m-4, twice" is what you practise on the looper.
 */

import { type NumberChart, type Section } from './chart';
import { type NumberChord, formatNumber, parseNumber } from './nashville';

/** A section's chords in order, with immediate repeats merged (1 1 4 becomes 1 4). */
export function sectionProgression(section: Section<NumberChord>): NumberChord[] {
  const out: NumberChord[] = [];
  let prev = '';
  for (const line of section.lines) {
    for (const seg of line.segments) {
      if (!seg.chord) continue;
      const token = formatNumber(seg.chord);
      if (token !== prev) out.push(seg.chord);
      prev = token;
    }
  }
  return out;
}

export interface Loop {
  /** Length of the repeating pattern. */
  period: number;
  /** Full times the pattern plays. */
  repeats: number;
  /** Chords left over after the last full repeat. */
  remainder: number;
}

/**
 * Finds the shortest pattern that covers the whole list, played once in full
 * and at least half again (4-1-5-6m 4-1-5 is a 4-chord loop).
 */
export function findLoop(tokens: readonly string[]): Loop {
  const n = tokens.length;
  for (let p = 1; p + Math.max(2, Math.ceil(p / 2)) <= n; p++) {
    let ok = true;
    for (let i = p; i < n; i++) {
      if (tokens[i] !== tokens[i % p]) {
        ok = false;
        break;
      }
    }
    if (ok) return { period: p, repeats: Math.floor(n / p), remainder: n % p };
  }
  return { period: n, repeats: n > 0 ? 1 : 0, remainder: 0 };
}

export interface ProgressionSummary {
  /** "Verse", "Chorus"... (numbers dropped when sections share a progression). */
  name: string;
  /** Section names this summary covers, e.g. ["Verse 1", "Verse 2"]. */
  sections: string[];
  loop: NumberChord[];
  repeats: number;
  /** The full progression, for sections that don't loop. */
  progression: NumberChord[];
}

function baseName(name: string): string {
  return name.replace(/\s*\d+\s*$/, '').replace(/\s*\(?x\s*\d+\)?\s*$/i, '').trim() || name;
}

/** One entry per distinct section progression, in song order. */
export function summarizeProgressions(chart: NumberChart): ProgressionSummary[] {
  const out: ProgressionSummary[] = [];
  for (const section of chart.sections) {
    const progression = sectionProgression(section);
    if (progression.length === 0) continue;
    const tokens = progression.map((c) => formatNumber(c));
    const loop = findLoop(tokens);
    const key = tokens.join(' ');
    const existing = out.find(
      (s) => baseName(s.sections[0] as string) === baseName(section.name) && s.progression.map((c) => formatNumber(c)).join(' ') === key,
    );
    if (existing) {
      existing.sections.push(section.name);
      existing.name = baseName(section.name);
      continue;
    }
    out.push({
      name: section.name,
      sections: [section.name],
      loop: progression.slice(0, loop.period),
      repeats: loop.repeats,
      progression,
    });
  }
  return out;
}

/** Distinct chords in order of first appearance. */
export function chordsUsed(chart: NumberChart): NumberChord[] {
  const seen = new Set<string>();
  const out: NumberChord[] = [];
  for (const section of chart.sections) {
    for (const line of section.lines) {
      for (const seg of line.segments) {
        if (!seg.chord) continue;
        const t = formatNumber(seg.chord);
        if (seen.has(t)) continue;
        seen.add(t);
        out.push(seg.chord);
      }
    }
  }
  return out;
}

export interface CommonProgression {
  id: string;
  name: string;
  numbers: string[];
  note: string;
}

/** The loops most worship songs are made of. */
export const COMMON_PROGRESSIONS: readonly CommonProgression[] = [
  { id: 'everyday', name: 'The everyday loop', numbers: ['1', '5', '6m', '4'], note: 'The most common worship progression. Spontaneous moments often sit here.' },
  { id: 'six-start', name: 'Starts on the 6', numbers: ['6m', '4', '1', '5'], note: 'Same four chords, starting low and lifting. Often used for builds and spontaneous worship.' },
  { id: 'hymn-turn', name: 'Hymn-like', numbers: ['1', '4', '6m', '5'], note: 'Leans on the 5 at the end, so it wants to go round again.' },
  { id: 'floating', name: 'Floats, never lands', numbers: ['4', '1', '5', '6m'], note: 'Starts away from home. Good for bridges and pads.' },
  { id: 'fifties', name: 'Classic turnaround', numbers: ['1', '6m', '4', '5'], note: 'An older sound, common in hymns and gospel.' },
  { id: 'two-five-one', name: '2-5-1', numbers: ['2m', '5', '1'], note: 'The strongest way to land on the 1.' },
  { id: 'walk-down', name: 'Walk-down', numbers: ['1', '5/7', '6m', '4'], note: 'The bass steps down 1, 7, 6, 4. Listen for the bass line.' },
  { id: 'build', name: 'Climb', numbers: ['4', '5', '6m'], note: 'Rising chords that build energy before a big chorus.' },
  { id: 'hymn', name: 'Simple hymn', numbers: ['1', '4', '1', '5'], note: 'Three chords. Most traditional hymns start here.' },
];

export function progressionNumbers(p: CommonProgression): NumberChord[] {
  return p.numbers.map((t) => parseNumber(t) as NumberChord);
}
