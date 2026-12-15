import { STANDARD_TUNING, keyName, noteToPc, parseKey } from '@wsm/theory';
import type { Chord } from '@wsm/theory';
import { type AlongSong, chordStarts, totalBeats } from '../along/along';
import type { TabExercise } from '../roads/roads';
import { placeOnNeck } from '@/lib/listen/freeWrite';

/**
 * Song parts: your own intros, fills and lead lines, kept with a song and
 * practiced until they're ready for Sunday. The app ships no song parts:
 * every part is one you played in, typed, or kept from Free play.
 *
 * A note keeps its sounding pitch and the string it was played on, so the
 * tab follows the song when Sunday's key or capo differs from when it was
 * written.
 */

export type PartKind = 'intro' | 'fill' | 'turnaround' | 'solo' | 'outro';

export const PART_KINDS: ReadonlyArray<{ kind: PartKind; label: string }> = [
  { kind: 'intro', label: 'Intro' },
  { kind: 'fill', label: 'Fill' },
  { kind: 'turnaround', label: 'Turnaround' },
  { kind: 'solo', label: 'Solo' },
  { kind: 'outro', label: 'Outro' },
];

export interface PartNote {
  /** Beats from the part's first beat. */
  beat: number;
  beats: number;
  /** Sounding pitch, in the key the part was written in. */
  midi: number;
  /** 0 = low E, 5 = high E. */
  string: number;
}

export interface SongPart {
  id: string;
  songId: string;
  /** For lists, when the song isn't on this phone. */
  songTitle: string;
  kind: PartKind;
  /** "Fill into the chorus". */
  name: string;
  /** The chord (by index in the song's chords) the part starts on. */
  at: number;
  /** Where that chord is, in words, for when the chart changes: "Verse 1, bar 8". */
  where: string;
  /** The key (sounding) and capo it was written in. */
  key: string;
  capo: number;
  beatsPerBar: 3 | 4;
  bars: number;
  notes: PartNote[];
  createdAt: number;
  updatedAt: number;
  deleted?: boolean;
}

export interface PartTry {
  at: number;
  bpm: number;
  score: number;
  of: number;
  clean: boolean;
  /** Played inside the whole song, not on its own. */
  inSong: boolean;
}

const mod12 = (n: number) => ((n % 12) + 12) % 12;
const MAX_FRET = 17;

/** Semitones to move a part written in `from` so it sounds in `to`: the nearest way, -5 to +6. */
export function keyShift(from: string, to: string): number {
  const a = parseKey(from);
  const b = parseKey(to);
  if (!a || !b) return 0;
  const d = mod12(noteToPc(b.tonic) - noteToPc(a.tonic));
  return d > 6 ? d - 12 : d;
}

/**
 * The part as tab for a song in `key` with `capo`: each note on its own
 * string where it fits, else placed again where a hand would play it.
 */
export function partTab(part: SongPart, key: string, capo: number): TabExercise {
  const shift = keyShift(part.key, key);
  const fits = part.notes.every((n) => {
    const f = n.midi + shift - STANDARD_TUNING[n.string]! - capo;
    return f >= 0 && f <= MAX_FRET;
  });
  const places = fits
    ? part.notes.map((n) => ({ string: n.string, fret: n.midi + shift - STANDARD_TUNING[n.string]! - capo }))
    : placeOnNeck(part.notes.map((n) => n.midi + shift - capo));
  return {
    kind: 'tab',
    beatsPerBar: part.beatsPerBar,
    bars: part.bars,
    notes: part.notes.map((n, i) => ({ string: places[i]!.string, fret: places[i]!.fret, beat: n.beat, beats: n.beats })),
  };
}

/** Bars a set of notes needs, at least one. */
export const barsOf = (notes: readonly PartNote[], beatsPerBar: number) =>
  Math.max(1, Math.ceil(Math.max(0, ...notes.map((n) => n.beat + n.beats)) / beatsPerBar - 1e-9));

/** Every place a pitch can be played (with this capo), lowest fret first. */
export function placesFor(midi: number, capo = 0): Array<{ string: number; fret: number }> {
  const out: Array<{ string: number; fret: number }> = [];
  STANDARD_TUNING.forEach((open, string) => {
    const fret = midi - open - capo;
    if (fret >= 0 && fret <= MAX_FRET) out.push({ string, fret });
  });
  return out.sort((a, b) => a.fret - b.fret);
}

/**
 * Notes worth asking about: the app hears pitch, not string, so a note is
 * asked about when an open string could play it as easily as the fretted
 * place chosen (or the other way round).
 */
