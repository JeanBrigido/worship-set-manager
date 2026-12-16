/**
 * The pasted chart while it's being checked: rename sections, fix chords,
 * split and join blocks, then save it as a song or into one you have.
 * Pure functions, so the check screen and its tests share them.
 */

import {
  type Chord,
  type ChordDoubt,
  type Key,
  type NumberChart,
  type Section,
  chordDoubts,
  chordToNumber,
  formatChord,
  formatNumber,
  numberToChord,
  plainWords,
  sliceSection,
  toNumberChart,
} from '@wsm/theory';
import type { GuitarSong, NewSong, SongSource } from './types';

export interface Spot {
  section: number;
  line: number;
  segment: number;
}

const VERSE = /^(?:Verso|Verse|Estrofa)(?:\s+\d+)?$/i;

/** "Verso 2" → "Verso". */
export const baseName = (name: string): string => name.replace(/\s+\d+$/, '').trim();

export const isUnsure = (s: Section<Chord>): boolean => s.guess === 'unsure';

export const isChordOnly = (s: Section<Chord>): boolean =>
  s.lines.length > 0 && s.lines.every((l) => l.segments.some((g) => g.chord) && l.segments.every((g) => !g.lyric.trim()));

export const lyricOf = (s: Section<Chord>, line = 0): string =>
  (s.lines[line]?.segments ?? [])
    .map((g) => g.lyric)
    .join('')
    .replace(/\s+/g, ' ')
    .trim();

/** The first sung line, for telling blocks apart. */
export function cueOf(s: Section<Chord>): string {
  for (let i = 0; i < s.lines.length; i++) {
    const words = lyricOf(s, i);
    if (words) return words;
  }
  return '';
}

export function sectionChords(s: Section<Chord>): Chord[] {
  return s.lines.flatMap((l) => l.segments.flatMap((g) => (g.chord ? [g.chord] : [])));
}

/** Where each chord tile sits, in order. */
export function chordSpots(sections: readonly Section<Chord>[], section: number): Spot[] {
  const out: Spot[] = [];
  sections[section]?.lines.forEach((l, line) =>
    l.segments.forEach((g, segment) => {
      if (g.chord) out.push({ section, line, segment });
    }),
  );
  return out;
}

export const sameSpot = (a: Spot, b: Spot): boolean => a.section === b.section && a.line === b.line && a.segment === b.segment;

export function chordAt(sections: readonly Section<Chord>[], at: Spot): Chord | null {
  return sections[at.section]?.lines[at.line]?.segments[at.segment]?.chord ?? null;
}

/** Doubts still open: a chord you looked at and kept isn't flagged again. */
export function openDoubts(sections: readonly Section<Chord>[], key: Key): ChordDoubt[] {
  return chordDoubts(sections, key).filter((d) => !sections[d.section]?.lines[d.line]?.segments[d.segment]?.checked);
}

const RAISED: Record<string, string> = {
  '0': '⁰',
  '1': '¹',
  '2': '²',
  '3': '³',
  '4': '⁴',
  '5': '⁵',
  '6': '⁶',
  '7': '⁷',
  '8': '⁸',
  '9': '⁹',
};

/** "5(7)" to "5⁷", raised like the chart shows extensions. */
export function raiseExtensions(text: string): string {
  return text.replace(/\((\d+)\)/g, (_, d: string) => d.replace(/\d/g, (x) => RAISED[x]!));
}

/** A chord's number for running text: "5⁷", raised like the chart shows it, not "5(7)". */
export function numberText(chord: Chord, key: Key): string {
  return raiseExtensions(formatNumber(chordToNumber(chord, key), 'unicode'));
}

/** The six chords of the major key, 1 to 6m. */
export function keyChords(key: Key): Chord[] {
  return (
    [
      [1, ''],
      [2, 'm'],
      [3, 'm'],
      [4, ''],
      [5, ''],
      [6, 'm'],
    ] as const
  ).map(([degree, suffix]) => numberToChord({ degree, accidental: 0, suffix }, key));
}

function clone(sections: readonly Section<Chord>[]): Section<Chord>[] {
  return sections.map((s) => ({
    ...s,
    lines: s.lines.map((l) => ({ ...l, segments: l.segments.map((g) => ({ ...g })) })),
    ...(s.tab ? { tab: s.tab.map((t) => ({ ...t, rows: [...t.rows] })) } : {}),
  }));
}

/**
 * Names a section and says how many times it's played. A verse gets its number
 * from its place among the verses, and a lone unnumbered verse gets one too.
 */
