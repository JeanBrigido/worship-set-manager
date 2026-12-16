import { describe, expect, it } from 'vitest';
import {
  type Section,
  chordDoubts,
  formatChord,
  importPaste,
  keyName,
  parseChordsOverLyrics,
  parseKey,
  readChordLine,
  readTypedChord,
  sectionHeader,
  solfegeToLetters,
  toNumberChart,
  type Chord,
  syllables,
  sectionKeyNotes,
  sliceSection,
} from '../src';
import { CLIPPED_INTRO, INLINE_INTRO, TAB_INTRO, LABELS, LOST_SPACING, SANTO, SLASH_REPEAT, SOLFEGE } from './fixtures/pastes';

const names = (sections: readonly Section<unknown>[]) => sections.map((s) => s.name);
const chordsIn = (section: Section<Chord>) =>
  section.lines.flatMap((l) => l.segments.filter((s) => s.chord).map((s) => formatChord(s.chord as Chord)));
const lineText = (section: Section<Chord>, i: number) =>
  section.lines[i]!.segments.map((s) => (s.chord ? `[${formatChord(s.chord)}]` : '') + s.lyric).join('');

describe('Spanish section labels', () => {
  it('reads the usual forms', () => {
    expect(sectionHeader('Coro')).toEqual({ name: 'Coro' });
    expect(sectionHeader('CORO:')).toEqual({ name: 'Coro' });
    expect(sectionHeader('[Coro]')).toEqual({ name: 'Coro' });
    expect(sectionHeader('-Puente-')).toEqual({ name: 'Puente' });
    expect(sectionHeader('Estrofa 1')).toEqual({ name: 'Estrofa 1' });
    expect(sectionHeader('Pre-coro')).toEqual({ name: 'Pre-coro' });
    expect(sectionHeader('Estribillo')).toEqual({ name: 'Estribillo' });
    expect(sectionHeader('Interludio:')).toEqual({ name: 'Interludio' });
    expect(sectionHeader('Final')).toEqual({ name: 'Final' });
    expect(sectionHeader('VERSO 2')).toEqual({ name: 'Verso 2' });
  });

  it('keeps x2 as a repeat', () => {
    expect(sectionHeader('Coro x2')).toEqual({ name: 'Coro', repeat: 2 });
    expect(sectionHeader('CORO (X2)')).toEqual({ name: 'Coro', repeat: 2 });
    expect(sectionHeader('Coro 2 veces')).toEqual({ name: 'Coro', repeat: 2 });
    expect(sectionHeader('[Puente] x3')).toEqual({ name: 'Puente', repeat: 3 });
  });

  it('leaves lyrics alone', () => {
    expect(sectionHeader('Coro de ángeles canta')).toBeNull();
    expect(sectionHeader('Final de la noche')).toBeNull();
  });

  it('builds a song from every label form', () => {
    const p = importPaste(LABELS);
    expect(names(p.sections)).toEqual(['Intro', 'Estrofa 1', 'Pre-coro', 'Coro', 'Puente', 'Interludio', 'Estribillo', 'Final']);
    // "Coro x2" straight after the chorus: the chorus is sung twice.
    expect(p.sections[3]!.repeat).toBe(2);
    expect(p.sections.every((s) => s.guess === undefined)).toBe(true);
  });

  it('plays an earlier section again when its label comes back with no lines', () => {
    const p = parseChordsOverLyrics('Coro\nG   C\nUna línea\n\nVerso\nD   G\nOtra línea\n\nCoro x2');
    expect(names(p.sections)).toEqual(['Coro', 'Verso', 'Coro']);
    expect(p.sections[2]!.repeat).toBe(2);
    expect(chordsIn(p.sections[2]!)).toEqual(['G', 'C']);
  });
});

