/**
 * Capo math.
 *
 * A capo raises every open shape by one semitone per fret. "Capo 2 + G shapes
 * = key of A": you finger G, C, D, Em and the band hears A, D, E, F#m.
 * Because charts are stored as numbers, the shapes are just the same numbers
 * rendered in the shape key.
 */

import { type Chord } from './chords';
import { type Key, conventionalKey, numberingTonic, relativeMinor, transposeKey } from './keys';
import { chordToNumber, numberToChord } from './nashville';
import { type Note, mod12, noteToPc, parseNote } from './notes';

/** Major keys whose chords are all comfortable open shapes, easiest first. */
export const OPEN_SHAPE_KEYS: readonly string[] = ['G', 'C', 'D', 'E', 'A'];

export interface CapoOption {
  capo: number;
  /** The key you finger. Minor when the song's key is minor (Em shapes, not G). */
  shapeKey: Key;
  /** Position of the shape key in OPEN_SHAPE_KEYS, 0 = easiest. */
  ease: number;
}

/** The key you finger with a capo on a fret: key A, capo 2 gives G. */
export function shapeKeyFor(soundingKey: Key, capo: number): Key {
  return transposeKey(soundingKey, -capo);
}

/** The key the band hears: G shapes with capo 2 give A. */
export function soundingKeyFor(shapeKey: Key, capo: number): Key {
  return transposeKey(shapeKey, capo);
}

/** The capo fret that turns one key's shapes into another key: shapes G, sounding A gives 2. */
export function capoBetween(shapeKey: Key, soundingKey: Key): number {
  return mod12(noteToPc(numberingTonic(soundingKey)) - noteToPc(numberingTonic(shapeKey)));
}

/**
 * Every way to play a key with open shapes and a capo, lowest fret first.
 * Key of A: no capo (A shapes), capo 2 (G), capo 5 (E), capo 7 (D).
 */
export function capoOptions(key: Key, opts: { maxCapo?: number } = {}): CapoOption[] {
  const maxCapo = opts.maxCapo ?? 7;
  const majorTonicPc = noteToPc(numberingTonic(key));
  const options: CapoOption[] = [];
  OPEN_SHAPE_KEYS.forEach((name, ease) => {
    const shapeTonic = parseNote(name) as Note;
    const capo = mod12(majorTonicPc - noteToPc(shapeTonic));
    if (capo > maxCapo) return;
    const majorShape: Key = { tonic: shapeTonic, mode: 'major' };
    const shapeKey = key.mode === 'minor' ? relativeMinor(majorShape) : majorShape;
    options.push({ capo, shapeKey, ease });
  });
  return options.sort((a, b) => a.capo - b.capo || a.ease - b.ease);
}

/** The best single suggestion: lowest fret among the easiest shapes, preferring no capo. */
export function suggestCapo(key: Key, opts: { maxCapo?: number } = {}): CapoOption {
  const options = capoOptions(key, opts);
  const open = options.find((o) => o.capo === 0);
  if (open) return open;
  const best = [...options].sort((a, b) => a.ease - b.ease || a.capo - b.capo)[0];
  return best ?? { capo: 0, shapeKey: conventionalKey(key), ease: OPEN_SHAPE_KEYS.length };
}

/** The shape to finger for a sounding chord: Bm with capo 2 is Am. */
export function chordShape(chord: Chord, soundingKey: Key, capo: number): Chord {
  return numberToChord(chordToNumber(chord, soundingKey), shapeKeyFor(soundingKey, capo));
}
