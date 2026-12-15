import { type Chord } from '../chords';
import { type Line, type Section, type SongMeta, type TabBlock } from '../chart';
import { solfegeToLetters } from './solfege';

const SECTION_WORDS_EN =
  'intro|verse|pre[- ]?chorus|chorus|post[- ]?chorus|bridge|tag|outro|interlude|instrumental|ending|turnaround|refrain|vamp|coda|hook|breakdown|channel|solo|misc';
/** Spanish labels, as chart sites write them: Coro, Estribillo, Verso, Estrofa, Pre-coro, Puente... */
const SECTION_WORDS_ES =
  'pre[- ]?coro|coro|pre[- ]?estribillo|estribillo|verso|estrofa|puente|introducci[oó]n|interludio|final|instrumental|precoro';
const SECTION_WORDS = `${SECTION_WORDS_ES}|${SECTION_WORDS_EN}`;

/** "x2", "2x", "(x2)", "X 2", "2 veces" */
const REPEAT = '(?:\\(?\\s*(?:x\\s?(\\d+)|(\\d+)\\s?x|(\\d+)\\s+veces)\\s*\\)?)';

const HEADER_RE = new RegExp(
  `^\\s*[\\[(\\-–—/*]*\\s*(${SECTION_WORDS})(\\s*\\d+)?\\s*[\\])\\-–—/*]*\\s*${REPEAT}?\\s*:?\\s*${REPEAT}?\\s*$`,
  'i',
);

function tidyName(word: string, num: string | undefined): string {
  const w = word.toLowerCase().replace(/\s+/g, '-');
  const cased = w.charAt(0).toUpperCase() + w.slice(1);
  return num ? `${cased} ${num.trim()}` : cased;
}

export interface SectionHeader {
  name: string;
  /** Times played in a row, when the label says so ("Coro x2"). */
  repeat?: number;
}

/** "Verse 1", "[Coro]", "CORO:", "Coro x2", "-Puente-", "Estrofa 1" give a section; anything else gives null. */
export function sectionHeader(line: string): SectionHeader | null {
  // Labels are short; squashing spaces and capping the length keeps the pattern cheap on long lines.
  // "INTR0", "C0R0": a zero typed for an O inside a label word.
  const s = line.replace(/\s+/g, ' ').replace(/[A-Za-z0]{3,}/g, (w) => (/[A-Za-z]{2}/.test(w) ? w.replace(/0/g, 'O') : w));
  if (s.length > 48) return null;
  const m = HEADER_RE.exec(s);
  if (!m) return null;
  const name = tidyName(m[1] as string, m[2]);
  const times = Number(m[3] ?? m[4] ?? m[5] ?? m[6] ?? m[7] ?? m[8] ?? 0);
  return times > 1 ? { name, repeat: times } : { name };
}

/** "Verse 1", "[Chorus]", "Pre-Chorus:", "BRIDGE (x2)" give a section name; anything else gives null. */
export function sectionHeaderName(line: string): string | null {
  return sectionHeader(line)?.name ?? null;
}

const CLIPPED = /^(ntro|oro|erso|strofa|uente|nterludio|inal|stribillo)$/i;
const UNCLIPPED: Readonly<Record<string, string>> = {
  ntro: 'Intro',
  oro: 'Coro',
  erso: 'Verso',
  strofa: 'Estrofa',
  uente: 'Puente',
  nterludio: 'Interludio',
  inal: 'Final',
  stribillo: 'Estribillo',
};

/**
 * A label that starts a line with chords after it: "Intro: G D", "INTRO Em Bm",
 * and "ntro : Em C", where the copy missed the first letter.
 */
export function inlineHeader(line: string): { header: SectionHeader; rest: string } | null {
  const colon = /^\s*([^:]{1,24}?)\s*:\s*(.+)$/.exec(line);
  const candidates: [string, string][] = [];
  if (colon) candidates.push([colon[1] as string, colon[2] as string]);
  const words = /^\s*(\S+(?:\s+\d+)?)\s+(.+)$/.exec(line);
  if (words) candidates.push([words[1] as string, words[2] as string]);
  for (const [head, rest] of candidates) {
    const header = sectionHeader(head);
    if (header) return { header, rest };
    const clipped = CLIPPED.exec(head.replace(/[[\]()\-]/g, '').trim());
    if (clipped) return { header: { name: UNCLIPPED[(clipped[1] as string).toLowerCase()] as string }, rest };
  }
  return null;
}

