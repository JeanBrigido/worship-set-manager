import {
  type Chord,
  type Key,
  type NumberChord,
  formatChord,
  formatNumber,
  keyName,
  numberToChord,
  parseKey,
  shapeKeyFor,
} from '@wsm/theory';
import type { GuitarSong } from '../types';
import { requestSync } from '@/lib/guitar/sync';

/**
 * Play along: a song or progression played through once with the band, the
 * chart rolling by. Each chord lasts a number of beats; the band changes when
 * the song does, mid-bar too.
 */

export interface AlongChord {
  number: NumberChord;
  /** As written in progressions, e.g. "6m" (for the coach's log). */
  numberText: string;
  /** What sounds, for the band and for hearing it. */
  chord: Chord;
  /** As the player fingers it (capo shapes). */
  name: string;
  /** Where its words are: section, line and segment. */
  section: number;
  line: number;
  segment: number;
  /** Its index among the written chords, when the song is played with repeats (see playOrder). */
  written?: number;
  /** Which time through its section this is: 2 on the second time round. */
  pass?: number;
}

export interface AlongSong {
  id: string;
  title: string;
  kind: GuitarSong['kind'];
  key: Key;
  /** The key the hands play in, with the capo. */
  shapeKey: Key;
  capo: number;
  beatsPerBar: 3 | 4;
  /** The song's own tempo. */
  tempo: number;
  chords: AlongChord[];
  /** Section names, by index. */
  sections: string[];
  /** How many times each section is played (1 unless the chart says "x2"). */
  repeats: number[];
  /** The words of each line, as segments (section, line). */
  lines: Array<Array<{ lyric: string; chord: boolean }>>[];
  /** A fingerprint of the chords, so bars set for an older chart aren't used. */
  sig: string;
}

/** Progressions are played round until they are at least this many bars. */
const PROGRESSION_BARS = 16;

export function beatsPerBarOf(time: string | null): 3 | 4 {
  const top = Number(time?.split('/')[0]);
  return top === 3 || top === 6 ? 3 : 4;
}

export function alongSong(song: GuitarSong): AlongSong | null {
  const key = parseKey(song.key);
  if (!key) return null;
  const shapeKey = song.capo ? shapeKeyFor(key, song.capo) : key;
  const beatsPerBar = beatsPerBarOf(song.timeSignature);
  const chords: AlongChord[] = [];
  const lines: AlongSong['lines'] = [];
  song.chart.sections.forEach((sec, s) => {
    lines[s] = [];
    sec.lines.forEach((ln, l) => {
      lines[s]![l] = ln.segments.map((seg) => ({ lyric: seg.lyric, chord: !!seg.chord }));
      ln.segments.forEach((seg, g) => {
        if (!seg.chord) return;
        const chord = numberToChord(seg.chord, key);
        chords.push({
          number: seg.chord,
          numberText: formatNumber(seg.chord),
          chord,
          name: formatChord(song.capo ? numberToChord(seg.chord, shapeKey) : chord, 'unicode'),
          section: s,
          line: l,
          segment: g,
        });
      });
    });
  });
  if (!chords.length) return null;
  let all = chords;
  if (song.kind === 'progression') {
    const rounds = Math.max(1, Math.ceil(PROGRESSION_BARS / chords.length));
    all = Array.from({ length: rounds }, () => chords).flat();
  }
  return {
    id: song.id,
    title: song.title,
    kind: song.kind,
    key,
    shapeKey,
    capo: song.capo,
    beatsPerBar,
    tempo: song.tempo ?? 76,
    chords: all,
    sections: song.chart.sections.map((s) => s.name),
    repeats: song.chart.sections.map((s) => (song.kind === 'progression' ? 1 : Math.min(8, Math.max(1, s.repeat ?? 1)))),
    lines,
    sig: `${beatsPerBar}|${chords.map((c) => c.numberText).join(' ')}`,
  };
}

/**
 * The song as the band plays it: a section marked "x2" comes round twice
 * before the next one. Bars and parts stay set on the written chords, so
 * the played chords carry `written` back to them, and the lengths follow.
 */
export function playOrder(song: AlongSong, lengths: readonly number[]): { song: AlongSong; lengths: number[] } {
  if (!song.repeats.some((n) => n > 1)) return { song, lengths: [...lengths] };
  const chords: AlongChord[] = [];
  const out: number[] = [];
  let i = 0;
  while (i < song.chords.length) {
    const section = song.chords[i]!.section;
    let end = i;
    while (end + 1 < song.chords.length && song.chords[end + 1]!.section === section) end++;
    const times = song.repeats[section] ?? 1;
    for (let pass = 1; pass <= times; pass++) {
      for (let k = i; k <= end; k++) {
        chords.push({ ...song.chords[k]!, written: k, pass });
        out.push(lengths[k] ?? song.beatsPerBar);
      }
    }
    i = end + 1;
  }
  return { song: { ...song, chords }, lengths: out };
}

/** The written chord a played one comes from. */
export const writtenIndex = (song: AlongSong, played: number) => song.chords[played]?.written ?? played;

