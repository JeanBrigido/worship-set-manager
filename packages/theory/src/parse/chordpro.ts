/**
 * ChordPro: chords in square brackets inside the lyric, plus {directives}.
 * This is what CCLI SongSelect exports, and the [G]inline format the set
 * manager's chord sheets already use.
 */

import { type Chord, parseChord } from '../chords';
import { type Line, type ParsedChart, type Segment, type SongMeta } from '../chart';
import { SectionBuilder, isCopyrightLine, readMetaLine, sectionHeader } from './common';

const DIRECTIVE_RE = /^\s*\{\s*([a-zA-Z_-]+)\s*(?::\s*(.*?))?\s*\}\s*$/;
const BRACKET_RE = /\[([^\]]*)\]/g;

const START_SECTIONS: Record<string, string> = {
  start_of_chorus: 'Chorus',
  soc: 'Chorus',
  start_of_verse: 'Verse',
  sov: 'Verse',
  start_of_bridge: 'Bridge',
  sob: 'Bridge',
  start_of_part: 'Part',
};

/** Splits "[G]Amazing [C]grace" into segments. Bracketed text that isn't a chord stays in the lyric. */
export function parseInlineLine(text: string): Line<Chord> | null {
  const segments: Segment<Chord>[] = [];
  let current: Segment<Chord> = { chord: null, lyric: '' };
  let last = 0;
  let sawChord = false;
  BRACKET_RE.lastIndex = 0;
  let m: RegExpExecArray | null;
  while ((m = BRACKET_RE.exec(text))) {
    current.lyric += text.slice(last, m.index);
    last = m.index + m[0].length;
    const chord = parseChord(m[1] as string);
    if (chord) {
      if (current.chord || current.lyric) segments.push(current);
      current = { chord, lyric: '' };
      sawChord = true;
    } else {
      current.lyric += m[0];
    }
  }
  current.lyric += text.slice(last);
  if (current.chord || current.lyric.trim()) segments.push(current);
  if (!sawChord && !segments.some((s) => s.lyric.trim())) return null;
  if (segments[0] && segments[0].chord === null) segments[0].lyric = segments[0].lyric.replace(/^\s+/, '');
  return segments.length ? { segments } : null;
}

export function looksLikeChordPro(text: string): boolean {
  if (/^\s*\{\s*(title|t|key|start_of_chorus|soc|start_of_verse|sov|comment|c|subtitle|st|artist|capo)\s*[:}]/im.test(text)) {
    return true;
  }
  let inline = 0;
  BRACKET_RE.lastIndex = 0;
  let m: RegExpExecArray | null;
  while ((m = BRACKET_RE.exec(text))) {
    if (parseChord(m[1] as string)) inline += 1;
    if (inline >= 2) return true;
  }
  return false;
}

export function parseChordPro(text: string): ParsedChart {
  const meta: SongMeta = {};
  const warnings: string[] = [];
  const builder = new SectionBuilder();
  const verseCount = { n: 0 };
  let skipping: string | null = null;

  for (const raw of text.replace(/\r\n?/g, '\n').split('\n')) {
    const line = raw.replace(/\t/g, '    ');
    if (skipping) {
      if (new RegExp(`^\\s*\\{\\s*(end_of_${skipping}|eo${skipping[0]})\\s*\\}`, 'i').test(line)) skipping = null;
      continue;
    }
    if (/^\s*#/.test(line)) continue;

    const d = DIRECTIVE_RE.exec(line);
    if (d) {
      const name = (d[1] as string).toLowerCase();
      const value = (d[2] ?? '').trim();
      switch (name) {
        case 'title':
        case 't':
          meta.title = value;
          break;
        case 'subtitle':
        case 'st':
        case 'artist':
          meta.artist = meta.artist ?? value;
          break;
        case 'key':
          meta.key = value;
          break;
        case 'capo':
          if (/^\d+$/.test(value)) meta.capo = Number(value);
          break;
        case 'tempo':
          if (/^\d+/.test(value)) meta.tempo = parseInt(value, 10);
          break;
        case 'time':
          meta.time = value;
          break;
        case 'copyright':
          meta.copyright = value;
          break;
        case 'ccli':
          meta.ccli = value;
          break;
        case 'comment':
        case 'c':
        case 'ci':
        case 'comment_italic':
        case 'cb':
        case 'highlight': {
          const header = sectionHeader(value);
          if (header) builder.start(header.name, header.repeat);
          break;
        }
        case 'start_of_tab':
        case 'sot':
          skipping = 'tab';
          break;
        case 'start_of_grid':
        case 'sog':
          skipping = 'grid';
          break;
        default: {
          const section = START_SECTIONS[name];
          if (section) {
            if (value) builder.start(value);
            else if (section === 'Verse') builder.start(`Verse ${++verseCount.n}`);
            else builder.start(section);
          } else if (/^(end_of_|eo[cvb]$)/.test(name)) {
            builder.breakStanza();
          }
        }
      }
      continue;
    }

    if (!line.trim()) {
      builder.breakStanza();
      continue;
    }
    const header = sectionHeader(line);
    if (header) {
      builder.start(header.name, header.repeat);
      continue;
    }
    if (isCopyrightLine(line)) {
      readMetaLine(line, meta);
      continue;
    }
    const parsed = parseInlineLine(line);
    if (parsed) builder.add(parsed);
  }

  const sections = builder.result();
  if (!sections.some((s) => s.lines.some((l) => l.segments.some((g) => g.chord)))) {
    warnings.push('No chords were found in this chart.');
  }
  return { format: 'chordpro', meta, sections, warnings };
}