describe('solfège chords', () => {
  it('turns syllables into letters', () => {
    expect(solfegeToLetters('Do')).toBe('C');
    expect(solfegeToLetters('Rem')).toBe('Dm');
    expect(solfegeToLetters('Sol7')).toBe('G7');
    expect(solfegeToLetters('Fa#m')).toBe('F#m');
    expect(solfegeToLetters('La/Do#')).toBe('A/C#');
    expect(solfegeToLetters('Sib')).toBe('Bb');
    expect(solfegeToLetters('REM')).toBe('Dm');
    expect(solfegeToLetters('G')).toBe('G');
  });

  it('reads solfège chord lines and a "Tono" line', () => {
    const p = importPaste(SOLFEGE);
    expect(chordsIn(p.sections[0]!)).toEqual(['D', 'A/C#', 'Bm', 'G', 'D', 'E7', 'A', 'Dm', 'G7', 'C', 'F#m']);
    expect(keyName(p.displayKey)).toBe('D');
    expect(p.keySource).toBe('chart');
  });

  it('reads one typed chord either way', () => {
    expect(formatChord(readTypedChord('Lam7')!)).toBe('Am7');
    expect(formatChord(readTypedChord(' F#m7 ')!)).toBe('F#m7');
    expect(readTypedChord('Dios')).toBeNull();
  });

  it('does not take Spanish words for chords', () => {
    expect(readChordLine('Si la noche cae')).toBeNull();
    expect(readChordLine('Mi Dios es fiel')).toBeNull();
    expect(readChordLine('A Dios', { loose: true })).toBeNull();
  });
});

describe('a paste that lost its spacing (no blank lines, no labels)', () => {
  const p = importPaste(LOST_SPACING);

  it('reads the La Cuerda header: artist, then title, then AUTOR and the site code', () => {
    expect(p.artist).toBe('Grupo Ejemplo');
    expect(p.title).toBe('Canción de prueba');
    expect(p.parsed.meta.author).toBe('Ana Ejemplo');
    expect(p.sections.flatMap((s) => s.lines).some((l) => /gejm|AUTOR/.test(lineText({ name: '', lines: [l] }, 0)))).toBe(false);
  });

  it('spreads squashed chords over the words', () => {
    expect(lineText(p.sections[0]!, 2)).toBe('[G]¿y quién vendrá a [D]encender la mañana [A]en el valle?');
    expect(p.sections[0]!.lines[2]!.spread).toBe(true);
    expect(p.spreadLines).toBe(6);
  });

  it('finds two verses shaped alike and a chorus with a hook', () => {
    expect(names(p.sections)).toEqual(['Verso 1', 'Verso 2', 'Coro']);
    expect(p.sections.map((s) => s.lines.length)).toEqual([3, 3, 5]);
    expect(p.sections.every((s) => s.guess === 'likely')).toBe(true);
  });

  it('guesses the key from the chords', () => {
    expect(keyName(p.displayKey)).toBe('D');
    expect(p.keySource).toBe('detected');
    expect(p.time).toBe('4/4');
    expect(p.timeGuessed).toBe(true);
    expect(p.tempo).toBeUndefined();
    expect(p.doubts).toEqual([]);
  });
});

