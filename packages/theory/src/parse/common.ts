import { type Chord } from '../chords';
import { type Line, type Section, type SongMeta } from '../chart';

const SECTION_WORDS =
  'intro|verse|pre[- ]?chorus|chorus|post[- ]?chorus|bridge|tag|outro|interlude|instrumental|ending|turnaround|refrain|vamp|coda|hook|breakdown|channel|solo|misc';

const HEADER_RE = new RegExp(
  `^\\s*[\\[(]?\\s*(${SECTION_WORDS})(\\s*\\d+)?\\s*[\\])]?\\s*(?:\\(?\\s*(?:x\\s?\\d+|\\d+\\s?x)\\s*\\)?)?\\s*:?\\s*$`,
  'i',
);

function tidyName(word: string, num: string | undefined): string {
  const w = word.toLowerCase().replace(/\s+/g, '-');
  const cased = w.charAt(0).toUpperCase() + w.slice(1);
  return num ? `${cased} ${num.trim()}` : cased;
}

/** "Verse 1", "[Chorus]", "Pre-Chorus:", "BRIDGE (x2)" give a section name; anything else gives null. */
export function sectionHeaderName(line: string): string | null {
  const m = HEADER_RE.exec(line);
  if (!m) return null;
  return tidyName(m[1] as string, m[2]);
}

const COPYRIGHT_RE = /^\s*(ccli|©|copyright|\(c\)|for use solely with|all rights reserved)/i;

export function isCopyrightLine(line: string): boolean {
  return COPYRIGHT_RE.test(line);
}

/** Pulls "Key: G", "Capo 2", "Tempo 72", "72 bpm", "Artist: ..." and "CCLI ..." into meta. */
export function readMetaLine(line: string, meta: SongMeta): boolean {
  const s = line.trim();
  let m: RegExpExecArray | null;
  if ((m = /^key\s*(?:of)?\s*[:\-]?\s*([A-G](?:#|b|♯|♭)?m?)\s*$/i.exec(s))) {
    meta.key = m[1];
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
export class SectionBuilder {
  private sections: Section<Chord>[] = [];
  private current: Section<Chord> | null = null;
  private unnamed = 0;

  start(name: string): void {
    this.current = { name, lines: [] };
    this.sections.push(this.current);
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

  result(): Section<Chord>[] {
    return this.sections.filter((s) => s.lines.length > 0);
  }
}
