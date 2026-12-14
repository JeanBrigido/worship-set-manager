import {
  canonicalSuffix,
  chordIntervals,
  chordNameToNumber,
  chordPitchClasses,
  chordQuality,
  chordToNumber,
  formatChord,
  formatNumber,
  isChord,
  numberParts,
  numberToChord,
  parseChord,
  parseKey,
  parseNumber,
  transposeChord,
  transposeChordBySemitones,
  transposeChordInKey,
} from '../src';

const k = (s: string) => parseKey(s)!;
const c = (s: string) => {
  const chord = parseChord(s);
  if (!chord) throw new Error(`bad chord ${s}`);
  return chord;
};
const num = (chord: string, key: string) => chordNameToNumber(chord, k(key));
const fromNum = (n: string, key: string) => formatChord(numberToChord(parseNumber(n)!, k(key)));

describe('parseChord', () => {
  it('normalises common suffix spellings', () => {
    const cases: Array<[string, string]> = [
      ['G', 'G'],
      ['Em', 'Em'],
      ['Emin', 'Em'],
      ['E-', 'Em'],
      ['Cmaj7', 'Cmaj7'],
      ['CM7', 'Cmaj7'],
      ['CΔ7', 'Cmaj7'],
      ['CΔ', 'Cmaj7'],
      ['Cmaj', 'C'],
      ['Bdim', 'Bdim'],
      ['B°', 'Bdim'],
      ['Bo', 'Bdim'],
      ['B°7', 'Bdim7'],
      ['Bm7b5', 'Bm7b5'],
      ['Bø', 'Bm7b5'],
      ['Bm7(b5)', 'Bm7b5'],
      ['Caug', 'Caug'],
      ['C+', 'Caug'],
      ['Dsus', 'Dsus4'],
      ['Dsus4', 'Dsus4'],
      ['Dsus2', 'Dsus2'],
      ['G2', 'G2'],
      ['E5', 'E5'],
      ['Cadd9', 'Cadd9'],
      ['C(add9)', 'Cadd9'],
      ['A7sus4', 'A7sus4'],
      ['D/F#', 'D/F#'],
      ['G/B', 'G/B'],
      ['Am7/G', 'Am7/G'],
      ['Bb', 'Bb'],
      ['F#m7', 'F#m7'],
      ['C6', 'C6'],
      ['Em9', 'Em9'],
      ['E♭maj7', 'Ebmaj7'],
      ['C6/9', 'C6/9'],
    ];
    for (const [input, out] of cases) expect(formatChord(c(input))).toBe(out);
  });

  it('rejects lyrics and junk', () => {
    for (const s of ['Amazing', 'And', 'Be', 'Grace', 'A-men', 'Cat', 'Dog', 'Em-', 'G7x', 'c', '', 'Ab/H', 'Gm/maj']) {
      expect(isChord(s)).toBe(false);
    }
  });

  it('accepts the article "A" and "Am" as chords (context decides elsewhere)', () => {
    expect(isChord('A')).toBe(true);
    expect(isChord('Am')).toBe(true);
  });

  it('keeps the suffix canonicaliser strict', () => {
    expect(canonicalSuffix('')).toBe('');
    expect(canonicalSuffix('m7')).toBe('m7');
    expect(canonicalSuffix('mazing')).toBeNull();
    expect(canonicalSuffix('men')).toBeNull();
  });
});

