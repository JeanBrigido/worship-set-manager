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
import { type Line, type LineKind, type ParsedChart, type Segment, type SongMeta, type TabBlock } from '../chart';
import { SectionBuilder, inlineHeader, isSiteCodeLine, readMetaLine, sectionHeader } from './common';
import { solfegeToLetters } from './solfege';

/** Tokens allowed on a chord line that aren't chords. */
const FILLER_RE = /^(\||\|\||:\|\||\|\|:|\|:|:\||-+|\/+|\.+|x\d+|\(x?\d+x?\)|\d+x|n\.?c\.?|%|\(|\))$/i;

export interface ChordToken {
  chord: Chord;
  column: number;
  /** Length of the chord as typed. */
  width?: number;
  /** Set when the text wasn't a clean chord and was read as the nearest one ("Dmm" read as Dm). */
  typed?: string;
}

/** A letter or solfège chord. */
function readChord(word: string): Chord | null {
  // "Do" and "Do7" are C and C7 in solfège; as letters they'd be D° and D°7, which charts write as D° or Ddim.
  if (/^(Do|DO)7?$/.test(word)) return parseChord(solfegeToLetters(word));
  return parseChord(word) ?? (word.length > 1 ? parseChord(solfegeToLetters(word)) : null);
}

/** "Dmm" reads as Dm, "G7sus" as G7: drop up to two trailing letters until it is a chord. */
function nearestChord(word: string): Chord | null {
  if (!/^[A-G]/.test(word) || word.length > 6) return null;
  for (let cut = 1; cut <= 2 && word.length - cut >= 1; cut++) {
    const chord = parseChord(word.slice(0, word.length - cut));
    if (chord) return chord;
  }
  return null;
}

/**
 * Returns the chords and their columns if the line is a chord line, else null.
 * With `loose`, one word in three may be a near miss ("Dmm"); it is read as the
 * nearest chord and marked with `typed`, so the preview can ask about it.
 */
export function readChordLine(line: string, opts: { loose?: boolean } = {}): ChordToken[] | null {
  // "C/E--D/F#": chords joined by dashes (a walk-down) are read as two chords, columns kept.
  line = line.replace(/(\S)(-{2,})(?=\S)/g, (_, a: string, d: string) => a + ' '.repeat(d.length));
  const tokens: ChordToken[] = [];
  const re = /\S+/g;
  let m: RegExpExecArray | null;
  let words = 0;
  let near = 0;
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
        let chord = readChord(part);
        let typed: string | undefined;
        if (!chord && opts.loose) {
          chord = nearestChord(part);
          typed = part;
          near += 1;
        }
        if (!chord) return null;
        tokens.push(typed ? { chord, column: col, width: part.length, typed } : { chord, column: col, width: part.length });
      }
      col += part.length + 1;
    }
  }
  if (words === 0 || tokens.length === 0) return null;
  if (near > 0 && (tokens.length - near < 2 || near * 3 > tokens.length)) return null;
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
    segments.push(tok.typed ? { chord: tok.chord, lyric: text, typed: tok.typed } : { chord: tok.chord, lyric: text });
  });
  if (segments[0] && segments[0].chord !== null) segments[0].lyric = segments[0].lyric.replace(/^\s+/, '');
  return { segments };
}

/**
 * True when a chord line has lost its spacing: chords one space apart from
 * the left edge, over a lyric much longer than the chord line. Chat apps and
 * some copy paths squash runs of spaces like this.
 */
export function chordsLostSpacing(tokens: readonly ChordToken[], lyric: string): boolean {
  if (tokens.length < 2 || tokens[0]!.column !== 0) return false;
  for (let i = 1; i < tokens.length; i++) {
    const prev = tokens[i - 1]!;
    if (tokens[i]!.column - (prev.column + (prev.width ?? 1)) > 1) return false;
  }
  const last = tokens[tokens.length - 1]!;
  const end = last.column + (last.width ?? 1);
  return end < lyric.trim().length * 0.6;
}

const VOWELS = 'aeiouáéíóúü';
/** Strong vowels, plus accented i and u, which break a diphthong ("pa-ís", "Ma-rí-a"). */
const STRONG = 'aeoáéíóú';

/**
 * Rough syllable count for placing chords: vowel groups, split where two
 * strong vowels meet. Good for Spanish ("que" 1, "bue-no" 2, "le-er" 2) and
 * close enough for English.
 */
export function syllables(word: string): number {
  const w = word.toLowerCase().normalize('NFC').replace(/[^a-záéíóúüñ]/g, '');
  if (!w) return 0;
  let n = 0;
  let prev = '';
  for (const ch of w) {
    if (VOWELS.includes(ch) && (!VOWELS.includes(prev) || (STRONG.includes(ch) && STRONG.includes(prev)))) n += 1;
    prev = ch;
  }
  return Math.max(1, n);
}

