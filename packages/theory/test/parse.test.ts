import {
  type Chord,
  type Section,
  chartChords,
  chartToChordPro,
  formatChord,
  formatNumber,
  importChart,
  keyName,
  looksLikeChordPro,
  mergeChordsAndLyric,
  parseChart,
  parseChordPro,
  parseChordsOverLyrics,
  parseInlineLine,
  parseKey,
  readChordLine,
  renderChart,
  sectionHeaderName,
  toChordChart,
} from '../src';

const chordNames = (sections: Section<Chord>[]) => chartChords(sections).map((c) => formatChord(c));
const lineText = (sections: Section<Chord>[], s: number, l: number) =>
  sections[s]!.lines[l]!.segments.map((g) => (g.chord ? `[${formatChord(g.chord)}]` : '') + g.lyric).join('');

describe('section headers', () => {
  it('recognises common headers', () => {
    expect(sectionHeaderName('Verse 1')).toBe('Verse 1');
    expect(sectionHeaderName('[Chorus]')).toBe('Chorus');
    expect(sectionHeaderName('CHORUS:')).toBe('Chorus');
    expect(sectionHeaderName('Pre-Chorus')).toBe('Pre-chorus');
    expect(sectionHeaderName('pre chorus')).toBe('Pre-chorus');
    expect(sectionHeaderName('Bridge (x2)')).toBe('Bridge');
    expect(sectionHeaderName('(Tag)')).toBe('Tag');
    expect(sectionHeaderName('Intro')).toBe('Intro');
    expect(sectionHeaderName('Instrumental')).toBe('Instrumental');
  });

  it('leaves lyrics alone', () => {
    expect(sectionHeaderName('Verse of the day is here')).toBeNull();
    expect(sectionHeaderName('Amazing grace')).toBeNull();
    expect(sectionHeaderName('')).toBeNull();
  });
});

describe('chord lines', () => {
  it('detects chord lines and their columns', () => {
    const toks = readChordLine('G           C        G')!;
    expect(toks.map((t) => [formatChord(t.chord), t.column])).toEqual([
      ['G', 0],
      ['C', 12],
      ['G', 21],
    ]);
  });

  it('ignores bar lines, repeats and N.C.', () => {
    expect(readChordLine('| G  | C  | D  | Em |')!.map((t) => formatChord(t.chord))).toEqual(['G', 'C', 'D', 'Em']);
    expect(readChordLine('G  C  D  (x2)')!.map((t) => formatChord(t.chord))).toEqual(['G', 'C', 'D']);
    expect(readChordLine('N.C.   G   D/F#')!.map((t) => formatChord(t.chord))).toEqual(['G', 'D/F#']);
    expect(readChordLine('G|C|D')!.map((t) => formatChord(t.chord))).toEqual(['G', 'C', 'D']);
    expect(readChordLine('G - - - C - - -')!.map((t) => formatChord(t.chord))).toEqual(['G', 'C']);
    expect(readChordLine('(Em)  C')!.map((t) => formatChord(t.chord))).toEqual(['Em', 'C']);
  });

  it('rejects lyric lines, even ones with chord-like words', () => {
    expect(readChordLine('Amazing grace how sweet the sound')).toBeNull();
    expect(readChordLine('A mighty fortress is our God')).toBeNull();
    expect(readChordLine('Be Thou my vision')).toBeNull();
    expect(readChordLine('')).toBeNull();
    expect(readChordLine('  |  |  ')).toBeNull();
  });

  it('splits a lyric at the chord columns', () => {
    const line = mergeChordsAndLyric(readChordLine('G           C        G')!, 'Amazing grace, how sweet the sound');
    expect(line.segments.map((s) => [s.chord && formatChord(s.chord), s.lyric])).toEqual([
      ['G', 'Amazing grac'],
      ['C', 'e, how sw'],
      ['G', 'eet the sound'],
    ]);
  });

  it('keeps lyric before the first chord and handles chords past the end', () => {
    const line = mergeChordsAndLyric(readChordLine('      D          G   C')!, 'Oh the joy');
    expect(line.segments.map((s) => [s.chord && formatChord(s.chord), s.lyric])).toEqual([
      [null, 'Oh the'],
      ['D', ' joy'],
      ['G', ''],
      ['C', ''],
    ]);
  });
});

const AMAZING_GRACE = `Amazing Grace
Key: G

Verse 1
G          G7      C        G
Amazing grace, how sweet the sound
G                          D
That saved a wretch like me
G            G7          C        G
I once was lost, but now am found
G         D         G
Was blind, but now I see

Verse 2
G             G7            C          G
'Twas grace that taught my heart to fear
`;

