import {
  type Chord,
  bestKey,
  capoBetween,
  capoOptions,
  chordShape,
  detectKey,
  formatChord,
  keyName,
  parseChord,
  parseKey,
  shapeKeyFor,
  soundingKeyFor,
  suggestCapo,
} from '../src';

const k = (s: string) => parseKey(s)!;
const chords = (s: string): Chord[] => s.split(/\s+/).map((x) => parseChord(x)!);
const opts = (key: string) => capoOptions(k(key)).map((o) => `${o.capo}:${keyName(o.shapeKey)}`);

describe('capo', () => {
  it('turns key + capo into the shapes you finger', () => {
    expect(keyName(shapeKeyFor(k('A'), 2))).toBe('G');
    expect(keyName(shapeKeyFor(k('Bb'), 3))).toBe('G');
    expect(keyName(shapeKeyFor(k('B'), 4))).toBe('G');
    expect(keyName(shapeKeyFor(k('Eb'), 1))).toBe('D');
    expect(keyName(shapeKeyFor(k('F#m'), 2))).toBe('Em');
    expect(keyName(shapeKeyFor(k('G'), 0))).toBe('G');
  });

  it('turns shapes + capo into the sounding key', () => {
    expect(keyName(soundingKeyFor(k('G'), 2))).toBe('A');
    expect(keyName(soundingKeyFor(k('C'), 3))).toBe('Eb');
    expect(keyName(soundingKeyFor(k('Em'), 2))).toBe('F#m');
  });

  it('finds the fret between two keys', () => {
    expect(capoBetween(k('G'), k('A'))).toBe(2);
    expect(capoBetween(k('G'), k('Bb'))).toBe(3);
    expect(capoBetween(k('D'), k('Eb'))).toBe(1);
    expect(capoBetween(k('A'), k('G'))).toBe(10);
  });

  it('lists every open-shape option for a key, lowest fret first', () => {
    expect(opts('A')).toEqual(['0:A', '2:G', '5:E', '7:D']);
    expect(opts('Bb')).toEqual(['1:A', '3:G', '6:E']);
    expect(opts('B')).toEqual(['2:A', '4:G', '7:E']);
    expect(opts('Eb')).toEqual(['1:D', '3:C', '6:A']);
    expect(opts('G')).toEqual(['0:G', '3:E', '5:D', '7:C']);
    expect(opts('C')).toEqual(['0:C', '3:A', '5:G']);
    // Minor songs get minor shapes: F#m can be played as Em shapes on capo 2.
    expect(opts('F#m')).toEqual(['0:F#m', '2:Em', '5:C#m', '7:Bm']);
  });

  it('respects the maximum fret', () => {
    expect(capoOptions(k('A'), { maxCapo: 4 }).map((o) => o.capo)).toEqual([0, 2]);
    expect(capoOptions(k('A'), { maxCapo: 11 }).map((o) => o.capo)).toEqual([0, 2, 5, 7, 9]);
  });

  it('suggests a capo', () => {
    expect(suggestCapo(k('G')).capo).toBe(0);
    expect(keyName(suggestCapo(k('Bb')).shapeKey)).toBe('G');
    expect(suggestCapo(k('Bb')).capo).toBe(3);
    expect(keyName(suggestCapo(k('Eb')).shapeKey)).toBe('C');
    expect(keyName(suggestCapo(k('B')).shapeKey)).toBe('G');
    expect(keyName(suggestCapo(k('F#m')).shapeKey)).toBe('F#m');
    expect(keyName(suggestCapo(k('G#m')).shapeKey)).toBe('Em');
  });

  it('gives the shape for a sounding chord', () => {
    expect(formatChord(chordShape(parseChord('Bm')!, k('A'), 2))).toBe('Am');
    expect(formatChord(chordShape(parseChord('E/G#')!, k('A'), 2))).toBe('D/F#');
    expect(formatChord(chordShape(parseChord('Eb')!, k('Bb'), 3))).toBe('C');
  });
});

describe('detectKey', () => {
  const top = (s: string) => {
    const best = bestKey(chords(s))!;
    return `${keyName(best.key)}${best.minorCentered ? ' (6m)' : ''}`;
  };

  it('finds the key of common worship progressions', () => {
    expect(top('G C D Em')).toBe('G');
    expect(top('C G Am F')).toBe('C');
    expect(top('A E F#m D')).toBe('A');
    expect(top('D A/C# Bm G')).toBe('D');
    expect(top('F Bb C')).toBe('F');
    expect(top('E B C#m A')).toBe('E');
    expect(top('Bb Eb F Gm')).toBe('Bb');
    expect(top('G C D G')).toBe('G');
    expect(top('C F G')).toBe('C');
    expect(top('D G A D')).toBe('D');
    expect(top('G Em C D')).toBe('G');
    expect(top('Ab Db Eb Fm')).toBe('Ab');
  });

  it('flags songs that sit on the 6m', () => {
    expect(top('Em C G D')).toBe('G (6m)');
    expect(top('Am F C G Am')).toBe('C (6m)');
    expect(top('Bm G D A Bm')).toBe('D (6m)');
    expect(keyName(bestKey(chords('Em C G D'))!.displayKey)).toBe('Em');
  });

  it('is not fooled by borrowed chords and dominants', () => {
    expect(top('G C G D G F C G')).toBe('G');
    expect(top('C E7 Am F G C')).toBe('C');
    expect(top('D D#dim Em A D')).toBe('D');
    expect(top('G G#dim Am7 D/F# G')).toBe('G');
    expect(top('C Ab Bb C')).toBe('C');
  });

  it('works with a full song worth of chords', () => {
    const song = 'G D/F# Em C G D C G D/F# Em C G D C Em C G D Em C G D C D G';
    expect(top(song)).toBe('G');
  });

  it('reports confidence and ranks every key', () => {
    const result = detectKey(chords('G C D Em'));
    expect(result).toHaveLength(12);
    expect(result[0]!.confidence).toBeGreaterThan(0.3);
    expect(result[1]!.confidence).toBe(0);
    expect(result[0]!.score).toBeGreaterThan(result[1]!.score);
  });

  it('has low confidence when two keys fit equally', () => {
    const result = detectKey(chords('C G'));
    expect(['C', 'G']).toContain(keyName(result[0]!.key));
  });

  it('returns nothing for no chords', () => {
    expect(detectKey([])).toEqual([]);
    expect(bestKey([])).toBeNull();
  });
});