export function unsureNotes(tab: TabExercise, capo = 0): number[] {
  const out: number[] = [];
  tab.notes.forEach((n, i) => {
    const midi = STANDARD_TUNING[n.string]! + capo + n.fret;
    const others = placesFor(midi, capo).filter((p) => p.string !== n.string);
    if (n.fret === 0 ? others.some((p) => p.fret <= 7) : others.some((p) => p.fret === 0)) out.push(i);
  });
  return out;
}

// ---------------------------------------------------------------- ready for Sunday

/** Notes in time for a clean go: every one in a short part, one slip in a longer one, two past 12. */
export const partNeed = (of: number) => (of <= 6 ? of : of >= 12 ? of - 2 : of - 1);

/** A clean go inside the song at its tempo keeps a part ready this long. */
export const READY_DAYS = 3;
const DAY = 86_400_000;

export type PartState =
  | { kind: 'ready'; lastClean: number }
  | { kind: 'song'; best: number }
  | { kind: 'close'; best: number }
  | { kind: 'faded'; lastClean: number }
  | { kind: 'new' };

/**
 * Where a part stands for Sunday:
 * ready: clean at the song's tempo, inside the song, in the last 3 days;
 * song: clean at tempo on its own, not yet inside the song (or not lately);
 * close: clean at a slower rung; faded: was ready, not lately; new: no clean go.
 */
export function partState(tries: readonly PartTry[], target: number, now = Date.now()): PartState {
  const clean = tries.filter((t) => t.clean);
  const inSong = clean.filter((t) => t.inSong && t.bpm >= target);
  const lastInSong = Math.max(0, ...inSong.map((t) => t.at));
  if (lastInSong && now - lastInSong <= READY_DAYS * DAY) return { kind: 'ready', lastClean: lastInSong };
  const atTempo = clean.filter((t) => t.bpm >= target);
  const lastAtTempo = Math.max(0, ...atTempo.map((t) => t.at));
  if (lastInSong) {
    return lastAtTempo > lastInSong && now - lastAtTempo <= READY_DAYS * DAY
      ? { kind: 'song', best: target }
      : { kind: 'faded', lastClean: lastInSong };
  }
  if (atTempo.length) return { kind: 'song', best: target };
  if (clean.length) return { kind: 'close', best: Math.max(...clean.map((t) => t.bpm)) };
  return { kind: 'new' };
}

/** Rungs up to the song's tempo: six of them, evenly spaced. */
export function rungsFor(target: number): number[] {
  const step = Math.max(4, Math.round(target / 15));
  return Array.from({ length: 6 }, (_, i) => Math.max(40, target - (5 - i) * step));
}

/** The rung to practice next: the first above the best clean go on its own, or the top. */
export function nextRung(tries: readonly PartTry[], target: number): number {
  const rungs = rungsFor(target);
  const best = Math.max(0, ...tries.filter((t) => t.clean).map((t) => t.bpm));
  return rungs.find((r) => r > best) ?? target;
}

/** "Fill into the chorus" from the kind and where it goes. */
export function defaultName(kind: PartKind, sectionName: string | null): string {
  const into = sectionName ? sectionName.toLowerCase() : null;
  switch (kind) {
    case 'intro':
      return 'Intro';
    case 'outro':
      return 'Outro';
    case 'fill':
      return into ? `Fill into the ${into}` : 'Fill';
    case 'turnaround':
      return 'Turnaround';
    default:
      return into ? `Solo over the ${into}` : 'Solo';
  }
}

/** Key name for storing: "G", "Em". */
export const keyText = (k: string) => {
  const p = parseKey(k);
  return p ? keyName(p) : k;
};

// ---------------------------------------------------------------- where it sits in the song

export interface PartWindow {
  /** The song's beat the part starts on. */
  start: number;
  /** Chords sounding from `from` beats into the song for `beats` beats, with how long each lasts there. */
  chords: Chord[];
  lengths: number[];
  /** Nashville number at the start of each bar of the window. */
  lanes: string[];
}

/** The song's chords over `beats` beats from `from` (past the end it stays on the last chord). */
export function songWindow(song: AlongSong, lengths: readonly number[], from: number, beats: number): Omit<PartWindow, 'start'> {
  const starts = chordStarts(lengths);
  const end = totalBeats(lengths);
  const chords: Chord[] = [];
  const out: number[] = [];
  const lanes: string[] = [];
  const at = (b: number) => {
    if (b < 0) return 0;
    if (b >= end) return song.chords.length - 1;
    let i = 0;
    while (i + 1 < starts.length && starts[i + 1]! <= b) i++;
    return i;
  };
  let b = from;
  while (b < from + beats) {
    const i = at(b);
    const until = b < 0 ? 0 : b >= end ? from + beats : starts[i]! + lengths[i]!;
    const len = Math.max(1, Math.min(until, from + beats) - b);
    chords.push(song.chords[i]!.chord);
    out.push(len);
    b += len;
  }
  for (let bar = 0; bar * song.beatsPerBar < beats; bar++) lanes.push(song.chords[at(from + bar * song.beatsPerBar)]!.numberText);
  return { chords, lengths: out, lanes };
}

