import { STRING_LABELS, STRING_LETTERS, type Chord, type Note, chordQuality, formatChord, formatNote, noteFromPc, noteToPc, numberToChord, parseChord, parseKey, parseNumber, transposeChordBySemitones } from '@wsm/theory';
import type { StrumExercise, StrumSlot } from '@/lib/guitar/roads/roads';
import type { WheelQuestion } from '@/lib/guitar/spine/templates';
import type { Choice, ConfusionTag, FretSpot, Question } from '@/lib/guitar/spine/types';

/**
 * Pure helpers behind the question screens: neck and wheel geometry, answer
 * checking from a question and a selection, board taps, note runs, the song
 * chart and the miss screen's lines. No React here, so it all tests in node.
 */

const mod12 = (n: number) => ((n % 12) + 12) % 12;

// ---------------------------------------------------------------- the neck

export interface NeckLayout {
  width: number;
  height: number;
  /** Strings drawn, top to bottom (highest string first). */
  strings: number[];
  /** True when the range starts at the nut (fret 0 is tappable left of it). */
  nut: boolean;
  /** x of the nut, or of the first fret wire drawn when the nut is off screen. */
  x0: number;
  fretW: number;
  /** First and last fret columns drawn (columns are the spaces between wires). */
  first: number;
  last: number;
  wireTop: number;
  wireBottom: number;
  numsY: number;
  /** Fret wire x positions (right edge of each column). */
  wires: number[];
  inlays: { x: number; y: number }[];
  nums: { x: number; label: string; strong: boolean }[];
  stringY: (s: number) => number;
  /** Center of a fret's space; fret 0 sits left of the nut. */
  spotX: (fret: number) => number;
}

const SINGLE_INLAYS = [3, 5, 7, 9, 15, 17, 19, 21];
const DOUBLE_INLAYS = [12, 24];

/** Row gap between strings, by how many are drawn (the mocks use 24 for six, 56 for two). */
export function rowGap(n: number): number {
  if (n >= 5) return 24;
  if (n === 4) return 30;
  if (n === 3) return 40;
  return 56;
}

/**
 * Geometry for a horizontal neck, nut on the left, highest string on top,
 * in a 326-wide box: string names in the first 16 px, the nut at 32 to 37,
 * then the frets. `highlight` frets get a strong number under them.
 */
export function neckLayout(opts: { strings: number[]; from: number; to: number; width?: number; highlight?: number[] }): NeckLayout {
  const width = opts.width ?? 326;
  const strings = Array.from(new Set(opts.strings)).filter((s) => s >= 0 && s <= 5).sort((a, b) => b - a);
  const n = Math.max(1, strings.length);
  const gap = rowGap(n);
  const pad = gap >= 40 ? 24 : 8;
  const wireTop = 12;
  const firstY = wireTop + pad;
  const lastY = firstY + (n - 1) * gap;
  const wireBottom = lastY + pad;
  const numsY = wireBottom + 26;
  const height = numsY + 6;
  const from = Math.max(0, Math.min(opts.from, opts.to));
  const to = Math.max(opts.from, opts.to, 1);
  const nut = from <= 1;
  const first = nut ? 1 : from;
  const last = Math.max(first, to);
  const x0 = 37;
  const cols = last - first + 1;
  const fretW = (width - x0) / cols;
  const spotX = (fret: number) => (fret === 0 && nut ? 24 : x0 + (fret - first + 0.5) * fretW);
  const wires = Array.from({ length: cols }, (_, i) => x0 + (i + 1) * fretW);
  const yOf = new Map(strings.map((s, i) => [s, firstY + i * gap]));
  const stringY = (s: number) => yOf.get(s) ?? firstY;

  const inlays: { x: number; y: number }[] = [];
  if (n >= 2) {
    const mid = Math.floor(n / 2);
    const center = n % 2 === 0 ? (firstY + lastY) / 2 : (firstY + (mid - 1) * gap + firstY + mid * gap) / 2;
    const dbl = n >= 4 ? gap : 10;
    for (let f = first; f <= last; f++) {
      if (SINGLE_INLAYS.includes(f)) inlays.push({ x: spotX(f), y: center });
      if (DOUBLE_INLAYS.includes(f)) inlays.push({ x: spotX(f), y: (firstY + lastY) / 2 - dbl }, { x: spotX(f), y: (firstY + lastY) / 2 + dbl });
    }
  }
  const strong = new Set(opts.highlight ?? []);
  const shown = new Set<number>();
  if (nut) shown.add(0);
  else shown.add(first);
  for (let f = first; f <= last; f++) if (SINGLE_INLAYS.includes(f) || DOUBLE_INLAYS.includes(f) || strong.has(f)) shown.add(f);
  const nums = Array.from(shown)
    .sort((a, b) => a - b)
    .map((f) => ({ x: spotX(f), label: String(f), strong: strong.has(f) }));
  return { width, height, strings, nut, x0, fretW, first, last, wireTop, wireBottom, numsY, wires, inlays, nums, stringY, spotX };
}

