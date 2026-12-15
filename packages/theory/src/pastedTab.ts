/**
 * Tab pasted with a chart, read for drawing: which strings, and what sits at
 * each column of each string. Nothing here is timed: the columns are only
 * where the paste put things.
 */

import { type Key, parseKey, relativeMajor } from './keys';
import { noteToPc } from './notes';

export type TabMark = 'slide' | 'hammer' | 'pull' | 'bend' | 'release' | 'vibrato' | 'bar';

export interface TabItem {
  /** Column in the row, after the string name. */
  col: number;
  /** A fret number, a muted note ("x"), or a mark between notes. */
  kind: 'fret' | 'mute' | TabMark;
  /** The fret, for kind 'fret'. */
  fret?: number;
}

export interface TabString {
  /** As pasted ("e", "B"), or worked out from the row's place when it has none. */
  name: string;
  items: TabItem[];
}

export interface ReadTab {
  strings: TabString[];
  /** Columns from the first to the last thing on any string. */
  width: number;
}

const ORDER = ['e', 'B', 'G', 'D', 'A', 'E'];
const MARKS: Record<string, TabMark> = {
  s: 'slide',
  S: 'slide',
  '/': 'slide',
  '\\': 'slide',
  h: 'hammer',
  H: 'hammer',
  p: 'pull',
  P: 'pull',
  b: 'bend',
  B: 'bend',
  r: 'release',
  R: 'release',
  '~': 'vibrato',
  '|': 'bar',
};

/** Reads a block of tab rows ("e|--3--", "G-12s14-", "D12---X8"). */
export function readPastedTab(rows: readonly string[]): ReadTab {
  const strings: TabString[] = [];
  let width = 0;
  rows.forEach((row, r) => {
    const m = /^\s*([eBGDAEbgda])?\s*[|:]?(.*)$/.exec(row)!;
    const named = m[1];
    const body = m[2]!.replace(/\s+$/, '');
    const items: TabItem[] = [];
    const re = /(\d+)|([xX])|([sShHpPbBrR/\\~|])/g;
    let t: RegExpExecArray | null;
    while ((t = re.exec(body))) {
      if (t[1]) items.push({ col: t.index, kind: 'fret', fret: Number(t[1]) });
      else if (t[2]) items.push({ col: t.index, kind: 'mute' });
      else items.push({ col: t.index, kind: MARKS[t[3]!]! });
    }
    // A bar line at either end is the staff's edge, not a mark.
    while (items[0]?.kind === 'bar' && items[0].col === 0) items.shift();
    while (items.length && items[items.length - 1]!.kind === 'bar' && items[items.length - 1]!.col >= body.length - 1) items.pop();
    width = Math.max(width, body.length);
    const name = named ? (named === 'E' && r === 0 && rows.length > 1 ? 'e' : named) : (ORDER[r] ?? '?');
    strings.push({ name, items });
  });
  return { strings, width };
}

/**
 * How many frets to move a tab written for `from` shapes so it fits `to`
 * shapes: the nearest way, kept off negative frets.
 */
export function tabShift(from: Key | string, to: Key, lowest = 0): number {
  const a = typeof from === 'string' ? parseKey(from) : from;
  if (!a) return 0;
  let d = (noteToPc(relativeMajor(to).tonic) - noteToPc(relativeMajor(a).tonic) + 12) % 12;
  if (d > 6) d -= 12;
  if (lowest + d < 0) d += 12;
  return d;
}

/** The lowest fret in a tab, for keeping a shift off negative frets. */
export function lowestFret(tabs: readonly ReadTab[]): number {
  let low = Infinity;
  for (const t of tabs) for (const s of t.strings) for (const i of s.items) if (i.kind === 'fret') low = Math.min(low, i.fret!);
  return low === Infinity ? 0 : low;
}