describe('an inline intro with a typo, in capitals', () => {
  const p = importPaste(INLINE_INTRO);

  it('reads "INTRO Em Bm Dmm Em A" as its own section and skips the ALBUM line', () => {
    expect(p.sections[0]!.name).toBe('Intro');
    expect(p.sections[0]!.lines).toHaveLength(1);
    expect(chordsIn(p.sections[0]!)).toEqual(['Em', 'Bm', 'Dm', 'Em', 'A']);
  });

  it('splits the rest into verses and the chorus', () => {
    expect(names(p.sections)).toEqual(['Intro', 'Verso 1', 'Verso 2', 'Coro']);
  });

  it('keys on the sung part, not the intro', () => {
    expect(keyName(p.displayKey)).toBe('E');
  });

  it('asks about the typo, and says once that the intro chords fit another key (D)', () => {
    const misread = p.doubts.find((d) => d.kind === 'misread');
    expect(misread).toMatchObject({ section: 0, line: 0, segment: 2, typed: 'Dmm' });
    expect(formatChord(misread!.chord)).toBe('Dm');
    expect(p.doubts.filter((d) => d.kind === 'outside')).toEqual([]);
    expect(p.keyNotes.map((n) => [n.section, keyName(n.key)])).toEqual([[0, 'D']]);
    expect(p.doubts.every((d) => d.section === 0)).toBe(true);
  });

  it('drops the note once the intro chords are looked at and kept', () => {
    const kept = p.sections.map((s, i) =>
      i === 0 ? { ...s, lines: s.lines.map((l) => ({ ...l, segments: l.segments.map((g) => ({ ...g, checked: true })) })) } : s,
    );
    expect(sectionKeyNotes(kept, p.key)).toEqual([]);
  });

  it('gives no note for a part that fits the song key', () => {
    expect(importPaste(SANTO).keyNotes).toEqual([]);
    expect(importPaste(CLIPPED_INTRO).keyNotes).toEqual([]);
  });

  it('numbers the intro chords so they stand out', () => {
    const chart = toNumberChart(p.sections, p.key);
    const intro = chart.sections[0]!.lines[0]!.segments.map(
      (s) => `${s.chord!.accidental === -1 ? 'b' : ''}${s.chord!.degree}${s.chord!.suffix}`,
    );
    expect(intro).toEqual(['1m', '5m', 'b7m', '1m', '4']);
  });
});

describe('a clipped "ntro :" label and a chorus that comes back', () => {
  const p = importPaste(CLIPPED_INTRO);

  it('reads the clipped label', () => {
    expect(p.sections[0]!.name).toBe('Intro');
    expect(chordsIn(p.sections[0]!)).toEqual(['Em', 'C', 'Em', 'C']);
  });

  it('finds the chorus by its opening line, even with verses shaped the same', () => {
    expect(names(p.sections)).toEqual(['Intro', 'Verso 1', 'Coro', 'Verso 2', 'Coro']);
  });

  it('keeps slash chords and keys the song on Em (numbers from G)', () => {
    expect(chordsIn(p.sections[1]!)).toContain('D/F#');
    expect(keyName(p.displayKey)).toBe('Em');
    expect(keyName(p.key)).toBe('G');
    expect(p.doubts).toEqual([]);
  });
});

describe('// repeat marks', () => {
  const p = importPaste(SLASH_REPEAT);

  it('takes the marks out of the words and repeats the chorus', () => {
    expect(names(p.sections)).toEqual(['Verso 1', 'Verso 2', 'Coro']);
    expect(p.sections[2]!.repeat).toBe(2);
    expect(p.sections[2]!.guess).toBeUndefined();
    expect(lineText(p.sections[2]!, 0)).toBe('[E]Recíbeme como [B]un canto de amor');
    expect(lineText(p.sections[2]!, 3)).toBe('[A]ser, Señor.');
  });

  it('keeps the repeat in the stored chart', () => {
    const chart = toNumberChart(p.sections, p.key);
    expect(chart.sections[2]!.repeat).toBe(2);
    expect(chart.sections[0]!.repeat).toBeUndefined();
    // Parse-only notes don't get stored.
    expect('guess' in chart.sections[0]!).toBe(false);
    expect('spread' in chart.sections[0]!.lines[0]!).toBe(false);
  });
});