/** String name on the neck: e B G D A E, the high one lower case. */
export const stringLetter = (s: number) => (s === 5 ? 'e' : STRING_LETTERS[s] ?? '');

export const spotValue = (s: FretSpot) => `${s.string}:${s.fret}`;
export const spotOf = (value: string): FretSpot => {
  const [s, f] = value.split(':');
  return { string: Number(s), fret: Number(f) };
};
export const spotText = (s: FretSpot) => `${STRING_LABELS[s.string]} string, fret ${s.fret}`;

/** "Low E and A", "Low E, A and D": the strings a board asks about. */
export function stringsLabel(strings: number[]): string {
  const names = Array.from(new Set(strings))
    .sort((a, b) => a - b)
    .map((s) => STRING_LABELS[s] ?? '');
  if (!names.length) return '';
  const text = names.length === 1 ? names[0]! : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;
  return text[0]!.toUpperCase() + text.slice(1);
}

/** The board rows a choice view draws: all six, with the question's strings marked. */
export const ALL_STRINGS = [0, 1, 2, 3, 4, 5];

/** Letters for the dots of a fret choice: a, b, c... in neck order (low string, low fret first). */
export function dotLetters(choices: Choice[]): Map<string, string> {
  const sorted = [...choices].sort((a, b) => {
    const x = spotOf(a.value);
    const y = spotOf(b.value);
    return x.fret - y.fret || x.string - y.string;
  });
  return new Map(sorted.map((c, i) => [c.value, String.fromCharCode(97 + i)]));
}

// ---------------------------------------------------------------- the wheel

const SHARP_WHEEL = ['C', 'C♯', 'D', 'D♯', 'E', 'F', 'F♯', 'G', 'G♯', 'A', 'A♯', 'B'];
const FLAT_WHEEL = ['C', 'D♭', 'D', 'E♭', 'E', 'F', 'G♭', 'G', 'A♭', 'A', 'B♭', 'B'];
/** No key to follow (an open string, a fret): the mock's everyday mix. */
const MIXED_WHEEL = ['C', 'C♯', 'D', 'E♭', 'E', 'F', 'F♯', 'G', 'G♯', 'A', 'B♭', 'B'];

/**
 * The twelve root names, by pitch class. With `spell` (the notes of the key
 * or chord asked about) those notes read as spelled there, E♯ or C♭
 * included, and the rest follow it: sharps when it has sharps, flats when
 * `flats`. Without it, flats or the everyday mix.
 */
export function wheelNames(flats: boolean, spell: readonly Note[] = []): string[] {
  const sharps = !flats && spell.some((n) => n.accidental > 0);
  const names = [...(flats ? FLAT_WHEEL : sharps ? SHARP_WHEEL : MIXED_WHEEL)];
  for (const n of spell) names[mod12(noteToPc(n))] = formatNote(n, 'unicode');
  return names;
}

/** The root name on the wheel for a pitch class. */
export const wheelName = (pc: number, flats: boolean, spell?: readonly Note[]) => wheelNames(flats, spell)[mod12(pc)]!;

/** How a wheel question spells its roots, when it says. */
export const wheelSpell = (q: Extract<Question, { kind: 'wheel' }>): readonly Note[] | undefined => (q as WheelQuestion).spell;

/** How a root reads aloud: "C sharp", "B flat", "F double sharp". */
export const spokenNote = (name: string) => name.replace('𝄪', ' double sharp').replace('𝄫', ' double flat').replace('♯', ' sharp').replace('♭', ' flat');

/** Twelve roots round a circle, C at the top, chromatic clockwise. Positions are pick centers. */
export function wheelRoots(flats: boolean, size = 300, radius = 118, spell?: readonly Note[]): { pc: number; label: string; x: number; y: number }[] {
  const c = size / 2;
  const names = wheelNames(flats, spell);
  return Array.from({ length: 12 }, (_, pc) => {
    const a = ((pc * 30 - 90) * Math.PI) / 180;
    return { pc, label: names[pc]!, x: c + radius * Math.cos(a), y: c + radius * Math.sin(a) };
  });
}

export type WheelQuality = 'maj' | 'min' | 'dim' | 'none';
export const QUALITY_WORD: Record<WheelQuality, string> = { maj: 'Major', min: 'Minor', dim: 'Diminished', none: '' };