/** The part's place in the song, with the bar before it as the lead-in. */
export function partWindow(
  part: SongPart,
  song: AlongSong,
  lengths: readonly number[],
): PartWindow & { leadIn: Omit<PartWindow, 'start'> } {
  const starts = chordStarts(lengths);
  const start = starts[Math.min(part.at, starts.length - 1)] ?? 0;
  const bpb = song.beatsPerBar;
  return {
    start,
    ...songWindow(song, lengths, start, part.bars * bpb),
    leadIn: songWindow(song, lengths, start - bpb, (part.bars + 1) * bpb),
  };
}

/** The part as an exercise played after a lead-in bar: the notes one bar later. */
export function withLeadIn(ex: TabExercise): TabExercise {
  return { ...ex, bars: ex.bars + 1, notes: ex.notes.map((n) => ({ ...n, beat: n.beat + ex.beatsPerBar })) };
}

/** "Verse 1, bar 8": where a chord is, counted in bars from its section's start. */
export function whereText(song: AlongSong, lengths: readonly number[], at: number): string {
  const c = song.chords[at];
  if (!c) return '';
  const starts = chordStarts(lengths);
  let first = at;
  while (first > 0 && song.chords[first - 1]!.section === c.section) first--;
  const bar = Math.floor((starts[at]! - starts[first]!) / song.beatsPerBar) + 1;
  return `${song.sections[c.section] || 'Section ' + (c.section + 1)}, bar ${bar}`;
}

// ---------------------------------------------------------------- Sunday

export interface SundaySong<R, S> {
  ref: R;
  song: S | null;
  /** Sunday's tempo for it. */
  tempo: number;
  parts: Array<{ part: SongPart; state: PartState }>;
}

/** Each song in a set with its parts and where each stands for Sunday. */
export function sundayParts<R, S extends { id: string; tempo: number | null }>(
  refs: readonly R[],
  match: (ref: R) => S | null,
  parts: readonly SongPart[],
  tries: Record<string, PartTry[]>,
  now = Date.now(),
): { songs: Array<SundaySong<R, S>>; total: number; ready: number } {
  const songs = refs.map((ref) => {
    const song = match(ref);
    const tempo = song?.tempo ?? 76;
    const mine = song ? parts.filter((p) => p.songId === song.id) : [];
    return { ref, song, tempo, parts: mine.map((part) => ({ part, state: partState(tries[part.id] ?? [], tempo, now) })) };
  });
  const all = songs.flatMap((s) => s.parts);
  return { songs, total: all.length, ready: all.filter((p) => p.state.kind === 'ready').length };
}

/** Days until a set, counting calendar days (Saturday to Sunday is 1). */
export function daysUntil(date: string | null, now = Date.now()): number | null {
  if (!date) return null;
  const d = new Date(date);
  if (Number.isNaN(d.getTime())) return null;
  // A service date is a calendar day, kept at midnight UTC; today is this phone's day.
  const n = new Date(now);
  return Math.round(
    (Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()) - Date.UTC(n.getFullYear(), n.getMonth(), n.getDate())) / 86_400_000,
  );
}

/** A part's state in a few words, for lists. */
export function stateLine(s: PartState, tempo: number, now = Date.now()): string {
  switch (s.kind) {
    case 'ready':
      return `Ready, clean ${agoText(s.lastClean, now)}`;
    case 'song':
      return `Clean at ${tempo} on its own, not yet inside the song`;
    case 'close':
      return `Clean at ${s.best} of ${tempo}`;
    case 'faded':
      return 'Faded. Run it inside the song again';
    default:
      return 'New, not played yet';
  }
}

/** "today", "yesterday", "3 days ago", by the phone's calendar. */
export function agoText(at: number, now = Date.now()): string {
  const day = (t: number) => {
    const d = new Date(t);
    return Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / DAY;
  };
  const n = day(now) - day(at);
  return n <= 0 ? 'today' : n === 1 ? 'yesterday' : `${n} days ago`;
}

/** When a set is, in words: "Tomorrow", "This Sunday". */
export function whenText(date: string | null): string {
  const d = daysUntil(date);
  if (d === null) return 'Next set';
  if (d <= 0) return 'Today';
  if (d === 1) return 'Tomorrow';
  if (d < 7) return `This ${new Date(date!).toLocaleDateString(undefined, { weekday: 'long', timeZone: 'UTC' })}`;
  return new Date(date!).toLocaleDateString(undefined, { month: 'short', day: 'numeric', timeZone: 'UTC' });
}
