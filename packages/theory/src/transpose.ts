import { type Chord, transposeChordBySemitones } from './chords';
import { type Key, keyUsesFlats, transposeKey } from './keys';
import { chordToNumber, numberToChord } from './nashville';

/**
 * Transposes a chord from one key to another through its number, so the
 * spelling follows the new key: D/F# in D becomes Eb/G in Eb, not D#/G.
 */
export function transposeChord(chord: Chord, from: Key, to: Key): Chord {
  return numberToChord(chordToNumber(chord, from), to);
}

/** Transposes a chord inside a song in `key` by a number of semitones. */
export function transposeChordInKey(chord: Chord, key: Key, semitones: number): Chord {
  return transposeChord(chord, key, transposeKey(key, semitones));
}

export { transposeChordBySemitones, keyUsesFlats };
