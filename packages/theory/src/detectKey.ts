/**
 * Key detection from a list of chords.
 *
 * Each of the twelve major keys is scored by how well the chords fit its
 * diatonic set (1 4 5 major, 2m 3m 6m minor, 7° diminished), with bonuses
 * for where the song starts and ends and for 5 → 1 cadences. Songs that sit
 * on the 6m are reported as their relative major with `minorCentered` set,
 * so the numbers stay 1-4-5-6m.
 */

import { type Chord, type ChordQuality, chordQuality } from './chords';
import { type Key, allKeys, relativeMinor } from './keys';
import { mod12, noteToPc } from './notes';

export interface KeyCandidate {
  /** The major key the numbers are counted from. */
  key: Key;
  /** The key to show people: the relative minor when the song sits on the 6m. */
  displayKey: Key;
  minorCentered: boolean;
  score: number;
  /** 0-1, how clearly this key beats the next best one. */
  confidence: number;
}

type Triad = 'major' | 'minor' | 'diminished' | 'other';

function triadOf(q: ChordQuality): Triad {
  if (q === 'major' || q === 'augmented') return 'major';
  if (q === 'minor') return 'minor';
  if (q === 'diminished' || q === 'half-diminished') return 'diminished';
  return 'other';
}

/** Expected triad on each diatonic semitone of a major key. */
const DIATONIC: Readonly<Record<number, Triad>> = {
  0: 'major',
  2: 'minor',
  4: 'minor',
  5: 'major',
  7: 'major',
  9: 'minor',
  11: 'diminished',
};

function chordFit(rel: number, triad: Triad): number {
  const expected = DIATONIC[rel];
  if (expected) {
    if (triad === expected) return 1;
    if (triad === 'other') return 0.8;
    if (triad === 'major' && (rel === 2 || rel === 4)) return 0.4; // secondary dominants: 2, 3
    if (triad === 'major' && rel === 9) return 0.2;
    if (triad === 'diminished') return 0.4; // passing chords
    return 0.1;
  }
  if (triad === 'diminished') return 0.3; // #1°, #4°, #5° passing chords
  if (triad === 'major' && rel === 10) return 0.35; // b7, borrowed
  if (triad === 'major' && (rel === 8 || rel === 3)) return 0.15; // b6, b3
  if (triad === 'other' && rel === 10) return 0.2;
  return -0.6;
}

/** Fewer accidentals first, so ties go to the commoner key. */
const KEY_PREFERENCE = [0, 7, 2, 9, 4, 5, 10, 3, 8, 11, 1, 6];

export function detectKey(chords: readonly Chord[]): KeyCandidate[] {
  const keys = allKeys('major');
  if (chords.length === 0) {
    return [];
  }
  const roots = chords.map((c) => noteToPc(c.root));
  const triads = chords.map((c) => triadOf(chordQuality(c)));
  const first = 0;
  const last = chords.length - 1;

  const scored = keys.map((key) => {
    const t = noteToPc(key.tonic);
    const rels = roots.map((r) => mod12(r - t));
    let score = 0;
    rels.forEach((rel, i) => {
      score += chordFit(rel, triads[i] as Triad);
    });
    score /= chords.length;

    const firstRel = rels[first] as number;
    const lastRel = rels[last] as number;
    const isTonic = (i: number) => rels[i] === 0 && triads[i] !== 'minor' && triads[i] !== 'diminished';
    const isSix = (i: number) => rels[i] === 9 && triads[i] === 'minor';

    let bonus = 0;
    if (isTonic(first)) bonus += 0.25;
    else if (isSix(first)) bonus += 0.15;
    if (isTonic(last)) bonus += 0.3;
    else if (isSix(last)) bonus += 0.15;
    if (firstRel === 7 && triads[first] === 'major') bonus += 0.03;
    for (let i = 1; i < rels.length; i++) {
      if (rels[i - 1] === 7 && isTonic(i)) bonus += 0.08 / Math.max(1, rels.length / 8);
      if (rels[i - 1] === 4 && triads[i - 1] === 'major' && isSix(i)) bonus += 0.05;
    }
    // A key whose 1 chord never appears is unlikely.
    if (!rels.some((_, i) => isTonic(i) || isSix(i))) bonus -= 0.3;

    const tonicCount = rels.filter((_, i) => isTonic(i)).length;
    const sixCount = rels.filter((_, i) => isSix(i)).length;
    // Sits on the 6m when it starts there, or ends there without starting on the 1.
    const minorCentered =
      sixCount > 0 &&
      !isTonic(last) &&
      sixCount >= tonicCount &&
      (isSix(first) || (isSix(last) && !isTonic(first)));

    return { key, score: score + bonus, minorCentered, pref: KEY_PREFERENCE.indexOf(t) };
  });

  scored.sort((a, b) => b.score - a.score || a.pref - b.pref);
  const top = scored[0]!.score;
  const second = scored[1]?.score ?? top - 1;
  const margin = top - second;

  return scored.map((s, i) => ({
    key: s.key,
    displayKey: s.minorCentered ? relativeMinor(s.key) : s.key,
    minorCentered: s.minorCentered,
    score: Math.round(s.score * 1000) / 1000,
    confidence: i === 0 ? Math.round(Math.min(1, Math.max(0, margin * 2.5)) * 100) / 100 : 0,
  }));
}

/** The most likely key, or null when there are no chords. */
export function bestKey(chords: readonly Chord[]): KeyCandidate | null {
  return detectKey(chords)[0] ?? null;
}