describe('a paste with its columns, blank lines, capo and tab', () => {
  const p = importPaste(SANTO);

  it('reads the title, the capo and the sounding key', () => {
    expect(p.title).toBe('Santo, Santo, Santo');
    expect(p.capo).toBe(2);
    expect(keyName(p.displayKey)).toBe('C');
    expect(keyName(p.soundingKey)).toBe('D');
  });

  it('skips the tab lines', () => {
    expect(p.tabLines).toBe(2);
    expect(p.sections.flatMap((s) => s.lines).some((l) => l.segments.some((g) => g.lyric.includes('|')))).toBe(false);
  });

  it('ties each chord to the word under it', () => {
    expect(lineText(p.sections[1]!, 0)).toBe('[C]¡Santo! ¡San[G]to! ¡Santo![Am] Señor omn[F]ipotente,');
    expect(p.spreadLines).toBe(0);
  });

  it('names blocks by blank lines: intro, verses, the repeated chorus, and asks about the bridge', () => {
    expect(names(p.sections)).toEqual(['Intro', 'Verso 1', 'Coro', 'Verso 2', 'Coro', '?', 'Coro']);
    expect(p.sections[5]).toMatchObject({ guess: 'unsure', suggest: 'Puente' });
  });

  it('points at the chord that differs from the first verse', () => {
    const differs = p.doubts.find((d) => d.kind === 'differs');
    expect(differs).toMatchObject({ section: 3, line: 1, from: 1 });
    expect(formatChord(differs!.chord)).toBe('D');
    expect(formatChord(differs!.suggestion!)).toBe('Dm');
  });

  it('suggests the in-key chord on the same root for a rare outside chord', () => {
    const outside = p.doubts.find((d) => d.kind === 'outside');
    expect(formatChord(outside!.chord)).toBe('E');
    expect(formatChord(outside!.suggestion!)).toBe('Em');
  });

  it('lets the caller set the key, and recheck after an edit', () => {
    const inG = importPaste(SANTO, { key: parseKey('G')! });
    expect(keyName(inG.displayKey)).toBe('G');
    const fixed = p.sections.map((s) => ({ ...s, lines: s.lines.map((l) => ({ ...l, segments: l.segments.map((g) => ({ ...g })) })) }));
    const d = p.doubts.find((x) => x.kind === 'differs')!;
    fixed[d.section]!.lines[d.line]!.segments[d.segment]!.chord = d.suggestion!;
    expect(chordDoubts(fixed, p.key).some((x) => x.kind === 'differs')).toBe(false);
  });
});

describe('English charts still read as before', () => {
  it('names unlabeled English blocks in English', () => {
    const p = importPaste(
      'G       C\nHoly holy holy is the Lord\nD       G\nHoly is the Lord our God\n\nC       G\nYou are holy\nC       D\nYou are holy, Lord\n\nG       C\nHoly holy holy is the Lord\nD       G\nHoly is the Lord our God',
    );
    expect(names(p.sections)).toEqual(['Chorus', 'Verse', 'Chorus']);
  });
});

describe('line kinds', () => {
  it('says what each pasted line was read as', () => {
    const text = ['Grupo Ejemplo', 'Canción de prueba', 'AUTOR: Ana Ejemplo', 'gejm0001', 'Capo 2', '', 'CORO', 'G     C', 'Santo es tu nombre', 'e|---0---1---3---|'].join('\n');
    const kinds = importPaste(text).parsed.lineKinds;
    expect(kinds).toEqual(['used', 'used', 'skip', 'skip', 'used', 'blank', 'label', 'chords', 'words', 'tab']);
  });
});

describe('key confidence', () => {
  it('stays sure of Em when the most common chord moves it to the top', () => {
    const p = importPaste(CLIPPED_INTRO);
    expect(keyName(p.displayKey)).toBe('Em');
    expect(p.candidates[0]!.confidence).toBeGreaterThanOrEqual(0.25);
  });
});

describe('spreading chords when spacing was lost', () => {
  it('counts syllables, Spanish diphthongs included', () => {
    expect(['que', 'bueno', 'leer', 'país', 'María', 'maravillosa', 'luz', 'Dios'].map(syllables)).toEqual([1, 2, 2, 2, 3, 5, 1, 1]);
  });

  it('puts each chord where the syllables are shared out evenly, not the words', () => {
    const p = parseChordsOverLyrics('G D\na la luz de la maravillosa gracia\n');
    const line = p.sections[0]!.lines[0]!;
    expect(line.spread).toBe(true);
    const at = line.segments.filter((g) => g.chord).map((g) => [formatChord(g.chord!), g.lyric.trim().split(' ')[0]]);
    expect(at).toEqual([
      ['G', 'a'],
      ['D', 'maravillosa'],
    ]);
  });

  it('never puts two chords on one word while words are left', () => {
    const p = parseChordsOverLyrics('E B C#m A\nTú eres santo Señor\n');
    const words = p.sections[0]!.lines[0]!.segments.filter((g) => g.chord).map((g) => g.lyric.trim());
    expect(words.every((w) => w.length > 0)).toBe(true);
  });
});