/** La Cuerda's song code under the title, e.g. "mwit0021". */
export function isSiteCodeLine(line: string): boolean {
  return /^\s*[a-z]{3,6}\d{3,5}\s*$/.test(line);
}

const COPYRIGHT_RE = /^\s*(ccli|©|copyright|\(c\)|for use solely with|all rights reserved)/i;

export function isCopyrightLine(line: string): boolean {
  return COPYRIGHT_RE.test(line);
}

/** Pulls "Key: G", "Capo 2", "Tempo 72", "72 bpm", "Artist: ..." and "CCLI ..." into meta. */
export function readMetaLine(line: string, meta: SongMeta): boolean {
  const s = line.trim().replace(/\s+/g, ' ');
  let m: RegExpExecArray | null;
  // The short patterns stay cheap on short lines; long lines can only be artist, title, author or copyright.
  if (s.length > 64) return readLongMetaLine(s, meta);
  if ((m = /^key\s*(?:of)?\s*[:\-]?\s*([A-G](?:#|b|♯|♭)?m?)\s*$/i.exec(s))) {
    meta.key = m[1];
    return true;
  }
  if ((m = /^(?:tono|tonalidad)\s*(?:de|en)?\s*[:\-]?\s*(\S+)\s*$/i.exec(s))) {
    const key = solfegeToLetters(m[1] as string);
    if (/^[A-G](?:#|b|♯|♭)?m?$/.test(key)) {
      meta.key = key;
      return true;
    }
  }
  if ((m = /^(?:cejilla|capotraste)\s*(?:en)?\s*(?:el)?\s*(?:traste)?\s*[:\-]?\s*(\d{1,2})\s*(?:º|°|ª|do|er|ro|to|vo|no|mo)?\s*(?:traste)?\s*$/i.exec(s))) {
    meta.capo = Number(m[1]);
    return true;
  }
  if ((m = /^capo\s*(?:en)?\s*(?:el)?\s*(?:traste)?\s*[:\-]?\s*(\d{1,2})\s*(?:º|°|ª|do|er|ro|to|vo|no|mo)?\s*(?:traste)?\s*$/i.exec(s))) {
    meta.capo = Number(m[1]);
    return true;
  }
  if ((m = /^(?:compás|compas|tiempo)\s*[:\-]?\s*(\d{1,2}\/\d{1,2})\s*$/i.exec(s))) {
    meta.time = m[1];
    return true;
  }
  if ((m = /^capo\s*(?:on)?\s*[:\-]?\s*(\d{1,2})(?:st|nd|rd|th)?(?:\s*fret)?\s*$/i.exec(s))) {
    meta.capo = Number(m[1]);
    return true;
  }
  if ((m = /^(?:tempo|bpm)\s*[:\-]?\s*(\d{2,3})\s*(?:bpm)?\s*$/i.exec(s)) || (m = /^(\d{2,3})\s*bpm$/i.exec(s))) {
    meta.tempo = Number(m[1]);
    return true;
  }
  if ((m = /^(?:time|time signature)\s*[:\-]?\s*(\d{1,2}\/\d{1,2})\s*$/i.exec(s))) {
    meta.time = m[1];
    return true;
  }
  return readLongMetaLine(s, meta);
}

/** Meta lines that can be long: artist, title, author, copyright. */
function readLongMetaLine(s: string, meta: SongMeta): boolean {
  let m: RegExpExecArray | null;
  if ((m = /^(?:autor(?:es)?|letra y m[uú]sica|compositor)\s*[:\-]\s*(.+)$/i.exec(s))) {
    meta.author = m[1]!.trim();
    return true;
  }
  if (/^(?:[aá]lbum|disco)\s*[:\-]/i.test(s)) return true;
  if ((m = /^(?:artist|by|words and music by|written by)\s*[:\-]?\s+(.+)$/i.exec(s))) {
    meta.artist = m[1]!.trim();
    return true;
  }
  if ((m = /^title\s*[:\-]\s*(.+)$/i.exec(s))) {
    meta.title = m[1]!.trim();
    return true;
  }
  if (isCopyrightLine(s)) {
    const ccli = /ccli\s*(?:song)?\s*(?:#|no\.?|number)?\s*:?\s*(\d{4,})/i.exec(s);
    if (ccli && /song/i.test(s)) meta.ccli = ccli[1];
    meta.copyright = meta.copyright ? `${meta.copyright}\n${s}` : s;
    return true;
  }
  return false;
}

/** Builds sections line by line, dropping empty ones and naming unnamed ones. */
const INSTRUMENTAL_RE = /^(intro|introducci[oó]n|interlud|instrumental|solo|riff|outro|ending|final)/i;
const chordsOnly = (l: Line<Chord>) => l.segments.every((g) => !g.lyric.trim());

export class SectionBuilder {
  private sections: Section<Chord>[] = [];
  private current: Section<Chord> | null = null;
  private unnamed = 0;

  start(name: string, repeat?: number): void {
    this.current = repeat && repeat > 1 ? { name, lines: [], repeat } : { name, lines: [] };
    this.sections.push(this.current);
  }

  /** Marks the open section as played `times` in a row. */
  setRepeat(times: number): void {
    if (this.current && times > 1) this.current.repeat = Math.max(this.current.repeat ?? 1, times);
  }

  /** Ends the current section at a blank line, so the next stanza starts a new one. */
  breakStanza(): void {
    if (this.current && this.current.lines.length > 0) this.current = null;
  }

  add(line: Line<Chord>): void {
    if (!this.current) {
      this.unnamed += 1;
      this.start(`Section ${this.unnamed}`);
    }
    this.current!.lines.push(line);
  }

  hasOpenSection(): boolean {
    return this.current !== null;
  }

  /** Tab for the open section; `under` puts it under the section's last line, the chord line it was played over. */
  addTab(block: TabBlock, under: boolean): void {
    if (!this.current) {
      this.unnamed += 1;
      this.start(`Section ${this.unnamed}`);
    }
    const c = this.current!;
    block.line = under && c.lines.length ? c.lines.length - 1 : null;
    (c.tab ??= []).push(block);
  }

  /** "Intro" played again: an empty section that result() fills from the earlier one. */
  cue(name: string, repeat?: number): void {
    this.start(name, repeat);
    this.current = null;
  }

  /** An earlier section by this name exists and has chords only, no words. */
  isInstrumental(name: string): boolean {
    const n = name.toLowerCase();
    return this.sections.some((s) => s.name.toLowerCase() === n && (s.lines.length > 0 || !!s.tab) && s.lines.every(chordsOnly));
  }

  /** The open section is a labeled intro, interlude or solo with only chords so far. */
  openIsInstrumental(): boolean {
    const c = this.current;
    return !!c && (c.lines.length > 0 || !!c.tab) && INSTRUMENTAL_RE.test(c.name) && c.lines.every(chordsOnly);
  }

  /**
   * The sections with lines. A label with no lines under it that names an
   * earlier section ("Coro x2" at the end) plays that section again.
   */
  result(opts: { keepCues?: boolean } = {}): Section<Chord>[] {
    const out: Section<Chord>[] = [];
    for (const s of this.sections) {
      if (s.lines.length > 0 || s.tab) {
        out.push(s);
        continue;
      }
      const name = s.name.toLowerCase();
      const last = out[out.length - 1];
      if (last && last.name.toLowerCase() === name) {
        // "Coro x2" right after the chorus: the chorus is sung that many times.
        last.repeat = Math.max(last.repeat ?? 1, s.repeat ?? 2);
        continue;
      }
      const earlier = out.find((o) => o.name.toLowerCase() === name);
      if (!earlier) {
        if (opts.keepCues) out.push({ ...s, cue: true });
        continue;
      }
      const { repeat: _r, ...copy } = earlier;
      out.push({ ...copy, again: true, ...(s.repeat ? { repeat: s.repeat } : {}) });
    }
    return out;
  }
}
