import { type Chord, formatChord, formatNumber, importPaste, keyName, parseChord, parseKey, sectionKeyNotes } from '@wsm/theory';
import { describe, expect, it } from 'vitest';
import {
  chordAt,
  chordSpots,
  draftToSong,
  joinWithNext,
  keepSection,
  numberText,
  matchingSpots,
  openDoubts,
  renameSection,
  replacement,
  sameTitle,
  sectionMeta,
  setChord,
  splitSection,
  spotText,
} from '@/lib/guitar/pasteDraft';
import type { GuitarSong } from '@/lib/guitar/types';
import { INLINE_INTRO, SANTO } from '../../../../../packages/theory/test/fixtures/pastes';

const chord = (s: string) => parseChord(s) as Chord;
const names = (sections: { name: string }[]) => sections.map((s) => s.name);

describe('the pasted hymn as a draft', () => {
  const p = importPaste(SANTO);

  it('reads the sections, the capo and the key', () => {
    expect(names(p.sections)).toEqual(['Intro', 'Verso 1', 'Coro', 'Verso 2', 'Coro', '?', 'Coro']);
    expect(keyName(p.key)).toBe('C');
    expect(keyName(p.soundingKey)).toBe('D');
    expect(p.capo).toBe(2);
  });

  it('flags the D that differs from verse 1 and the E outside the key', () => {
    const doubts = openDoubts(p.sections, p.key);
    expect(doubts.map((d) => `${d.kind} ${formatChord(d.chord)}→${d.suggestion ? formatChord(d.suggestion) : ''}`)).toEqual([
      'differs D→Dm',
      'outside E→Em',
    ]);
    expect(spotText(p.sections, doubts[0]!)).toBe('Verso 2, line 2, the third chord.');
  });

  it('stops flagging a chord once it is changed or kept', () => {
    const [differs, outside] = openDoubts(p.sections, p.key);
    let s = setChord(p.sections, differs!, chord('Dm'));
    expect(formatChord(chordAt(s, differs!)!)).toBe('Dm');
    s = setChord(s, outside!, chord('E'));
    expect(openDoubts(s, p.key)).toEqual([]);
    // The paste itself is untouched.
    expect(openDoubts(p.sections, p.key)).toHaveLength(2);
  });

  it('changes a chord in every section of the same kind', () => {
    const first = chordSpots(p.sections, 2)[0]!;
    expect(matchingSpots(p.sections, first)).toHaveLength(2);
    const s = setChord(p.sections, first, chord('Fmaj7'), true);
    expect([2, 4, 6].map((i) => formatChord(chordAt(s, chordSpots(s, i)[0]!)!))).toEqual(['Fmaj7', 'Fmaj7', 'Fmaj7']);
    expect(formatChord(chordAt(s, chordSpots(s, 1)[0]!)!)).toBe('C');
  });

  it('names an unsure section and keeps how many times it is played', () => {
    const s = renameSection(p.sections, 5, 'Puente', 2);
    expect(s[5]).toMatchObject({ name: 'Puente', repeat: 2 });
    expect(s[5]!.guess).toBeUndefined();
    expect(sectionMeta(s[5]!)).toBe('Played twice');
  });

  it('numbers a section named as a verse by its place among the verses', () => {
    const s = renameSection(p.sections, 5, 'Verso', 1);
    expect(names(s)).toEqual(['Intro', 'Verso 1', 'Coro', 'Verso 2', 'Coro', 'Verso 3', 'Coro']);
  });

  it('splits a block into a new section to name, and joins it back', () => {
    const split = splitSection(p.sections, 1, [1]);
    expect(names(split)).toEqual(['Intro', 'Verso 1', '?', 'Coro', 'Verso 2', 'Coro', '?', 'Coro']);
    expect(split[2]).toMatchObject({ guess: 'unsure' });
    expect(split[1]!.lines).toHaveLength(1);
    const joined = joinWithNext(split, 1);
    expect(joined[1]!.lines).toEqual(p.sections[1]!.lines);
    expect(names(joined)).toEqual(names(p.sections));
  });

  it('saves the sounding key, the capo and numbers from the shapes', () => {
    const song = draftToSong(
      {
        title: ' Santo, Santo, Santo ',
        artist: '',
        sections: p.sections,
        key: p.key,
        soundingKey: p.soundingKey,
        capo: p.capo,
        tempo: 72,
        time: '3/4',
        lang: 'es',
      },
      { source: 'paste', sourceUrl: null, setManagerSongVersionId: null },
      (k) => keyName(k),
    );
    expect(song).toMatchObject({
      title: 'Santo, Santo, Santo',
      artist: null,
      key: 'D',
      capo: 2,
      tempo: 72,
      timeSignature: '3/4',
      source: 'paste',
      kind: 'song',
    });
    const intro = song.chart.sections[0]!;
    expect(intro.lines[0]!.segments.map((g) => (g.chord ? formatNumber(g.chord) : ''))).toEqual(['1', '5', '6m', '4']);
    // The unsure section is saved under the app's suggestion, and parse-only fields stay behind.
    expect(song.chart.sections[5]!.name).toBe('Puente');
    expect(JSON.stringify(song.chart)).not.toMatch(/guess|suggest|typed|checked|spread/);
  });
});

describe('same title', () => {
  const song = (over: Partial<GuitarSong>): GuitarSong =>
    ({ id: 'x', title: 'Santo, Santo, Santo', artist: null, kind: 'song', deletedAt: null, ...over }) as GuitarSong;

  it('matches titles whatever the accents, case and punctuation', () => {
    const mine = [
      song({ id: 'a', title: 'SANTO SANTO SANTO' }),
      song({ id: 'b', title: 'Santo es el Señor' }),
      song({ id: 'c', builtIn: true }),
      song({ id: 'd', deletedAt: '2026-01-01' }),
    ];
    expect(sameTitle(mine, '¡Santo, santo, santo!').map((s) => s.id)).toEqual(['a']);
    expect(sameTitle(mine, '  ')).toEqual([]);
  });

  it('replaces the chart and details, not what the song is', () => {
    const changes = replacement({
      title: 'T',
      artist: 'A',
      key: 'D',
      capo: 2,
      tempo: null,
      timeSignature: '4/4',
      chart: { v: 1, sections: [] },
      source: 'paste',
      sourceUrl: null,
      setManagerSongVersionId: null,
      kind: 'song',
    });
    expect(changes).not.toHaveProperty('kind');
    expect(changes).not.toHaveProperty('setManagerSongVersionId');
    expect(changes).toMatchObject({ key: 'D', capo: 2, chart: { v: 1, sections: [] } });
  });
});

describe('an intro in another key', () => {
  const p = importPaste(INLINE_INTRO);

  it('is one note until its chords are kept', () => {
    expect(sectionKeyNotes(p.sections, p.key)).toHaveLength(1);
    expect(sectionKeyNotes(keepSection(p.sections, 0), p.key)).toEqual([]);
  });
});

describe('numbers in text', () => {
  it('raises a seventh like the chart does', () => {
    const e = parseKey('E')!;
    expect(numberText(chord('B7'), e)).toBe('5⁷');
    expect(numberText(chord('C#m'), e)).toBe('6m');
    expect(numberText(chord('B/D#'), e)).toBe('5/7');
  });
});