/**
 * Puts chords on the words where they'd fall if the line's syllables were
 * shared out evenly between them, when the columns can't be trusted. Chords
 * change on the beat, and syllables follow the beat better than words do.
 */
export function spreadChordsOverLyric(tokens: readonly ChordToken[], lyric: string): Line<Chord> {
  const words: Array<{ at: number; syl: number }> = [];
  const re = /\S+/g;
  const text = lyric.replace(/\s+$/, '');
  let found: RegExpExecArray | null;
  let total = 0;
  while ((found = re.exec(text))) {
    words.push({ at: found.index, syl: total });
    total += syllables(found[0]);
  }
  const placed: ChordToken[] = [];
  let lastWord = -1;
  tokens.forEach((tok, i) => {
    const target = (i * total) / tokens.length;
    let w = lastWord + 1;
    for (let k = w + 1; k < words.length; k++) {
      if (Math.abs(words[k]!.syl - target) < Math.abs(words[w]!.syl - target)) w = k;
    }
    // Leave room for the chords still to come.
    w = Math.min(w, Math.max(lastWord + 1, words.length - (tokens.length - i)));
    const column = w < words.length ? words[w]!.at : lyric.length + 1 + i;
    lastWord = w;
    placed.push({ ...tok, column });
  });
  return { ...mergeChordsAndLyric(placed, lyric), spread: true };
}

export function looksLikeChordsOverLyrics(text: string): boolean {
  const lines = text.split(/\r?\n/).filter((l) => l.trim());
  const chordLines = lines.filter((l) => readChordLine(l) !== null).length;
  return chordLines >= 1 && chordLines / Math.max(1, lines.length) >= 0.15;
}

/**
 * A line of guitar tab: an optional string name, then frets, dashes and the
 * marks charts use (h/H hammer, p pull, s slide, b bend, r release, x/X
 * mute, ~ vibrato). "G-12s14-12--", "D12-----X8".
 */
export function isTabLine(line: string): boolean {
  return /^\s*[eBGDAEbgda]?\s*[|:]?[-0-9hpbrstvx/\\|~()*.^ ]{6,}\|?\s*$/i.test(line) && /-{3,}/.test(line);
}

/** Lines starting a song before its first chord: title, artist, site code. Returns how many to skip. */
function readTopLines(lines: readonly string[], meta: SongMeta): Set<number> {
  const used = new Set<number>();
  const first = lines.findIndex(
    (l) => readChordLine(l) !== null || sectionHeader(l) !== null || inlineHeader(l) !== null,
  );
  if (first <= 0) return used;
  const plain: number[] = [];
  let siteStyle = false;
  for (let i = 0; i < first; i++) {
    const line = lines[i] as string;
    if (!line.trim()) continue;
    if (isSiteCodeLine(line)) {
      siteStyle = true;
      used.add(i);
    } else if (readMetaLine(line, meta)) {
      if (meta.author) siteStyle = true;
      used.add(i);
    } else {
      plain.push(i);
    }
  }
  if (plain.length === 0 || plain.length > 3) return used;
  const text = plain.map((i) => (lines[i] as string).trim());
  if (siteStyle && text.length >= 2) {
    // La Cuerda puts the artist first, then the title.
    meta.artist = meta.artist ?? text[0];
    meta.title = meta.title ?? text[1];
  } else {
    meta.title = meta.title ?? text[0];
    if (text[1] && text[1].length <= 40) meta.artist = meta.artist ?? text[1];
  }
  if (!meta.artist && meta.author) meta.artist = meta.author;
  plain.slice(0, 2).forEach((i) => used.add(i));
  return used;
}

/** "// words //" marks a repeat on chart sites. */
const REPEAT_OPEN = /^\s*(\/\/|\|\|:)\s*/;
const REPEAT_CLOSE = /\s*(\/\/|:\|\|)\s*$/;

/** A details line is "used" when it gives the song something it keeps (key, capo, title), else "skip". */
function metaKind(line: string): LineKind {
  const m: SongMeta = {};
  readMetaLine(line, m);
  return Object.keys(m).some((k) => k !== 'author' && k !== 'copyright' && k !== 'ccli') ? 'used' : 'skip';
}

/** True when, from line `from`, the next lines are a chord line with words under it (tab lines and blanks skipped). */
function wordsFollow(lines: readonly string[], from: number): boolean {
  let j = from;
  while (j < lines.length && (!lines[j]!.trim() || isTabLine(lines[j]!))) j++;
  if (j >= lines.length || sectionHeader(lines[j]!)) return false;
  if (!readChordLine(lines[j]!) && !readChordLine(lines[j]!, { loose: true })) return true;
  const next = lines[j + 1];
  return next !== undefined && !!next.trim() && !isTabLine(next) && !sectionHeader(next) && !readChordLine(next);
}

/**
 * With `keepCues`, a label naming a part that isn't written out ("CORO" at
 * the end, before the chorus has a name) stays as an empty section marked
 * `cue`, for the importer to fill once it has named the sections.
 */