/** "A", "Am", "Bdim": the wheel answer as a chord or note name. */
export function wheelLabel(pc: number, quality: WheelQuality, flats: boolean, spell?: readonly Note[]): string {
  const root = wheelName(pc, flats, spell);
  return quality === 'min' ? `${root}m` : quality === 'dim' ? `${root}dim` : root;
}

/** The quality options the wheel offers: major and minor, plus diminished when that is asked. */
export function wheelQualities(q: Extract<Question, { kind: 'wheel' }>): WheelQuality[] {
  return q.answer.quality === 'dim' ? ['maj', 'min', 'dim'] : ['maj', 'min'];
}

// ---------------------------------------------------------------- answers

/** What a committed answer says, before timing is added. */
export interface Judged {
  correct: boolean;
  picked?: string;
  pickedLabel?: string;
  confusion?: ConfusionTag;
}

/** A choice or ear answer, from the picked value. */
export function judgeChoice(q: Extract<Question, { kind: 'choice' | 'ear' }>, value: string): Judged {
  const c = q.choices.find((x) => x.value === value);
  const correct = value === q.answer;
  return { correct, picked: value, pickedLabel: c?.label ?? value, ...(!correct ? { confusion: c?.confusion ?? 'other' } : {}) };
}

/** A wheel answer. A right root with the wrong quality is a quality swap; a half step off is one fret off. */
export function judgeWheel(q: Extract<Question, { kind: 'wheel' }>, pc: number, quality: WheelQuality): Judged {
  const want = q.answer;
  const rootOk = mod12(pc) === mod12(want.pc);
  const qualityOk = !q.quality || quality === want.quality;
  const label = wheelLabel(pc, q.quality ? quality : 'none', q.flats, wheelSpell(q));
  if (rootOk && qualityOk) return { correct: true, picked: label, pickedLabel: label };
  const d = Math.min(mod12(pc - want.pc), mod12(want.pc - pc));
  const confusion: ConfusionTag = rootOk ? 'quality-swap' : d === 1 ? 'one-fret-off' : 'other';
  return { correct: false, picked: label, pickedLabel: label, confusion };
}

/** Which mix-up a wrong tap on the board was, judged against the nearest target. */
export function tapConfusion(spot: FretSpot, targets: FretSpot[]): ConfusionTag {
  if (targets.some((t) => t.string === spot.string && Math.abs(t.fret - spot.fret) === 1)) return 'one-fret-off';
  if (targets.some((t) => t.fret === spot.fret && Math.abs(t.string - spot.string) === 1)) return 'wrong-string';
  return 'other';
}

export interface BoardState {
  /** Values ('s:f') of targets found. */
  found: string[];
  /** Values of wrong taps, in order. */
  missed: string[];
  done: boolean;
}

export const BOARD_MISSES_ALLOWED = 3;
export const newBoard = (): BoardState => ({ found: [], missed: [], done: false });

/** One tap on the board: a target is found once; anything else counts against. Done when all are found or after three misses. */
export function boardTap(state: BoardState, spot: FretSpot, targets: FretSpot[]): BoardState {
  if (state.done) return state;
  const v = spotValue(spot);
  const isTarget = targets.some((t) => spotValue(t) === v);
  if (isTarget && state.found.includes(v)) return state;
  const found = isTarget ? [...state.found, v] : state.found;
  const missed = isTarget ? state.missed : [...state.missed, v];
  const all = new Set(targets.map(spotValue)).size;
  return { found, missed, done: found.length >= all || missed.length >= BOARD_MISSES_ALLOWED };
}

/** A finished board as an answer: right only with no wrong taps. */
export function judgeBoard(state: BoardState, targets: FretSpot[]): Judged {
  if (!state.missed.length) return { correct: true };
  const first = spotOf(state.missed[0]!);
  return {
    correct: false,
    picked: state.missed.join(' '),
    pickedLabel: state.missed.map((v) => spotText(spotOf(v))).join('; '),
    confusion: tapConfusion(first, targets),
  };
}

/**
 * Notes heard so far against the notes asked for, in order, by pitch class
 * (any octave). Stops at the first wrong note.
 */
export function matchNotes(expected: number[], heardMidi: number[]): { matched: number; wrongAt: number | null; done: boolean; correct: boolean } {
  let matched = 0;
  for (let i = 0; i < heardMidi.length && matched < expected.length; i++) {
    if (mod12(heardMidi[i]!) === mod12(expected[matched]!)) matched++;
    else return { matched, wrongAt: i, done: true, correct: false };
  }
  const done = matched >= expected.length;
  return { matched, wrongAt: null, done, correct: done };
}

