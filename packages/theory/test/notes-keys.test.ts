import {
  allKeys,
  degreeNote,
  formatNote,
  keyName,
  keyUsesFlats,
  noteFromPc,
  noteToPc,
  numberingTonic,
  parseKey,
  parseNote,
  relativeMajor,
  relativeMinor,
  scaleNotes,
  semitonesBetween,
  spellWithLetter,
  transposeKey,
} from '../src';

const k = (s: string) => {
  const key = parseKey(s);
  if (!key) throw new Error(`bad key ${s}`);
  return key;
};
const names = (key: string, degrees: number[]) =>
  degrees.map((d) => formatNote(degreeNote(k(key), d)));

describe('notes', () => {
  it('parses naturals, sharps, flats and unicode', () => {
    expect(parseNote('C')).toEqual({ letter: 'C', accidental: 0 });
    expect(parseNote('F#')).toEqual({ letter: 'F', accidental: 1 });
    expect(parseNote('Bb')).toEqual({ letter: 'B', accidental: -1 });
    expect(parseNote('E♭')).toEqual({ letter: 'E', accidental: -1 });
    expect(parseNote('Cx')).toEqual({ letter: 'C', accidental: 2 });
    expect(parseNote(' G ')).toEqual({ letter: 'G', accidental: 0 });
  });

  it('rejects things that are not notes', () => {
    for (const s of ['', 'H', 'c', 'Cm', 'C#b', 'X#', 'Amazing']) expect(parseNote(s)).toBeNull();
  });

  it('maps to pitch classes with wrap-around', () => {
    expect(noteToPc(parseNote('C')!)).toBe(0);
    expect(noteToPc(parseNote('B#')!)).toBe(0);
    expect(noteToPc(parseNote('Cb')!)).toBe(11);
    expect(noteToPc(parseNote('E#')!)).toBe(5);
    expect(noteToPc(parseNote('Bb')!)).toBe(10);
  });

  it('spells pitch classes plainly', () => {
    expect(formatNote(noteFromPc(1))).toBe('C#');
    expect(formatNote(noteFromPc(1, true))).toBe('Db');
    expect(formatNote(noteFromPc(-1))).toBe('B');
    expect(formatNote(noteFromPc(13))).toBe('C#');
  });

  it('spells with a given letter', () => {
    expect(formatNote(spellWithLetter('E', 5))).toBe('E#');
    expect(formatNote(spellWithLetter('C', 11))).toBe('Cb');
    expect(formatNote(spellWithLetter('F', 7))).toBe('F##');
  });

  it('formats with unicode accidentals', () => {
    expect(formatNote(parseNote('Bb')!, 'unicode')).toBe('B♭');
    expect(formatNote(parseNote('F#')!, 'unicode')).toBe('F♯');
  });
});