export function renameSection(sections: readonly Section<Chord>[], index: number, name: string, repeat: number): Section<Chord>[] {
  const out = clone(sections);
  const s = out[index];
  if (!s) return out;
  let full = name.trim() || s.name;
  if (VERSE.test(full)) {
    const verses = out.map((_, i) => i).filter((i) => i === index || VERSE.test(out[i]!.name));
    if (verses.length >= 2) {
      full = `${baseName(full)} ${verses.indexOf(index) + 1}`;
      verses.forEach((i, k) => {
        const v = out[i]!;
        if (i !== index && !/\d+$/.test(v.name)) v.name = `${baseName(v.name)} ${k + 1}`;
      });
    }
  }
  s.name = full;
  if (repeat > 1) s.repeat = repeat;
  else delete s.repeat;
  delete s.guess;
  delete s.suggest;
  return out;
}

/** The chord's place among the chords of its line. */
function chordOrdinal(sections: readonly Section<Chord>[], at: Spot): number {
  const segs = sections[at.section]?.lines[at.line]?.segments ?? [];
  return segs.slice(0, at.segment).filter((g) => g.chord).length;
}

/** The same spot in the other sections of the same kind ("every Verso") that has the same chord. */
export function matchingSpots(sections: readonly Section<Chord>[], at: Spot): Spot[] {
  const here = chordAt(sections, at);
  const name = sections[at.section]?.name;
  if (!here || !name) return [];
  const base = baseName(name);
  const ordinal = chordOrdinal(sections, at);
  const out: Spot[] = [];
  sections.forEach((s, i) => {
    if (i === at.section || baseName(s.name) !== base) return;
    const segs = s.lines[at.line]?.segments ?? [];
    let k = -1;
    segs.forEach((g, segment) => {
      if (!g.chord) return;
      k += 1;
      if (k === ordinal && formatChord(g.chord) === formatChord(here)) out.push({ section: i, line: at.line, segment });
    });
  });
  return out;
}

/** Puts `chord` at the spot (and the matching spots, with `everywhere`), marked as looked at. */
export function setChord(sections: readonly Section<Chord>[], at: Spot, chord: Chord, everywhere = false): Section<Chord>[] {
  const first = [at, ...(everywhere ? matchingSpots(sections, at) : [])];
  // A part played again is a copy, so a fix to the part reaches it too.
  const copies = first.flatMap((p) => {
    const from = sections[p.section];
    if (!from || from.again) return [];
    return sections.flatMap((c, i) => (c.again && c.name === from.name ? [{ ...p, section: i }] : []));
  });
  const spots = [...first, ...copies];
  const out = clone(sections);
  for (const s of spots) {
    const g = out[s.section]?.lines[s.line]?.segments[s.segment];
    if (!g) continue;
    g.chord = chord;
    g.checked = true;
    delete g.typed;
  }
  return out;
}

/** Marks every chord in a section as looked at and kept. */
export function keepSection(sections: readonly Section<Chord>[], index: number): Section<Chord>[] {
  const out = clone(sections);
  out[index]?.lines.forEach((l) =>
    l.segments.forEach((g) => {
      if (g.chord) g.checked = true;
    }),
  );
  return out;
}

/** Starts a new section at each line in `cuts`. The new parts wait to be named. */
export function splitSection(sections: readonly Section<Chord>[], index: number, cuts: readonly number[]): Section<Chord>[] {
  const s = sections[index];
  if (!s) return clone(sections);
  const at = Array.from(new Set(cuts))
    .filter((c) => c > 0 && c < s.lines.length)
    .sort((a, b) => a - b);
  if (!at.length) return clone(sections);
  const bounds = [0, ...at, s.lines.length];
  const parts: Section<Chord>[] = bounds.slice(0, -1).map((from, k) => {
    // The tab goes with the lines it sits under.
    const piece = sliceSection(s, from, bounds[k + 1]!);
    if (k === 0) return piece;
    const { name: _n, guess: _g, suggest: _s, repeat: _r, again: _a, ...rest } = piece;
    return { ...rest, name: '?', guess: 'unsure' };
  });
  const out = clone(sections);
  out.splice(index, 1, ...clone(parts));
  return out;
}

/** Joins section `index` with the one after it, under the first one's name. */
export function joinWithNext(sections: readonly Section<Chord>[], index: number): Section<Chord>[] {
  const out = clone(sections);
  const a = out[index];
  const b = out[index + 1];
  if (!a || !b) return out;
  const tab = [...(a.tab ?? []), ...(b.tab ?? []).map((t) => ({ ...t, line: t.line === null ? null : t.line + a.lines.length }))];
  a.lines = [...a.lines, ...b.lines];
  if (tab.length) a.tab = tab;
  out.splice(index + 1, 1);
  return out;
}

/** Leaves a section's tab out, and its copies' where the part is played again. */
export function dropTab(sections: readonly Section<Chord>[], index: number): Section<Chord>[] {
  const out = clone(sections);
  const name = out[index]?.name;
  out.forEach((s, i) => {
    if (i === index || (s.again && s.name === name)) delete s.tab;
  });
  return out;
}