/** "Coro" or, on its second time round, "Coro, 2nd time". */
export function sectionLabel(song: AlongSong, at: number): string {
  const c = song.chords[at];
  if (!c) return '';
  const name = song.sections[c.section] || `Section ${c.section + 1}`;
  if (!c.pass || (song.repeats[c.section] ?? 1) < 2) return name;
  const nth = ['1st', '2nd', '3rd'][c.pass - 1] ?? `${c.pass}th`;
  return `${name}, ${nth} time`;
}

/** Chord name in the shapes the hands play. */
export const handsKeyName = (s: AlongSong) => keyName(s.shapeKey);

// ---------------------------------------------------------------- bars

/** How long a chord can last, in beats, in the order a tap cycles through them. */
export function lengthOptions(beatsPerBar: 3 | 4): number[] {
  return beatsPerBar === 3 ? [3, 6, 2, 1] : [4, 8, 2];
}

export function lengthLabel(beats: number, beatsPerBar: 3 | 4): string {
  if (beats === beatsPerBar) return '1 bar';
  if (beats === beatsPerBar * 2) return '2 bars';
  if (beatsPerBar === 4 && beats === 2) return 'half';
  return beats === 1 ? '1 beat' : `${beats} beats`;
}

export function nextLength(beats: number, beatsPerBar: 3 | 4): number {
  const opts = lengthOptions(beatsPerBar);
  return opts[(opts.indexOf(beats) + 1) % opts.length] ?? beatsPerBar;
}

export const defaultLengths = (s: AlongSong) => s.chords.map(() => s.beatsPerBar);

export interface SongPosition {
  /** The chord sounding. */
  chord: number;
  /** Beats into it. */
  beatInChord: number;
  /** Beat in the bar (bars run on from the start of the song). */
  beat: number;
  /** True on a chord's first beat. */
  change: boolean;
}

/** Where beat `n` (from the start of the song) falls. Past the end it wraps round. */
export function songPosition(n: number, lengths: readonly number[], beatsPerBar: number): SongPosition {
  const total = lengths.reduce((a, b) => a + b, 0) || 1;
  const b = ((n % total) + total) % total;
  let start = 0;
  for (let i = 0; i < lengths.length; i++) {
    const len = lengths[i]!;
    if (b < start + len) return { chord: i, beatInChord: b - start, beat: b % beatsPerBar, change: b === start };
    start += len;
  }
  return { chord: 0, beatInChord: 0, beat: 0, change: true };
}

/** The beat each chord starts on, from the start of the song. */
export function chordStarts(lengths: readonly number[]): number[] {
  const out: number[] = [];
  let t = 0;
  for (const l of lengths) {
    out.push(t);
    t += l;
  }
  return out;
}

export const totalBeats = (lengths: readonly number[]) => lengths.reduce((a, b) => a + b, 0);

/** Changes to land: every chord after the first that isn't the same chord again. */
export function changeIndexes(s: AlongSong): number[] {
  const out: number[] = [];
  for (let i = 1; i < s.chords.length; i++) {
    if (formatChord(s.chords[i]!.chord) !== formatChord(s.chords[i - 1]!.chord)) out.push(i);
  }
  return out;
}

// ---------------------------------------------------------------- picks

/** Share of changes that must land for each pick. */
export const PICK_AT = [0.7, 0.85, 0.95] as const;

export function picksFor(landed: number, total: number): 0 | 1 | 2 | 3 {
  if (total <= 0) return 0;
  const r = landed / total;
  return r >= PICK_AT[2] ? 3 : r >= PICK_AT[1] ? 2 : r >= PICK_AT[0] ? 1 : 0;
}

/** Changes that must land for the next pick, or null at three. */
export function nextPickAt(total: number, picks: number): number | null {
  if (picks >= 3) return null;
  return Math.ceil(total * PICK_AT[picks]! - 1e-9);
}

/** Tempo rungs go up in fours. */
export const RUNG = 4;
export const MIN_BPM = 40;

/** Where to start a song you haven't played: a little under its tempo, on a rung. */
export function startBpm(tempo: number): number {
  return Math.max(MIN_BPM, Math.min(tempo, Math.round((tempo * 0.85) / RUNG) * RUNG));
}

// ---------------------------------------------------------------- saved on this device

const BARS_KEY = 'gtr-along-bars-v1';
const BEST_KEY = 'gtr-along-v1';

export interface Played {
  picks: 0 | 1 | 2 | 3;
  landed: number;
  total: number;
  at: number;
}

export interface SongRecord {
  /** Best at each tempo, by bpm. */
  best: Record<string, Played>;
  /** Tempo last played. */
  lastBpm: number;
  at: number;
}

function read<T>(key: string): T | null {
  if (typeof localStorage === 'undefined') return null;
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}

function write(key: string, value: unknown): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
    window.dispatchEvent(new Event('gtr-along'));
    requestSync();
  } catch {
    // Storage full or blocked: play along still works, it just won't remember.
  }
}

/** Bars set for a song, if they still fit its chart. */
export function loadBars(s: AlongSong): number[] | null {
  const all = read<Record<string, { sig: string; lengths: number[] }>>(BARS_KEY);
  const saved = all?.[s.id];
  if (!saved || saved.sig !== s.sig || saved.lengths.length !== s.chords.length) return null;
  return saved.lengths;
}