export function parseChordsOverLyrics(text: string, opts: { keepCues?: boolean } = {}): ParsedChart {
  const meta: SongMeta = {};
  const warnings: string[] = [];
  const builder = new SectionBuilder();
  const lines = text.replace(/\r\n?/g, '\n').replace(/\t/g, '    ').split('\n');
  const top = readTopLines(lines, meta);
  const kinds: LineKind[] = lines.map((l) => (l.trim() ? 'words' : 'blank'));
  top.forEach((i) => {
    const line = lines[i] as string;
    kinds[i] = isSiteCodeLine(line) ? 'skip' : readMetaLine(line, {}) ? metaKind(line) : 'used';
  });
  let pending: ChordToken[] | null = null;
  let sawTitleCandidate = top.size > 0;
  let tabLines = 0;

  const flush = () => {
    if (pending) {
      builder.add({ segments: pending.map((t) => chordOnly(t)) });
      pending = null;
    }
  };

  // The tab block being read, while tab lines follow one another.
  let tab: TabBlock | null = null;

  for (let i = 0; i < lines.length; i++) {
    if (top.has(i)) continue;
    let line = lines[i] as string;
    if (!isTabLine(line)) tab = null;
    if (!line.trim()) {
      flush();
      builder.breakStanza();
      continue;
    }
    if (isTabLine(line)) {
      // Tab right under a chord line goes with that line: "C G" then the riff played over it.
      const under = pending !== null;
      flush();
      tabLines += 1;
      kinds[i] = 'tab';
      if (!tab) {
        tab = { line: null, rows: [] };
        builder.addTab(tab, under);
      }
      tab.rows.push(line.replace(/\s+$/, ''));
      continue;
    }
    if (isSiteCodeLine(line)) {
      kinds[i] = 'skip';
      continue;
    }

    // A header may be followed by chords on the same line: "Intro: G C D", "INTRO Em Bm"
    const inline = inlineHeader(line);
    if (inline) {
      const chords = readChordLine(inline.rest, { loose: true });
      if (chords) {
        flush();
        builder.start(inline.header.name, inline.header.repeat);
        builder.add({ segments: chords.map((t) => chordOnly(t)) });
        kinds[i] = 'chords';
        // The label covers this line only; what follows starts its own section.
        builder.breakStanza();
        continue;
      }
    }

    const header = sectionHeader(line);
    if (header) {
      flush();
      // "INTRO" again mid-song, with sung lines after it: play the intro here, then go on.
      if (builder.isInstrumental(header.name) && wordsFollow(lines, i + 1)) builder.cue(header.name, header.repeat);
      else builder.start(header.name, header.repeat);
      kinds[i] = 'label';
      continue;
    }

    const chords = readChordLine(line) ?? readChordLine(line, { loose: true });
    if (chords) {
      flush();
      pending = chords;
      kinds[i] = 'chords';
      continue;
    }

    if (readMetaLine(line, meta)) {
      flush();
      kinds[i] = metaKind(line);
      continue;
    }

    // Before any chords, the first plain line is probably the title.
    if (!sawTitleCandidate && !pending && !builder.hasOpenSection() && !meta.title && i < 3) {
      const next = lines.slice(i + 1).find((l) => l.trim());
      if (next !== undefined && (readChordLine(next) || sectionHeader(next) || readMetaLine(next, { ...meta }))) {
        meta.title = line.trim();
        sawTitleCandidate = true;
        kinds[i] = 'used';
        continue;
      }
    }
    sawTitleCandidate = true;

    // "// words //" repeats the part: keep the words, note the repeat on the section.
    let closes = false;
    if (REPEAT_OPEN.test(line)) line = line.replace(REPEAT_OPEN, (m) => ' '.repeat(m.length));
    if (REPEAT_CLOSE.test(line)) {
      line = line.replace(REPEAT_CLOSE, '');
      closes = true;
    }

    // A labeled intro or interlude ends where the singing starts.
    if (builder.openIsInstrumental()) builder.breakStanza();
    if (pending) {
      const spread = chordsLostSpacing(pending, line);
      builder.add(spread ? spreadChordsOverLyric(pending, line) : mergeChordsAndLyric(pending, line));
      pending = null;
    } else {
      builder.add({ segments: [{ chord: null, lyric: line.trim() }] });
    }
    if (closes) builder.setRepeat(2);
  }
  flush();

  const sections = builder.result(opts);
  if (!sections.some((s) => s.lines.some((l) => l.segments.some((g) => g.chord)))) {
    warnings.push('No chord lines were found. Put each chord line directly above its lyric line.');
  }
  const base: ParsedChart = { format: 'chords-over-lyrics', meta, sections, warnings, lineKinds: kinds };
  return tabLines > 0 ? { ...base, tabLines } : base;
}

function chordOnly(t: ChordToken): Segment<Chord> {
  return t.typed ? { chord: t.chord, lyric: '', typed: t.typed } : { chord: t.chord, lyric: '' };
}