describe('chord qualities and notes', () => {
  it('classifies qualities', () => {
    expect(chordQuality(c('G'))).toBe('major');
    expect(chordQuality(c('Gmaj7'))).toBe('major');
    expect(chordQuality(c('G7'))).toBe('major');
    expect(chordQuality(c('Em7'))).toBe('minor');
    expect(chordQuality(c('F#dim'))).toBe('diminished');
    expect(chordQuality(c('Bm7b5'))).toBe('half-diminished');
    expect(chordQuality(c('Caug'))).toBe('augmented');
    expect(chordQuality(c('Dsus4'))).toBe('suspended');
    expect(chordQuality(c('G2'))).toBe('suspended');
    expect(chordQuality(c('E5'))).toBe('power');
  });

  it('builds intervals', () => {
    expect(chordIntervals(c('C'))).toEqual([0, 4, 7]);
    expect(chordIntervals(c('Cm'))).toEqual([0, 3, 7]);
    expect(chordIntervals(c('Cdim'))).toEqual([0, 3, 6]);
    expect(chordIntervals(c('Cdim7'))).toEqual([0, 3, 6, 9]);
    expect(chordIntervals(c('Cm7b5'))).toEqual([0, 3, 6, 10]);
    expect(chordIntervals(c('C7'))).toEqual([0, 4, 7, 10]);
    expect(chordIntervals(c('Cmaj7'))).toEqual([0, 4, 7, 11]);
    expect(chordIntervals(c('Cm7'))).toEqual([0, 3, 7, 10]);
    expect(chordIntervals(c('Csus4'))).toEqual([0, 5, 7]);
    expect(chordIntervals(c('Csus2'))).toEqual([0, 2, 7]);
    expect(chordIntervals(c('C2'))).toEqual([0, 2, 7]);
    expect(chordIntervals(c('Cadd9'))).toEqual([0, 2, 4, 7]);
    expect(chordIntervals(c('C6'))).toEqual([0, 4, 7, 9]);
    expect(chordIntervals(c('C9'))).toEqual([0, 2, 4, 7, 10]);
    expect(chordIntervals(c('Caug'))).toEqual([0, 4, 8]);
    expect(chordIntervals(c('C5'))).toEqual([0, 7]);
    expect(chordIntervals(c('C7sus4'))).toEqual([0, 5, 7, 10]);
  });

  it('lists pitch classes with the bass', () => {
    expect(chordPitchClasses(c('G'))).toEqual([7, 11, 2]);
    expect(chordPitchClasses(c('D/F#'))).toEqual([2, 6, 9]);
    expect(chordPitchClasses(c('C/D'))).toEqual([0, 4, 7, 2]);
  });
});

describe('Nashville numbers', () => {
  it('numbers the diatonic chords in G', () => {
    expect(['G', 'Am', 'Bm', 'C', 'D', 'Em', 'F#dim'].map((x) => num(x, 'G'))).toEqual([
      '1',
      '2m',
      '3m',
      '4',
      '5',
      '6m',
      '7°',
    ]);
  });

  it('gives the same numbers in every key', () => {
    expect(['A', 'E', 'F#m', 'D'].map((x) => num(x, 'A'))).toEqual(['1', '5', '6m', '4']);
    expect(['Bb', 'F', 'Gm', 'Eb'].map((x) => num(x, 'Bb'))).toEqual(['1', '5', '6m', '4']);
    expect(['F#', 'C#', 'D#m', 'B'].map((x) => num(x, 'F#'))).toEqual(['1', '5', '6m', '4']);
  });

  it('numbers minor-key songs from the relative major', () => {
    expect(['Em', 'C', 'G', 'D'].map((x) => num(x, 'Em'))).toEqual(['6m', '4', '1', '5']);
  });

  it('handles borrowed and chromatic chords', () => {
    expect(num('F', 'G')).toBe('b7');
    expect(num('Eb', 'G')).toBe('b6');
    expect(num('Bb', 'G')).toBe('b3');
    expect(num('E', 'G')).toBe('6');
    expect(num('A', 'G')).toBe('2');
    expect(num('B7', 'G')).toBe('3(7)');
    expect(num('Fm', 'C')).toBe('4m');
    expect(num('Ab', 'C')).toBe('b6');
    expect(num('Db', 'C')).toBe('b2');
  });

  it('names passing diminished chords as sharpened degrees', () => {
    expect(num('G#dim', 'G')).toBe('#1°');
    expect(num('Abdim', 'G')).toBe('#1°');
    expect(num('C#dim', 'C')).toBe('#1°');
    expect(num('D#dim', 'C')).toBe('#2°');
    expect(num('F#dim', 'C')).toBe('#4°');
    expect(num('G#dim7', 'C')).toBe('#5°7');
    expect(num('Bdim', 'C')).toBe('7°');
    expect(num('Bm7b5', 'C')).toBe('7ø');
  });

  it('numbers slash chords', () => {
    expect(num('D/F#', 'G')).toBe('5/7');
    expect(num('G/B', 'G')).toBe('1/3');
    expect(num('C/G', 'G')).toBe('4/1');
    expect(num('A/C#', 'D')).toBe('5/7');
    expect(num('Am7/G', 'C')).toBe('6m7/5');
  });

  it('keeps extensions', () => {
    expect(num('Cmaj7', 'G')).toBe('4maj7');
    expect(num('Em7', 'G')).toBe('6m7');
    expect(num('Dsus4', 'G')).toBe('5sus4');
    expect(num('G2', 'G')).toBe('1(2)');
    expect(num('Cadd9', 'G')).toBe('4add9');
    expect(num('D7', 'G')).toBe('5(7)');
  });

  it('uses unicode accidentals when asked', () => {
    expect(chordNameToNumber('F', k('G'), 'unicode')).toBe('♭7');
    expect(chordNameToNumber('G#dim', k('G'), 'unicode')).toBe('♯1°');
  });

  it('splits numbers into display parts', () => {
    expect(numberParts(chordToNumber(c('Em7'), k('G')))).toEqual({ prefix: '', degree: '6', quality: 'm', extension: '7' });
    expect(numberParts(chordToNumber(c('D/F#'), k('G')))).toEqual({ prefix: '', degree: '5', quality: '', extension: '', bass: '7' });
    expect(numberParts(chordToNumber(c('F'), k('G')))).toEqual({ prefix: 'b', degree: '7', quality: '', extension: '' });
  });

  it('parses numbers', () => {
    expect(formatNumber(parseNumber('6m')!)).toBe('6m');
    expect(formatNumber(parseNumber('b7')!)).toBe('b7');
    expect(formatNumber(parseNumber('♭7')!)).toBe('b7');
    expect(formatNumber(parseNumber('#4°')!)).toBe('#4°');
    expect(formatNumber(parseNumber('57')!)).toBe('5(7)');
    expect(formatNumber(parseNumber('5(7)')!)).toBe('5(7)');
    expect(formatNumber(parseNumber('5/7')!)).toBe('5/7');
    expect(formatNumber(parseNumber('4maj7')!)).toBe('4maj7');
    expect(formatNumber(parseNumber('7ø')!)).toBe('7ø');
    expect(formatNumber(parseNumber('1sus4')!)).toBe('1sus4');
    expect(parseNumber('8')).toBeNull();
    expect(parseNumber('Gm')).toBeNull();
    expect(parseNumber('')).toBeNull();
  });

  it('turns numbers back into chords spelled for the key', () => {
    expect(fromNum('1', 'G')).toBe('G');
    expect(fromNum('6m', 'A')).toBe('F#m');
    expect(fromNum('b7', 'G')).toBe('F');
    expect(fromNum('#1°', 'G')).toBe('G#dim');
    expect(fromNum('5/7', 'G')).toBe('D/F#');
    expect(fromNum('5/7', 'Eb')).toBe('Bb/D');
    expect(fromNum('4', 'F')).toBe('Bb');
    expect(fromNum('7°', 'F#')).toBe('E#dim');
    expect(fromNum('6m', 'Em')).toBe('Em');
  });

  it('round-trips every chord type in every key', () => {
    const chords = ['G', 'Am7', 'Bm', 'Cmaj7', 'D/F#', 'Em', 'F#dim', 'F', 'Eb', 'G#dim', 'Dsus4', 'C2', 'Bm7b5'];
    for (const key of ['G', 'C', 'D', 'A', 'E', 'F', 'Bb', 'Eb', 'Ab', 'Db', 'F#', 'B']) {
      for (const name of chords) {
        const chord = transposeChord(c(name), k('G'), k(key));
        const n = chordToNumber(chord, k(key));
        expect(formatChord(numberToChord(n, k(key)))).toBe(formatChord(chord));
      }
    }
  });
});

