/**
 * Chords over lyrics: the plain-text format most charts are pasted in.
 *
 *   G           C        G
 *   Amazing grace, how sweet the sound
 *
 * A chord line is a line where every word is a chord (allowing bar marks,
 * repeat marks and N.C.). The lyric line under it is split at the chord
 * columns.
 */

import { type Chord, parseChord } from '../chords';
import { type Line, type ParsedChart, type Segment, type SongMeta } from '../chart';
import { SectionBuilder, readMetaLine, sectionHeaderName } from './common';

/** Tokens allowed on a chord line that aren't chords. */
const FILLER_RE = /^(\||\|\||:\|\||\|\|:|\|:|:\||-+|\/+|\.+|x\d+|\(x?\d+x?\)|\d+x|n\.?c\.?|%|\(|\))$/i;

export interface ChordToken {
  chord: Chord;
  column: number;
}

/** Returns the chords and their columns if the line is a chord line, else null. */
export function readChordLine(line: string): ChordToken[] | null {
  const tokens: ChordToken[] = [];
  const re = /\S+/g;
  let m: RegExpExecArray | null;
  let words = 0;
  while ((m = re.exec(line))) {
    words += 1;
    let word = m[0];
    let offset = 0;
    // Chords written as (Em) or [G] or |G|
    const stripped = word.replace(/^[(|[]+/, '');
    offset = word.length - stripped.length;
    word = stripped.replace(/[)|\]]+$/, '');
    if (!word || FILLER_RE.test(word) || FILLER_RE.test(m[0])) continue;
    // Bars written without spaces: G|C|D
    const parts = word.split('|');
    let col = m.index + offset;
    for (const part of parts) {
      if (part && !FILLER_RE.test(part)) {
        const chord = parseChord(part);
        if (!chord) return null;
        tokens.push({ chord, column: col });
      }
      col += part.length + 1;
    }
  }
  if (words === 0 || tokens.length === 0) return null;
  return tokens;
}

/** Splits a lyric line at the chord columns. Chords past the end of the lyric get empty text. */
export function mergeChordsAndLyric(input: readonly ChordToken[], lyric: string): Line<Chord> {
  lyric = lyric.replace(/\s+$/, '');
  // A chord typed a column or two past the end of the lyric belongs on the last word.
  const chords = input.map((t) => ({ ...t }));
  const over = chords.findIndex((t) => t.column >= lyric.length);
  if (over >= 0 && lyric.length > 0 && chords[over]!.column - lyric.length <= 2) {
    const lastWord = lyric.search(/\S+$/);
    const prev = chords[over - 1];
    if (lastWord >= 0 && (!prev || lastWord > prev.column)) chords[over]!.column = lastWord;
  }
  const segments: Segment<Chord>[] = [];
  const first = chords[0];
  if (first && first.column > 0) {
    const lead = lyric.slice(0, first.column);
    if (lead.trim()) segments.push({ chord: null, lyric: lead.replace(/^\s+/, '') });
  }
  chords.forEach((tok, i) => {
    const next = chords[i + 1];
    const end = next ? next.column : lyric.length;
    let text = tok.column < lyric.length ? lyric.slice(tok.column, Math.max(tok.column, end)) : '';
    if (i === chords.length - 1) text = text.replace(/\s+$/, '');
    segments.push({ chord: tok.chord, lyric: text });
  });
  if (segments[0] && segments[0].chord !== null) segments[0].lyric = segments[0].lyric.replace(/^\s+/, '');
  return { segments };
}

export function looksLikeChordsOverLyrics(text: string): boolean {
  const lines = text.split(/\r?\n/).filter((l) => l.trim());
  const chordLines = lines.filter((l) => readChordLine(l) !== null).length;
  return chordLines >= 1 && chordLines / Math.max(1, lines.length) >= 0.15;
}

function isTabLine(line: string): boolean {
  return /^\s*[eBGDAE]?\s*\|?[-0-9hpbr/\\|~x]{6,}\|?\s*$/.test(line);
}

export function parseChordsOverLyrics(text: string): ParsedChart {
  const meta: SongMeta = {};
  const warnings: string[] = [];
  const builder = new SectionBuilder();
  const lines = text.replace(/\r\n?/g, '\n').replace(/\t/g, '    ').split('\n');
  let pending: ChordToken[] | null = null;
  let sawTitleCandidate = false;

  const flush = () => {
    if (pending) {
      builder.add({ segments: pending.map((t) => ({ chord: t.chord, lyric: '' })) });
      pending = null;
    }
  };

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i] as string;
    if (!line.trim()) {
      flush();
      builder.breakStanza();
      continue;
    }
    if (isTabLine(line)) {
      flush();
      continue;
    }

    // A header may be followed by chords on the same line: "Intro: G C D"
    const inlineHeader = /^\s*([A-Za-z][A-Za-z -]*?\d*)\s*:\s*(.+)$/.exec(line);
    if (inlineHeader) {
      const name = sectionHeaderName(inlineHeader[1] as string);
      const chords = readChordLine(inlineHeader[2] as string);
      if (name && chords) {
        flush();
        builder.start(name);
        builder.add({ segments: chords.map((t) => ({ chord: t.chord, lyric: '' })) });
        continue;
      }
    }

    const header = sectionHeaderName(line);
    if (header) {
      flush();
      builder.start(header);
      continue;
    }

    const chords = readChordLine(line);
    if (chords) {
      flush();
      pending = chords;
      continue;
    }

    if (readMetaLine(line, meta)) {
      flush();
      continue;
    }

    // Before any chords, the first plain line is probably the title.
    if (!sawTitleCandidate && !pending && !builder.hasOpenSection() && !meta.title && i < 3) {
      const next = lines.slice(i + 1).find((l) => l.trim());
      if (next !== undefined && (readChordLine(next) || sectionHeaderName(next) || readMetaLine(next, { ...meta }))) {
        meta.title = line.trim();
        sawTitleCandidate = true;
        continue;
      }
    }
    sawTitleCandidate = true;

    if (pending) {
      builder.add(mergeChordsAndLyric(pending, line));
      pending = null;
    } else {
      builder.add({ segments: [{ chord: null, lyric: line.trim() }] });
    }
  }
  flush();

  const sections = builder.result();
  if (!sections.some((s) => s.lines.some((l) => l.segments.some((g) => g.chord)))) {
    warnings.push('No chord lines were found. Put each chord line directly above its lyric line.');
  }
  return { format: 'chords-over-lyrics', meta, sections, warnings };
}