describe('keys', () => {
  it('parses major and minor names', () => {
    expect(keyName(k('G'))).toBe('G');
    expect(keyName(k('Em'))).toBe('Em');
    expect(keyName(k('E minor'))).toBe('Em');
    expect(keyName(k('Bb major'))).toBe('Bb');
    expect(keyName(k('f#m'))).toBe('F#m');
    expect(parseKey('H')).toBeNull();
    expect(parseKey('')).toBeNull();
  });

  it('spells every major scale with one of each letter', () => {
    expect(names('C', [1, 2, 3, 4, 5, 6, 7])).toEqual(['C', 'D', 'E', 'F', 'G', 'A', 'B']);
    expect(names('G', [1, 2, 3, 4, 5, 6, 7])).toEqual(['G', 'A', 'B', 'C', 'D', 'E', 'F#']);
    expect(names('F', [1, 2, 3, 4, 5, 6, 7])).toEqual(['F', 'G', 'A', 'Bb', 'C', 'D', 'E']);
    expect(names('F#', [1, 2, 3, 4, 5, 6, 7])).toEqual(['F#', 'G#', 'A#', 'B', 'C#', 'D#', 'E#']);
    expect(names('Eb', [1, 2, 3, 4, 5, 6, 7])).toEqual(['Eb', 'F', 'G', 'Ab', 'Bb', 'C', 'D']);
    expect(names('Db', [1, 2, 3, 4, 5, 6, 7])).toEqual(['Db', 'Eb', 'F', 'Gb', 'Ab', 'Bb', 'C']);
    for (const key of allKeys('major')) {
      const letters = [1, 2, 3, 4, 5, 6, 7].map((d) => degreeNote(key, d).letter);
      expect(new Set(letters).size).toBe(7);
    }
  });

  it('spells altered degrees by letter', () => {
    expect(formatNote(degreeNote(k('G'), 7, -1))).toBe('F');
    expect(formatNote(degreeNote(k('C'), 4, 1))).toBe('F#');
    expect(formatNote(degreeNote(k('D'), 6, -1))).toBe('Bb');
    expect(formatNote(degreeNote(k('G'), 1, 1))).toBe('G#');
  });

  it('numbers minor keys from their relative major', () => {
    expect(keyName({ tonic: numberingTonic(k('Em')), mode: 'major' })).toBe('G');
    expect(keyName({ tonic: numberingTonic(k('F#m')), mode: 'major' })).toBe('A');
    expect(keyName({ tonic: numberingTonic(k('Dm')), mode: 'major' })).toBe('F');
    expect(names('Em', [6, 1])).toEqual(['E', 'G']);
    expect(keyName(relativeMinor(k('G')))).toBe('Em');
    expect(keyName(relativeMinor(k('Eb')))).toBe('Cm');
    expect(keyName(relativeMajor(k('Bm')))).toBe('D');
    expect(keyName(relativeMajor(k('C')))).toBe('C');
  });

  it('transposes to conventional names', () => {
    expect(keyName(transposeKey(k('G'), 2))).toBe('A');
    expect(keyName(transposeKey(k('A'), 1))).toBe('Bb');
    expect(keyName(transposeKey(k('B'), 2))).toBe('Db');
    expect(keyName(transposeKey(k('Em'), 4))).toBe('G#m');
    expect(keyName(transposeKey(k('C'), -1))).toBe('B');
    expect(keyName(transposeKey(k('C'), 6))).toBe('F#');
  });

  it('measures the shortest distance between keys', () => {
    expect(semitonesBetween(k('G'), k('A'))).toBe(2);
    expect(semitonesBetween(k('A'), k('G'))).toBe(-2);
    expect(semitonesBetween(k('C'), k('F#'))).toBe(6);
    expect(semitonesBetween(k('Em'), k('G'))).toBe(0);
  });

  it('knows which keys use flats', () => {
    expect(keyUsesFlats(k('F'))).toBe(true);
    expect(keyUsesFlats(k('Bb'))).toBe(true);
    expect(keyUsesFlats(k('Dm'))).toBe(true);
    expect(keyUsesFlats(k('G'))).toBe(false);
    expect(keyUsesFlats(k('C'))).toBe(false);
  });

  it('lists scales in a key', () => {
    const spell = (key: string, type: Parameters<typeof scaleNotes>[1]) =>
      scaleNotes(k(key), type).map((n) => formatNote(n.note));
    expect(spell('G', 'majorPentatonic')).toEqual(['G', 'A', 'B', 'D', 'E']);
    expect(spell('G', 'minorPentatonic')).toEqual(['E', 'G', 'A', 'B', 'D']);
    expect(spell('A', 'major')).toEqual(['A', 'B', 'C#', 'D', 'E', 'F#', 'G#']);
    expect(spell('C', 'naturalMinor')).toEqual(['A', 'B', 'C', 'D', 'E', 'F', 'G']);
    expect(scaleNotes(k('G'), 'minorPentatonic')[0]!.degree).toBe(6);
  });
});