describe('chords over lyrics', () => {
  const parsed = parseChordsOverLyrics(AMAZING_GRACE);

  it('reads title and key', () => {
    expect(parsed.meta.title).toBe('Amazing Grace');
    expect(parsed.meta.key).toBe('G');
    expect(parsed.format).toBe('chords-over-lyrics');
  });

  it('builds sections from headers', () => {
    expect(parsed.sections.map((s) => s.name)).toEqual(['Verse 1', 'Verse 2']);
    expect(parsed.sections[0]!.lines).toHaveLength(4);
  });

  it('places chords in the lyric', () => {
    expect(lineText(parsed.sections, 0, 0)).toBe('[G]Amazing gra[G7]ce, how [C]sweet the[G] sound');
    expect(lineText(parsed.sections, 0, 1)).toBe('[G]That saved a wretch like [D]me');
  });

  it('starts a new unnamed section on a blank line', () => {
    const p = parseChordsOverLyrics('G  C\nOne two\n\nD  G\nThree four');
    expect(p.sections.map((s) => s.name)).toEqual(['Section 1', 'Section 2']);
  });

  it('keeps chord-only lines as instrumental lines', () => {
    const p = parseChordsOverLyrics('Intro\n| G | D | Em | C |\n\nVerse\nG       D\nHello there');
    expect(p.sections[0]!.name).toBe('Intro');
    expect(chordNames(p.sections).slice(0, 4)).toEqual(['G', 'D', 'Em', 'C']);
    expect(p.sections[0]!.lines[0]!.segments.every((s) => s.lyric === '')).toBe(true);
  });

  it('reads inline headers with chords', () => {
    const p = parseChordsOverLyrics('Intro: G  D  Em  C\n\nVerse 1\nG\nWords');
    expect(p.sections[0]!.name).toBe('Intro');
    expect(chordNames(p.sections)).toEqual(['G', 'D', 'Em', 'C', 'G']);
  });

  it('reads capo, tempo and copyright lines into meta', () => {
    const p = parseChordsOverLyrics('Capo 2\nTempo: 72\nG   C\nWords here\nCCLI Song # 1234567\n© 2020 Someone');
    expect(p.meta.capo).toBe(2);
    expect(p.meta.tempo).toBe(72);
    expect(p.meta.ccli).toBe('1234567');
    expect(p.meta.copyright).toContain('© 2020');
    expect(chordNames(p.sections)).toEqual(['G', 'C']);
  });

  it('skips tab lines', () => {
    const p = parseChordsOverLyrics('e|---0---3---|\nB|---1---0---|\nG   C\nWords');
    expect(chordNames(p.sections)).toEqual(['G', 'C']);
  });

  it('warns when there are no chords', () => {
    expect(parseChordsOverLyrics('Just some words\nand more words').warnings).toHaveLength(1);
  });
});

const CHORDPRO = `{title: Holy, Holy, Holy}
{artist: Reginald Heber}
{key: D}
{tempo: 80}

{start_of_verse: Verse 1}
[D]Holy, holy, [Bm]ho[G]ly! [D]Lord God Al[A]mighty!
[D]Early in the [G]morning our [D]song shall [A]rise to [D]Thee
{end_of_verse}

{soc}
[G]Holy, holy, [D]holy
{eoc}

{start_of_tab}
e|--2--3--|
{end_of_tab}
{c: Bridge}
[Em]Words [A]here
# a comment
{ccli: 0000000}
`;

