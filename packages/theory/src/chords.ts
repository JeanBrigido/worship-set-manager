/**
 * Chord symbols.
 *
 * A chord is a root, a canonical suffix ("", "m", "7", "maj7", "m7b5",
 * "dim", "sus4", "add9", "2"...) and an optional bass note. The suffix is
 * normalised so that Cmaj7, CM7 and CΔ7 all become "maj7", but otherwise it
 * travels unchanged when a chord is transposed or turned into a number.
 */

import {
  type AccidentalStyle,
  type Note,
  formatNote,
  mod12,
  noteFromPc,
  noteToPc,
  parseNote,
} from './notes';

export interface Chord {
  readonly root: Note;
  readonly suffix: string;
  readonly bass?: Note;
}

export type ChordQuality =
  | 'major'
  | 'minor'
  | 'diminished'
  | 'half-diminished'
  | 'augmented'
  | 'suspended'
  | 'power';

/** Extension tokens allowed after the quality. Longest first. */
const TOKEN_RE =
  /^(maj13|maj11|maj9|maj7|sus2|sus4|add13|add11|add2|add4|add9|no3|alt|6\/9|69|[b#](?:5|9|11|13)|13|11|9|7|6|5|4|2)/;

/**
 * Normalises a chord suffix, or returns null if it isn't a chord suffix we
 * recognise. Being strict matters: it is how we tell a line of chords from a
 * line of lyrics.
 */
export function canonicalSuffix(raw: string): string | null {
  let s = raw
    .replace(/\s+/g, '')
    .replace(/[()]/g, '')
    .replace(/♯/g, '#')
    .replace(/♭/g, 'b')
    .replace(/Δ(?!\d)/g, 'maj7')
    .replace(/Δ/g, 'maj')
    .replace(/[°º]/g, 'dim')
    .replace(/^o(?=7?$)/, 'dim')
    .replace(/ø7?/g, 'm7b5')
    .replace(/−/g, '-');

  let head = '';
  let m: RegExpExecArray | null;
  if ((m = /^(maj|Maj|MAJ|ma|M)(?=$|\d)/.exec(s))) {
    head = 'maj';
  } else if ((m = /^(min|mi|m|-)(?!aj)/.exec(s))) {
    head = 'm';
  } else if ((m = /^dim/.exec(s))) {
    head = 'dim';
  } else if ((m = /^(aug|\+)/.exec(s))) {
    head = 'aug';
  }
  if (m) s = s.slice(m[0].length);

  s = s.replace(/^(M|Maj|MAJ|ma)(?=7|9|11|13)/, 'maj').replace(/sus(?![24])/g, 'sus4');

  let rest = s;
  while (rest) {
    const t = TOKEN_RE.exec(rest);
    if (!t) return null;
    rest = rest.slice(t[0].length);
  }

  if (head === 'maj') {
    if (s === '') return '';
    return /^(7|9|11|13)/.test(s) ? `maj${s}` : s;
  }
  return head + s;
}

const ROOT_RE = /^([A-G](?:##|bb|#|b|♯|♭)?)(.*)$/;

/** Parses "G", "F#m7", "Bb/D", "Csus4", "D/F#", "Em7(b5)". Roots must be upper case. */
export function parseChord(input: string): Chord | null {
  const s = input.trim();
  const m = ROOT_RE.exec(s);
  if (!m) return null;
  const root = parseNote(m[1]!);
  if (!root) return null;
  let rest = m[2] ?? '';
  let bass: Note | undefined;
  const slash = rest.lastIndexOf('/');
  if (slash >= 0) {
    const b = parseNote(rest.slice(slash + 1));
    if (b) {
      bass = b;
      rest = rest.slice(0, slash);
    }
  }
  const suffix = canonicalSuffix(rest);
  if (suffix === null) return null;
  return bass ? { root, suffix, bass } : { root, suffix };
}

export function isChord(input: string): boolean {
  return parseChord(input) !== null;
}

export function formatChord(chord: Chord, style: AccidentalStyle = 'ascii'): string {
  const bass = chord.bass ? `/${formatNote(chord.bass, style)}` : '';
  return formatNote(chord.root, style) + chord.suffix + bass;
}

export function chordQuality(chord: Chord | { suffix: string }): ChordQuality {
  const s = chord.suffix;
  if (s.startsWith('m7b5')) return 'half-diminished';
  if (s.startsWith('m') && !s.startsWith('maj')) return 'minor';
  if (s.startsWith('dim')) return 'diminished';
  if (s.startsWith('aug')) return 'augmented';
  if (s === '5') return 'power';
  if (s.includes('sus') || s === '2' || s === '4') return 'suspended';
  return 'major';
}

const BASE_INTERVALS: Record<ChordQuality, number[]> = {
  major: [0, 4, 7],
  minor: [0, 3, 7],
  diminished: [0, 3, 6],
  'half-diminished': [0, 3, 6, 10],
  augmented: [0, 4, 8],
  suspended: [0, 5, 7],
  power: [0, 7],
};

/** Semitone intervals above the root, sorted, without duplicates. */
export function chordIntervals(chord: Chord | { suffix: string }): number[] {
  const s = chord.suffix;
  const quality = chordQuality(chord);
  const set = new Set(BASE_INTERVALS[quality]);
  if (quality === 'suspended') {
    if (s.includes('sus2') || s === '2') {
      set.delete(5);
      set.add(2);
    }
  }
  const body = s.replace(/^(maj|m|dim|aug)/, '');
  if (/maj(7|9|11|13)/.test(s)) set.add(11);
  else if (s.startsWith('dim7')) set.add(9);
  else if (/(^|[^b#d/])(7|9|11|13)/.test(body) && !/^(add(9|11|13)|6\/9|69)$/.test(body)) set.add(10);
  if (/(^|[^/])6/.test(body) || body.includes('69')) set.add(9);
  if (/(^|[^b#])9|add9|add2|69|6\/9/.test(body)) set.add(2);
  if (/(^|[^b#])11|add11|add4/.test(body)) set.add(5);
  if (/(^|[^b#])13|add13/.test(body)) set.add(9);
  if (body.includes('b9')) set.add(1);
  if (body.includes('#9')) set.add(3);
  if (body.includes('#11')) set.add(6);
  if (body.includes('b13')) set.add(8);
  if (body.includes('b5')) {
    set.delete(7);
    set.add(6);
  }
  if (body.includes('#5')) {
    set.delete(7);
    set.add(8);
  }
  if (body.includes('no3')) {
    set.delete(3);
    set.delete(4);
  }
  return Array.from(set).sort((a, b) => a - b);
}

/** Pitch classes of the chord's notes, root first, bass note included. */
export function chordPitchClasses(chord: Chord): number[] {
  const root = noteToPc(chord.root);
  const pcs = chordIntervals(chord).map((i) => mod12(root + i));
  if (chord.bass) {
    const b = noteToPc(chord.bass);
    if (!pcs.includes(b)) pcs.push(b);
  }
  return pcs;
}

/** Transposes without a key: sharps or flats follow the original spelling. */
export function transposeChordBySemitones(chord: Chord, semitones: number, preferFlats?: boolean): Chord {
  const flats = preferFlats ?? chord.root.accidental < 0;
  const root = noteFromPc(noteToPc(chord.root) + semitones, flats);
  const bass = chord.bass ? noteFromPc(noteToPc(chord.bass) + semitones, flats) : undefined;
  return bass ? { root, suffix: chord.suffix, bass } : { root, suffix: chord.suffix };
}