describe('transposition', () => {
  it('transposes through numbers so spelling follows the key', () => {
    expect(formatChord(transposeChord(c('D/F#'), k('G'), k('A')))).toBe('E/G#');
    expect(formatChord(transposeChord(c('D/F#'), k('D'), k('Eb')))).toBe('Eb/G');
    expect(formatChord(transposeChord(c('Em7'), k('G'), k('Bb')))).toBe('Gm7');
    expect(formatChord(transposeChord(c('F'), k('G'), k('A')))).toBe('G');
    expect(formatChord(transposeChord(c('G#dim'), k('G'), k('F')))).toBe('F#dim');
  });

  it('transposes by semitones within a key', () => {
    expect(formatChord(transposeChordInKey(c('C'), k('G'), 2))).toBe('D');
    expect(formatChord(transposeChordInKey(c('Bm'), k('G'), 3))).toBe('Dm');
    expect(formatChord(transposeChordInKey(c('C'), k('G'), -5))).toBe('G');
  });

  it('transposes a lone chord by semitones', () => {
    expect(formatChord(transposeChordBySemitones(c('A'), 1))).toBe('A#');
    expect(formatChord(transposeChordBySemitones(c('Bb'), 2))).toBe('C');
    expect(formatChord(transposeChordBySemitones(c('Bb'), 1))).toBe('B');
    expect(formatChord(transposeChordBySemitones(c('Eb'), 2))).toBe('F');
    expect(formatChord(transposeChordBySemitones(c('A'), 1, true))).toBe('Bb');
  });
});