describe('ChordPro', () => {
  const parsed = parseChordPro(CHORDPRO);

  it('detects ChordPro', () => {
    expect(looksLikeChordPro(CHORDPRO)).toBe(true);
    expect(looksLikeChordPro('[G]Amazing [C]grace')).toBe(true);
    expect(looksLikeChordPro(AMAZING_GRACE)).toBe(false);
    expect(looksLikeChordPro('[Verse 1]\nG  C\nWords')).toBe(false);
  });

  it('reads directives', () => {
    expect(parsed.meta).toMatchObject({ title: 'Holy, Holy, Holy', artist: 'Reginald Heber', key: 'D', tempo: 80, ccli: '0000000' });
  });

  it('builds sections from start/end directives and comments', () => {
    expect(parsed.sections.map((s) => s.name)).toEqual(['Verse 1', 'Chorus', 'Bridge']);
  });

  it('splits inline chords', () => {
    expect(lineText(parsed.sections, 0, 0)).toBe('[D]Holy, holy, [Bm]ho[G]ly! [D]Lord God Al[A]mighty!');
    expect(chordNames(parsed.sections)).toEqual(['D', 'Bm', 'G', 'D', 'A', 'D', 'G', 'D', 'A', 'D', 'G', 'D', 'Em', 'A']);
  });

  it('keeps bracketed text that is not a chord', () => {
    const line = parseInlineLine('[G]Sing [x2] it')!;
    expect(line.segments.map((s) => s.lyric).join('')).toBe('Sing [x2] it');
  });

  it('handles plain section headers inside ChordPro', () => {
    const p = parseChordPro('Verse 1\n[G]One [C]two\n\nChorus\n[D]Three');
    expect(p.sections.map((s) => s.name)).toEqual(['Verse 1', 'Chorus']);
  });

  it('numbers unnamed verses', () => {
    const p = parseChordPro('{sov}\n[G]a\n{eov}\n{sov}\n[C]b\n{eov}');
    expect(p.sections.map((s) => s.name)).toEqual(['Verse 1', 'Verse 2']);
  });
});

describe('importChart', () => {
  it('uses the key written in the chart', () => {
    const r = importChart(CHORDPRO);
    expect(r.keySource).toBe('chart');
    expect(keyName(r.key)).toBe('D');
    const nums = r.chart.sections[0]!.lines[0]!.segments.map((s) => s.chord && formatNumber(s.chord));
    expect(nums).toEqual(['1', '6m', '4', '1', '5']);
  });

  it('detects the key when the chart has none', () => {
    const r = importChart('A        E        F#m      D\nWords go here and here');
    expect(r.keySource).toBe('detected');
    expect(keyName(r.key)).toBe('A');
  });

  it('numbers minor-key charts from the relative major', () => {
    const r = importChart('{key: Em}\n[Em]One [C]two [G]three [D]four');
    expect(keyName(r.displayKey)).toBe('Em');
    expect(keyName(r.key)).toBe('G');
    expect(r.chart.sections[0]!.lines[0]!.segments.map((s) => s.chord && formatNumber(s.chord))).toEqual(['6m', '4', '1', '5']);
  });

  it('lets the caller override the key', () => {
    const r = importChart('[G]a [C]b [D]c', { key: parseKey('C')! });
    expect(r.chart.sections[0]!.lines[0]!.segments.map((s) => s.chord && formatNumber(s.chord))).toEqual(['5', '1', '2']);
  });

  it('round-trips back to the original chords', () => {
    const r = importChart(AMAZING_GRACE);
    expect(chordNames(toChordChart(r.chart, r.key))).toEqual(chordNames(r.parsed.sections));
  });

  it('auto-detects the format', () => {
    expect(parseChart(CHORDPRO).format).toBe('chordpro');
    expect(parseChart(AMAZING_GRACE).format).toBe('chords-over-lyrics');
  });
});

describe('renderChart', () => {
  const r = importChart('{key: A}\n[A]One [E/G#]two [F#m]three [D]four');
  const first = (sections: Section<string>[]) => sections[0]!.lines[0]!.segments.map((s) => s.chord);

  it('renders numbers', () => {
    expect(first(renderChart(r.chart, r.key, { as: 'numbers', style: 'ascii' }))).toEqual(['1', '5/7', '6m', '4']);
  });

  it('renders chords in any key', () => {
    expect(first(renderChart(r.chart, parseKey('Bb')!, { as: 'chords', style: 'ascii' }))).toEqual(['Bb', 'F/A', 'Gm', 'Eb']);
    expect(first(renderChart(r.chart, parseKey('Bb')!, { as: 'chords' }))).toEqual(['B♭', 'F/A', 'Gm', 'E♭']);
  });

  it('renders capo shapes', () => {
    expect(first(renderChart(r.chart, r.key, { as: 'chords', capo: 2, style: 'ascii' }))).toEqual(['G', 'D/F#', 'Em', 'C']);
  });
});

describe('chartToChordPro', () => {
  it('round-trips through the parser', () => {
    const first = importChart(AMAZING_GRACE);
    const text = chartToChordPro(toChordChart(first.chart, first.key), { title: 'Amazing Grace', key: 'G', time: '3/4' });
    expect(text).toContain('{title: Amazing Grace}');
    expect(text).toContain('{c: Verse 1}');
    const again = importChart(text);
    expect(again.parsed.meta.time).toBe('3/4');
    expect(again.parsed.sections.map((s) => s.name)).toEqual(['Verse 1', 'Verse 2']);
    expect(again.chart).toEqual(first.chart);
  });
});