describe('a tab intro, INTR0, and parts played again', () => {
  const p = importPaste(TAB_INTRO);

  it('skips every tab line, slides, hammer-ons and X included', () => {
    expect(p.tabLines).toBe(8);
    const kinds = p.parsed.lineKinds!;
    const lines = TAB_INTRO.split('\n');
    lines.forEach((l, i) => {
      if (/^[EBGD][-0-9]/.test(l)) expect(kinds[i]).toBe('tab');
    });
  });

  it('reads INTR0 as the Intro and keeps the chords joined by dashes', () => {
    expect(p.sections[0]).toMatchObject({ name: 'Intro' });
    expect(chordsIn(p.sections[0]!)).toEqual(['G', 'Em', 'C', 'G']);
    expect(p.sections.flatMap((s) => chordsIn(s))).toEqual(expect.arrayContaining(['C/E', 'D/F#']));
  });

  it('splits verse from chorus, plays the intro again, and the chorus at the end', () => {
    expect(names(p.sections)).toEqual(['Intro', 'Verso 1', 'Coro', 'Intro', 'Verso 2', 'Coro']);
    expect(chordsIn(p.sections[3]!)).toEqual(chordsIn(p.sections[0]!));
    expect(chordsIn(p.sections[5]!)).toEqual(chordsIn(p.sections[2]!));
  });

  it('keys on the whole song when the intro sits in its key', () => {
    expect(keyName(p.displayKey)).toBe('G');
  });

  it('marks the bare CORO only when asked to keep cues', () => {
    expect(parseChordsOverLyrics(TAB_INTRO).sections.some((s) => s.cue)).toBe(false);
    expect(parseChordsOverLyrics(TAB_INTRO, { keepCues: true }).sections.some((s) => s.cue && s.lines.length === 0)).toBe(true);
  });
});

describe('tab kept with its section', () => {
  const p = importPaste(TAB_INTRO);

  it('keeps each tab block under the chord line it was played over', () => {
    const intro = p.sections[0]!;
    expect(intro.tab).toHaveLength(2);
    expect(intro.tab!.map((t) => t.line)).toEqual([0, 1]);
    expect(intro.tab![0]!.rows[0]).toMatch(/^E-+$/);
    expect(intro.tab![1]!.rows).toHaveLength(4);
  });

  it('copies the tab with a part played again, and marks the copy', () => {
    expect(p.sections[3]!.again).toBe(true);
    expect(p.sections[3]!.tab).toEqual(p.sections[0]!.tab);
    expect(p.sections[5]!.again).toBe(true);
    expect(p.sections[0]!.again).toBeUndefined();
  });

  it('moves tab with its lines when a block is cut', () => {
    const s = { name: 'Section 1', lines: [0, 1, 2, 3].map(() => ({ segments: [{ chord: null, lyric: 'x' }] })), tab: [{ line: 2, rows: ['e---3---'] }, { line: null, rows: ['B---1---'] }] };
    expect(sliceSection(s, 2, 4).tab).toEqual([{ line: 0, rows: ['e---3---'] }]);
    expect(sliceSection(s, 0, 2).tab).toEqual([{ line: null, rows: ['B---1---'] }]);
  });

  it('carries the tab into the stored chart', () => {
    const chart = toNumberChart(p.sections, p.key);
    expect(chart.sections[0]!.tab).toHaveLength(2);
    expect(chart.sections[0]!.again).toBeUndefined();
  });
});