/** A heard note as a name, sharps or flats. */
export const noteName = (midi: number, flats = false) => formatNote(noteFromPc(mod12(midi), flats), 'unicode');

/**
 * The chords a played chord is checked against: the same root with the other
 * quality, a fret either side, the relative, and the 4 and 5 away. Whichever
 * fits the sound best is "what it sounded like".
 */
export function chordRivals(chord: Chord): Chord[] {
  const pc = noteToPc(chord.root);
  const minor = chordQuality(chord) === 'minor';
  const flats = chord.root.accidental < 0;
  const name = (p: number, m: boolean) => `${formatNote(noteFromPc(mod12(p), flats))}${m ? 'm' : ''}`;
  const names = [name(pc, !minor), name(pc + 1, minor), name(pc - 1, minor), minor ? name(pc + 3, false) : name(pc + 9, true), name(pc + 5, minor), name(pc + 7, minor)];
  const self = formatChord(chord);
  return Array.from(new Set(names))
    .filter((n) => n !== self)
    .map((n) => parseChord(n))
    .filter((c): c is Chord => c !== null);
}

/**
 * Chord names as the player reads them: with a capo, the shapes fingered
 * (the sounding chords moved down by the capo, open-shape sharps), else the
 * chords themselves.
 */
export function capoShapes(chords: Chord[], capo: number): string[] {
  return chords.map((c) => formatChord(capo > 0 ? transposeChordBySemitones(c, -capo, false) : c, 'unicode'));
}

// ---------------------------------------------------------------- rhythm

const SLOT_KIND: Record<string, StrumSlot['kind']> = { x: 'd', m: 'x', b: 'b' };

/**
 * A pattern grid (16ths: x strum, m mute, b bass, anything else a rest) as a
 * strum exercise for `gradeStrums`, played `bars` times. Strums on the beat
 * and the & are down, the e and a up; the grader only checks timing anyway.
 */
export function gridToExercise(grid: string, bars: number): StrumExercise {
  const beats = Math.max(1, Math.round(grid.length / 4));
  const slots: StrumSlot[] = [];
  grid.split('').forEach((ch, i) => {
    const kind = SLOT_KIND[ch];
    if (!kind) return;
    slots.push({ at: i / 4, kind: kind === 'd' && i % 2 === 1 ? 'u' : kind });
  });
  if (!slots.length) slots.push({ at: 0, kind: 'd' });
  return {
    kind: 'strum',
    beatsPerBar: beats === 3 ? 3 : 4,
    meter: beats === 3 ? '3/4' : '4/4',
    cycleBeats: beats,
    slots,
    chords: Array.from({ length: Math.max(1, bars) }, () => ''),
  };
}

// ---------------------------------------------------------------- the song chart

export interface ChartBar {
  number: string;
  chord: string;
}

/** A song step's bars for one pass: the numbers twice through (8 bars for a 4-chord loop), with chord names in the key. */
export function songBars(numbers: string[], keyText: string, passes = 2): ChartBar[] {
  const key = parseKey(keyText);
  const one = numbers.map((n) => {
    const parsed = parseNumber(n);
    return { number: n, chord: key && parsed ? formatChord(numberToChord(parsed, key), 'unicode') : n };
  });
  return Array.from({ length: passes }, () => one).flat();
}

export type BarMark = 'ok' | 'early' | 'late' | 'stuck' | 'missed';