/** The chord names over a tab block: the chord line it was played over. */
export function tabLane(s: Section<Chord>, line: number | null): string | null {
  if (line === null) return null;
  const chords = s.lines[line]?.segments.filter((g) => g.chord).map((g) => formatChord(g.chord!, 'unicode'));
  return chords?.length ? chords.join(' ') : null;
}

export function repeatText(n: number | undefined): string {
  if (!n || n <= 1) return 'Once';
  return n === 2 ? 'Twice' : `${n} times`;
}

/** The right-hand note on a section block. */
export function sectionMeta(s: Section<Chord>): string {
  if (s.again) return 'Played again';
  if (s.repeat && s.repeat > 1) return `Played ${repeatText(s.repeat).toLowerCase()}`;
  if (isChordOnly(s)) return s.tab?.length ? 'Chords and tab' : 'Chords only';
  return s.lines.length === 1 ? '1 line' : `${s.lines.length} lines`;
}

const ORDINALS = ['first', 'second', 'third', 'fourth', 'fifth', 'sixth', 'seventh', 'eighth'];

/** "Verso 2, line 2, the third chord." */
export function spotText(sections: readonly Section<Chord>[], at: Spot): string {
  const s = sections[at.section];
  if (!s) return '';
  const k = chordOrdinal(sections, at);
  const nth = ORDINALS[k] ? `the ${ORDINALS[k]} chord` : `chord ${k + 1}`;
  const name = isUnsure(s) ? 'This section' : s.name;
  return s.lines.length > 1 ? `${name}, line ${at.line + 1}, ${nth}.` : `${name}, ${nth}.`;
}

export const SECTION_NAMES: Readonly<Record<'es' | 'en', readonly string[]>> = {
  es: ['Verso', 'Coro', 'Pre-coro', 'Puente', 'Intro', 'Interludio', 'Final'],
  en: ['Verse', 'Chorus', 'Pre-chorus', 'Bridge', 'Intro', 'Interlude', 'Outro'],
};

// ---------------------------------------------------------------- saving

export interface DraftSong {
  title: string;
  artist: string;
  sections: readonly Section<Chord>[];
  /** The major key the chord shapes are numbered from. */
  key: Key;
  /** What the song sounds in, with the capo on: what the library stores. */
  soundingKey: Key;
  capo: number;
  tempo: number | null;
  time: string;
  lang: 'es' | 'en';
}

/** A section saved without a name gets the app's suggestion, or a plain "Part". */
function namedForSaving(sections: readonly Section<Chord>[], lang: 'es' | 'en'): Section<Chord>[] {
  let n = 0;
  return sections.map((s) => {
    if (s.name !== '?' && s.name.trim()) return s;
    n += 1;
    return { ...s, name: s.suggest ?? `${lang === 'es' ? 'Parte' : 'Part'} ${n}` };
  });
}

export function draftToSong(
  d: DraftSong,
  origin: { source: SongSource; sourceUrl: string | null; setManagerSongVersionId: string | null },
  keyName: (k: Key) => string,
): NewSong {
  return {
    title: d.title.trim(),
    artist: d.artist.trim() || null,
    key: keyName(d.soundingKey),
    capo: d.capo > 0 && d.capo <= 11 ? d.capo : 0,
    tempo: d.tempo && d.tempo >= 30 && d.tempo <= 300 ? Math.round(d.tempo) : null,
    timeSignature: /^\d{1,2}\/\d{1,2}$/.test(d.time) ? d.time : null,
    chart: withTabShapes(toNumberChart(namedForSaving(d.sections, d.lang), d.key), keyName(d.key)),
    source: origin.source,
    sourceUrl: origin.sourceUrl,
    setManagerSongVersionId: origin.setManagerSongVersionId,
    kind: 'song',
  };
}

/** Notes the chord shapes the tab was written for: the chords as pasted, so it can move with the key later. */
function withTabShapes(chart: NumberChart, shapes: string): NumberChart {
  return { ...chart, sections: chart.sections.map((s) => (s.tab ? { ...s, tab: s.tab.map((t) => ({ ...t, shapes: t.shapes ?? shapes })) } : s)) };
}

/** Your songs with the same title, accents and punctuation aside. */
export function sameTitle(songs: readonly GuitarSong[], title: string): GuitarSong[] {
  const t = plainWords(title);
  if (!t) return [];
  return songs.filter((s) => !s.builtIn && !s.deletedAt && s.kind === 'song' && plainWords(s.title) === t);
}

/**
 * What replacing a song changes: the chart and its details. The id stays, so
 * practice history and parts stay with it.
 */
export function replacement(song: NewSong): Partial<NewSong> {
  const { kind: _kind, setManagerSongVersionId: _v, ...rest } = song;
  return rest;
}