export function saveBars(s: AlongSong, lengths: number[]): void {
  const all = read<Record<string, { sig: string; lengths: number[] }>>(BARS_KEY) ?? {};
  all[s.id] = { sig: s.sig, lengths };
  write(BARS_KEY, all);
}

/** Bars to play with: saved, or a bar each. Progressions never need setting. */
export function barsFor(s: AlongSong): { lengths: number[]; set: boolean } {
  if (s.kind === 'progression') return { lengths: defaultLengths(s), set: true };
  const saved = loadBars(s);
  return saved ? { lengths: saved, set: true } : { lengths: defaultLengths(s), set: false };
}

export function loadRecords(): Record<string, SongRecord> {
  return read<Record<string, SongRecord>>(BEST_KEY) ?? {};
}

/** The best play of a song: most picks, then the fastest. */
export function bestOf(r: SongRecord | undefined): { bpm: number; played: Played } | null {
  if (!r) return null;
  let out: { bpm: number; played: Played } | null = null;
  for (const [bpm, p] of Object.entries(r.best)) {
    const b = Number(bpm);
    if (!out || p.picks > out.played.picks || (p.picks === out.played.picks && b > out.bpm)) out = { bpm: b, played: p };
  }
  return out;
}

/** Saves a heard play. Returns the best picks at that tempo before it, or -1 for a first play there. */
export function recordPlay(songId: string, bpm: number, p: Played): number {
  const all = loadRecords();
  const r = all[songId] ?? { best: {}, lastBpm: bpm, at: p.at };
  const before = r.best[bpm]?.picks ?? -1;
  const prev = r.best[bpm];
  if (!prev || p.picks > prev.picks || (p.picks === prev.picks && p.landed / p.total > prev.landed / prev.total)) r.best[bpm] = p;
  r.lastBpm = bpm;
  r.at = p.at;
  all[songId] = r;
  write(BEST_KEY, all);
  return before;
}

/** Remembers the tempo and song even when nothing was graded. */
export function notePlayed(songId: string, bpm: number): void {
  const all = loadRecords();
  const r = all[songId] ?? { best: {}, lastBpm: bpm, at: Date.now() };
  r.lastBpm = bpm;
  r.at = Date.now();
  all[songId] = r;
  write(BEST_KEY, all);
}

/** The song played most recently. */
export function lastPlayed(records: Record<string, SongRecord>): string | null {
  let id: string | null = null;
  let at = -1;
  for (const [k, r] of Object.entries(records)) if (r.at > at) [id, at] = [k, r.at];
  return id;
}

// ---------------------------------------------------------------- a play, summed up

/** How one change went, as the lane marks it. */
export type ChangeKind = 'ok' | 'late' | 'early' | 'stuck' | 'missed';

export interface ChangeHeard {
  /** The chord changed into, by index in the song. */
  index: number;
  kind: ChangeKind;
  /** Strum time minus the change, ms, when a strum was heard. */
  offsetMs: number | null;
}

export interface AlongSlip {
  kind: Exclude<ChangeKind, 'ok'>;
  from: AlongChord;
  to: AlongChord;
  count: number;
}

export interface AlongSummary {
  landed: number;
  total: number;
  picks: 0 | 1 | 2 | 3;
  bestStreak: number;
  /** The slip that happened most, if any happened twice. */
  slip: AlongSlip | null;
}

export function summarizeAlong(s: AlongSong, heard: readonly ChangeHeard[]): AlongSummary {
  const landed = heard.filter((h) => h.kind === 'ok').length;
  let run = 0;
  let bestStreak = 0;
  const counts = new Map<string, AlongSlip>();
  for (const h of heard) {
    if (h.kind === 'ok') {
      bestStreak = Math.max(bestStreak, ++run);
      continue;
    }
    run = 0;
    const from = s.chords[h.index - 1]!;
    const to = s.chords[h.index]!;
    const key = `${h.kind} ${from.name} ${to.name}`;
    const slip = counts.get(key) ?? { kind: h.kind, from, to, count: 0 };
    slip.count++;
    counts.set(key, slip);
  }
  let slip: AlongSlip | null = null;
  for (const x of Array.from(counts.values())) if (x.count > 1 && (!slip || x.count > slip.count)) slip = x;
  return { landed, total: heard.length, picks: picksFor(landed, heard.length), bestStreak, slip };
}

/** "D to A, late 3 times." */
export function slipLine(x: AlongSlip): string {
  const n = x.count === 2 ? 'twice' : `${x.count} times`;
  if (x.kind === 'stuck') return `${x.from.name} to ${x.to.name}, still on ${x.from.name} ${n}.`;
  if (x.kind === 'missed') return `${x.from.name} to ${x.to.name}, no strum ${n}.`;
  return `${x.from.name} to ${x.to.name}, ${x.kind} ${n}.`;
}

export const PICK_WORDS = ['No picks yet', 'One pick', 'Two picks', 'Three picks'] as const;
