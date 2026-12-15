/**
 * Chart model: sections of lines of segments. A segment is a chord (or none)
 * followed by the lyric sung over it. Charts are stored with numbers and a key.
 */

import { shapeKeyFor } from './capo';
import { type Chord, formatChord } from './chords';
import { type Key } from './keys';
import { type NumberChord, chordToNumber, formatNumber, numberToChord } from './nashville';
import { type AccidentalStyle } from './notes';

export interface Segment<C> {
  chord: C | null;
  lyric: string;
  /** Parse only: the text as pasted, when it wasn't a clean chord and had to be read as one. */
  typed?: string;
  /** Import only: the chord was looked at and kept, so it's no longer flagged. */
  checked?: boolean;
}

export interface Line<C> {
  segments: Segment<C>[];
  /** Parse only: the paste lost its spacing, so the chords were spread over the words. */
  spread?: boolean;
}

/** Tab pasted with a chart, kept as written: a guide, not something the app plays. */
export interface TabBlock {
  /** The chord-only line it sits under, by index in its section's lines; null when there's none. */
  line: number | null;
  /** The key of the chord shapes it was written for ("C" for C shapes), set when the song is saved. */
  shapes?: string;
  /** The tab's lines as pasted, string name first: "e|---3---", "G-12s14-12--". */
  rows: string[];
}

export interface Section<C> {
  name: string;
  lines: Line<C>[];
  /** Tab that came with the section. */
  tab?: TabBlock[];
  /** Import only: a part played again, copied from where it's written out. */
  again?: boolean;
  /** Import only: a label for a part played again that isn't written out here ("CORO" at the end). */
  cue?: boolean;
  /** How many times the section is played in a row ("Coro x2"). Absent means once. */
  repeat?: number;
  /** Parse only: the name was worked out rather than read from a label. */
  guess?: 'likely' | 'unsure';
  /** Parse only: the name the app would suggest for an unsure section. */
  suggest?: string;
}

export interface SongMeta {
  title?: string;
  artist?: string;
  /** Key as written in the source, e.g. "G" or "Em". */
  key?: string;
  capo?: number;
  tempo?: number;
  time?: string;
  copyright?: string;
  ccli?: string;
  /** Songwriter, when the source names one apart from the artist ("AUTOR:"). */
  author?: string;
}

/**
 * What each pasted line was read as, for showing the paste back: chords, words,
 * a section label, a line read into the song's details (title, capo), a line
 * left out (site code, songwriter), tab kept with its section, or blank.
 */
export type LineKind = 'chords' | 'words' | 'label' | 'used' | 'skip' | 'tab' | 'blank';

export type ChartFormat = 'chordpro' | 'chords-over-lyrics';

export interface ParsedChart {
  format: ChartFormat;
  meta: SongMeta;
  sections: Section<Chord>[];
  warnings: string[];
  /** Tab lines in the paste (kept with their sections). */
  tabLines?: number;
  /** Chords over lyrics only: what each input line was read as, in order. */
  lineKinds?: LineKind[];
}

/** What gets stored. `v` lets the format change later without guessing. */
export interface NumberChart {
  v: 1;
  sections: Section<NumberChord>[];
}

export function mapChart<A, B>(sections: readonly Section<A>[], fn: (chord: A) => B): Section<B>[] {
  return sections.map((section) => ({
    name: section.name,
    ...(section.repeat && section.repeat > 1 ? { repeat: section.repeat } : {}),
    ...(section.tab?.length ? { tab: section.tab.map((t) => ({ ...t, rows: [...t.rows] })) } : {}),
    lines: section.lines.map((line) => ({
      segments: line.segments.map((seg) => ({
        chord: seg.chord === null ? null : fn(seg.chord),
        lyric: seg.lyric,
      })),
    })),
  }));
}

/**
 * Lines `from` to `to` of a section, with the tab under them (its line numbers
 * moved to match). Tab under no line goes with the first piece.
 */
export function sliceSection<C>(section: Section<C>, from: number, to: number): Section<C> {
  const { tab, ...rest } = section;
  const out: Section<C> = { ...rest, lines: section.lines.slice(from, to) };
  const kept = (tab ?? [])
    .filter((t) => (t.line === null ? from === 0 : t.line >= from && t.line < to))
    .map((t) => ({ ...t, line: t.line === null ? null : t.line - from }));
  if (kept.length) out.tab = kept;
  return out;
}

/** Every chord in order of appearance. */
export function chartChords<C>(sections: readonly Section<C>[]): C[] {
  const out: C[] = [];
  for (const section of sections) {
    for (const line of section.lines) {
      for (const seg of line.segments) {
        if (seg.chord !== null) out.push(seg.chord);
      }
    }
  }
  return out;
}

export function toNumberChart(sections: readonly Section<Chord>[], key: Key): NumberChart {
  return { v: 1, sections: mapChart(sections, (c) => chordToNumber(c, key)) };
}

export function toChordChart(chart: NumberChart, key: Key): Section<Chord>[] {
  return mapChart(chart.sections, (n) => numberToChord(n, key));
}

export interface RenderOptions {
  as: 'chords' | 'numbers';
  /** With a capo, chords are shown as the shapes you finger. */
  capo?: number;
  style?: AccidentalStyle;
}

/** Turns a stored chart into display text for a key, as chords or numbers. */
export function renderChart(chart: NumberChart, key: Key, opts: RenderOptions): Section<string>[] {
  const style = opts.style ?? 'unicode';
  if (opts.as === 'numbers') {
    return mapChart(chart.sections, (n) => formatNumber(n, style));
  }
  const fingerKey = opts.capo ? shapeKeyFor(key, opts.capo) : key;
  return mapChart(chart.sections, (n) => formatChord(numberToChord(n, fingerKey), style));
}

export function isEmptyChart(chart: NumberChart): boolean {
  return chart.sections.every((s) => s.lines.length === 0);
}

/** Writes a chart back out as ChordPro text, for editing or export. */
export function chartToChordPro(sections: readonly Section<Chord>[], meta: SongMeta = {}): string {
  const out: string[] = [];
  if (meta.title) out.push(`{title: ${meta.title}}`);
  if (meta.artist) out.push(`{artist: ${meta.artist}}`);
  if (meta.key) out.push(`{key: ${meta.key}}`);
  if (meta.capo) out.push(`{capo: ${meta.capo}}`);
  if (meta.tempo) out.push(`{tempo: ${meta.tempo}}`);
  if (meta.time) out.push(`{time: ${meta.time}}`);
  for (const section of sections) {
    if (out.length) out.push('');
    out.push(`{c: ${section.name}${section.repeat && section.repeat > 1 ? ` x${section.repeat}` : ''}}`);
    for (const line of section.lines) {
      out.push(line.segments.map((s) => (s.chord ? `[${formatChord(s.chord)}]` : '') + s.lyric).join('').trimEnd());
    }
  }
  return out.join('\n') + '\n';
}