const COUNT_WORD = ['', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight'];

/** "7 of 8 changes on time." and what slipped: "One late, into bar 4." */
export function songSummary(marks: BarMark[]): { ok: number; total: number; ratio: number; title: string; detail: string } {
  const total = marks.length;
  const ok = marks.filter((m) => m === 'ok').length;
  const ratio = total ? ok / total : 0;
  const title = `${ok} of ${total} changes on time.`;
  const slips = marks.map((m, i) => ({ m, bar: i + 1 })).filter((x) => x.m !== 'ok');
  let detail = '';
  if (slips.length === 1) {
    const s = slips[0]!;
    const what = s.m === 'stuck' ? 'still on the last chord' : s.m === 'missed' ? 'not heard' : s.m;
    detail = `One ${what}, into bar ${s.bar}.`;
  } else if (slips.length > 1) {
    const counts = new Map<string, number>();
    for (const s of slips) counts.set(s.m, (counts.get(s.m) ?? 0) + 1);
    const text = Array.from(counts.entries())
      .map(([m, n]) => `${COUNT_WORD[n] ?? n} ${m === 'stuck' ? 'still on the last chord' : m === 'missed' ? 'not heard' : m}`)
      .join(', ');
    detail = `${text[0]!.toUpperCase()}${text.slice(1)}.`;
  }
  return { ok, total, ratio, title, detail };
}

/** A pass counts when this share of its changes land. */
export const SONG_PASS = 0.85;

// ---------------------------------------------------------------- ear

/** The "what played" card: its title, the boxes before "then", and the unknowns after. */
export function earCard(q: Extract<Question, { kind: 'ear' }>): { title: string; before: string[]; after: string[] } {
  const p = q.play;
  if (p.type === 'degree') {
    const n = q.melody?.length ?? 1;
    return { title: n > 1 ? `A cadence, then ${n} notes` : 'A cadence, then one note', before: ['1', '4', '5', '1'], after: Array.from({ length: n }, () => '?') };
  }
  if (p.type === 'chord') return { title: 'The 1, then a chord', before: ['1'], after: ['?'] };
  if (p.type === 'loop') return { title: 'A loop, played twice', before: [], after: p.numbers.map(() => '?') };
  return { title: 'One chord', before: [], after: ['?'] };
}

/** Big picks when every answer is short (numbers, notes), else a list of buttons. */
export function choiceLayout(choices: Choice[]): { kind: 'picks'; cols: number; size: number } | { kind: 'list' } {
  if (choices.length > 8 || choices.some((c) => c.label.length > 3)) return { kind: 'list' };
  const n = choices.length;
  const cols = n <= 3 ? Math.max(1, n) : n === 4 ? 4 : n <= 6 ? 3 : 4;
  return { kind: 'picks', cols, size: cols <= 3 ? 104 : 76 };
}

/** The pitch classes a rung-6 ear question asks to play back: the melody, or the one degree. */
export function earPlayback(q: Extract<Question, { kind: 'ear' }>): number[] | null {
  if (q.play.type !== 'degree') return null;
  const key = parseKey(q.key);
  if (!key) return null;
  const steps = [0, 2, 4, 5, 7, 9, 11];
  const tonic = noteToPc(key.tonic);
  return (q.melody ?? [q.play.degree]).map((d) => mod12(tonic + steps[(d - 1 + 7) % 7]!));
}

// ---------------------------------------------------------------- the miss screen

/** The miss screen's sentence: a bold lead saying what was picked, then why the answer is the answer. */
export function missLines(q: Question, r: { picked?: string; pickedLabel?: string }): { lead: string; body: string } {
  const label = r.pickedLabel ?? r.picked;
  if (q.kind === 'wheel') return { lead: label ? `You picked ${label}.` : 'Not this time.', body: q.explain(null) };
  if (q.kind === 'choice' || q.kind === 'ear') return { lead: label ? `You picked ${label}.` : 'Not this time.', body: q.explain(r.picked ?? null) };
  if (q.kind === 'board') return { lead: label ? `You tapped ${label}.` : 'Not all found.', body: q.explain(null) };
  if (q.kind === 'play') {
    if (r.picked === 'skipped') return { lead: 'Skipped for now.', body: q.explain(null) };
    return { lead: label ? `Heard ${label}.` : 'Not heard clearly.', body: q.explain(null) };
  }
  return { lead: label ?? 'Not this pass.', body: q.explain(null) };
}

const sameName = (a: string, b: string) => a.replace('♯', '#').replace('♭', 'b').toLowerCase() === b.replace('♯', '#').replace('♭', 'b').toLowerCase();

/**
 * The walk strip as drawn: up to seven picks ending at the answer or the
 * picked one, whichever is further. `picked` is the strip index of the
 * learner's answer when it is on the strip.
 */
export function stripView(q: Question, r: { picked?: string; pickedLabel?: string }): { items: { name: string; num: string; answer: boolean; picked: boolean }[] } | null {
  const strip = q.strip;
  if (!strip?.length) return null;
  const hit = Math.min(strip.length - 1, Math.max(0, q.stripHit ?? strip.length - 1));
  const label = r.pickedLabel ?? r.picked ?? '';
  // A chord label ("Bm") matches its root's note; an ear pick ("5") matches the number.
  const root = label.replace(/(m|dim|°)$/, '');
  let picked = label ? strip.findIndex((s, i) => i !== hit && (sameName(s.name, root) || s.num === label)) : -1;
  if (picked < 0) picked = -1;
  const end = Math.max(hit, picked);
  const start = Math.max(0, end - 6);
  const items = strip.slice(start, end + 1).map((s, j) => ({ name: s.name, num: s.num, answer: start + j === hit, picked: start + j === picked }));
  return { items };
}
