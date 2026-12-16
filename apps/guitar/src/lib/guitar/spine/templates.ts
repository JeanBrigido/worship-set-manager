import {
  COMMON_PROGRESSIONS,
  type Chord,
  type FretPosition,
  type Key,
  LICKS,
  type Note,
  OPEN_SHAPE_KEYS,
  STRING_LABELS,
  arpeggioOrder,
  capoBetween,
  capoOptions,
  chordPitchClasses,
  chordQuality,
  chordToneNames,
  countUpFrom,
  degreeNote,
  doubleStops,
  formatChord,
  formatNote,
  fretMidi,
  fretPc,
  keyName,
  keyUsesFlats,
  letterOffset,
  mod12,
  noteFromPc,
  noteToPc,
  numberToChord,
  numberingTonic,
  parseChord,
  parseKey,
  parseNumber,
  pcLabel,
  placeLick,
  positionsOf,
  scaleMap,
  scaleNotes,
  scalePositions,
  shapeKeyFor,
  shapesFor,
  soundingKeyFor,
  spellWithLetter,
  suggestCapo,
  transposeKey,
  triadPath,
  triads,
  type Triad,
} from '@wsm/theory';
import { fretHint } from '../practice/fretDrill';
import { signatureText } from '../practice/keyDrill';
import { listText } from '../practice/quiz';
import { isPicked, noteMidi, skillById } from '../roads/roads';
import { atomById, patternById } from './atoms';
import {
  type TopNote,
  TOP_LABEL,
  degreeMixups,
  enharmonicTwin,
  finishChoices,
  fretMixups,
  halfStepChord,
  halfStepSlip,
  intervalSpot,
  inversionMixups,
  loopMixups,
  noteMixups,
  numberChoiceMixups,
  numberChordMixups,
  numberMixups,
  octaveMixups,
  octaveUp,
  qualitySwap,
  qualitySwapChoice,
  seamMiss,
  spotLabel,
  spotValue,
  wrong,
} from './confusions';
import type { AtomDef, Choice, ConfusionTag, FretSpot, Question, QuestionParams, Rung, SongStepDef } from './types';

/**
 * Question generators: one family per atom, one template per rung the atom
 * lists. Every question is built from @wsm/theory with parameters (key,
 * number, string, fret, inversion, string set, tempo, pattern...) chosen by
 * the picker, so the same atom yields many different items and the answers
 * are always computed, never typed in.
 *
 * Each question's `id` is its visible surface: two questions with the same
 * id look the same to the learner (the no-repeat window relies on it).
 * Families that ask the same thing share an id prefix, so "C on the A
 * string" from two atoms counts as one item.
 */

export type Rng = () => number;

/** Small seeded random source for tests and replays. */
export function mulberry32(seed: number): Rng {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const pickOne = <T>(xs: readonly T[], rng: Rng): T => xs[Math.floor(rng() * xs.length) % xs.length]!;

/** The values each parameter can take for an atom's rung, for weighting weak ones. */
export type ParamSpace = Record<string, Array<string | number>>;

interface Ctx {
  atom: AtomDef;
  rung: Rung;
  rng: Rng;
  transfer: boolean;
  params: QuestionParams;
}

/** What a family declares; branches may leave dimensions out. */
type SpaceIn = Record<string, Array<string | number> | undefined>;

interface Family {
  space: (rung: Rung) => SpaceIn;
  make: (ctx: Ctx) => Question;
}

// ---------------------------------------------------------------- shared bits

const OPEN5 = ['G', 'D', 'A', 'E', 'C'];
const ALL12 = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'];
const OTHER7 = ['F', 'Bb', 'Eb', 'Ab', 'Db', 'F#', 'B'];
const MINOR_ROOTS = ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'G#', 'A', 'Bb', 'B'];
const NOTE_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
const SIX = ['1', '2m', '3m', '4', '5', '6m'];
const FOUR = ['1', '4', '5', '6m'];
const SCALE_NUMS = ['1', '2m', '3m', '4', '5', '6m', '7°'];
const TRIAD_ROOTS = ['C', 'D', 'E', 'F', 'G', 'A', 'Bb'];
const SETS: Record<string, number[]> = { '1-2-3': [3, 4, 5], '2-3-4': [2, 3, 4], '3-4-5': [1, 2, 3] };
const ORDINAL = ['', '1st', '2nd', '3rd', '4th', '5th', '6th', '7th', '8th'];

const range = (a: number, b: number) => Array.from({ length: b - a + 1 }, (_, i) => a + i);
const K = (name: string): Key => parseKey(name)!;
const kl = (k: Key) => keyName(k, 'unicode');
const chordIn = (n: string, k: Key) => numberToChord(parseNumber(n)!, k);
const cl = (c: Chord) => formatChord(c, 'unicode');
const ca = (c: Chord) => formatChord(c);
const nl = (n: Note) => formatNote(n, 'unicode');
const na = (n: Note) => formatNote(n);
const pcl = (pc: number, flats: boolean) => formatNote(noteFromPc(pc, flats), 'unicode');
const noteParam = (name: string | number) => noteToPc(noteFromName(String(name)));
const noteFromName = (s: string): Note => {
  const k = parseKey(s);
  return k ? k.tonic : { letter: 'C', accidental: 0 };
};
const str = (p: QuestionParams, k: string) => String(p[k]);
const num = (p: QuestionParams, k: string) => Number(p[k]);
const spot = (string: number, fret: number): FretSpot => ({ string, fret });
const spotChoice = (s: FretSpot): Choice => ({ label: spotLabel(s), value: spotValue(s) });
const stringName = (s: number) => `${STRING_LABELS[s]} string`;
const flatsOf = (k: Key) => keyUsesFlats(k);

function wheelQuality(c: Chord): 'maj' | 'min' | 'dim' | 'none' {
  const q = chordQuality(c);
  return q === 'major' ? 'maj' : q === 'minor' ? 'min' : q === 'diminished' ? 'dim' : 'none';
}

/** The key's scale with numbers, for the walk strip on a miss. */
const keyStrip = (k: Key) => scaleNotes(k, 'major').map((s, i) => ({ name: nl(s.note), num: SCALE_NUMS[i]! }));

function head(ctx: Ctx, id: string, label: string) {
  return { id, atomId: ctx.atom.id, rung: ctx.rung, params: ctx.params, label, ...(ctx.transfer ? { transfer: true } : {}) };
}

/** The label of a picked value, for explanations. */
const labelOf = (choices: Choice[], value: string | null) => choices.find((c) => c.value === value)?.label ?? value ?? '';

interface ChoiceSpec {
  id: string;
  prompt: string;
  sub?: string;
  hint?: string;
  label: string;
  answer: Choice;
  distractors: Choice[];
  fillers?: Choice[];
  n?: number;
  view?: 'text' | 'number' | 'fret';
  frets?: { strings: number[]; from: number; to: number; highlight?: number[] };
  show?: FretSpot[];
  hideNames?: boolean;
  strip?: { name: string; num: string }[];
  stripHit?: number;
  /** Gets the label of the wrong pick (or null when right). */
  explain: (pickedLabel: string | null, picked: Choice | null) => string;
}

function choiceQ(ctx: Ctx, s: ChoiceSpec): Question {
  const choices = finishChoices(s.answer, s.distractors, s.n ?? 4, ctx.rng, s.fillers ?? []);
  return {
    ...head(ctx, s.id, s.label),
    kind: 'choice',
    prompt: s.prompt,
    sub: s.sub,
    hint: s.hint,
    choices,
    answer: s.answer.value,
    view: s.view ?? 'text',
    frets: s.frets,
    show: s.show,
    ...(s.hideNames ? { hideNames: true } : {}),
    strip: s.strip,
    stripHit: s.stripHit,
    explain: (picked) => {
      if (picked === null || picked === s.answer.value) return s.explain(null, null);
      const c = choices.find((x) => x.value === picked) ?? null;
      return s.explain(labelOf(choices, picked), c);
    },
  };
}

/**
 * "You picked the 5 for the 4" style lead-in, from the confusion tag. `over`
 * replaces a tag's line where the stock one doesn't fit (a note or a fret
 * rather than a chord name).
 */
function mixLine(c: Choice | null, over: Partial<Record<ConfusionTag, string>> = {}): string {
  if (!c?.confusion) return '';
  const lines: Partial<Record<ConfusionTag, string>> = {
    'four-five': 'The 4 and the 5 sit side by side and are both major: easy to swap. ',
    'neighbour-number': 'That one is a neighbour. ',
    'relative-swap': 'That is the relative chord: it shares two notes. ',
    'one-fret-off': 'One fret off. ',
    'b-string-seam': 'That forgets the B string shift: a shape that crosses from the G to the B string moves a fret. ',
    enharmonic: 'Same sound, wrong spelling for this key. ',
    'quality-swap': 'Right root, wrong quality. ',
    'wrong-inversion': 'Right chord, different note on top. ',
    'wrong-string': 'Wrong string. ',
    octave: 'Same note name, wrong octave. ',
  };
  return over[c.confusion] ?? lines[c.confusion] ?? '';
}

/** Like mixLine, but names the unit for an off-by-one: a slot, a bar, a half step. */
const offBy = (c: Choice | null, unit: string) => (c?.confusion === 'one-fret-off' ? `One ${unit} off. ` : mixLine(c));

/**
 * A wheel question that can say how its roots are spelled: `spell` holds the
 * notes of the key (or chord) it asks about, so the wheel reads E♯ in F♯
 * major, F♭ in D♭ minor, D♯ in E. Every other root reads as sharps in sharp
 * contexts, flats in flat ones.
 */
export type WheelQuestion = Extract<Question, { kind: 'wheel' }> & { spell?: readonly Note[] };

/** The notes a key's wheel should read: its scale (natural minor for minor keys). */
const keySpell = (k: Key): Note[] => scaleNotes(k, k.mode === 'minor' ? 'naturalMinor' : 'major').map((x) => x.note);

function wheelQ(
  ctx: Ctx,
  s: { id: string; prompt: string; sub?: string; hint?: string; label: string; pc: number; quality: 'maj' | 'min' | 'dim' | 'none'; flats: boolean; chord: boolean; explain: string; strip?: { name: string; num: string }[]; stripHit?: number; show?: FretSpot[]; hideNames?: boolean; spell?: Note[] },
): WheelQuestion {
  return {
    ...head(ctx, s.id, s.label),
    kind: 'wheel',
    prompt: s.prompt,
    sub: s.sub ?? (s.chord ? 'Pick the root, then major or minor.' : 'Pick the note.'),
    hint: s.hint,
    answer: { pc: mod12(s.pc), quality: s.chord ? s.quality : 'none' },
    flats: s.flats,
    quality: s.chord,
    ...(s.spell ? { spell: s.spell } : {}),
    show: s.show,
    ...(s.hideNames ? { hideNames: true } : {}),
    strip: s.strip,
    stripHit: s.stripHit,
    explain: (picked) => (picked === null ? s.explain : `You picked ${picked}. ${s.explain}`),
  };
}

function boardQ(ctx: Ctx, s: { id: string; prompt: string; sub?: string; hint?: string; label: string; targets: FretSpot[]; strings: number[]; from: number; to: number; explain: string; show?: FretSpot[] }): Question {
  return {
    ...head(ctx, s.id, s.label),
    kind: 'board',
    prompt: s.prompt,
    sub: s.sub,
    hint: s.hint,
    targets: s.targets,
    strings: s.strings,
    from: s.from,
    to: s.to,
    show: s.show,
    explain: () => s.explain,
  };
}

type Expect = Extract<Question, { kind: 'play' }>['expect'];

function playQ(ctx: Ctx, s: { id: string; prompt: string; sub?: string; hint?: string; label: string; expect: Expect; help?: string; explain: string; show?: FretSpot[] }): Question {
  return {
    ...head(ctx, s.id, s.label),
    kind: 'play',
    prompt: s.prompt,
    sub: s.sub,
    hint: s.hint,
    expect: s.expect,
    help: s.help,
    show: s.show,
    explain: () => s.explain,
  };
}

/** Rung 7: the skill inside a song, over a backing loop, in two keys. */
function songQ(ctx: Ctx, key: string, numbers: string[], bpm: number, play: string): Question {
  const second = OPEN5.includes(key) ? OPEN5.find((k) => k !== key)! : keyName(transposeKey(K(key), 5));
  const song: SongStepDef = { id: `${ctx.atom.id}:song`, title: `${ctx.atom.title} in a song`, numbers, keys: [key, second], bpm, play };
  const k = kl(K(key));
  return {
    ...head(ctx, `song:${ctx.atom.id}:${key}:${numbers.join('-')}`, `${ctx.atom.title} in ${k}`),
    kind: 'song',
    prompt: `${numbers.join(' ')} in ${k}`,
    sub: `${play}, at ${bpm} BPM`,
    hint: 'Count the bars out loud for the first round.',
    song,
    key,
    bpm,
    explain: () => `Play ${numbers.join(' ')} in ${k} with the loop: ${play}.`,
  };
}

function changesQ(ctx: Ctx, keyName_: string, numbers: string[], bpm: number, help: string, id: string): Question {
  const k = K(keyName_);
  const chords = numbers.map((n) => ca(chordIn(n, k)));
  return playQ(ctx, {
    id,
    prompt: `Play ${numbers.join(' ')} in ${kl(k)}`,
    sub: `${numbers.map((n) => cl(chordIn(n, k))).join(', ')} at ${bpm} BPM`,
    hint: 'Move on beat 4 so the next chord lands on 1.',
    label: `${numbers.join('-')} in ${kl(k)}`,
    expect: { type: 'changes', chords, bpm, bars: 8 },
    help,
    explain: `${numbers.join(' ')} in ${kl(k)} is ${listText(numbers.map((n) => cl(chordIn(n, k))))}.`,
  });
}

// ---------------------------------------------------------------- the fretboard

/** The landmark walk to a fret: open, 5, 7 or 12, then count up. */
function fretWalk(s: number, f: number): { strip: { name: string; num: string }[]; text: string } {
  const off = f > 12 ? 12 : 0;
  const { from, steps } = countUpFrom(s, f - off);
  const strip = steps.map((name, i) => ({ name, num: String(from + i + off) }));
  const start = from + off === 0 ? `The open ${stringName(s)} is ${steps[0]}` : `Fret ${from + off} is ${steps[0]}`;
  return { strip, text: steps.length > 1 ? `${start}; count up: ${steps.join(', ')}.` : `${start}.` };
}

function fretNoteHint(s: number, f: number): string {
  if (f > 12) return `Fret 12 is the open ${stringName(s)} again. Count up ${f - 12} from there.`;
  return fretHint(`fret:n:${s}:${f}`);
}

function fretNotes(strings: number[]): Family {
  const tag = strings.join('');
  return {
    space: (rung) => {
      if (rung === 1) return { form: ['name', 'find'], string: strings, fret: range(0, 12) };
      if (rung === 2) return { string: strings, fret: range(0, 12) };
      if (rung === 3) return { note: NOTE_NAMES };
      return { string: strings, note: NOTE_NAMES };
    },
    make: (ctx) => {
      const p = ctx.params;
      if (ctx.rung === 3) {
        let pc = noteParam(p.note!);
        const hi = ctx.transfer ? 17 : 12;
        const lo = ctx.transfer ? 12 : 0;
        let found = positionsOf(pc, { strings, minFret: lo, maxFret: hi });
        if (!found.length) {
          // Above fret 12 one string only reaches six notes: ask for one of those.
          pc = fretPc(strings[0]!, lo + Math.floor(ctx.rng() * (hi - lo + 1)));
          ctx.params = { ...ctx.params, note: NOTE_NAMES[pc]! };
          found = positionsOf(pc, { strings, minFret: lo, maxFret: hi });
        }
        const targets = found.map((x) => spot(x.string, x.fret));
        const where = strings.length === 1 ? `on the ${stringName(strings[0]!)}` : `on every string`;
        return boardQ(ctx, {
          id: `fret:board:${tag}:${NOTE_NAMES[pc]}:${lo}`,
          prompt: `Tap every ${pcLabel(pc)} ${where}`,
          sub: `Frets ${lo} to ${hi}`,
          hint: strings.length === 1 ? 'Find one, then the octave is 12 frets away.' : 'Find it on the low E, then use octave shapes: two strings up, two frets up, three across the B.',
          label: `every ${pcLabel(pc)} ${where}`,
          targets,
          strings,
          from: lo,
          to: hi,
          explain: `${pcLabel(pc)} ${where}: ${targets.map((t) => `${STRING_LABELS[t.string]} string, fret ${t.fret}`).join('; ')}.`,
        });
      }
      if (ctx.rung === 4) {
        const s = num(p, 'string');
        const pc = noteParam(p.note!);
        const fret = mod12(pc - fretPc(s, 0));
        return playQ(ctx, {
          id: `fret:play:${s}:${NOTE_NAMES[pc]}`,
          prompt: `Play ${pcLabel(pc)} on the ${stringName(s)}`,
          sub: ctx.transfer ? 'Above fret 12' : 'Anywhere from fret 0 to 12',
          hint: fretNoteHint(s, fret === 0 ? 12 : fret),
          label: `${pcLabel(pc)} on the ${stringName(s)}`,
          expect: { type: 'note', pc, string: s },
          explain: `${pcLabel(pc)} is at fret ${fret}${fret + 12 <= 17 ? ` and ${fret + 12}` : ''} on the ${stringName(s)}.`,
        });
      }
      const s = num(p, 'string');
      const f = num(p, 'fret');
      const pc = fretPc(s, f);
      const walk = fretWalk(s, f);
      if (ctx.rung === 2) {
        return wheelQ(ctx, {
          id: `fret:recall:${s}:${f}`,
          prompt: f === 0 ? `Open ${stringName(s)}` : `${stringName(s)}, fret ${f}`,
          hint: fretNoteHint(s, f),
          label: `${stringName(s)}, fret ${f}`,
          pc,
          quality: 'none',
          flats: false,
          chord: false,
          show: [spot(s, f)],
          strip: walk.strip,
          stripHit: walk.strip.length - 1,
          explain: walk.strip.length > 1 ? `${walk.text} Fret ${f} is ${pcLabel(pc)}.` : walk.text,
        });
      }
      if (str(p, 'form') === 'find') {
        const answer = spotChoice(spot(s, f));
        return choiceQ(ctx, {
          id: `fret:find:${s}:${NOTE_NAMES[pc]}:${f}`,
          prompt: `Where's ${pcLabel(pc)} on the ${stringName(s)}?`,
          hint: fretNoteHint(s, f),
          label: `${pcLabel(pc)} on the ${stringName(s)}`,
          answer,
          distractors: fretMixups(spot(s, f), { strings: [s] }),
          view: 'fret',
          frets: { strings: [s], from: Math.max(0, f - 3), to: f + 3 },
          strip: walk.strip,
          stripHit: walk.strip.length - 1,
          explain: (picked, c) => (picked ? `${mixLine(c)}${walk.text}${walk.strip.length > 1 ? ` ${pcLabel(pc)} is at fret ${f}.` : ''}` : `${walk.text}`),
        });
      }
      const noteChoice = (x: number, tag?: ConfusionTag): Choice => (tag ? wrong(pcLabel(x), NOTE_NAMES[mod12(x)]!, tag) : { label: pcLabel(x), value: NOTE_NAMES[mod12(x)]! });
      const distractors = [noteChoice(pc + 1, 'one-fret-off'), noteChoice(pc - 1, 'one-fret-off')];
      for (const other of [s + 1, s - 1]) if (other >= 0 && other <= 5) distractors.push(noteChoice(fretPc(other, f), 'wrong-string'));
      distractors.push(noteChoice(pc + 2, 'other'), noteChoice(pc - 2, 'other'));
      return choiceQ(ctx, {
        id: `fret:name:${s}:${f}`,
        prompt: f === 0 ? `Open ${stringName(s)}: which note?` : `${stringName(s)}, fret ${f}: which note?`,
        hint: fretNoteHint(s, f),
        label: `${stringName(s)}, fret ${f}`,
        answer: noteChoice(pc),
        distractors: distractors.slice(0, 1).concat(shuffleTail(distractors.slice(1), ctx.rng)),
        show: [spot(s, f)],
        frets: { strings: [s], from: Math.max(0, f - 3), to: f + 3, highlight: [f] },
        strip: walk.strip,
        stripHit: walk.strip.length - 1,
        explain: (picked, c) => {
          if (!picked) return walk.text;
          const at = mod12(noteParam(c?.value ?? 'C') - fretPc(s, 0));
          return `${mixLine(c)}${picked} is at fret ${at} on the ${stringName(s)}. ${walk.text}`;
        },
      });
    },
  };
}

/** Keeps the first mix-up in place and shuffles the rest, so the set of distractors varies. */
function shuffleTail<T>(xs: T[], rng: Rng): T[] {
  const out = [...xs];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [out[i], out[j]] = [out[j]!, out[i]!];
  }
  return out;
}

const stringNames: Family = {
  space: (rung) => (rung === 1 ? { string: range(0, 5), from: ['low'] } : { string: range(0, 5) }),
  make: (ctx) => {
    const s = num(ctx.params, 'string');
    if (ctx.rung === 2) {
      return wheelQ(ctx, {
        id: `string:recall:${s}`,
        prompt: 'Name this open string',
        sub: 'The thickest string is at the bottom. Name the marked one, played open.',
        hint: 'Low to high: E, A, D, G, B, E.',
        label: `the ${stringName(s)}`,
        pc: fretPc(s, 0),
        quality: 'none',
        flats: false,
        chord: false,
        show: [spot(s, 0)],
        hideNames: true,
        explain: `Low to high: E, A, D, G, B, E. This is the ${stringName(s)}.`,
      });
    }
    const high = str(ctx.params, 'from') === 'high';
    const n = high ? 6 - s : s + 1;
    const choice = (x: number, tag?: ConfusionTag): Choice => (tag ? wrong(STRING_LABELS[x]!, String(x), tag) : { label: STRING_LABELS[x]!, value: String(x) });
    const distractors: Choice[] = [];
    for (const x of [s - 1, s + 1]) if (x >= 0 && x <= 5) distractors.push(choice(x, 'wrong-string'));
    if (s === 0 || s === 5) distractors.unshift(choice(5 - s, 'octave'));
    return choiceQ(ctx, {
      id: high ? `string:count:${s}` : `string:name:${s}`,
      prompt: high ? `String ${n}, counting from the high E: which is it?` : 'Which string is this?',
      hint: high ? 'String 1 is the thinnest, the high E.' : 'Count from the thickest string: E, A, D, G, B, E.',
      label: high ? `string ${n}` : `the ${stringName(s)}`,
      answer: choice(s),
      distractors,
      fillers: range(0, 5).map((x) => choice(x)),
      show: high ? undefined : [spot(s, 0)],
      ...(high ? {} : { sub: 'The marked string on the neck. The thickest is at the bottom.', hideNames: true }),
      explain: () => `${high ? `Strings are numbered from the high E: 1 high E, 2 B, 3 G, 4 D, 5 A, 6 low E.` : 'Low to high: E, A, D, G, B, E.'} This is the ${stringName(s)}.`,
    });
  },
};

// ---------------------------------------------------------------- the major scale on one string

const STEP_FRETS = [0, 2, 4, 5, 7, 9, 11, 12];

/** Where a key's root sits low on the neck: the low E for E to A, the A string for B♭ to E♭. */
function rootOnString(k: Key): FretSpot {
  const pc = noteToPc(numberingTonic(k));
  const f0 = mod12(pc - 4);
  return f0 <= 5 ? spot(0, f0) : spot(1, mod12(pc - 9));
}

const scaleOnString: Family = {
  space: (rung) => (rung === 1 ? { key: OPEN5, degree: range(2, 8) } : { key: OPEN5 }),
  make: (ctx) => {
    const k = K(str(ctx.params, 'key'));
    const root = rootOnString(k);
    const s = root.string;
    const notes = scaleNotes(k, 'major').map((x) => nl(x.note));
    const walk = STEP_FRETS.map((d, i) => ({ name: notes[i % 7]!, num: String(i + 1) }));
    const stepsText = 'W-W-H-W-W-W-H';
    if (ctx.rung === 3) {
      const targets = STEP_FRETS.map((d) => spot(s, root.fret + d));
      return boardQ(ctx, {
        id: `scale1:board:${ca({ root: k.tonic, suffix: '' })}`,
        prompt: `Tap ${kl(k)} major up the ${stringName(s)}`,
        sub: `From fret ${root.fret} to fret ${root.fret + 12}`,
        hint: `${stepsText}: two frets for a whole step, one for a half.`,
        label: `${kl(k)} major on one string`,
        targets,
        strings: [s],
        from: root.fret,
        to: root.fret + 12,
        show: [root],
        explain: `${stepsText} from fret ${root.fret}: frets ${targets.map((t) => t.fret).join(', ')}.`,
      });
    }
    if (ctx.rung === 4) {
      const pcs = STEP_FRETS.map((d) => fretPc(s, root.fret + d));
      return playQ(ctx, {
        id: `scale1:play:${kl(k)}`,
        prompt: `Play ${kl(k)} major up the ${stringName(s)}`,
        sub: `From fret ${root.fret}, saying the numbers`,
        hint: `${stepsText}.`,
        label: `${kl(k)} major on one string`,
        expect: { type: 'notes', pcs, string: s },
        help: 'One note a click, 1 up to 8.',
        show: [root],
        explain: `${notes.join(', ')}, ${notes[0]}: frets ${STEP_FRETS.map((d) => root.fret + d).join(', ')}.`,
      });
    }
    const d = num(ctx.params, 'degree');
    const target = spot(s, root.fret + STEP_FRETS[d - 1]!);
    const frets = STEP_FRETS.slice(0, d).map((x) => root.fret + x);
    return choiceQ(ctx, {
      id: `scale1:find:${kl(k)}:${d}`,
      prompt: `${kl(k)} major up the ${stringName(s)}: where's the ${d}?`,
      sub: `The 1 is at fret ${root.fret}`,
      hint: `${stepsText}. Count the steps from the 1.`,
      label: `the ${d} of ${kl(k)} on one string`,
      answer: spotChoice(target),
      distractors: fretMixups(target, { strings: [s] }),
      view: 'fret',
      frets: { strings: [s], from: root.fret, to: root.fret + 12 },
      show: [root],
      strip: walk.slice(0, d),
      stripHit: d - 1,
      explain: (picked, c) => `${mixLine(c)}${stepsText} from fret ${root.fret}: ${frets.join(', ')}. The ${d} is ${walk[d - 1]!.name} at fret ${target.fret}.`,
    });
  },
};

// ---------------------------------------------------------------- numbers

function numbersFam(keys: string[], numbers: string[]): Family {
  return {
    space: (rung) => (rung === 1 ? { form: ['f', 'r'], key: keys, number: numbers } : { key: keys, number: numbers }),
    make: (ctx) => {
      const keyStr = str(ctx.params, 'key');
      const k = K(keyStr);
      const n = str(ctx.params, 'number');
      const chord = chordIn(n, k);
      const minor = k.mode === 'minor';
      const home = minor ? ` (numbered from ${nl(numberingTonic(k))})` : '';
      const strip = keyStrip(k);
      const idx = parseNumber(n)!.degree - 1;
      const walk = strip.slice(0, idx + 1).map((c) => c.name).join(', ');
      const why = `Walk up from ${nl(numberingTonic(k))}: ${walk}.${n.endsWith('m') ? ` The ${n.replace('m', '')} is always minor.` : ''}`;
      const sig = scaleNotes(k, 'major').some((x) => x.note.accidental !== 0) ? ` ${kl({ tonic: numberingTonic(k), mode: 'major' })} has ${signatureText({ tonic: numberingTonic(k), mode: 'major' })}.` : '';
      if (ctx.rung === 2) {
        return wheelQ(ctx, {
          id: `numbers:recall:${keyStr}:${n}`,
          prompt: `The ${n} in ${kl(k)}${home}?`,
          hint: `Walk up from ${nl(numberingTonic(k))}, one letter at a time.`,
          label: `the ${n} in ${kl(k)}`,
          pc: noteToPc(chord.root),
          quality: wheelQuality(chord),
          flats: flatsOf(k),
          chord: true,
          spell: keySpell(k),
          strip,
          stripHit: idx,
          explain: `${why} The ${n} is ${cl(chord)}.${sig}`,
        });
      }
      if (ctx.rung === 4) {
        return playQ(ctx, {
          id: `numbers:play:${keyStr}:${n}`,
          prompt: `Play the ${n} in ${kl(k)}`,
          sub: 'Any voicing: open, barre or up the neck',
          hint: `Find the 1 on the low E, then use the grid.`,
          label: `the ${n} in ${kl(k)}`,
          expect: { type: 'chord', name: ca(chord), pcs: chordPitchClasses(chord) },
          explain: `${why} The ${n} is ${cl(chord)}.`,
        });
      }
      if (str(ctx.params, 'form') === 'r') {
        return choiceQ(ctx, {
          id: `numbers:r:${keyStr}:${n}`,
          prompt: `In ${kl(k)}${home}, ${cl(chord)} is the`,
          hint: `Count letters from ${nl(numberingTonic(k))} up to ${nl(chord.root)}, with ${nl(numberingTonic(k))} as 1.`,
          label: `${cl(chord)} in ${kl(k)}`,
          answer: { label: n, value: n },
          distractors: numberChoiceMixups(n),
          fillers: SIX.map((x) => ({ label: x, value: x })),
          view: 'number',
          strip,
          stripHit: idx,
          explain: (picked, c) => (picked ? `${mixLine(c)}The ${picked} in ${kl(k)} is ${cl(chordIn(picked, k))}. ${why} So ${cl(chord)} is the ${n}.` : why),
        });
      }
      return choiceQ(ctx, {
        id: `numbers:f:${keyStr}:${n}`,
        prompt: `In ${kl(k)}${home}, the ${n} is`,
        hint: `Walk up from ${nl(numberingTonic(k))}, one letter at a time.`,
        label: `the ${n} in ${kl(k)}`,
        answer: { label: cl(chord), value: ca(chord) },
        distractors: [...numberChordMixups(k, n).slice(0, 2), ...shuffleTail([halfStepChord(chord, flatsOf(k)), qualitySwapChoice(chord), ...numberChordMixups(k, n).slice(2)], ctx.rng)],
        strip,
        stripHit: idx,
        explain: (picked, c) => {
          if (!picked) return why;
          const asNum = SIX.find((x) => cl(chordIn(x, k)) === picked);
          if (asNum) return `${mixLine(c)}${picked} is the ${asNum} in ${kl(k)}. ${why} The ${n} is ${cl(chord)}.`;
          return `${mixLine(c)}${picked} isn't in the key of ${kl(k)}.${sig} ${why} The ${n} is ${cl(chord)}.`;
        },
      });
    },
  };
}

const SLASHES = ['1/3', '4/1', '5/7'];

const slashFam: Family = {
  space: (rung) => (rung === 1 ? { form: ['f', 'r'], key: OPEN5, number: SLASHES } : { key: OPEN5, number: SLASHES }),
  make: (ctx) => {
    const keyStr = str(ctx.params, 'key');
    const k = K(keyStr);
    const n = str(ctx.params, 'number');
    const nc = parseNumber(n)!;
    const chord = numberToChord(nc, k);
    const plain = n.split('/')[0]!;
    const bassDeg = nc.bass!.degree;
    const strip = keyStrip(k);
    const why = `${n}: the ${plain} chord (${cl({ root: chord.root, suffix: chord.suffix })}) over the ${bassDeg} in the bass (${nl(chord.bass!)}).`;
    if (ctx.rung === 2) {
      return wheelQ(ctx, {
        id: `slash:recall:${keyStr}:${n}`,
        prompt: `In ${kl(k)}, the ${n}: which bass note?`,
        hint: 'The number right of the slash is the bass note.',
        label: `the bass of ${n} in ${kl(k)}`,
        pc: noteToPc(chord.bass!),
        quality: 'none',
        flats: flatsOf(k),
        chord: false,
        spell: keySpell(k),
        strip,
        stripHit: bassDeg - 1,
        explain: why,
      });
    }
    if (str(ctx.params, 'form') === 'r') {
      const others = SLASHES.filter((x) => x !== n).map((x) => wrong(x, x, 'neighbour-number'));
      return choiceQ(ctx, {
        id: `slash:r:${keyStr}:${n}`,
        prompt: `In ${kl(k)}, ${cl(chord)} is the`,
        hint: 'Number the chord, then number the bass note.',
        label: `${cl(chord)} in ${kl(k)}`,
        answer: { label: n, value: n },
        distractors: [wrong(plain, plain, 'other'), ...others, wrong(`${plain}/${(bassDeg % 7) + 1}`, `${plain}/${(bassDeg % 7) + 1}`, 'one-fret-off')],
        view: 'number',
        strip,
        stripHit: bassDeg - 1,
        explain: (picked, c) => `${mixLine(c)}${why}`,
      });
    }
    const swapped = numberMixups(plain)[0]!;
    const swappedChord = numberToChord({ ...parseNumber(swapped.number)!, bass: nc.bass }, k);
    const slipBass = { ...chord, bass: halfStepSlip(chord.bass!, flatsOf(k)) };
    return choiceQ(ctx, {
      id: `slash:f:${keyStr}:${n}`,
      prompt: `In ${kl(k)}, the ${n} is`,
      hint: 'Find the chord first, then the bass note by its number.',
      label: `the ${n} in ${kl(k)}`,
      answer: { label: cl(chord), value: ca(chord) },
      distractors: [
        wrong(cl({ root: chord.root, suffix: chord.suffix }), ca({ root: chord.root, suffix: chord.suffix }), 'other'),
        wrong(cl(swappedChord), ca(swappedChord), swapped.confusion),
        wrong(cl(slipBass), ca(slipBass), 'one-fret-off'),
      ],
      strip,
      stripHit: bassDeg - 1,
      explain: (picked, c) => `${mixLine(c)}${why}`,
    });
  },
};

/**
 * Chords from outside the key: the 2 and 3 made major (each pulls to the
 * chord a 4th above: the 5 and the 6m), and the ♭7, borrowed from the minor
 * key. Numbers are written 'b7' in params and '♭7' on screen.
 */
const OUTSIDE = ['2', '3', 'b7'];
const numLabel = (n: string) => n.replace(/^b/, '♭').replace(/^#/, '♯');

function outsideWhy(n: string, k: Key): string {
  const c = cl(chordIn(n, k));
  if (n === '2') return `In ${kl(k)} the 2 is ${cl(chordIn('2m', k))}. Made major it is ${c}, and it pulls to the 5, ${cl(chordIn('5', k))}.`;
  if (n === '3') return `In ${kl(k)} the 3 is ${cl(chordIn('3m', k))}. Made major it is ${c}, and it pulls to the 6m, ${cl(chordIn('6m', k))}.`;
  return `The ♭7 sits a whole step below ${nl(k.tonic)}: ${c}, borrowed from ${nl(k.tonic)} minor. It often goes to the 4, ${cl(chordIn('4', k))}, or home to ${cl(chordIn('1', k))}.`;
}

/** Where each outside number usually goes next. */
const OUTSIDE_TARGET: Record<string, string> = { '2': '5', '3': '6m', b7: '4' };
/** The in-key chord on the same root, or the nearest in-key mix-up. */
const OUTSIDE_TWIN: Record<string, string> = { '2': '2m', '3': '3m', b7: '5' };

const outsideFam: Family = {
  space: (rung) => (rung === 1 ? { form: ['f', 'r', 'spot'], key: OPEN5, number: OUTSIDE } : { key: OPEN5, number: OUTSIDE }),
  make: (ctx) => {
    const keyStr = str(ctx.params, 'key');
    const k = K(keyStr);
    const n = str(ctx.params, 'number');
    const lab = numLabel(n);
    const chord = chordIn(n, k);
    const why = outsideWhy(n, k);
    const numChoice = (x: string, tag?: ConfusionTag): Choice => (tag ? wrong(numLabel(x), x, tag) : { label: numLabel(x), value: x });
    if (ctx.rung === 5) {
      const pool = ['2', '2m', '3', '3m', '4', 'b7'];
      return earBase(ctx, {
        id: `ear:outside:${keyStr}:${n}`,
        key: keyStr,
        prompt: 'Which chord?',
        sub: `Key of ${kl(k)}. The 1, then a chord.`,
        hint: 'Hum the bass from the 1, then listen: major or minor?',
        label: `the ${lab} in ${kl(k)} by ear`,
        play: { type: 'chord', number: n },
        answer: numChoice(n),
        distractors: [numChoice(OUTSIDE_TWIN[n]!, n === 'b7' ? 'other' : 'quality-swap'), ...OUTSIDE.filter((x) => x !== n).map((x) => numChoice(x, 'other'))],
        fillers: pool.map((x) => numChoice(x)),
        n: pool.length,
        explain: (picked, c) => `${c?.confusion === 'quality-swap' ? 'Right bass note, but it sounded major. ' : ''}It was the ${lab}, ${cl(chord)}. ${why}`,
      });
    }
    if (ctx.rung === 2) {
      return wheelQ(ctx, {
        id: `outside:recall:${keyStr}:${n}`,
        prompt: `The ${lab} in ${kl(k)}?`,
        sub: 'Pick the root, then major or minor.',
        hint: n === 'b7' ? `A whole step below ${nl(k.tonic)}, and major.` : `Find the ${n}m in ${kl(k)}, then make it major.`,
        label: `the ${lab} in ${kl(k)}`,
        pc: noteToPc(chord.root),
        quality: 'maj',
        flats: flatsOf(k) || chord.root.accidental < 0,
        chord: true,
        spell: [...keySpell(k).filter((x) => noteToPc(x) !== noteToPc(chord.root)), chord.root],
        explain: why,
      });
    }
    const form = str(ctx.params, 'form');
    if (form === 'r') {
      return choiceQ(ctx, {
        id: `outside:r:${keyStr}:${n}`,
        prompt: `In ${kl(k)}, ${cl(chord)} is the`,
        hint: 'Number its root in the key, then check: is it major where the key has a minor?',
        label: `${cl(chord)} in ${kl(k)}`,
        answer: numChoice(n),
        distractors: [numChoice(OUTSIDE_TWIN[n]!, n === 'b7' ? 'other' : 'quality-swap'), ...OUTSIDE.filter((x) => x !== n).map((x) => numChoice(x, 'other'))],
        fillers: ['2m', '3m', '5', '6m'].map((x) => numChoice(x)),
        view: 'number',
        explain: (picked, c) => `${c?.confusion === 'quality-swap' ? `The ${picked} is minor: ${cl(chordIn(String(c.value), k))}. ` : ''}${why}`,
      });
    }
    if (form === 'spot') {
      const inKey = (x: string): Choice => ({ ...{ label: cl(chordIn(x, k)), value: ca(chordIn(x, k)) }, confusion: x === OUTSIDE_TWIN[n] && n !== 'b7' ? 'quality-swap' : 'other' });
      const others = shuffleTail(
        SIX.filter((x) => x !== OUTSIDE_TWIN[n] && x !== OUTSIDE_TARGET[n]),
        ctx.rng,
      );
      return choiceQ(ctx, {
        id: `outside:spot:${keyStr}:${n}`,
        prompt: `In ${kl(k)}, which chord is from outside the key?`,
        hint: `The key’s own chords: ${SIX.map((x) => cl(chordIn(x, k))).join(', ')}.`,
        label: `the chord outside ${kl(k)}`,
        answer: { label: cl(chord), value: ca(chord) },
        distractors: [inKey(OUTSIDE_TWIN[n]!), inKey(OUTSIDE_TARGET[n]!), ...others.map(inKey)],
        explain: (picked, c) => {
          const asNum = SIX.find((x) => ca(chordIn(x, k)) === c?.value);
          return `${asNum ? `${picked} is in the key: it is the ${asNum}. ` : ''}${cl(chord)} is the ${lab}. ${why}`;
        },
      });
    }
    return choiceQ(ctx, {
      id: `outside:f:${keyStr}:${n}`,
      prompt: `In ${kl(k)}, the ${lab} chord is`,
      hint: n === 'b7' ? `A whole step below ${nl(k.tonic)}, major.` : `The ${n}m of the key, made major.`,
      label: `the ${lab} in ${kl(k)}`,
      answer: { label: cl(chord), value: ca(chord) },
      distractors: [
        ...(n === 'b7' ? [] : [qualitySwapChoice(chord)]),
        halfStepChord(chord, flatsOf(k) || n === 'b7'),
        wrong(cl(chordIn(OUTSIDE_TARGET[n]!, k)), ca(chordIn(OUTSIDE_TARGET[n]!, k)), 'other'),
        wrong(cl(chordIn(OUTSIDE_TWIN[n]!, k)), ca(chordIn(OUTSIDE_TWIN[n]!, k)), 'other'),
      ],
      explain: (picked, c) => `${c?.confusion === 'quality-swap' ? `${picked} is the ${n}m, the one already in the key. ` : mixLine(c)}${why}`,
    });
  },
};

// ---------------------------------------------------------------- keys and the circle

const spelled = (notes: Note[]) => ({ label: notes.map(nl).join(' '), value: notes.map(na).join(' ') });

const spellFam: Family = {
  space: (rung) => (rung === 1 ? { key: ALL12 } : { key: ALL12, degree: range(2, 7) }),
  make: (ctx) => {
    const keyStr = str(ctx.params, 'key');
    const k = K(keyStr);
    const minor = k.mode === 'minor';
    const notes = scaleNotes(k, minor ? 'naturalMinor' : 'major').map((x) => x.note);
    const name = `${nl(k.tonic)} ${minor ? 'minor' : 'major'}`;
    const flats = flatsOf(k);
    const strip = notes.map((n, i) => ({ name: nl(n), num: String(i + 1) }));
    const sig = signatureText({ tonic: numberingTonic(k), mode: 'major' });
    if (ctx.rung === 2) {
      const d = num(ctx.params, 'degree');
      return wheelQ(ctx, {
        id: `spell:recall:${keyStr}:${d}`,
        prompt: `The ${ORDINAL[d]} note of ${name}?`,
        hint: 'Count letters from the key, then add its sharps or flats.',
        label: `the ${ORDINAL[d]} note of ${name}`,
        pc: noteToPc(notes[d - 1]!),
        quality: 'none',
        flats,
        chord: false,
        spell: notes,
        strip,
        stripHit: d - 1,
        explain: `${name}: ${notes.map(nl).join(', ')}. It has ${sig}.`,
      });
    }
    const accIdx = notes.map((n, i) => (n.accidental !== 0 ? i : -1)).filter((i) => i >= 0);
    const natIdx = notes.map((n, i) => (n.accidental === 0 ? i : -1)).filter((i) => i > 0);
    const variant = (i: number, to: Note) => notes.map((n, j) => (j === i ? to : n));
    const distractors: Choice[] = [];
    if (accIdx.length) {
      const i = pickOne(accIdx, ctx.rng);
      const twin = enharmonicTwin(notes[i]!);
      if (twin) distractors.push({ ...spelled(variant(i, twin)), confusion: 'enharmonic' });
      const j = pickOne(accIdx, ctx.rng);
      distractors.push({ ...spelled(variant(j, { letter: notes[j]!.letter, accidental: 0 })), confusion: 'one-fret-off' });
    }
    if (natIdx.length) {
      const i = pickOne(natIdx, ctx.rng);
      distractors.push({ ...spelled(variant(i, halfStepSlip(notes[i]!, flats))), confusion: 'one-fret-off' });
      const j = pickOne(natIdx, ctx.rng);
      distractors.push({ ...spelled(variant(j, halfStepSlip(notes[j]!, !flats))), confusion: 'other' });
    }
    return choiceQ(ctx, {
      id: `spell:key:${keyStr}`,
      prompt: `Spell ${name}`,
      hint: minor ? 'Same notes as its relative major, starting from the minor key.' : 'Seven letters in a row from the key. Sharps go F C G D A E B, flats B E A D G C F.',
      label: `${name} spelled`,
      answer: spelled(notes),
      distractors,
      strip,
      explain: (picked, c) => `${mixLine(c)}${name}: ${notes.map(nl).join(', ')}. ${minor ? `Same notes as ${nl(numberingTonic(k))} major, with` : 'It has'} ${sig}.`,
    });
  },
};

/** "3 sharps", "2 flats", "no sharps or flats" for a major key. */
function signature(k: Key): { count: number; kind: '#' | 'b' | '' } {
  const acc = scaleNotes(k, 'major').filter((x) => x.note.accidental !== 0);
  if (!acc.length) return { count: 0, kind: '' };
  return { count: acc.length, kind: acc[0]!.note.accidental > 0 ? '#' : 'b' };
}
const sigLabel = (count: number, kind: string) => (count === 0 ? 'None' : `${count} ${kind === '#' ? 'sharp' : 'flat'}${count > 1 ? 's' : ''}`);
const CIRCLE_KEYS = ['C', 'G', 'D', 'A', 'E', 'B', 'F', 'Bb', 'Eb'];

const circleFam: Family = {
  space: (rung) => (rung === 1 ? { form: ['count', 'next'], key: CIRCLE_KEYS, dir: ['cw', 'ccw'] } : { key: CIRCLE_KEYS }),
  make: (ctx) => {
    const keyStr = str(ctx.params, 'key');
    const k = K(keyStr);
    const sig = signature(k);
    const sigText = signatureText(k);
    if (ctx.rung === 2) {
      return wheelQ(ctx, {
        id: `circle:recall:${sig.count}${sig.kind}`,
        prompt: `Which major key has ${sigLabel(sig.count, sig.kind).toLowerCase()}?`,
        hint: sig.kind === '#' ? 'The last sharp is a half step below the key.' : sig.kind === 'b' ? 'The second-last flat is the key. One flat is F.' : 'No sharps or flats: the plain white-key scale.',
        label: `the key with ${sigLabel(sig.count, sig.kind).toLowerCase()}`,
        pc: noteToPc(k.tonic),
        quality: 'none',
        flats: sig.kind === 'b',
        chord: false,
        spell: keySpell(k),
        explain: `${kl(k)} major has ${sigText}.`,
      });
    }
    if (str(ctx.params, 'form') === 'next') {
      const cw = str(ctx.params, 'dir') === 'cw';
      const target = transposeKey(k, cw ? 7 : 5);
      const other = transposeKey(k, cw ? 5 : 7);
      const two = transposeKey(k, cw ? 2 : 10);
      const half = transposeKey(k, cw ? 1 : 11);
      const kc = (x: Key, tag?: ConfusionTag): Choice => (tag ? wrong(kl(x), keyName(x), tag) : { label: kl(x), value: keyName(x) });
      return choiceQ(ctx, {
        id: `circle:${cw ? 'cw' : 'ccw'}:${keyStr}`,
        prompt: `One step ${cw ? 'clockwise' : 'counter-clockwise'} from ${kl(k)}?`,
        sub: cw ? (sig.kind === 'b' ? 'Clockwise takes away a flat' : 'Clockwise adds a sharp') : sig.kind === '#' ? 'Counter-clockwise takes away a sharp' : 'Counter-clockwise adds a flat',
        hint: cw ? 'Clockwise goes up a 5th: count five letters up.' : 'Counter-clockwise goes up a 4th: count four letters up.',
        label: `${cw ? 'clockwise' : 'counter-clockwise'} from ${kl(k)}`,
        answer: kc(target),
        distractors: [kc(other, 'other'), kc(two, 'neighbour-number'), kc(half, 'one-fret-off')],
        explain: (picked, c) => `${offBy(c, 'half step')}${cw ? 'Up a 5th' : 'Up a 4th'} from ${kl(k)} is ${kl(target)}: it is ${cw ? 'the 5' : 'the 4'} of ${kl(k)}. ${kl(target)} has ${signatureText(target)}.`,
      });
    }
    const sc = (count: number, kind: string, tag?: ConfusionTag): Choice => {
      const value = count === 0 ? '0' : `${count}${kind}`;
      return tag ? wrong(sigLabel(count, kind), value, tag) : { label: sigLabel(count, kind), value };
    };
    const kind = sig.kind || '#';
    const distractors: Choice[] = [];
    if (sig.count < 7) distractors.push(sc(sig.count + 1, kind, 'neighbour-number'));
    if (sig.count > 0) distractors.push(sc(sig.count - 1, kind, 'neighbour-number'));
    if (sig.count > 0) distractors.push(sc(sig.count, kind === '#' ? 'b' : '#', 'other'));
    else distractors.push(sc(1, 'b', 'neighbour-number'));
    return choiceQ(ctx, {
      id: `circle:count:${keyStr}`,
      prompt: `How many sharps or flats in ${kl(k)} major?`,
      hint: 'Count steps round the circle from C: clockwise for sharps, counter-clockwise for flats.',
      label: `the signature of ${kl(k)}`,
      answer: sc(sig.count, sig.kind),
      distractors,
      fillers: [sc(2, '#'), sc(3, 'b'), sc(4, '#')],
      explain: (picked, c) => `${mixLine(c)}${kl(k)} major has ${sigText}.`,
    });
  },
};

// ---------------------------------------------------------------- capo

const CAPO_KEYS = ['A', 'Bb', 'B', 'E', 'D', 'C', 'F', 'Eb'];

function halfSteps(fromPc: number, n: number, dir: 1 | -1, flats: boolean): string[] {
  return Array.from({ length: n }, (_, i) => pcl(fromPc + dir * (i + 1), flats));
}

const capoFam: Family = {
  space: (rung) => (rung === 1 ? { form: ['s', 'f'], key: CAPO_KEYS, shape: [...OPEN_SHAPE_KEYS] } : { key: CAPO_KEYS, shape: [...OPEN_SHAPE_KEYS] }),
  make: (ctx) => {
    const keyStr = str(ctx.params, 'key');
    const k = K(keyStr);
    const flats = flatsOf(k);
    let shapeStr = str(ctx.params, 'shape');
    let capo = capoBetween(K(shapeStr), k);
    if (capo < 1 || capo > 7) {
      const opts = capoOptions(k, { maxCapo: 7 }).filter((o) => o.capo > 0);
      const o = opts.length ? pickOne(opts, ctx.rng) : { capo: 2, shapeKey: transposeKey(k, -2) };
      capo = o.capo;
      shapeStr = keyName(o.shapeKey);
      ctx.params = { ...ctx.params, shape: shapeStr };
    }
    const shapeKey = K(shapeStr);
    const songPc = noteToPc(numberingTonic(k));
    const sharpKey = scaleNotes(k, 'major').some((x) => x.note.accidental > 0);
    const down = halfSteps(songPc, capo, -1, !sharpKey);
    const walk = `Count down ${capo} from ${kl(k)}: ${down.join(', ')}.`;
    const strip = [{ name: kl(k), num: 'song' }, ...down.map((name, i) => ({ name, num: String(i + 1) }))];
    if (ctx.rung === 2) {
      return wheelQ(ctx, {
        id: `capo:recall:${keyStr}:${capo}`,
        prompt: `Song in ${kl(k)}, capo ${capo}: which shapes?`,
        hint: `Count down ${capo} half step${capo > 1 ? 's' : ''}, one per fret.`,
        label: `${kl(k)} with capo ${capo}`,
        pc: noteToPc(shapeKey.tonic),
        quality: 'none',
        flats: false,
        chord: false,
        strip,
        stripHit: strip.length - 1,
        explain: `${walk} You play ${kl(shapeKey)} shapes.`,
      });
    }
    if (str(ctx.params, 'form') === 's') {
      const shapeChoice = (name: string, tag?: ConfusionTag): Choice => (tag ? wrong(name, name, tag) : { label: name, value: name });
      const distractors: Choice[] = [];
      for (const off of [1, -1]) {
        const s = keyName(shapeKeyFor(k, capo + off));
        if (OPEN_SHAPE_KEYS.includes(s)) distractors.push(shapeChoice(s, 'one-fret-off'));
      }
      const upward = keyName(transposeKey(k, capo));
      if (OPEN_SHAPE_KEYS.includes(upward)) distractors.push(shapeChoice(upward, 'other'));
      return choiceQ(ctx, {
        id: `capo:s:${keyStr}:${capo}`,
        prompt: `Song in ${kl(k)}, capo on ${capo}.`,
        sub: 'Which shapes do you play?',
        hint: `Count down ${capo} half step${capo > 1 ? 's' : ''} from ${kl(k)}, one for each fret.`,
        label: `${kl(k)} with capo ${capo}`,
        answer: shapeChoice(shapeStr),
        distractors,
        fillers: OPEN_SHAPE_KEYS.map((s) => shapeChoice(s)),
        n: 5,
        strip,
        stripHit: strip.length - 1,
        explain: (picked) => {
          if (!picked) return `${walk} The capo raises ${shapeStr} shapes back up to ${kl(k)}.`;
          const sounds = kl(soundingKeyFor(K(picked), capo));
          return `${picked} shapes with capo ${capo} sound in ${sounds}. ${walk} You play ${shapeStr} shapes.`;
        },
      });
    }
    const up = halfSteps(noteToPc(shapeKey.tonic), capo, 1, flats);
    const fc = (f: number, tag?: ConfusionTag): Choice => (tag ? wrong(String(f), String(f), tag) : { label: String(f), value: String(f) });
    const distractors: Choice[] = [];
    if (capo + 1 <= 11) distractors.push(fc(capo + 1, 'one-fret-off'));
    if (capo - 1 >= 1) distractors.push(fc(capo - 1, 'one-fret-off'));
    if (12 - capo !== capo) distractors.push(fc(12 - capo, 'other'));
    return choiceQ(ctx, {
      id: `capo:f:${keyStr}:${shapeStr}`,
      prompt: `Song in ${kl(k)}, with ${shapeStr} shapes.`,
      sub: 'Capo on which fret?',
      hint: `Count up from ${shapeStr} to ${kl(k)}, one fret for each half step.`,
      label: `${shapeStr} shapes for ${kl(k)}`,
      answer: fc(capo),
      distractors,
      fillers: range(1, 7).map((f) => fc(f)),
      view: 'number',
      strip: [{ name: shapeStr, num: 'shape' }, ...up.map((name, i) => ({ name, num: String(i + 1) }))],
      stripHit: capo,
      explain: (picked) => {
        const walkUp = `From ${shapeStr} up to ${kl(k)}: ${up.join(', ')}. That's ${capo} half step${capo > 1 ? 's' : ''}.`;
        if (!picked) return walkUp;
        return `${shapeStr} shapes with capo ${picked} sound in ${kl(soundingKeyFor(shapeKey, Number(picked)))}. ${walkUp}`;
      },
    });
  },
};

const transposeFam: Family = {
  space: () => ({ from: OPEN5, to: ['A', 'D', 'E', 'G', 'C', 'F', 'Bb', 'B'], number: ['4', '5', '6m', '2m'] }),
  make: (ctx) => {
    const from = str(ctx.params, 'from');
    let to = str(ctx.params, 'to');
    if (to === from) {
      to = from === 'G' ? 'A' : 'G';
      ctx.params = { ...ctx.params, to };
    }
    const kf = K(from);
    const kt = K(to);
    const n = str(ctx.params, 'number');
    const before = chordIn(n, kf);
    const after = chordIn(n, kt);
    const why = `${cl(before)} is the ${n} in ${kl(kf)}. The ${n} in ${kl(kt)} is ${cl(after)}.`;
    if (ctx.rung === 2) {
      return wheelQ(ctx, {
        id: `transpose:recall:${from}:${to}:${n}`,
        prompt: `${kl(kf)} to ${kl(kt)}: ${cl(before)} becomes?`,
        hint: `Number it in ${kl(kf)} first.`,
        label: `${cl(before)} from ${kl(kf)} to ${kl(kt)}`,
        pc: noteToPc(after.root),
        quality: wheelQuality(after),
        flats: flatsOf(kt),
        chord: true,
        spell: keySpell(kt),
        strip: keyStrip(kt),
        stripHit: parseNumber(n)!.degree - 1,
        explain: why,
      });
    }
    return choiceQ(ctx, {
      id: `transpose:${from}:${to}:${n}`,
      prompt: `Song moves from ${kl(kf)} to ${kl(kt)}.`,
      sub: `${cl(before)} becomes?`,
      hint: `What number is ${cl(before)} in ${kl(kf)}?`,
      label: `${cl(before)} from ${kl(kf)} to ${kl(kt)}`,
      answer: { label: cl(after), value: ca(after) },
      distractors: [...numberChordMixups(kt, n).slice(0, 2), wrong(cl(before), ca(before), 'other'), halfStepChord(after, flatsOf(kt))],
      strip: keyStrip(kt),
      stripHit: parseNumber(n)!.degree - 1,
      explain: (picked, c) => `${mixLine(c)}${why}`,
    });
  },
};

// ---------------------------------------------------------------- octaves and intervals

const octaveFam: Family = {
  space: (rung) => (rung === 1 ? { string: [0, 1], fret: range(1, 10) } : { note: NOTE_NAMES }),
  make: (ctx) => {
    if (ctx.rung === 3) return fretNotes([0, 1, 2, 3, 4, 5]).make(ctx);
    const root = spot(num(ctx.params, 'string'), num(ctx.params, 'fret'));
    const pc = fretPc(root.string, root.fret);
    const answer = octaveUp(root);
    const crosses = root.string + 2 >= 4;
    const rule = crosses ? 'Two strings up and three frets up, because the jump crosses the B string.' : 'Two strings up, two frets up.';
    return choiceQ(ctx, {
      id: `octave:${root.string}:${root.fret}`,
      prompt: `${pcLabel(pc)} at ${spotLabel(root)}. Where's the octave two strings up?`,
      hint: 'Two strings up, two frets up. Watch for the B string.',
      label: `the octave of ${pcLabel(pc)} from the ${stringName(root.string)}`,
      answer: spotChoice(answer),
      distractors: octaveMixups(root),
      view: 'fret',
      frets: { strings: [root.string, root.string + 1, root.string + 2], from: Math.max(0, root.fret - 1), to: root.fret + 5 },
      show: [root],
      explain: (picked, c) => `${mixLine(c)}${rule} ${pcLabel(pc)} is again at ${spotLabel(answer)}.`,
    });
  },
};

const INTERVALS: Record<string, { semis: number; name: string; swap: number; tag: ConfusionTag }> = {
  '3': { semis: 4, name: 'major 3rd', swap: 3, tag: 'quality-swap' },
  b3: { semis: 3, name: 'minor 3rd', swap: 4, tag: 'quality-swap' },
  '4': { semis: 5, name: '4th', swap: 6, tag: 'one-fret-off' },
  '5': { semis: 7, name: '5th', swap: 6, tag: 'one-fret-off' },
};

const intervalFam: Family = {
  space: () => ({ interval: Object.keys(INTERVALS), string: [0, 1, 2, 3, 4], fret: range(2, 9) }),
  make: (ctx) => {
    const iv = INTERVALS[str(ctx.params, 'interval')]!;
    const root = spot(num(ctx.params, 'string'), num(ctx.params, 'fret'));
    const to = root.string + 1;
    const rootPc = fretPc(root.string, root.fret);
    const targetPc = mod12(rootPc + iv.semis);
    const target = intervalSpot(root, iv.semis, to)!;
    const seam = to === 4;
    const rule = `From the ${stringName(root.string)} to the ${stringName(to)}, the strings are ${seam ? 'a major 3rd (4 frets) apart, the B string seam' : 'a 4th (5 frets) apart'}. A ${iv.name} is ${iv.semis} frets, so move ${target.fret - root.fret >= 0 ? `${target.fret - root.fret} up` : `${root.fret - target.fret} back`}.`;
    // Black-key roots read as flats (B♭, E♭...), or as sharps when flats would
    // need a double flat (F♯ to A, not G♭ to B𝄫); the interval keeps its letter distance.
    const steps = { '3': 2, b3: 2, '4': 3, '5': 4 }[str(ctx.params, 'interval')]!;
    const spellFrom = (flats: boolean) => {
      const r = noteFromPc(rootPc, flats);
      return { root: r, target: spellWithLetter(letterOffset(r.letter, steps), targetPc) };
    };
    const flatSpelling = spellFrom(true);
    const spelled = flatSpelling.target.accidental < -1 ? spellFrom(false) : flatSpelling;
    const rootName = nl(spelled.root);
    const targetName = nl(spelled.target);
    if (ctx.rung === 3) {
      const strings = [to, to + 1].filter((s) => s <= 5);
      const lo = Math.max(0, root.fret - 3);
      const hi = root.fret + 3;
      const targets = positionsOf(targetPc, { strings, minFret: lo, maxFret: hi }).map((x) => spot(x.string, x.fret));
      return boardQ(ctx, {
        id: `interval:board:${str(ctx.params, 'interval')}:${root.string}:${root.fret}`,
        prompt: `Tap every ${targetName}, the ${iv.name} above ${rootName}`,
        sub: `On the next ${strings.length > 1 ? 'two strings' : 'string'} up, frets ${lo} to ${hi}`,
        hint: 'Start from the shape on the next string, then use the octave or the next string over.',
        label: `the ${iv.name} above ${rootName}`,
        targets,
        strings: [root.string, ...strings],
        from: lo,
        to: hi,
        show: [root],
        explain: rule,
      });
    }
    const distractors: Choice[] = [];
    const add = (s: FretSpot | null, tag: ConfusionTag) => {
      if (!s || s.fret < 0 || fretPc(s.string, s.fret) === targetPc) return;
      distractors.push({ ...spotChoice(s), confusion: tag });
    };
    add(seamMiss(root, iv.semis, to), seam ? 'b-string-seam' : 'one-fret-off');
    add(intervalSpot(root, iv.swap, to), iv.tag);
    add(spot(to, target.fret + (iv.swap > iv.semis ? -1 : 1)), 'one-fret-off');
    if (to + 1 <= 5) add(spot(to + 1, target.fret), 'wrong-string');
    add(spot(to, target.fret + 2), 'other');
    return choiceQ(ctx, {
      id: `interval:${str(ctx.params, 'interval')}:${root.string}:${root.fret}`,
      prompt: `Root ${rootName} at ${spotLabel(root)}. Where's the ${iv.name} on the next string up?`,
      hint: seam ? 'Crossing onto the B string: add a fret to the usual shape.' : 'One string up is 5 frets of distance already.',
      label: `the ${iv.name} above ${rootName}`,
      answer: spotChoice(target),
      distractors,
      view: 'fret',
      frets: { strings: [root.string, to, Math.min(5, to + 1)], from: Math.max(0, root.fret - 3), to: root.fret + 4 },
      show: [root],
      explain: (picked, c) => `${mixLine(c, { 'quality-swap': `That is a ${iv.swap === 3 ? 'minor' : 'major'} 3rd, not a ${iv.name}. ` })}${rule} The ${iv.name} is ${targetName} at ${spotLabel(target)}.`,
    });
  },
};

// ---------------------------------------------------------------- triads

function triadChord(root: string, quality: string): Chord {
  const pc = noteToPc(noteFromName(root));
  // Diminished triads are spelled as the 7° of a major key (D♯dim, not E♭dim with a B𝄫).
  const name = quality === 'maj' ? ALL12[pc]! : quality === 'dim' ? NOTE_NAMES[pc]! : MINOR_ROOTS[pc]!;
  return parseChord(name + (quality === 'min' ? 'm' : quality === 'dim' ? 'dim' : ''))!;
}

const topRole = (t: Triad, chord: Chord): TopNote => {
  const pcs = chordPitchClasses(chord);
  const top = t.notes[t.notes.length - 1]!;
  const i = pcs.indexOf(fretPc(top.string, top.fret));
  return i === 0 ? 'root' : i === 1 ? '3' : '5';
};

/** The lowest playable shape of the chord on the set with the named top note, no open strings when possible. */
function findTriad(chord: Chord, set: string, top: TopNote): Triad {
  const all = triads(chord, SETS[set]!, 15).filter((t) => topRole(t, chord) === top);
  return all.find((t) => t.notes.every((n) => n.fret >= 1 && n.fret <= 14)) ?? all[0]!;
}

const roleOf = (chord: Chord, s: FretSpot): string => {
  const i = chordPitchClasses(chord).indexOf(fretPc(s.string, s.fret));
  return i === 0 ? 'R' : i === 1 ? '3' : '5';
};
const triadSpots = (t: Triad, chord: Chord): FretSpot[] => t.notes.map((n) => ({ string: n.string, fret: n.fret, label: roleOf(chord, n) }));
const setLabel = (set: string) => `strings ${set}`;

const triadBuild: Family = {
  space: (rung) => (rung === 1 ? { root: ALL12, quality: ['maj', 'min'] } : { root: ALL12, quality: ['maj', 'min'], tone: ['3', '5'] }),
  make: (ctx) => {
    const chord = triadChord(str(ctx.params, 'root'), str(ctx.params, 'quality'));
    const tones = chordToneNames(chord, 'unicode');
    const ascii = chordToneNames(chord, 'ascii');
    const why = `${cl(chord)}: ${tones.join(', ')}. Stack every other letter from ${tones[0]}; the 3rd is ${chordQuality(chord) === 'major' ? 'four' : 'three'} frets up.`;
    if (ctx.rung === 2) {
      const tone = str(ctx.params, 'tone');
      const i = tone === '3' ? 1 : 2;
      return wheelQ(ctx, {
        id: `triad:recall:${ca(chord)}:${tone}`,
        prompt: `The ${tone === '3' ? '3rd' : '5th'} of ${cl(chord)}?`,
        hint: `Count ${tone === '3' ? 'three' : 'five'} letters from ${tones[0]}, counting it as one.`,
        label: `the ${tone === '3' ? '3rd' : '5th'} of ${cl(chord)}`,
        pc: chordPitchClasses(chord)[i]!,
        quality: 'none',
        flats: tones.some((t) => t.includes('♭')),
        chord: false,
        spell: chordPitchClasses(chord).map((pc, j) => spellWithLetter(letterOffset(chord.root.letter, j * 2), pc)),
        explain: why,
      });
    }
    const asChoice = (notes: string[], asc: string[], tag?: ConfusionTag): Choice => (tag ? wrong(notes.join(' '), asc.join(' '), tag) : { label: notes.join(' '), value: asc.join(' ') });
    const swap = qualitySwap(chord);
    const distractors: Choice[] = [asChoice(chordToneNames(swap, 'unicode'), chordToneNames(swap, 'ascii'), 'quality-swap')];
    const twinAt = ascii.findIndex((t) => t.length > 1);
    if (twinAt >= 0) {
      const twin = enharmonicTwin(noteFromName(ascii[twinAt]!));
      if (twin) distractors.push(asChoice(tones.map((t, i) => (i === twinAt ? nl(twin) : t)), ascii.map((t, i) => (i === twinAt ? na(twin) : t)), 'enharmonic'));
    }
    const root = chord.root;
    const fourth = spellWithLetter(letterOffset(root.letter, 3), noteToPc(root) + 5);
    const sixth = spellWithLetter(letterOffset(root.letter, 5), noteToPc(root) + 9);
    distractors.push(asChoice([tones[0]!, nl(fourth), tones[2]!], [ascii[0]!, na(fourth), ascii[2]!], 'other'));
    distractors.push(asChoice([tones[0]!, tones[1]!, nl(sixth)], [ascii[0]!, ascii[1]!, na(sixth)], 'other'));
    return choiceQ(ctx, {
      id: `triad:spell:${ca(chord)}`,
      prompt: `Which notes make ${cl(chord)}?`,
      hint: 'Stack every other letter: 1, 3, 5.',
      label: `${cl(chord)} spelled`,
      answer: asChoice(tones, ascii),
      distractors,
      explain: (picked, c) => `${mixLine(c)}${why}`,
    });
  },
};

/** Triad-shape questions: name it, name its top note, find its 3rd; tap it; play it. */
function triadShapes(opts: { set: string; qualities: string[]; roots: string[]; forms: string[]; rungs3and4: boolean }): Family {
  return {
    space: (rung) => {
      const base = { root: opts.roots, quality: opts.qualities, top: ['root', '3', '5'], set: [opts.set] };
      return rung === 1 ? { form: opts.forms, ...base } : base;
    },
    make: (ctx) => {
      const chord = triadChord(str(ctx.params, 'root'), str(ctx.params, 'quality'));
      const set = str(ctx.params, 'set');
      const top = str(ctx.params, 'top') as TopNote;
      const t = findTriad(chord, set, top);
      const spots = triadSpots(t, chord);
      const lo = Math.min(...t.notes.map((n) => n.fret));
      const hi = Math.max(...t.notes.map((n) => n.fret));
      const third = spots.find((x) => x.label === '3')!;
      const where = `${cl(chord)} on ${setLabel(set)} with ${TOP_LABEL[top].toLowerCase()} on top`;
      const shapeText = `${where}: ${spots.map((x) => `${STRING_LABELS[x.string]} ${x.fret} (${x.label})`).join(', ')}.`;
      if (ctx.rung === 3) {
        return boardQ(ctx, {
          id: `triad:board:${set}:${ca(chord)}:${top}`,
          prompt: `Tap ${cl(chord)} on ${setLabel(set)}`,
          sub: `${TOP_LABEL[top]} on top`,
          hint: 'Find the top note on the highest string first, then build down.',
          label: where,
          targets: spots.map((x) => spot(x.string, x.fret)),
          strings: SETS[set]!,
          from: Math.max(0, lo - 2),
          to: hi + 2,
          explain: shapeText,
        });
      }
      if (ctx.rung === 4) {
        return playQ(ctx, {
          id: `triad:play:${set}:${ca(chord)}:${top}`,
          prompt: `Play ${cl(chord)} on ${setLabel(set)}`,
          sub: `${TOP_LABEL[top]} on top`,
          hint: 'Find the top note first, then the 3rd.',
          label: where,
          expect: { type: 'chord', name: ca(chord), pcs: chordPitchClasses(chord) },
          help: `Around fret ${lo}. Pick the three notes, then strum them.`,
          explain: shapeText,
        });
      }
      const form = str(ctx.params, 'form');
      if (form === 'third') {
        const sc = (s: number, tag?: ConfusionTag): Choice => (tag ? wrong(`${STRING_LABELS[s]} string`, String(s), tag) : { label: `${STRING_LABELS[s]} string`, value: String(s) });
        return choiceQ(ctx, {
          id: `triad:third:${set}:${ca(chord)}:${top}`,
          prompt: `Where's the 3rd in this ${cl(chord)}?`,
          hint: 'Spell the chord, then look for its middle note.',
          label: `the 3rd of ${cl(chord)}, ${TOP_LABEL[top].toLowerCase()} on top`,
          answer: sc(third.string),
          distractors: SETS[set]!.filter((s) => s !== third.string).map((s) => sc(s, 'wrong-string')),
          show: spots.map((x) => ({ string: x.string, fret: x.fret })),
          frets: { strings: SETS[set]!, from: Math.max(0, lo - 1), to: hi + 1 },
          explain: (picked, c) => `${mixLine(c)}${cl(chord)} is ${chordToneNames(chord).join(', ')}. The 3rd, ${chordToneNames(chord)[1]}, is on the ${STRING_LABELS[third.string]} string at fret ${third.fret}.`,
        });
      }
      if (form === 'top') {
        return choiceQ(ctx, {
          id: `triad:top:${set}:${ca(chord)}:${top}`,
          prompt: `${cl(chord)} on ${setLabel(set)}. Which note is on top?`,
          hint: 'Name the note on the highest string, then find it in the chord.',
          label: where,
          answer: { label: TOP_LABEL[top], value: top },
          distractors: inversionMixups(top),
          n: 3,
          show: spots.map((x) => ({ string: x.string, fret: x.fret })),
          frets: { strings: SETS[set]!, from: Math.max(0, lo - 1), to: hi + 1 },
          explain: (picked, c) => `${mixLine(c)}${shapeText}`,
        });
      }
      const pc = noteToPc(chord.root);
      const isMajor = chordQuality(chord) === 'major';
      const rel = parseChord(isMajor ? `${MINOR_ROOTS[mod12(pc + 9)]}m` : ALL12[mod12(pc + 3)]!)!;
      const slid = { ...chord, root: noteFromPc(pc + 1, chord.root.accidental < 0) };
      return choiceQ(ctx, {
        id: `triad:name:${set}:${ca(chord)}:${top}`,
        prompt: 'Which chord is this?',
        sub: setLabel(set),
        hint: 'Find the 3rd first: it tells you major or minor.',
        label: where,
        answer: { label: cl(chord), value: ca(chord) },
        distractors: [qualitySwapChoice(chord), wrong(cl(slid), ca(slid), 'one-fret-off'), wrong(cl(rel), ca(rel), 'relative-swap')],
        show: spots.map((x) => ({ string: x.string, fret: x.fret })),
        frets: { strings: SETS[set]!, from: Math.max(0, lo - 1), to: hi + 1 },
        explain: (picked, c) => `${mixLine(c)}${shapeText}`,
      });
    },
  };
}

/** The triad of a chord on a string set closest to a fret. */
function triadNear(chord: Chord, strings: number[], around: number): Triad {
  const center = (t: Triad) => t.notes.reduce((s, n) => s + n.fret, 0) / t.notes.length;
  const all = triads(chord, strings, 15).filter((t) => t.notes.every((n) => n.fret >= 1));
  return [...all].sort((a, b) => Math.abs(center(a) - around) - Math.abs(center(b) - around))[0]!;
}

const triadMap: Family = {
  space: (rung) => (rung === 1 || rung === 3 ? { key: OPEN5, number: SIX, around: [5, 8, 10] } : rung === 4 ? { key: OPEN5, around: [5, 8, 10] } : { key: OPEN5 }),
  make: (ctx) => {
    const keyStr = str(ctx.params, 'key');
    const k = K(keyStr);
    if (ctx.rung === 7) return songQ(ctx, keyStr, ['1', '5', '6m', '4'], 70, 'triads on strings 1-2-3');
    const around = num(ctx.params, 'around');
    if (ctx.rung === 4) return changesQ(ctx, keyStr, ['1', '5', '6m', '4'], 70, `Triads on strings 1-2-3 around fret ${around}.`, `triadmap:play:${keyStr}:${around}`);
    const n = str(ctx.params, 'number');
    const chord = chordIn(n, k);
    const t = triadNear(chord, SETS['1-2-3']!, around);
    const lo = Math.min(...t.notes.map((x) => x.fret));
    const why = `It's ${cl(chord)} (${chordToneNames(chord).join(', ')}), the ${n} in ${kl(k)}.`;
    if (ctx.rung === 3) {
      const from = lo;
      const to = Math.min(15, lo + 3);
      const targets: FretSpot[] = [];
      for (const pc of chordPitchClasses(chord)) for (const x of positionsOf(pc, { strings: SETS['1-2-3']!, minFret: from, maxFret: to })) targets.push(spot(x.string, x.fret));
      return boardQ(ctx, {
        id: `triadmap:board:${keyStr}:${n}:${from}`,
        prompt: `In ${kl(k)}, tap every note of the ${n}`,
        sub: `Strings 1-2-3, frets ${from} to ${to}`,
        hint: `Spell the ${n} first, then find its 3rd.`,
        label: `the ${n} in ${kl(k)} around fret ${from}`,
        targets,
        strings: SETS['1-2-3']!,
        from,
        to,
        explain: why,
      });
    }
    return choiceQ(ctx, {
      id: `triadmap:name:${keyStr}:${n}:${lo}`,
      prompt: `In ${kl(k)}, this triad is the`,
      sub: `Strings 1-2-3, around fret ${lo}`,
      hint: 'Name the chord from its notes, then number it in the key.',
      label: `the ${n} in ${kl(k)} as a triad`,
      answer: { label: n, value: n },
      distractors: numberChoiceMixups(n),
      fillers: SIX.map((x) => ({ label: x, value: x })),
      view: 'number',
      show: triadSpots(t, chord),
      frets: { strings: SETS['1-2-3']!, from: Math.max(0, lo - 1), to: lo + 4 },
      strip: keyStrip(k),
      stripHit: parseNumber(n)!.degree - 1,
      explain: (picked, c) => `${mixLine(c)}${why}`,
    });
  },
};

const MOVES = ['1>5', '5>6m', '6m>4', '4>1', '1>4', '4>5'];

const nearestTriad: Family = {
  space: () => ({ key: OPEN5, move: MOVES, around: [5, 8, 10], set: ['1-2-3'] }),
  make: (ctx) => {
    const keyStr = str(ctx.params, 'key');
    const k = K(keyStr);
    const [a, b] = str(ctx.params, 'move').split('>') as [string, string];
    const set = str(ctx.params, 'set');
    const ca_ = chordIn(a, k);
    const cb = chordIn(b, k);
    let around = num(ctx.params, 'around');
    let path = triadPath([ca_, cb], around, SETS[set]!);
    for (const alt of [7, 6, 9, 4, 11]) {
      if (path.length === 2) break;
      around = alt;
      path = triadPath([ca_, cb], around, SETS[set]!);
    }
    if (path.length !== 2) path = [triadNear(ca_, SETS[set]!, around), triadNear(cb, SETS[set]!, around)];
    const [from, to] = path as [Triad, Triad];
    const topOf = (t: Triad) => t.notes[t.notes.length - 1]!;
    const names = chordToneNames(cb, 'unicode');
    const asc = chordToneNames(cb, 'ascii');
    const pcs = chordPitchClasses(cb);
    const topPc = fretPc(topOf(to).string, topOf(to).fret);
    const ti = pcs.indexOf(topPc);
    const fromTop = topOf(from);
    const move = topOf(to).fret - fromTop.fret;
    const moveText = move === 0 ? 'stays on the same fret' : `moves ${Math.abs(move)} fret${Math.abs(move) > 1 ? 's' : ''} ${move > 0 ? 'up' : 'down'}`;
    return choiceQ(ctx, {
      id: `nearest:${set}:${keyStr}:${a}>${b}:${fromTop.fret}`,
      prompt: `From this ${cl(ca_)}, the nearest ${cl(cb)} has which note on top?`,
      sub: `In ${kl(k)}, the ${a} to the ${b}, ${setLabel(set)}`,
      hint: 'Look for a note the two chords share, or one a step away.',
      label: `${a} to ${b} in ${kl(k)}, voice-led`,
      answer: { label: names[ti]!, value: asc[ti]! },
      distractors: names.map((nm, i) => (i === ti ? null : wrong(nm, asc[i]!, 'wrong-inversion'))).filter((x): x is Choice => x !== null),
      n: 3,
      show: triadSpots(from, ca_),
      frets: { strings: SETS[set]!, from: Math.max(0, around - 4), to: around + 4 },
      explain: (picked, c) => `${mixLine(c)}The nearest ${cl(cb)} is ${to.notes.map((x) => `${STRING_LABELS[x.string]} ${x.fret}`).join(', ')}. The top note ${moveText}: ${names[ti]}.`,
    });
  },
};

// ---------------------------------------------------------------- CAGED and positions

const CAGED = ['C', 'A', 'G', 'E', 'D'];
const ROOT_STRING: Record<string, number> = { E: 0, A: 1, C: 1, G: 0, D: 2 };

const cagedFam: Family = {
  space: (rung) => (rung === 1 ? { form: ['name', 'root'], key: OPEN5, shape: CAGED } : { key: OPEN5, shape: CAGED }),
  make: (ctx) => {
    const keyStr = str(ctx.params, 'key');
    const k = K(keyStr);
    const shape = str(ctx.params, 'shape');
    const pos = scalePositions(k, 'major').find((p) => p.shape === shape)!;
    const frets = pos.chord!.frets;
    const spots = frets.map((f, s) => (f === null ? null : spot(s, f))).filter((x): x is FretSpot => x !== null);
    const lo = Math.min(...spots.map((x) => x.fret));
    const hi = Math.max(...spots.map((x) => x.fret));
    const chordName = kl(k);
    const rs = ROOT_STRING[shape]!;
    const rootFret = frets[rs]!;
    const why = `${chordName}, ${shape} shape: ${spots.map((x) => `${STRING_LABELS[x.string]} ${x.fret}`).join(', ')}. The root is on the ${stringName(rs)} at fret ${rootFret}.`;
    if (ctx.rung === 3) {
      return boardQ(ctx, {
        id: `caged:board:${keyStr}:${shape}`,
        prompt: `Tap ${chordName}, ${shape} shape`,
        sub: `Between frets ${Math.max(0, lo - 1)} and ${hi + 1}`,
        hint: `Start from the root on the ${stringName(rs)}.`,
        label: `${chordName} as the ${shape} shape`,
        targets: spots,
        strings: [0, 1, 2, 3, 4, 5],
        from: Math.max(0, lo - 1),
        to: hi + 1,
        explain: why,
      });
    }
    if (str(ctx.params, 'form') === 'root') {
      const fc = (f: number, tag?: ConfusionTag): Choice => (tag ? wrong(String(f), String(f), tag) : { label: String(f), value: String(f) });
      const otherString = rs === 0 ? 1 : 0;
      const otherFret = positionsOf(noteToPc(k.tonic), { strings: [otherString], minFret: Math.max(0, rootFret - 5), maxFret: rootFret + 5 })[0]?.fret;
      const distractors = [fc(rootFret + 1, 'one-fret-off'), ...(rootFret > 0 ? [fc(rootFret - 1, 'one-fret-off')] : [])];
      if (otherFret !== undefined && otherFret !== rootFret) distractors.push(fc(otherFret, 'wrong-string'));
      distractors.push(fc(rootFret + 2, 'other'));
      return choiceQ(ctx, {
        id: `caged:root:${keyStr}:${shape}`,
        prompt: `${chordName} with the ${shape} shape: which fret is the root on the ${stringName(rs)}?`,
        hint: `The ${shape} shape's root sits on the ${stringName(rs)}. Find ${chordName} there.`,
        label: `the root of ${chordName}, ${shape} shape`,
        answer: fc(rootFret),
        distractors,
        view: 'number',
        explain: (picked, c) => `${mixLine(c)}${why}`,
      });
    }
    const i = CAGED.indexOf(shape);
    const neighbours = new Set([CAGED[(i + 1) % 5], CAGED[(i + 4) % 5]]);
    return choiceQ(ctx, {
      id: `caged:name:${keyStr}:${shape}`,
      prompt: `Which CAGED shape is this ${chordName}?`,
      hint: 'Find the root, then picture the open chord the shape comes from.',
      label: `${chordName} as the ${shape} shape`,
      answer: { label: `${shape} shape`, value: shape },
      distractors: CAGED.filter((s) => s !== shape).map((s) => wrong(`${s} shape`, s, neighbours.has(s) ? 'neighbour-number' : 'other')),
      n: 5,
      show: spots,
      frets: { strings: [0, 1, 2, 3, 4, 5], from: Math.max(0, lo - 1), to: hi + 1 },
      explain: (picked, c) => `${mixLine(c)}${why} Up the neck the shapes go C, A, G, E, D.`,
    });
  },
};

/** Spot choices around a scale note: a fret off (tagged by whether that's another scale note) and a neighbour string. */
function scaleSpotMixups(target: FretSpot, inScale: (s: FretSpot) => boolean, lo: number, hi: number): Choice[] {
  const pc = fretPc(target.string, target.fret);
  const out: Choice[] = [];
  const add = (s: FretSpot, tag: ConfusionTag) => {
    if (s.fret < 0 || s.string < 0 || s.string > 5 || fretPc(s.string, s.fret) === pc) return;
    if (s.fret < lo - 1 || s.fret > hi + 1) return;
    out.push({ ...spotChoice(s), confusion: tag });
  };
  for (const d of [1, -1, 2, -2]) {
    const s = spot(target.string, target.fret + d);
    add(s, inScale(s) ? 'neighbour-number' : 'one-fret-off');
  }
  for (const ds of [-1, 1]) add(spot(target.string + ds, target.fret), 'wrong-string');
  return out;
}

const pentFromTriads: Family = {
  space: () => ({ key: OPEN5, top: ['root', '3', '5'], degree: [2, 6] }),
  make: (ctx) => {
    const keyStr = str(ctx.params, 'key');
    const k = K(keyStr);
    const chord = chordIn('1', k);
    const t = findTriad(chord, '1-2-3', str(ctx.params, 'top') as TopNote);
    const lo = Math.min(...t.notes.map((n) => n.fret));
    const hi = Math.max(...t.notes.map((n) => n.fret));
    const dots = scaleMap(k, 'majorPentatonic', 17).filter((d) => d.string >= 3 && d.fret >= lo - 2 && d.fret <= hi + 2);
    let deg = num(ctx.params, 'degree');
    let found = dots.filter((d) => d.degree === deg);
    if (!found.length) {
      deg = deg === 2 ? 6 : 2;
      found = dots.filter((d) => d.degree === deg);
      ctx.params = { ...ctx.params, degree: deg };
    }
    const target = [...found].sort((a, b) => b.string - a.string || a.fret - b.fret)[0]!;
    const inScale = (s: FretSpot) => dots.some((d) => d.string === s.string && d.fret === s.fret);
    const name = nl(degreeNote(k, deg));
    return choiceQ(ctx, {
      id: `pent:triad:${keyStr}:${str(ctx.params, 'top')}:${deg}`,
      prompt: `Around this ${kl(k)} triad, where's the ${deg}?`,
      sub: `The pentatonic is the triad plus the 2 and the 6`,
      hint: deg === 2 ? 'The 2 sits two frets above the 1.' : 'The 6 sits two frets above the 5.',
      label: `the ${deg} around the ${kl(k)} triad`,
      answer: spotChoice(spot(target.string, target.fret)),
      distractors: scaleSpotMixups(spot(target.string, target.fret), inScale, lo - 2, hi + 2),
      view: 'fret',
      show: triadSpots(t, chord),
      frets: { strings: [3, 4, 5], from: Math.max(0, lo - 2), to: hi + 2 },
      explain: (picked, c) => `${mixLine(c)}The ${deg} of ${kl(k)} is ${name}, here at ${spotLabel(target)}. The ${deg === 2 ? '1' : '5'} it sits next to is in the triad.`,
    });
  },
};

type PosType = 'majorPentatonic' | 'minorPentatonic' | 'major';
const POS_DEGREES: Record<PosType, number[]> = { majorPentatonic: [1, 2, 3, 5, 6], minorPentatonic: [6, 1, 2, 3, 5], major: [1, 2, 3, 4, 5, 6, 7] };
const POS_NAME: Record<PosType, string> = { majorPentatonic: 'major pentatonic', minorPentatonic: 'minor pentatonic', major: 'major scale' };

function positionsFam(type: PosType): Family {
  return {
    space: (rung) => (rung === 1 ? { key: OPEN5, pos: range(0, 4), degree: POS_DEGREES[type] } : { key: OPEN5, pos: range(0, 4) }),
    make: (ctx) => {
      const keyStr = str(ctx.params, 'key');
      const k = K(keyStr);
      const pos = scalePositions(k, type)[num(ctx.params, 'pos')]!;
      const scaleName = type === 'minorPentatonic' ? `${nl(degreeNote(k, 6))} minor pentatonic (the 6m of ${kl(k)})` : `${kl(k)} ${POS_NAME[type]}`;
      const place = `frets ${pos.lo} to ${pos.hi}`;
      const ordered = [...pos.dots].sort((a, b) => fretMidi(a.string, a.fret) - fretMidi(b.string, b.fret));
      if (ctx.rung === 3) {
        return boardQ(ctx, {
          id: `pos:board:${type}:${keyStr}:${pos.lo}`,
          prompt: `Tap every note of ${scaleName}`,
          sub: place,
          hint: pos.chord ? `It's built around the ${pos.chord.label}. Find the chord, then the notes between.` : 'Find the home notes first.',
          label: `${scaleName}, ${place}`,
          targets: pos.dots.map((d) => spot(d.string, d.fret)),
          strings: [0, 1, 2, 3, 4, 5],
          from: pos.lo,
          to: pos.hi,
          explain: `${scaleName}, ${place}: ${pos.dots.length} notes around the ${pos.chord?.label ?? 'chord shape'}.`,
        });
      }
      if (ctx.rung === 4) {
        return playQ(ctx, {
          id: `pos:play:${type}:${keyStr}:${pos.lo}`,
          prompt: `Play ${scaleName}, ${place}`,
          sub: 'Up and back down, 8th notes',
          hint: pos.chord ? `Hold the ${pos.chord.label} in mind as you go.` : 'Start on the lowest home note.',
          label: `${scaleName}, ${place}`,
          expect: { type: 'notes', pcs: [...ordered, ...ordered.slice(0, -1).reverse()].map((d) => fretPc(d.string, d.fret)) },
          help: '8th notes to the click, every note on the beat.',
          explain: `${scaleName}, ${place}, low to high: ${ordered.map((d) => d.degree).join(' ')}.`,
        });
      }
      let deg = num(ctx.params, 'degree');
      let found = pos.dots.filter((d) => d.degree === deg);
      if (!found.length) {
        deg = pos.dots[0]!.degree;
        found = pos.dots.filter((d) => d.degree === deg);
        ctx.params = { ...ctx.params, degree: deg };
      }
      const target = [...found].sort((a, b) => b.string - a.string || a.fret - b.fret)[0]!;
      const inScale = (s: FretSpot) => pos.dots.some((d) => d.string === s.string && d.fret === s.fret);
      return choiceQ(ctx, {
        id: `pos:find:${type}:${keyStr}:${pos.lo}:${deg}`,
        prompt: `${scaleName}, ${place}: where's a ${deg}${type === 'minorPentatonic' ? ` (numbered in ${kl(k)})` : ''}?`,
        hint: pos.chord ? `Use the ${pos.chord.label}: its notes are the 1, 3 and 5.` : 'Find a home note, then count up the scale.',
        label: `the ${deg} in ${scaleName}, ${place}`,
        answer: spotChoice(spot(target.string, target.fret)),
        distractors: scaleSpotMixups(spot(target.string, target.fret), inScale, pos.lo, pos.hi),
        view: 'fret',
        frets: { strings: [0, 1, 2, 3, 4, 5], from: pos.lo, to: pos.hi },
        explain: (picked, c) => `${mixLine(c)}The ${deg} of ${kl(k)} is ${nl(degreeNote(k, deg))}: in this position, at ${found.map((d) => spotLabel(d)).join(' and ')}.`,
      });
    },
  };
}

// ---------------------------------------------------------------- 3rds, 6ths, double-stops, arpeggios, fills

const thirdsSixths: Family = {
  space: () => ({ key: [...OPEN5, 'F', 'Bb'], degree: range(1, 7), interval: ['3', '6'] }),
  make: (ctx) => {
    const keyStr = str(ctx.params, 'key');
    const k = K(keyStr);
    const d = num(ctx.params, 'degree');
    const iv = str(ctx.params, 'interval');
    const steps = iv === '3' ? 2 : 5;
    const up = (x: number) => ((d - 1 + x) % 7) + 1;
    const from = degreeNote(k, d);
    const to = degreeNote(k, up(steps));
    const letters = Array.from({ length: steps + 1 }, (_, i) => nl(degreeNote(k, up(i))));
    const why = `Count ${steps + 1} letters up from ${nl(from)}: ${letters.join(', ')}. A ${iv === '3' ? '3rd' : '6th'} above is ${nl(to)}.`;
    if (ctx.rung === 2) {
      return wheelQ(ctx, {
        id: `ivkey:recall:${keyStr}:${d}:${iv}`,
        prompt: `In ${kl(k)}, a ${iv === '3' ? '3rd' : '6th'} above ${nl(from)}?`,
        hint: `Count ${steps + 1} letters, counting ${nl(from)} as one.`,
        label: `a ${iv === '3' ? '3rd' : '6th'} above ${nl(from)} in ${kl(k)}`,
        pc: noteToPc(to),
        quality: 'none',
        flats: flatsOf(k),
        chord: false,
        spell: keySpell(k),
        explain: why,
      });
    }
    const nc = (n: Note, tag?: ConfusionTag): Choice => (tag ? wrong(nl(n), na(n), tag) : { label: nl(n), value: na(n) });
    return choiceQ(ctx, {
      id: `ivkey:${keyStr}:${d}:${iv}`,
      prompt: `In ${kl(k)}, a ${iv === '3' ? '3rd' : '6th'} above ${nl(from)} is`,
      hint: iv === '3' ? 'Skip one letter.' : 'A 6th up is a 3rd down, an octave higher.',
      label: `a ${iv === '3' ? '3rd' : '6th'} above ${nl(from)} in ${kl(k)}`,
      answer: nc(to),
      distractors: [nc(degreeNote(k, up(steps + 1)), 'neighbour-number'), nc(degreeNote(k, up(steps - 1)), 'neighbour-number'), ...noteMixups(to, flatsOf(k)), nc(degreeNote(k, up(iv === '3' ? 5 : 2)), 'other')],
      explain: (picked, c) => `${offBy(c, 'half step')}${why}`,
    });
  },
};

function doubleStopFam(interval: 'thirds' | 'sixths', keys: string[] = OPEN5): Family {
  const high = interval === 'thirds' ? 4 : 5;
  return {
    space: (rung) => (rung === 1 ? { key: keys, degree: range(1, 7) } : { key: keys }),
    make: (ctx) => {
      const keyStr = str(ctx.params, 'key');
      const k = K(keyStr);
      const all = doubleStops(k, interval, 1, 12);
      const what = interval === 'thirds' ? '3rds on the G and B strings' : '6ths on the G and high E strings';
      if (ctx.rung === 4) {
        const start = Math.max(0, all.findIndex((x) => x.low.degree === 1 && x.low.fret >= 2));
        const ladder = all.slice(start, start + 8);
        return playQ(ctx, {
          id: `dstop:play:${interval}:${keyStr}`,
          prompt: `Play ${kl(k)} in ${what}`,
          sub: 'Up the scale from the 1, then back down',
          hint: interval === 'thirds' ? 'The B string shift: the pair sits on the same fret or one apart.' : 'Mute the B string with the finger on the G string.',
          label: `${kl(k)} in ${interval}`,
          expect: { type: 'notes', pcs: ladder.flatMap((x) => [fretPc(x.low.string, x.low.fret), fretPc(x.high.string, x.high.fret)]) },
          help: 'Low note then high note, in 8ths.',
          explain: `${kl(k)} in ${what}, from fret ${ladder[0]?.low.fret ?? 0}.`,
        });
      }
      let d = num(ctx.params, 'degree');
      let ds = all.find((x) => x.low.degree === d && x.low.fret >= 1);
      if (!ds) {
        ds = all[0]!;
        d = ds.low.degree;
        ctx.params = { ...ctx.params, degree: d };
      }
      const lowPc = fretPc(ds.low.string, ds.low.fret);
      const highPc = fretPc(ds.high.string, ds.high.fret);
      const distractors: Choice[] = [];
      const add = (f: number, s: number, tag: ConfusionTag) => {
        if (f < 0 || fretPc(s, f) === highPc) return;
        distractors.push({ ...spotChoice(spot(s, f)), confusion: tag });
      };
      add(ds.high.fret + 1, high, 'one-fret-off');
      add(ds.high.fret - 1, high, 'one-fret-off');
      if (interval === 'thirds') add(ds.low.fret, high, 'b-string-seam');
      else add(ds.high.fret, 4, 'wrong-string');
      add(ds.high.fret + 2, high, 'other');
      const lowSpot = spot(ds.low.string, ds.low.fret);
      return choiceQ(ctx, {
        id: `dstop:${interval}:${keyStr}:${d}`,
        prompt: `${kl(k)}, ${what}. The low note is ${pcl(lowPc, flatsOf(k))}, the ${d}. Where's the high note?`,
        hint: interval === 'thirds' ? `A 3rd up in the key is the ${((d + 1) % 7) + 1}. On the B string it sits about level with the G string note.` : `A 6th up in the key is the ${((d + 4) % 7) + 1}. Skip the B string.`,
        label: `${interval} from the ${d} in ${kl(k)}`,
        answer: spotChoice(spot(ds.high.string, ds.high.fret)),
        distractors,
        view: 'fret',
        show: [lowSpot],
        frets: { strings: interval === 'thirds' ? [3, 4] : [3, 4, 5], from: Math.max(0, ds.low.fret - 2), to: ds.low.fret + 4 },
        explain: (picked, c) => `${mixLine(c)}A ${interval === 'thirds' ? '3rd' : '6th'} above ${pcl(lowPc, flatsOf(k))} in ${kl(k)} is ${pcl(highPc, flatsOf(k))}, the ${ds!.high.degree}, at ${spotLabel(ds!.high)}.`,
      });
    },
  };
}

const arpeggioFam: Family = {
  space: () => ({ key: OPEN5, number: ['1', '4', '5', '6m', '2m'] }),
  make: (ctx) => {
    const keyStr = str(ctx.params, 'key');
    const k = K(keyStr);
    const n = str(ctx.params, 'number');
    const chord = chordIn(n, k);
    const tones = chordToneNames(chord, 'unicode');
    const asc = chordToneNames(chord, 'ascii');
    if (ctx.rung === 4) {
      const shape = shapesFor(chord)[0];
      const notes = shape ? arpeggioOrder(shape.frets) : [];
      const pcs = notes.length ? notes.map((x) => fretPc(x.string, x.fret)) : chordPitchClasses(chord);
      return playQ(ctx, {
        id: `arp:play:${keyStr}:${n}`,
        prompt: `Pick through the ${n} in ${kl(k)} (${cl(chord)})`,
        sub: 'Root string up to the top, then back down',
        hint: 'Hold the whole chord down and let each note ring.',
        label: `${cl(chord)} as an arpeggio`,
        expect: { type: 'notes', pcs },
        help: shape ? `${shape.kind}: ${shape.frets.map((f) => (f === null ? 'x' : f)).join(' ')}` : undefined,
        explain: `${cl(chord)} is ${tones.join(', ')}.`,
      });
    }
    const tc = (c: Chord, tag?: ConfusionTag): Choice => {
      const label = chordToneNames(c, 'unicode').join(' ');
      const value = chordToneNames(c, 'ascii').join(' ');
      return tag ? wrong(label, value, tag) : { label, value };
    };
    return choiceQ(ctx, {
      id: `arp:${keyStr}:${n}`,
      prompt: `Pick through the ${n} in ${kl(k)}. Which notes ring?`,
      hint: `Name the ${n} chord first, then stack its 1, 3 and 5.`,
      label: `the notes of the ${n} in ${kl(k)}`,
      answer: { label: tones.join(' '), value: asc.join(' ') },
      distractors: [tc(qualitySwap(chord), 'quality-swap'), ...numberMixups(n).map((m) => tc(chordIn(m.number, k), m.confusion))],
      explain: (picked, c) => `${mixLine(c)}The ${n} in ${kl(k)} is ${cl(chord)}: ${tones.join(', ')}.`,
    });
  },
};

const LICK_IDS = LICKS.map((l) => l.id);

const fillsFam: Family = {
  space: (rung) => (rung === 7 ? { key: OPEN5 } : { key: OPEN5, lick: LICK_IDS }),
  make: (ctx) => {
    const keyStr = str(ctx.params, 'key');
    const k = K(keyStr);
    if (ctx.rung === 7) return songQ(ctx, keyStr, ['1', '5', '6m', '4'], 76, 'a fill on triad shapes in each gap, landing on the next chord');
    const lick = LICKS.find((l) => l.id === str(ctx.params, 'lick'))!;
    const degrees = lick.notes.map(([d]) => d);
    const notes = degrees.map((d) => degreeNote(k, d));
    if (ctx.rung === 4) {
      const placed = placeLick(k, lick, 7);
      return playQ(ctx, {
        id: `fill:play:${keyStr}:${lick.id}`,
        prompt: `Play "${lick.name}" in ${kl(k)}`,
        sub: `${degrees.join(' ')} around fret 7`,
        hint: 'Start from a triad shape and land back on one.',
        label: `${lick.name} in ${kl(k)}`,
        expect: { type: 'notes', pcs: placed.map((x) => fretPc(x.string, x.fret)) },
        help: lick.when,
        show: placed.map((x, i) => ({ string: x.string, fret: x.fret, label: String(degrees[i]) })),
        explain: `${lick.name}: ${degrees.join(' ')}, in ${kl(k)} ${notes.map(nl).join(' ')}.`,
      });
    }
    const seq = (ns: Note[]) => ({ label: ns.map(nl).join(' '), value: ns.map(na).join(' ') });
    const variants: Choice[] = [];
    const mid = Math.max(1, Math.floor(degrees.length / 2));
    for (const [i, dir] of [
      [mid, 1],
      [degrees.length - 1, -1],
      [0, 1],
    ] as const) {
      const d2 = degrees.map((d, j) => (j === i ? ((d - 1 + dir + 7) % 7) + 1 : d));
      variants.push({ ...seq(d2.map((d) => degreeNote(k, d))), confusion: 'neighbour-number' });
    }
    const accAt = notes.findIndex((x) => x.accidental !== 0);
    const slipAt = accAt >= 0 ? accAt : 0;
    variants.push({ ...seq(notes.map((x, j) => (j === slipAt ? halfStepSlip(x, flatsOf(k)) : x))), confusion: 'one-fret-off' });
    return choiceQ(ctx, {
      id: `fill:${keyStr}:${lick.id}`,
      prompt: `"${lick.name}" is ${degrees.join(' ')}. In ${kl(k)}, that's`,
      hint: `Spell ${kl(k)} major, then read off the numbers.`,
      label: `${lick.name} in ${kl(k)}`,
      answer: seq(notes),
      distractors: variants,
      strip: keyStrip(k),
      explain: (picked, c) => `${mixLine(c)}In ${kl(k)}, ${degrees.map((d, i) => `${d} is ${nl(notes[i]!)}`).join(', ')}.`,
    });
  },
};

// ---------------------------------------------------------------- chord tones

const SEVENTH: Record<string, string> = { '1': 'maj7', '2m': 'm7', '3m': 'm7', '4': 'maj7', '5': '7', '6m': 'm7' };

const seventhFam: Family = {
  space: () => ({ key: [...OPEN5, 'F', 'Bb'], number: SIX }),
  make: (ctx) => {
    const keyStr = str(ctx.params, 'key');
    const k = K(keyStr);
    const n = str(ctx.params, 'number');
    const deg = parseNumber(n)!.degree;
    const chord: Chord = { root: degreeNote(k, deg), suffix: SEVENTH[n]! };
    const tones = chordToneNames(chord, 'unicode');
    const asc = chordToneNames(chord, 'ascii');
    const why = `In ${kl(k)}, the ${n} with its 7 is ${cl(chord)}: ${tones.join(', ')}. ${chord.suffix === '7' ? 'Only the 5 gets a plain 7.' : chord.suffix === 'maj7' ? 'The 1 and the 4 get a maj7.' : 'The minor chords get a m7.'}`;
    if (ctx.rung === 2) {
      return wheelQ(ctx, {
        id: `seventh:recall:${keyStr}:${n}`,
        prompt: `The 7th of ${cl(chord)}?`,
        hint: `A 3rd above the 5th: skip a letter, kept in the key of ${kl(k)}.`,
        label: `the 7th of ${cl(chord)}`,
        pc: noteToPc(degreeNote(k, ((deg + 5) % 7) + 1)),
        quality: 'none',
        flats: flatsOf(k),
        chord: false,
        spell: keySpell(k),
        explain: why,
      });
    }
    const tc = (c: Chord, tag: ConfusionTag): Choice => wrong(chordToneNames(c, 'unicode').join(' '), chordToneNames(c, 'ascii').join(' '), tag);
    const alts = chord.suffix === '7' ? ['maj7', 'm7'] : chord.suffix === 'maj7' ? ['7', 'm7'] : ['7', 'maj7'];
    return choiceQ(ctx, {
      id: `seventh:${keyStr}:${n}`,
      prompt: `In ${kl(k)}, the ${n} with its 7 (${cl(chord)}): which notes?`,
      hint: 'Stack every other letter from the root, four notes, all in the key.',
      label: `${cl(chord)} spelled`,
      answer: { label: tones.join(' '), value: asc.join(' ') },
      distractors: [...alts.map((s) => tc({ root: chord.root, suffix: s }, 'quality-swap')), tc({ root: chord.root, suffix: chord.suffix.startsWith('m') ? 'm6' : '6' }, 'other')],
      explain: (picked, c) => `${mixLine(c)}${why}`,
    });
  },
};

const aimThirds: Family = {
  space: () => ({ key: [...OPEN5, 'F', 'Bb'], number: SIX }),
  make: (ctx) => {
    const keyStr = str(ctx.params, 'key');
    const k = K(keyStr);
    const n = str(ctx.params, 'number');
    const chord = chordIn(n, k);
    const deg = parseNumber(n)!.degree;
    const third = degreeNote(k, ((deg + 1) % 7) + 1);
    const tones = chordToneNames(chord, 'unicode');
    const why = `The ${n} in ${kl(k)} is ${cl(chord)}: ${tones.join(', ')}. Its 3rd is ${nl(third)}.`;
    if (ctx.rung === 2) {
      return wheelQ(ctx, {
        id: `third:recall:${keyStr}:${n}`,
        prompt: `The 3rd of the ${n} in ${kl(k)}?`,
        hint: 'Skip one letter up from the root, staying in the key.',
        label: `the 3rd of the ${n} in ${kl(k)}`,
        pc: noteToPc(third),
        quality: 'none',
        flats: flatsOf(k),
        chord: false,
        spell: keySpell(k),
        explain: why,
      });
    }
    const nc = (x: Note, tag?: ConfusionTag): Choice => (tag ? wrong(nl(x), na(x), tag) : { label: nl(x), value: na(x) });
    const altered = spellWithLetter(third.letter, noteToPc(third) + (chordQuality(chord) === 'major' ? -1 : 1));
    const twin = enharmonicTwin(third);
    return choiceQ(ctx, {
      id: `third:${keyStr}:${n}`,
      prompt: `The 3rd of the ${n} in ${kl(k)} (${cl(chord)}) is`,
      hint: 'Skip one letter up from the root, staying in the key.',
      label: `the 3rd of the ${n} in ${kl(k)}`,
      answer: nc(third),
      distractors: [nc(altered, 'quality-swap'), ...(twin ? [nc(twin, 'enharmonic')] : []), nc(chord.root, 'other'), nc(degreeNote(k, ((deg + 3) % 7) + 1), 'other')],
      explain: (picked, c) => `${mixLine(c, { 'quality-swap': `${picked} would make it ${chordQuality(chord) === 'major' ? 'minor' : 'major'}. ` })}${why}`,
    });
  },
};

const chordToneNumbers: Family = {
  space: () => ({ key: OPEN5, number: SIX, tone: ['3', '5'] }),
  make: (ctx) => {
    const keyStr = str(ctx.params, 'key');
    const k = K(keyStr);
    const n = str(ctx.params, 'number');
    const tone = str(ctx.params, 'tone');
    const deg = parseNumber(n)!.degree;
    const steps = tone === '3' ? 2 : tone === '5' ? 4 : 6;
    const answer = ((deg - 1 + steps) % 7) + 1;
    const toneName = nl(degreeNote(k, answer));
    const dc = (d: number, tag?: ConfusionTag): Choice => {
      const v = String(((d - 1 + 70) % 7) + 1);
      return tag ? wrong(v, v, tag) : { label: v, value: v };
    };
    const word = tone === '3' ? '3rd' : tone === '5' ? '5th' : '7th';
    return choiceQ(ctx, {
      id: `tonenum:${keyStr}:${n}:${tone}`,
      prompt: `In ${kl(k)}, the ${word} of the ${n} is which number of the key?`,
      sub: `The ${n} is ${cl(chordIn(n, k))}`,
      hint: `Count up from ${deg}: the ${word} is ${steps} numbers up.`,
      label: `the ${word} of the ${n} in ${kl(k)}`,
      answer: dc(answer),
      distractors: [dc(answer + 1, 'neighbour-number'), dc(answer - 1, 'neighbour-number'), dc(deg, 'other')],
      strip: keyStrip(k).map((s, i) => ({ name: s.name, num: String(i + 1) })),
      stripHit: answer - 1,
      explain: (picked, c) => `${mixLine(c)}From ${deg}, count ${steps} up: ${answer}. That's ${toneName}, the ${word} of ${cl(chordIn(n, k))}.`,
    });
  },
};

const chordTonesChanges: Family = {
  space: () => ({ key: OPEN5, number: FOUR, window: [3, 5, 7, 9] }),
  make: (ctx) => {
    const keyStr = str(ctx.params, 'key');
    const k = K(keyStr);
    const n = str(ctx.params, 'number');
    const w = num(ctx.params, 'window');
    const chord = chordIn(n, k);
    const thirdPc = chordPitchClasses(chord)[1]!;
    const thirdName = chordToneNames(chord)[1]!;
    const lo = w;
    let hi = w + 3;
    let found = positionsOf(thirdPc, { strings: [2, 3, 4, 5], minFret: lo, maxFret: hi });
    if (!found.length) {
      hi = w + 4;
      found = positionsOf(thirdPc, { strings: [2, 3, 4, 5], minFret: lo, maxFret: hi });
    }
    const why = `${cl(chord)} is ${chordToneNames(chord).join(', ')}. Its 3rd, ${thirdName}, sits at ${found.map((x) => spotLabel(x)).join(' and ')} in this area.`;
    if (ctx.rung === 3) {
      return boardQ(ctx, {
        id: `ctone:board:${keyStr}:${n}:${w}`,
        prompt: `Tap every ${thirdName}, the 3rd of ${cl(chord)}`,
        sub: `Frets ${lo} to ${hi}, all strings`,
        hint: 'Find the triad of the chord here; its 3rd is one of the three notes.',
        label: `the 3rds of ${cl(chord)}, frets ${lo} to ${hi}`,
        targets: positionsOf(thirdPc, { minFret: lo, maxFret: hi }).map((x) => spot(x.string, x.fret)),
        strings: [0, 1, 2, 3, 4, 5],
        from: lo,
        to: hi,
        explain: why,
      });
    }
    if (ctx.rung === 4) {
      return playQ(ctx, {
        id: `ctone:play:${keyStr}:${n}:${w}`,
        prompt: `Over the ${n} (${cl(chord)}), play its 3rd`,
        sub: `Between frets ${lo} and ${hi}`,
        hint: 'Find the triad first.',
        label: `the 3rd of the ${n} in ${kl(k)}`,
        expect: { type: 'note', pc: thirdPc },
        explain: why,
      });
    }
    const target: FretPosition = [...found].sort((a, b) => b.string - a.string)[0]!;
    const distractors: Choice[] = [];
    const add = (s: FretSpot, tag: ConfusionTag) => {
      if (s.fret < 0 || fretPc(s.string, s.fret) === thirdPc) return;
      distractors.push({ ...spotChoice(s), confusion: tag });
    };
    const major = chordQuality(chord) === 'major';
    add(spot(target.string, target.fret + (major ? -1 : 1)), 'quality-swap');
    add(spot(target.string, target.fret + (major ? 1 : -1)), 'one-fret-off');
    const rootSpot = positionsOf(noteToPc(chord.root), { strings: [2, 3, 4, 5], minFret: lo, maxFret: hi })[0];
    if (rootSpot) add(spot(rootSpot.string, rootSpot.fret), 'other');
    if (target.string > 2) add(spot(target.string - 1, target.fret), 'wrong-string');
    add(spot(target.string, target.fret + 2), 'other');
    return choiceQ(ctx, {
      id: `ctone:${keyStr}:${n}:${w}`,
      prompt: `Over the ${n} (${cl(chord)}), frets ${lo} to ${hi}: where's its 3rd?`,
      hint: 'The 3rd is the middle note of the triad. Move it one fret and the chord changes quality.',
      label: `the 3rd of the ${n} in ${kl(k)}`,
      answer: spotChoice(spot(target.string, target.fret)),
      distractors,
      view: 'fret',
      frets: { strings: [2, 3, 4, 5], from: lo, to: hi },
      explain: (picked, c) => `${mixLine(c, { 'quality-swap': `That fret would make the chord ${major ? 'minor' : 'major'}. ` })}${why}`,
    });
  },
};

const PROGS = ['1-6m-4-5', '1-5-6m-4', '6m-4-1-5', '1-4-6m-5'];

function lineOverChanges(kind: 'thirds' | 'solo'): Family {
  return {
    space: (rung) => (rung === 7 ? { key: OPEN5, prog: PROGS } : kind === 'thirds' ? { key: OPEN5, prog: PROGS, around: [5, 7] } : { key: OPEN5, prog: PROGS, aim: ['root', '3', '5'] }),
    make: (ctx) => {
      const keyStr = str(ctx.params, 'key');
      const k = K(keyStr);
      const numbers = str(ctx.params, 'prog').split('-');
      if (ctx.rung === 7) return songQ(ctx, keyStr, numbers, 80, kind === 'thirds' ? 'land the 3rd of each chord on beat 1' : 'a simple solo that starts each bar on a chord tone');
      const chords = numbers.map((n) => chordIn(n, k));
      const idx = kind === 'thirds' ? 1 : ({ root: 0, '3': 1, '5': 2 } as Record<string, number>)[str(ctx.params, 'aim')]!;
      const pcs = chords.map((c) => chordPitchClasses(c)[idx]!);
      const names = chords.map((c) => chordToneNames(c)[idx]!);
      const where = kind === 'thirds' ? `around fret ${num(ctx.params, 'around')}` : `starting each bar on the ${str(ctx.params, 'aim') === 'root' ? 'root' : `${str(ctx.params, 'aim')}${str(ctx.params, 'aim') === '3' ? 'rd' : 'th'}`}`;
      return playQ(ctx, {
        id: `line:${kind}:${keyStr}:${numbers.join('-')}:${kind === 'thirds' ? num(ctx.params, 'around') : str(ctx.params, 'aim')}`,
        prompt: `${numbers.join(' ')} in ${kl(k)}: ${kind === 'thirds' ? 'land the 3rd on each change' : 'a simple solo'}`,
        sub: `${where}, at 80 BPM`,
        hint: 'Walk toward the next target in the bar before the change.',
        label: `${kind === 'thirds' ? '3rds' : 'a solo'} over ${numbers.join('-')} in ${kl(k)}`,
        expect: { type: 'notes', pcs },
        help: `Targets on beat 1: ${names.join(', ')}.`,
        explain: `Over ${chords.map(cl).join(', ')}, the targets are ${names.join(', ')}.`,
      });
    },
  };
}

// ---------------------------------------------------------------- rhythm

/** A road's strum exercise as a pattern grid, so road styles share the counting questions. */
function roadGrid(skillId: string): { grid: string; label: string } {
  const skill = skillById(skillId);
  if (!skill || skill.exercise.kind !== 'strum') return { grid: 'x...x...x...x...', label: skillId };
  const ex = skill.exercise;
  const cells = Array.from({ length: ex.cycleBeats * 4 }, () => '.');
  const mark: Record<string, string> = { d: 'x', u: 'x', x: 'm', b: 'b' };
  for (const s of ex.slots) {
    const i = Math.round(s.at * 4);
    if (i >= 0 && i < cells.length) cells[i] = mark[s.kind] ?? 'x';
  }
  return { grid: cells.join(''), label: skill.title };
}

function gridOf(patternId: string): { grid: string; label: string } {
  if (patternId.startsWith('road:')) return roadGrid(patternId.slice(5));
  const p = patternById(patternId);
  return p ? { grid: p.grid, label: p.label } : { grid: 'x...x...x...x...', label: patternId };
}

const SUBS = ['', ' e', ' &', ' a'];
export const countLabel = (slot: number) => `${Math.floor(slot / 4) + 1}${SUBS[slot % 4]}`;
/** What to count out loud for a grid: as fine as its hits go, quarters, 8ths or 16ths. */
export function countSub(grid: string): string {
  const hits = hitsOf(grid);
  const beats = Math.max(1, Math.round(grid.length / 4));
  const count = hits.some((i) => i % 2 === 1) ? '1 e & a' : hits.some((i) => i % 4 === 2) ? (beats === 3 ? '1 & 2 & 3 &' : '1 & 2 &') : range(1, beats).join(' ');
  return beats === 3 ? `Count ${count}, three beats a bar` : `Count ${count} out loud`;
}

const hitsOf = (grid: string) => grid.split('').map((c, i) => (c === 'x' || c === 'm' || c === 'b' ? i : -1)).filter((i) => i >= 0);

function rhythmFam(opts: { patterns: string[]; bpms: number[]; extra?: SpaceIn; help?: (p: QuestionParams) => string }): Family {
  return {
    space: (rung) => (rung === 1 ? { pattern: opts.patterns, hit: range(2, 6) } : { pattern: opts.patterns, bpm: opts.bpms, ...(opts.extra ?? {}) }),
    make: (ctx) => {
      const pid = str(ctx.params, 'pattern');
      const { grid, label } = gridOf(pid);
      const hits = hitsOf(grid);
      if (ctx.rung === 4) {
        const bpm = num(ctx.params, 'bpm');
        const extras = Object.keys(opts.extra ?? {})
          .map((k) => `${ctx.params[k]}`)
          .join(':');
        // A thinned click: '2-4' sounds on beats 2 and 4, '1' on beat 1 only.
        const click = ctx.params.click;
        const clickBeats = click === '2-4' ? [1, 3] : click === '1' ? [0] : undefined;
        return playQ(ctx, {
          id: `rhythm:play:${pid}:${bpm}${extras ? `:${extras}` : ''}`,
          prompt: click === '2-4' ? `${label} at ${bpm} BPM, click on 2 and 4` : click === '1' ? `${label} at ${bpm} BPM, click on 1 only` : `${label} at ${bpm} BPM`,
          sub: countSub(grid),
          hint: 'Keep the strumming hand moving even where it misses.',
          label: `${label} at ${bpm}`,
          expect: { type: 'strum', pattern: grid, bpm, bars: 4, ...(clickBeats ? { clickBeats } : {}) },
          help: opts.help?.(ctx.params),
          explain: `${label}: strums on ${hits.map(countLabel).join(', ')}.`,
        });
      }
      const h = ((num(ctx.params, 'hit') - 1) % hits.length) + 1;
      ctx.params = { ...ctx.params, hit: h };
      const slot = hits[h - 1]!;
      const lc = (s: number, tag?: ConfusionTag): Choice => (tag ? wrong(countLabel(s), countLabel(s), tag) : { label: countLabel(s), value: countLabel(s) });
      const distractors: Choice[] = [];
      for (const d of [1, -1, 2, -2]) {
        const s = slot + d;
        if (s >= 0 && s < grid.length) distractors.push(lc(s, Math.abs(d) === 1 ? 'one-fret-off' : 'other'));
      }
      return choiceQ(ctx, {
        id: `rhythm:count:${pid}:${h}`,
        prompt: `${label}: strum ${h} lands on`,
        sub: grid,
        hint: 'Say 1 e & a under the pattern, one syllable a slot.',
        label: `strum ${h} of ${label}`,
        answer: lc(slot),
        distractors,
        strip: hits.slice(0, h).map((s, i) => ({ name: countLabel(s), num: String(i + 1) })),
        stripHit: h - 1,
        explain: (picked, c) => `${offBy(c, 'slot')}Count it: ${hits
          .slice(0, h)
          .map(countLabel)
          .join(', ')}. Strum ${h} is on ${countLabel(slot)}.`,
      });
    },
  };
}

const formBars: Family = {
  space: () => ({ form: ['total', 'left'], len: [4, 8], reps: [2, 3, 4], tail: [0, 2, 4], bar: range(2, 7) }),
  make: (ctx) => {
    const p = ctx.params;
    const nc = (v: number, tag?: ConfusionTag): Choice => (tag ? wrong(String(v), String(v), tag) : { label: String(v), value: String(v) });
    if (str(p, 'form') === 'total') {
      const len = num(p, 'len');
      const reps = num(p, 'reps');
      const tail = num(p, 'tail');
      const total = len * reps + tail;
      return choiceQ(ctx, {
        id: `form:total:${len}:${reps}:${tail}`,
        prompt: `A ${len}-bar line played ${reps} times${tail ? `, then a ${tail}-bar tag` : ''}. How many bars?`,
        hint: 'Multiply the line by the repeats, then add the tag.',
        label: `${len} bars × ${reps}${tail ? ` + ${tail}` : ''}`,
        answer: nc(total),
        distractors: [nc(total - len, 'other'), nc(total + len, 'other'), nc(total - 1, 'one-fret-off'), nc(total + 1, 'one-fret-off')],
        view: 'number',
        explain: (picked, c) => `${offBy(c, 'bar')}${len} × ${reps} = ${len * reps}${tail ? `, plus ${tail} = ${total}` : ''}.`,
      });
    }
    const len = num(p, 'len') * 2;
    const bar = Math.min(num(p, 'bar'), len - 1);
    const left = len - bar;
    return choiceQ(ctx, {
      id: `form:left:${len}:${bar}`,
      prompt: `${len}-bar verse. You're on beat 1 of bar ${bar}. How many bars until the chorus, counting this one?`,
      hint: 'Count bars on beat 1: ONE two three four, TWO two three four.',
      label: `bar ${bar} of ${len}`,
      answer: nc(left + 1),
      distractors: [nc(left, 'one-fret-off'), nc(left + 2, 'one-fret-off'), nc(left - 1 > 0 ? left - 1 : left + 3, 'other')],
      view: 'number',
      explain: (picked, c) => `${offBy(c, 'bar')}Bars ${bar} to ${len} is ${left + 1} bars, this one included.`,
    });
  },
};

const SYMBOLS = [
  { id: 'diamond', sym: '◇', meaning: 'Strum once and let it ring' },
  { id: 'push', sym: '^', meaning: 'Push: change early, on the & before the beat' },
  { id: 'nc', sym: 'N.C.', meaning: 'No chord: everyone stops' },
  { id: 'repeat-bar', sym: '%', meaning: 'Play the last bar again' },
  { id: 'repeat', sym: '‖: :‖', meaning: 'Play the section again' },
  { id: 'hold', sym: '𝄐', meaning: 'Hold until the leader moves on' },
  { id: 'slash', sym: '/', meaning: 'One more beat of the same chord' },
  { id: 'times', sym: 'x2', meaning: 'Play the line twice' },
  { id: 'split', sym: '| G  C |', meaning: 'Two chords in one bar, two beats each' },
  { id: 'accent', sym: '>', meaning: 'A hit: the whole band strikes it together' },
];

const chartSymbols: Family = {
  space: () => ({ form: ['meaning'], symbol: SYMBOLS.map((s) => s.id) }),
  make: (ctx) => {
    const s = SYMBOLS.find((x) => x.id === str(ctx.params, 'symbol'))!;
    const others = shuffleTail(
      SYMBOLS.filter((x) => x.id !== s.id),
      ctx.rng,
    );
    if (str(ctx.params, 'form') === 'symbol') {
      return choiceQ(ctx, {
        id: `chart:symbol:${s.id}`,
        prompt: `Which symbol means: ${s.meaning.toLowerCase()}?`,
        hint: 'Picture the chart line and where the symbol sits over the chord.',
        label: `the symbol for ${s.id}`,
        answer: { label: s.sym, value: s.id },
        distractors: others.map((x) => wrong(x.sym, x.id, 'other')),
        explain: (picked, c) => `${mixLine(c)}${s.sym} means ${s.meaning.toLowerCase()}.`,
      });
    }
    return choiceQ(ctx, {
      id: `chart:meaning:${s.id}`,
      prompt: `On a chart, ${s.sym} means`,
      hint: 'Think of what the band does at that spot.',
      label: `${s.sym} on a chart`,
      answer: { label: s.meaning, value: s.id },
      distractors: others.map((x) => wrong(x.meaning, x.id, 'other')),
      explain: (picked, c) => `${mixLine(c)}${s.sym} means ${s.meaning.toLowerCase()}.`,
    });
  },
};

// ---------------------------------------------------------------- the musical alphabet

/** The notes asked about: the naturals, and the black keys under both names. */
const ALPHA_NOTES = ['C', 'D', 'E', 'F', 'G', 'A', 'B', 'C#', 'Db', 'Eb', 'F#', 'Gb', 'Ab', 'Bb'];
const ALPHA_STEP: Record<string, { semis: number; words: string }> = {
  up: { semis: 1, words: 'one half step above' },
  down: { semis: -1, words: 'one half step below' },
  whole: { semis: 2, words: 'one whole step above' },
};
const NO_GAP = ['E-F', 'B-C'];
const GAP_PAIRS = ['C-D', 'D-E', 'F-G', 'G-A', 'A-B'];

const musicalAlphabet: Family = {
  space: (rung) =>
    rung === 1
      ? { form: ['step', 'twin', 'gap'], dir: ['up', 'down', 'whole'], note: ALPHA_NOTES, twin: ['C#', 'Db', 'D#', 'Eb', 'F#', 'Gb', 'G#', 'Ab', 'A#', 'Bb'], pair: NO_GAP }
      : { dir: ['up', 'down', 'whole'], note: ALPHA_NOTES },
  make: (ctx) => {
    const nc = (x: Note, tag?: ConfusionTag): Choice => (tag ? wrong(nl(x), na(x), tag) : { label: nl(x), value: na(x) });
    const form = ctx.rung === 1 ? str(ctx.params, 'form') : 'step';
    if (form === 'gap') {
      const pair = str(ctx.params, 'pair');
      const lab = (p: string) => p.replace('-', ' and ');
      return choiceQ(ctx, {
        id: `alpha:gap:${pair}`,
        prompt: 'Which pair has no note between them?',
        sub: 'One fret apart on the guitar',
        hint: 'Think of the piano: which white keys have no black key between?',
        label: 'the pair with no note between',
        answer: { label: lab(pair), value: pair },
        distractors: shuffleTail([...GAP_PAIRS], ctx.rng).map((p) => wrong(lab(p), p, 'other')),
        explain: (picked) => `${picked ? `${picked} have a sharp or flat between them. ` : ''}B–C and E–F are next-door neighbors, a half step apart. Every other pair of letters is a whole step apart.`,
      });
    }
    if (form === 'twin') {
      const n = noteFromName(str(ctx.params, 'twin'));
      const twin = enharmonicTwin(n)!;
      // G♭ -> G♯: the other side of the letter (skipped where it would read C♭, F♭, E♯ or B♯).
      const other = { letter: n.letter, accidental: -n.accidental };
      const awkward = ['Cb', 'Fb', 'E#', 'B#'].includes(na(other));
      const nextBlack = noteFromPc(noteToPc(n) + 2, n.accidental < 0);
      return choiceQ(ctx, {
        id: `alpha:twin:${na(n)}`,
        prompt: `Another name for ${nl(n)}?`,
        sub: 'Same fret, other spelling',
        hint: n.accidental > 0 ? `A sharp raises a note. Which letter is one half step above ${n.letter}?` : `A flat lowers a note. Which letter is one half step below ${n.letter}?`,
        label: `the other name for ${nl(n)}`,
        answer: nc(twin),
        distractors: [...(awkward ? [] : [nc(other, 'enharmonic')]), nc({ letter: twin.letter, accidental: 0 }, 'one-fret-off'), nc(nextBlack, 'other')],
        fillers: ['C', 'D', 'E', 'F', 'G', 'A', 'B'].map((x) => nc(noteFromName(x))),
        explain: (picked, c) =>
          `${c?.confusion === 'enharmonic' ? `${picked} is on the other side of ${n.letter}, two half steps away. ` : mixLine(c)}${nl(n)} ${n.accidental > 0 ? `is ${n.letter} raised a half step` : `is ${n.letter} lowered a half step`}, the same fret as ${nl(twin)}.`,
      });
    }
    const n = noteFromName(str(ctx.params, 'note'));
    const step = ALPHA_STEP[str(ctx.params, 'dir')] ?? ALPHA_STEP.up!;
    const flats = step.semis < 0 || n.accidental < 0;
    const at = (semis: number) => noteFromPc(noteToPc(n) + semis, flats);
    const answer = at(step.semis);
    const gapNote = n.letter === 'E' || n.letter === 'B' || (step.semis < 0 && (n.letter === 'F' || n.letter === 'C'));
    const walk = Array.from({ length: Math.abs(step.semis) }, (_, i) => nl(at(Math.sign(step.semis) * (i + 1)))).join(', ');
    const why = `${step.words[0]!.toUpperCase()}${step.words.slice(1)} ${nl(n)} is ${nl(answer)}${Math.abs(step.semis) > 1 ? ` (${walk})` : ''}.${gapNote && n.accidental === 0 ? ' B–C and E–F have no note between them.' : ''}`;
    if (ctx.rung === 2) {
      return wheelQ(ctx, {
        id: `alpha:recall:${str(ctx.params, 'dir')}:${na(n)}`,
        prompt: `${step.words[0]!.toUpperCase()}${step.words.slice(1)} ${nl(n)}?`,
        hint: 'One fret is a half step, two frets a whole step.',
        label: `${step.words} ${nl(n)}`,
        pc: noteToPc(answer),
        quality: 'none',
        flats,
        chord: false,
        explain: why,
      });
    }
    const off = step.semis === 2 ? [1, 3] : [step.semis * 2, -step.semis];
    return choiceQ(ctx, {
      id: `alpha:${str(ctx.params, 'dir')}:${na(n)}`,
      prompt: `${step.words[0]!.toUpperCase()}${step.words.slice(1)} ${nl(n)}?`,
      hint: 'One fret is a half step, two frets a whole step. Watch B–C and E–F.',
      label: `${step.words} ${nl(n)}`,
      answer: nc(answer),
      distractors: [nc(at(off[0]!), 'one-fret-off'), nc(at(off[1]!), 'other'), nc(at(step.semis + Math.sign(step.semis) * 2), 'other')].filter((c) => noteToPc(noteFromName(c.value)) !== noteToPc(answer)),
      fillers: ['C', 'D', 'E', 'F', 'G', 'A', 'B'].map((x) => nc(noteFromName(x))),
      explain: (picked, c) => `${c?.confusion === 'one-fret-off' ? 'One half step off. ' : ''}${why}`,
    });
  },
};

// ---------------------------------------------------------------- time signatures

const METERS: Record<string, { beats: number; eighths: number; feel: string; counts: string[]; accent: string }> = {
  '4/4': { beats: 4, eighths: 8, feel: 'Four even beats: the default for most worship songs', counts: ['1 2 3 4', '1 & 2 & 3 & 4 &'], accent: '1 and 3' },
  '3/4': { beats: 3, eighths: 6, feel: 'A waltz: one strong beat, then two light ones', counts: ['1 2 3', '1 & 2 & 3 &'], accent: '1, 3 and 5' },
  '6/8': { beats: 2, eighths: 6, feel: 'Two big swaying beats, each split in three', counts: ['1-la-li 2-la-li', '1 2 3 4 5 6, leaning on 1 and 4'], accent: '1 and 4' },
};
const METER_IDS = Object.keys(METERS);

const timeSignatures: Family = {
  space: () => ({ form: ['beats', 'eighths', 'count', 'feel'], meter: METER_IDS, count: [0, 1] }),
  make: (ctx) => {
    const id = str(ctx.params, 'meter');
    const m = METERS[id] ?? METERS['4/4']!;
    const form = str(ctx.params, 'form');
    const sig = (x: string, tag?: ConfusionTag): Choice => (tag ? wrong(x, x, tag) : { label: x, value: x });
    // 3/4 and 6/8 both hold six 8ths: the classic mix-up.
    const twin = id === '6/8' ? '3/4' : id === '3/4' ? '6/8' : '2/4';
    const meterChoices = [sig(twin, 'other'), ...METER_IDS.filter((x) => x !== id && x !== twin).map((x) => sig(x, 'other')), sig('2/4', 'other')];
    const how = `${id}: ${m.feel.toLowerCase()}. Count ${m.counts[0]}.`;
    if (form === 'beats' || form === 'eighths') {
      const v = form === 'beats' ? m.beats : m.eighths;
      const nv = (x: number, tag?: ConfusionTag): Choice => (tag ? wrong(String(x), String(x), tag) : { label: String(x), value: String(x) });
      const wrongs = form === 'beats' ? [nv(id === '6/8' ? 6 : id === '3/4' ? 2 : 3, 'other'), nv(v + 1, 'one-fret-off'), nv(Math.max(1, v - 1), 'one-fret-off')] : [nv(v === 6 ? 8 : 6, 'other'), nv(v / 2, 'other'), nv(v + 2, 'other')];
      return choiceQ(ctx, {
        id: `meter:${form}:${id}`,
        prompt: form === 'beats' ? `How many big beats in a bar of ${id}?` : `How many 8th notes fit in a bar of ${id}?`,
        sub: form === 'beats' ? 'The beats you tap your foot to' : 'Count them all, light ones too',
        hint: form === 'beats' ? '6/8 groups its 8ths in threes.' : 'The bottom number says what one count is: 4 a quarter note, 8 an 8th.',
        label: `${form === 'beats' ? 'big beats' : '8ths'} in ${id}`,
        answer: nv(v),
        distractors: wrongs.filter((c) => c.value !== String(v)),
        view: 'number',
        explain: (picked) =>
          `${picked === '6' && form === 'beats' && id === '6/8' ? 'Six 8ths, but felt as two big beats. ' : ''}${id === '6/8' || id === '3/4' ? '3/4 and 6/8 both hold six 8ths: 3/4 groups them in twos (three beats), 6/8 in threes (two big beats). ' : ''}${how}`,
      });
    }
    if (form === 'count') {
      const count = m.counts[num(ctx.params, 'count') % m.counts.length]!;
      return choiceQ(ctx, {
        id: `meter:count:${id}:${num(ctx.params, 'count')}`,
        prompt: `Which time signature counts “${count}”?`,
        sub: 'One bar',
        hint: 'Count the big beats first, then how each one splits.',
        label: `the count ${count}`,
        answer: sig(id),
        distractors: meterChoices,
        explain: (picked) => `${picked ? `${picked} counts ${METERS[picked]?.counts[0] ?? '1 2'}. ` : ''}${how}`,
      });
    }
    if (form === 'accent') {
      const ac = (x: string, tag?: ConfusionTag): Choice => (tag ? wrong(`The ${x}`, x, tag) : { label: `The ${x}`, value: x });
      const target = id === '4/4' ? '6/8' : id;
      const mm = METERS[target]!;
      ctx.params = { ...ctx.params, meter: target };
      return choiceQ(ctx, {
        id: `meter:accent:${target}`,
        prompt: `Counting 8ths in ${target} (1 to ${mm.eighths}), which ones lean?`,
        sub: 'The strong 8ths',
        hint: target === '6/8' ? 'Two big beats, three 8ths each.' : 'Three beats, two 8ths each.',
        label: `the accents in ${target}`,
        answer: ac(mm.accent),
        distractors: [ac(target === '6/8' ? '1, 3 and 5' : '1 and 4', 'other'), ac('1 only', 'other'), ac('2 and 4', 'other')],
        explain: (picked) => `${picked ? `${picked} is not it. ` : ''}In ${target} the 8ths ${target === '6/8' ? 'group in threes: 1 2 3, 4 5 6, so 1 and 4 lean' : 'group in twos: 1 2, 3 4, 5 6, so 1, 3 and 5 lean'}.`,
      });
    }
    return choiceQ(ctx, {
      id: `meter:feel:${id}`,
      prompt: `${m.feel}. Which time signature?`,
      hint: 'Tap the big beats: four, three, or two that sway.',
      label: `the feel of ${id}`,
      answer: sig(id),
      distractors: meterChoices,
      explain: (picked) => `${picked ? `${picked} feels like this: ${METERS[picked]?.feel.toLowerCase() ?? 'two even beats'}. ` : ''}${how}`,
    });
  },
};

// ---------------------------------------------------------------- charts and leading

/**
 * A chart's road map: the line as printed, and the order the band plays it.
 * Each form builds both from the same section names, so the answer is right
 * by construction; the wrong orders are the usual misreadings.
 */
interface RoadMap {
  chart: string;
  order: string[];
  /** Misreadings: an order and why it's wrong. */
  misreads: { order: string[]; why: string }[];
  rule: string;
}

const CHART_NAMES: Record<string, string[][]> = {
  endings: [
    ['Verse', 'Pre-chorus', 'Turnaround', 'Chorus'],
    ['Intro', 'Verse', 'Link', 'Chorus'],
    ['Verse', 'Chorus', 'Turnaround', 'Bridge'],
  ],
  times: [
    ['Verse', 'Chorus', 'Bridge'],
    ['Bridge', 'Build', 'Chorus'],
    ['Chorus', 'Turnaround', 'Ending'],
  ],
  'ds-coda': [
    ['Intro', 'Verse', 'Chorus', 'Bridge', 'Ending'],
    ['Intro', 'Verse', 'Chorus', 'Interlude', 'Tag'],
    ['Intro', 'Verse', 'Chorus', 'Instrumental', 'Outro'],
  ],
  'dc-fine': [
    ['Verse', 'Chorus', 'Bridge'],
    ['Chorus', 'Verse', 'Bridge'],
    ['Intro', 'Chorus', 'Interlude'],
  ],
  'dc-coda': [
    ['Verse', 'Chorus', 'Bridge', 'Tag'],
    ['Verse', 'Chorus', 'Interlude', 'Ending'],
    ['Intro', 'Chorus', 'Bridge', 'Outro'],
  ],
};

function roadMap(form: string, names: string[], times: number): RoadMap {
  const [a, b, c, d, e] = names as [string, string, string, string, string];
  if (form === 'endings') {
    return {
      chart: `‖: ${a} | ${b} | 1. ${c} :‖ 2. ${d}`,
      order: [a, b, c, a, b, d],
      misreads: [
        { order: [a, b, c, d], why: 'That skips the repeat sign.' },
        { order: [a, b, c, a, b, c, d], why: 'That plays the 1st ending again: the second time through, skip it and go to the 2nd ending.' },
        { order: [a, b, d, a, b, c], why: 'That swaps the endings: the 1st ending comes the first time.' },
      ],
      rule: 'The 1st ending is for the first time through. The second time, skip it and play the 2nd ending.',
    };
  }
  if (form === 'times') {
    const loop = (n: number) => Array.from({ length: n }, () => [a, b]).flat();
    return {
      chart: `‖: ${a} | ${b} :‖ ×${times} | ${c}`,
      order: [...loop(times), c],
      misreads: [
        { order: [...loop(times + 1), c], why: `That plays it ${times + 1} times: ×${times} means ${times} times in all.` },
        ...(times > 2 ? [{ order: [...loop(times - 1), c], why: `That plays it ${times - 1} times: ×${times} means ${times} times in all, the first one included.` }] : []),
        { order: [...Array.from({ length: times }, () => a), ...Array.from({ length: times }, () => b), c], why: 'That repeats each section on its own. The repeat covers the whole line.' },
        { order: [a, b, c], why: 'That skips the repeat sign.' },
      ],
      rule: `×${times} on a repeat means ${times} times in all, the first time included.`,
    };
  }
  if (form === 'ds-coda') {
    return {
      chart: `${a} | 𝄋 ${b} | ${c} (To Coda) | ${d} | D.S. al Coda | 𝄌 ${e}`,
      order: [a, b, c, d, b, c, e],
      misreads: [
        { order: [a, b, c, d, a, b, c, e], why: `That goes back to the top. D.S. goes back to the sign 𝄋, at ${b}; D.C. would be the top.` },
        { order: [a, b, c, d, b, c, d, e], why: `That misses the jump: on the way back, "To Coda" after ${c} sends you straight to the coda.` },
        { order: [a, b, c, e], why: 'That takes "To Coda" the first time. The jump only counts after the D.S.' },
      ],
      rule: 'D.S. al Coda: back to the sign 𝄋, play to "To Coda", then jump to the coda 𝄌.',
    };
  }
  if (form === 'dc-fine') {
    return {
      chart: `${a} | ${b} (Fine) | ${c} | D.C. al Fine`,
      order: [a, b, c, a, b],
      misreads: [
        { order: [a, b, c, a, b, c], why: 'That runs past Fine. On the way back, the song ends at Fine.' },
        { order: [a, b], why: 'That stops at Fine the first time. Fine only counts after the D.C.' },
        { order: [a, b, c, b], why: 'That goes back to the second section. D.C. means the very top.' },
      ],
      rule: 'D.C. al Fine: back to the very top, and end at Fine.',
    };
  }
  // D.C. al Coda: the transfer form, never drilled.
  return {
    chart: `${a} | ${b} (To Coda) | ${c} | D.C. al Coda | 𝄌 ${d}`,
    order: [a, b, c, a, b, d],
    misreads: [
      { order: [a, b, c, a, b, c, d], why: `That misses the jump: on the way back, "To Coda" after ${b} sends you to the coda.` },
      { order: [a, b, d], why: 'That takes "To Coda" the first time. The jump only counts after the D.C.' },
      { order: [a, b, c, d], why: 'That skips the D.C.: go back to the top first.' },
    ],
    rule: 'D.C. al Coda: back to the very top, play to "To Coda", then jump to the coda 𝄌.',
  };
}

const chartRepeats: Family = {
  space: () => ({ form: ['endings', 'times', 'ds-coda', 'dc-fine'], set: [0, 1, 2], times: [2, 3] }),
  make: (ctx) => {
    const form = str(ctx.params, 'form');
    const sets = CHART_NAMES[form] ?? CHART_NAMES.endings!;
    const set = num(ctx.params, 'set') % sets.length;
    const times = num(ctx.params, 'times');
    const m = roadMap(form, sets[set]!, times);
    const show = (o: string[]) => o.join(', ');
    return choiceQ(ctx, {
      id: `chart:road:${form}:${set}${form === 'times' ? `:${times}` : ''}`,
      prompt: 'Which order does the band play?',
      sub: m.chart,
      hint: 'Trace it with a finger, and take each jump only when the chart says.',
      label: `the order of ${m.chart}`,
      answer: { label: show(m.order), value: m.order.join('>') },
      distractors: m.misreads.map((x) => wrong(show(x.order), x.order.join('>'), 'other')),
      n: 4,
      explain: (picked, c) => {
        const why = c ? (m.misreads.find((x) => x.order.join('>') === c.value)?.why ?? '') : '';
        return `${why ? `${why} ` : ''}${m.rule} So: ${show(m.order)}.`;
      },
    });
  },
};

/** Hand cues most worship bands use. Bands differ, so the copy always hedges. */
const SIGNALS = [
  { id: 'one', cue: 'One finger held up', meaning: 'The 1 chord is next', number: '1' },
  { id: 'four', cue: 'Four fingers held up', meaning: 'The 4 chord is next', number: '4' },
  { id: 'five', cue: 'Five fingers held up', meaning: 'The 5 chord is next', number: '5' },
  { id: 'six', cue: 'A whole hand, then one more finger', meaning: 'The 6m chord is next', number: '6m' },
  { id: 'down', cue: 'A flat hand, palm down, pushing down', meaning: 'Bring it down: play softer', near: 'up' },
  { id: 'up', cue: 'A flat hand, palm up, lifting', meaning: 'Build: play bigger', near: 'down' },
  { id: 'fist', cue: 'A closed fist', meaning: 'Stop together', near: 'down' },
  { id: 'circle', cue: 'A finger circling in the air', meaning: 'Go round again', near: 'top' },
  { id: 'top', cue: 'A hand patting the top of the head', meaning: 'Back to the top of the song', near: 'circle' },
  { id: 'chorus', cue: 'A hand curved into a C', meaning: 'Go to the chorus', near: 'top' },
  { id: 'eyes', cue: 'Two fingers pointing at the leader’s eyes', meaning: 'Watch me: a change is coming', near: 'you' },
  { id: 'you', cue: 'Pointing straight at you', meaning: 'Your turn: play the fill or the melody', near: 'eyes' },
] as const;

type Signal = (typeof SIGNALS)[number];

const handSignals: Family = {
  space: () => ({ form: ['meaning'], signal: SIGNALS.map((x) => x.id) }),
  make: (ctx) => {
    const s = SIGNALS.find((x) => x.id === str(ctx.params, 'signal')) ?? SIGNALS[0];
    const cueForm = str(ctx.params, 'form') === 'cue';
    const pick = (x: Signal) => (cueForm ? x.cue : x.meaning);
    const distractors: Choice[] = [];
    if ('number' in s) {
      for (const m of numberMixups(s.number)) {
        const other = SIGNALS.find((x) => 'number' in x && x.number === m.number);
        if (other) distractors.push(wrong(pick(other), other.id, m.confusion));
      }
    } else {
      const near = SIGNALS.find((x) => x.id === s.near);
      if (near) distractors.push(wrong(pick(near), near.id, 'other'));
    }
    const rest = shuffleTail(
      SIGNALS.filter((x) => x.id !== s.id),
      ctx.rng,
    ).map((x) => wrong(pick(x), x.id, 'other'));
    const explain = (picked: string | null, c: Choice | null) => {
      const other = c ? SIGNALS.find((x) => x.id === c.value) : undefined;
      const lead = other ? `${other.cue} usually means: ${other.meaning.toLowerCase()}. ` : '';
      return `${lead}${s.cue} usually means: ${s.meaning.toLowerCase()}. Bands differ, so check the cues with your leader.`;
    };
    if (cueForm) {
      return choiceQ(ctx, {
        id: `signal:cue:${s.id}`,
        prompt: `To say “${s.meaning.toLowerCase()}”, most leaders show`,
        sub: 'Cues differ from band to band. This is the common one.',
        hint: 'Fingers are numbers, a flat hand is volume, a fist stops, a circle repeats.',
        label: `the cue for ${s.meaning.toLowerCase()}`,
        answer: { label: s.cue, value: s.id },
        distractors: [...distractors, ...rest],
        explain,
      });
    }
    return choiceQ(ctx, {
      id: `signal:meaning:${s.id}`,
      prompt: `The leader’s cue: ${s.cue[0]!.toLowerCase()}${s.cue.slice(1)}.`,
      sub: 'What do most bands take it to mean?',
      hint: 'Fingers are numbers, a flat hand is volume, a fist stops, a circle repeats.',
      label: `the cue ${s.cue[0]!.toLowerCase()}${s.cue.slice(1)}`,
      answer: { label: s.meaning, value: s.id },
      distractors: [...distractors, ...rest],
      explain,
    });
  },
};

const VAMPS = ['1-4', '4-1', '6m-4', '4-5', '6m-5'];

const VAMP_SCENES: { id: string; prompt: string; sub?: string; answer: string; wrongs: string[]; why: string }[] = [
  {
    id: 'until-cue',
    prompt: 'The chart says “Vamp until cue” over two bars.',
    answer: 'Loop those two bars and watch the leader',
    wrongs: ['Play them once, then move on', 'Stop and wait for the leader', 'Go back to the top'],
    why: 'A vamp loops until the leader cues the way out, so your eyes stay on the leader.',
  },
  {
    id: 'tag-it',
    prompt: 'At the end of the last chorus the leader says “tag it”.',
    answer: 'Play the last line of the chorus again',
    wrongs: ['Play the whole chorus again', 'Go to the bridge', 'End on the next beat 1'],
    why: 'A tag is the last line again, to end the song or let it land.',
  },
  {
    id: 'sing-out',
    prompt: 'You are vamping, and the leader starts singing the chorus.',
    answer: 'Follow into the chorus right away',
    wrongs: ['Finish four more times round first', 'Stop and let the voice go alone', 'Go back to verse 1'],
    why: 'Singing the next part is a cue too. The vamp ends when the leader moves.',
  },
  {
    id: 'how-ends',
    prompt: 'How do you know a vamp is over?',
    sub: 'What tells you?',
    answer: 'A cue: a word, a hand signal or a drum fill',
    wrongs: ['After exactly four times round', 'When the page of the chart ends', 'When the keys player stops'],
    why: 'A vamp has no set length. It ends on a cue, so watch and listen for one.',
  },
  {
    id: 'last-chord',
    prompt: 'A tag ends the song. How does the last chord end?',
    sub: 'What does the band do?',
    answer: 'Held or cut off together, on the leader’s cue',
    wrongs: ['Each player stops when they like', 'Straight into the next song', 'A fade over four bars, on its own'],
    why: 'The band ends together. The leader shows whether the chord rings or cuts.',
  },
  {
    id: 'build',
    prompt: 'The vamp goes round many times. What does the second guitar do?',
    answer: 'Build slowly: add a little each time round',
    wrongs: ['Play full from the first time', 'Drop out until the chorus', 'Change the chords to keep it moving'],
    why: 'A long vamp is a build. Start small and add, so there is somewhere to go.',
  },
];

const vampsTags: Family = {
  space: () => ({ form: ['vamp', 'what'], key: OPEN5, vamp: VAMPS, scene: VAMP_SCENES.map((x) => x.id) }),
  make: (ctx) => {
    if (str(ctx.params, 'form') === 'what') {
      const sc = VAMP_SCENES.find((x) => x.id === str(ctx.params, 'scene')) ?? VAMP_SCENES[0]!;
      return choiceQ(ctx, {
        id: `vamp:what:${sc.id}`,
        prompt: sc.prompt,
        sub: sc.sub ?? 'What do you play?',
        hint: 'A vamp loops until a cue. A tag is the last line again.',
        label: sc.prompt.toLowerCase(),
        answer: { label: sc.answer, value: sc.id },
        distractors: sc.wrongs.map((w, i) => wrong(w, `${sc.id}:${i}`, 'other')),
        explain: () => sc.why,
      });
    }
    const keyStr = str(ctx.params, 'key');
    const k = K(keyStr);
    const nums = str(ctx.params, 'vamp').split('-');
    const loopOf = (ns: string[]) => `${ns.map((n) => cl(chordIn(n, k))).join(', ')}, round and round`;
    const valOf = (ns: string[]) => ns.map((n) => ca(chordIn(n, k))).join(',');
    const distractors: Choice[] = [];
    for (let i = nums.length - 1; i >= 0; i--) {
      const m = numberMixups(nums[i]!).find((x) => !nums.includes(x.number));
      if (!m) continue;
      const swapped = nums.map((n, j) => (j === i ? m.number : n));
      distractors.push(wrong(loopOf(swapped), valOf(swapped), m.confusion));
    }
    distractors.push(wrong(`${nums.map((n) => cl(chordIn(n, k))).join(', ')} once, then the next part`, `once:${valOf(nums)}`, 'other'));
    return choiceQ(ctx, {
      id: `vamp:${keyStr}:${nums.join('-')}`,
      prompt: `Vamp ${nums.join(' – ')} in ${kl(k)} until the cue.`,
      sub: 'What do you play?',
      hint: `Turn the numbers into chords in ${kl(k)}, then keep looping.`,
      label: `a ${nums.join('-')} vamp in ${kl(k)}`,
      answer: { label: loopOf(nums), value: valOf(nums) },
      distractors,
      explain: (picked, c) => {
        const chords = nums.map((n) => `the ${n} is ${cl(chordIn(n, k))}`).join(', ');
        if (c?.value.startsWith('once:')) return `A vamp keeps looping until the leader cues the way out. In ${kl(k)}, ${chords}.`;
        return `${mixLine(c)}In ${kl(k)}, ${chords}. Loop them until the cue.`;
      },
    });
  },
};

const phrases: Family = {
  space: () => ({ len: [2, 4], start: [1, 3, 5], which: [2, 3] }),
  make: (ctx) => {
    const len = num(ctx.params, 'len');
    const start = num(ctx.params, 'start');
    const which = num(ctx.params, 'which');
    const answer = start + len * (which - 1);
    const nc = (v: number, tag?: ConfusionTag): Choice => (tag ? wrong(`Bar ${v}`, String(v), tag) : { label: `Bar ${v}`, value: String(v) });
    return choiceQ(ctx, {
      id: `phrase:${len}:${start}:${which}`,
      prompt: `${len}-bar phrases, the first starting on bar ${start}. Where does phrase ${which} start?`,
      hint: `Add ${len} bars for each phrase after the first.`,
      label: `phrase ${which} of ${len}-bar phrases from bar ${start}`,
      answer: nc(answer),
      distractors: [nc(answer + 1, 'one-fret-off'), nc(answer - 1, 'one-fret-off'), nc(answer + len, 'other'), nc(Math.max(1, answer - len), 'other')],
      explain: (picked, c) => `${offBy(c, 'bar')}Phrase 1 starts on bar ${start}${Array.from({ length: which - 1 }, (_, i) => `, phrase ${i + 2} on bar ${start + len * (i + 1)}`).join('')}.`,
    });
  },
};

const fillsLand: Family = {
  space: (rung) => (rung === 1 ? { n: [3, 4, 5, 6], unit: ['8th', '16th'] } : { key: OPEN5, lick: LICK_IDS, bpm: [70, 76, 80] }),
  make: (ctx) => {
    if (ctx.rung === 4) {
      const keyStr = str(ctx.params, 'key');
      const k = K(keyStr);
      const lick = LICKS.find((l) => l.id === str(ctx.params, 'lick'))!;
      const placed = placeLick(k, lick, 7);
      const bpm = num(ctx.params, 'bpm');
      const n = lick.notes.length;
      return playQ(ctx, {
        id: `land:play:${keyStr}:${lick.id}:${bpm}`,
        prompt: `"${lick.name}" landing on beat 1`,
        sub: `In ${kl(k)} at ${bpm} BPM, 8th notes`,
        hint: `${n} notes in 8ths: start on ${countLabel(16 - 2 * (n - 1))} of the bar before.`,
        label: `${lick.name} landing on 1`,
        expect: { type: 'notes', pcs: placed.map((x) => fretPc(x.string, x.fret)) },
        help: `Start on ${countLabel(16 - 2 * (n - 1))} so the last note hits the chord change.`,
        explain: `${n} 8th notes ending on 1 start on ${countLabel(16 - 2 * (n - 1))}.`,
      });
    }
    const n = num(ctx.params, 'n');
    const unit = str(ctx.params, 'unit');
    const step = unit === '8th' ? 2 : 1;
    const start = 16 - step * (n - 1);
    const lc = (s: number, tag?: ConfusionTag): Choice => (tag ? wrong(countLabel(s), countLabel(s), tag) : { label: countLabel(s), value: countLabel(s) });
    const distractors: Choice[] = [];
    for (const d of [step, -step, 1, 2 * step]) {
      const s = start + d;
      if (s >= 0 && s < 16 && s !== start) distractors.push(lc(s, d === step || d === -step ? 'one-fret-off' : 'other'));
    }
    const counts = Array.from({ length: n - 1 }, (_, i) => countLabel(start + i * step));
    return choiceQ(ctx, {
      id: `land:${n}:${unit}`,
      prompt: `A fill of ${n} ${unit} notes lands its last note on beat 1. Where does it start?`,
      sub: 'In the bar before',
      hint: `Count back from beat 1, one ${unit} at a time.`,
      label: `${n} ${unit}s landing on 1`,
      answer: lc(start),
      distractors,
      explain: (picked, c) => `${offBy(c, 'slot')}${counts.join(', ')}, then 1. It starts on ${countLabel(start)}.`,
    });
  },
};

// ---------------------------------------------------------------- hands: changes, barre, capo, colour

const PROG_SETS: Record<string, string[]> = {
  open: ['1-4-5-1', '1-5-6m-4', '6m-4-1-5'],
  four: ['1-4-5-6m', '1-5-6m-4', '6m-4-1-5', '4-1-5-6m'],
};

function changesFam(opts: { keys: string[]; progs: string[]; bpms: number[]; help: string; song?: number }): Family {
  return {
    space: (rung) => (rung === 7 ? { key: opts.keys, prog: opts.progs } : { key: opts.keys, prog: opts.progs, bpm: opts.bpms }),
    make: (ctx) => {
      const keyStr = str(ctx.params, 'key');
      const numbers = str(ctx.params, 'prog').split('-');
      if (ctx.rung === 7) return songQ(ctx, keyStr, numbers, opts.song ?? 72, opts.help.replace(/\.$/, '').toLowerCase());
      const bpm = num(ctx.params, 'bpm');
      return changesQ(ctx, keyStr, numbers, bpm, opts.help, `changes:${keyStr}:${numbers.join('-')}:${bpm}`);
    },
  };
}

const barreRoot: Family = {
  space: () => ({ root: ALL12, quality: ['', 'm'], shape: ['E', 'A'], zone: ['low'] }),
  make: (ctx) => {
    const pc = noteToPc(noteFromName(str(ctx.params, 'root')));
    const q = str(ctx.params, 'quality');
    const shape = str(ctx.params, 'shape');
    const chord = parseChord((q === 'm' ? MINOR_ROOTS[pc]! : ALL12[pc]!) + q)!;
    const s = shape === 'E' ? 0 : 1;
    let fret = mod12(pc - fretPc(s, 0));
    if (fret === 0) fret = 12;
    if (str(ctx.params, 'zone') === 'high' && fret < 7) fret += 12;
    const why = `${nl(chord.root)} is at fret ${fret} on the ${stringName(s)}, so the ${shape}-shape ${cl(chord)} sits at fret ${fret}.`;
    if (ctx.rung === 4) {
      return playQ(ctx, {
        id: `barre:play:${ca(chord)}:${shape}:${fret}`,
        prompt: `Play ${cl(chord)} as an ${shape}-shape barre`,
        sub: `Root on the ${stringName(s)}`,
        hint: `Find ${nl(chord.root)} on the ${stringName(s)} first.`,
        label: `${cl(chord)}, ${shape} shape`,
        expect: { type: 'chord', name: ca(chord), pcs: chordPitchClasses(chord) },
        help: `Barre at fret ${fret}.`,
        explain: why,
      });
    }
    const fc = (f: number, tag?: ConfusionTag): Choice => (tag ? wrong(String(f), String(f), tag) : { label: String(f), value: String(f) });
    const otherS = s === 0 ? 1 : 0;
    let otherF = mod12(pc - fretPc(otherS, 0));
    if (otherF === 0) otherF = 12;
    const distractors = [fc(fret + 1, 'one-fret-off'), fc(fret - 1, 'one-fret-off')];
    if (otherF !== fret) distractors.push(fc(otherF, 'wrong-string'));
    distractors.push(fc(fret + 2, 'other'), fc(fret - 2, 'other'));
    return choiceQ(ctx, {
      id: `barre:${ca(chord)}:${shape}:${fret}`,
      prompt: `${cl(chord)} as an ${shape}-shape barre: which fret?`,
      sub: `Root on the ${stringName(s)}`,
      hint: fretNoteHint(s, fret),
      label: `${cl(chord)}, ${shape} shape`,
      answer: fc(fret),
      distractors: distractors.filter((c) => Number(c.value) >= 1),
      view: 'number',
      strip: fretWalk(s, fret).strip,
      stripHit: fretWalk(s, fret).strip.length - 1,
      explain: (picked, c) => `${mixLine(c)}${why}`,
    });
  },
};

const capoOrBarre: Family = {
  space: () => ({ key: ['Bb', 'B', 'Eb', 'Ab', 'F'], way: ['capo', 'barre'] }),
  make: (ctx) => {
    const keyStr = str(ctx.params, 'key');
    const k = K(keyStr);
    const way = str(ctx.params, 'way');
    const numbers = ['1', '4', '5', '6m'];
    if (way === 'barre') return changesQ(ctx, keyStr, numbers, 66, 'Barre chords: E shape or A shape, no capo.', `capobarre:barre:${keyStr}`);
    const opt = suggestCapo(k);
    const shapeKey = opt.shapeKey;
    // The mic hears the capoed guitar, so it listens for the chords that sound, not the shapes.
    const chords = numbers.map((n) => ca(chordIn(n, k)));
    ctx.params = { ...ctx.params, capo: opt.capo };
    return playQ(ctx, {
      id: `capobarre:capo:${keyStr}:${opt.capo}`,
      prompt: `Play ${numbers.join(' ')} in ${kl(k)} with a capo`,
      sub: `Capo ${opt.capo}, ${kl(shapeKey)} shapes`,
      hint: `Count down ${opt.capo} from ${kl(k)} to find the shapes.`,
      label: `${kl(k)} with capo ${opt.capo}`,
      expect: { type: 'changes', chords, bpm: 66, bars: 8 },
      help: `You finger ${listText(numbers.map((n) => cl(chordIn(n, shapeKey))))}. It sounds in ${kl(k)}.`,
      explain: `Capo ${opt.capo} with ${kl(shapeKey)} shapes sounds in ${kl(k)}.`,
    });
  },
};

const COLOR: Record<string, { letter: number; semis: number; name: string; replaces: boolean }> = {
  sus2: { letter: 1, semis: 2, name: 'the 2', replaces: true },
  sus4: { letter: 3, semis: 5, name: 'the 4', replaces: true },
  add9: { letter: 1, semis: 2, name: 'the 9 (the 2, up high)', replaces: false },
};

const susFam: Family = {
  space: () => ({ chord: ['D', 'A', 'G', 'C', 'E'], color: ['sus2', 'sus4', 'add9'] }),
  make: (ctx) => {
    const rootName = str(ctx.params, 'chord');
    const color = str(ctx.params, 'color');
    const base = parseChord(rootName)!;
    const full = parseChord(rootName + color)!;
    const root = base.root;
    const at = (letter: number, semis: number) => spellWithLetter(letterOffset(root.letter, letter), noteToPc(root) + semis);
    const c = COLOR[color]!;
    const note = at(c.letter, c.semis);
    const third = at(2, 4);
    const why = `${cl(full)} ${c.replaces ? `takes ${nl(third)} (the 3rd) out and puts ${nl(note)} (${c.name}) in its place` : `keeps ${nl(third)} and adds ${nl(note)} on top`}. ${cl(full)} is ${chordToneNames(full).join(', ')}.`;
    if (ctx.rung === 4) {
      return playQ(ctx, {
        id: `sus:play:${ca(full)}`,
        prompt: `Play ${cl(base)}, then ${cl(full)}, then ${cl(base)}`,
        sub: 'One finger moves',
        hint: c.replaces ? 'Lift or add the finger on the 3rd.' : 'Add the 2 on a high string.',
        label: `${cl(full)} touch`,
        expect: { type: 'chord', name: ca(full), pcs: chordPitchClasses(full) },
        help: 'Strum the chord, colour it, then back, once a bar.',
        explain: why,
      });
    }
    const nc = (x: Note, tag?: ConfusionTag): Choice => (tag ? wrong(nl(x), na(x), tag) : { label: nl(x), value: na(x) });
    const other = color === 'sus4' ? at(1, 2) : at(3, 5);
    return choiceQ(ctx, {
      id: `sus:${ca(full)}`,
      prompt: c.replaces ? `${cl(full)}: which note takes the 3rd's place?` : `${cl(full)}: which note is added?`,
      hint: color === 'sus4' ? 'Count four letters from the root.' : 'Count two letters from the root.',
      label: `the colour note of ${cl(full)}`,
      answer: nc(note),
      distractors: [nc(other, 'other'), nc(third, 'other'), nc(halfStepSlip(note, root.accidental < 0), 'one-fret-off'), nc(at(5, 9), 'other')],
      explain: (picked, cc) => `${cc?.value === na(other) ? `${nl(other)} is ${color === 'sus4' ? 'the 2, the sus2 note' : 'the 4, the sus4 note'}. ` : cc?.value === na(third) ? `${nl(third)} is the 3rd itself. ` : mixLine(cc)}${why}`,
    });
  },
};

const susFills: Family = {
  space: () => ({ chord: ['C', 'D', 'E', 'F', 'G', 'A'], color: ['sus2', 'sus4'], top: ['root', '3', '5'], set: ['1-2-3'] }),
  make: (ctx) => {
    const chord = parseChord(str(ctx.params, 'chord'))!;
    const color = str(ctx.params, 'color');
    const set = str(ctx.params, 'set');
    const t = findTriad(chord, set, str(ctx.params, 'top') as TopNote);
    const spots = triadSpots(t, chord);
    let third = spots.find((x) => x.label === '3')!;
    if (color === 'sus2' && third.fret < 2) third = { ...third, fret: third.fret + 12 };
    const target = spot(third.string, third.fret + (color === 'sus4' ? 1 : -2));
    const colorPc = fretPc(target.string, target.fret);
    const why = `The 3rd of ${cl(chord)} is on the ${STRING_LABELS[third.string]} string at fret ${third.fret}. ${color === 'sus4' ? 'One fret up is the 4' : 'Two frets down is the 2'}: fret ${target.fret}.`;
    if (ctx.rung === 4) {
      return playQ(ctx, {
        id: `susfill:play:${set}:${ca(chord)}:${color}:${str(ctx.params, 'top')}`,
        prompt: `Hold ${cl(chord)} on ${setLabel(set)} and add a ${color} move`,
        sub: `${TOP_LABEL[str(ctx.params, 'top') as TopNote]} on top`,
        hint: 'Find the 3rd in the shape first.',
        label: `${cl(chord)} ${color} fill`,
        expect: { type: 'notes', pcs: [fretPc(third.string, third.fret), colorPc, fretPc(third.string, third.fret)], string: third.string },
        help: color === 'sus4' ? 'Hammer on one fret above the 3rd, then pull off.' : 'Pull off from the 3rd to two frets below, then hammer back.',
        show: spots,
        explain: why,
      });
    }
    const distractors: Choice[] = [];
    const add = (f: number, tag: ConfusionTag) => {
      if (f < 0 || f === target.fret) return;
      distractors.push({ ...spotChoice(spot(third.string, f)), confusion: tag });
    };
    add(third.fret - 1, 'quality-swap');
    add(third.fret + (color === 'sus4' ? -2 : 1), 'other');
    add(target.fret + (color === 'sus4' ? 1 : -1), 'one-fret-off');
    return choiceQ(ctx, {
      id: `susfill:${set}:${ca(chord)}:${color}:${str(ctx.params, 'top')}`,
      prompt: `In this ${cl(chord)}, where's the ${color} move?`,
      sub: setLabel(set),
      hint: 'Find the 3rd in the shape. The colour note is right next to it on the same string.',
      label: `${cl(chord)} ${color} in a triad`,
      answer: spotChoice(target),
      distractors,
      view: 'fret',
      show: spots,
      frets: { strings: SETS[set]!, from: Math.max(0, third.fret - 3), to: third.fret + 3 },
      explain: (picked, c) =>
        `${mixLine(c, {
          'quality-swap': 'That fret is the minor 3rd: it turns the chord minor, not sus. ',
          other: color === 'sus4' ? 'That fret is the 2, the sus2 move. ' : 'That fret is the 4, the sus4 move. ',
        })}${why}`,
    });
  },
};

/** The root (lowest string played) of each open chord shape, as MIDI. */
const OPEN_ROOT_MIDI: Record<string, number> = { E: 40, A: 45, D: 50, G: 43, C: 48 };
const openRootMidi = (k: Key) => OPEN_ROOT_MIDI[nl(k.tonic)] ?? Number.NaN;

const registerFam: Family = {
  space: () => ({ key: OPEN5, way: ['capo', 'top'] }),
  make: (ctx) => {
    const keyStr = str(ctx.params, 'key');
    const k = K(keyStr);
    const numbers = ['1', '5', '6m', '4'];
    // Only capo shapes whose root sounds an octave above the open chord's root count as high.
    const high = capoOptions(k, { maxCapo: 9 }).filter((o) => o.capo >= 5 && openRootMidi(o.shapeKey) + o.capo - openRootMidi(k) >= 12);
    if (str(ctx.params, 'way') === 'capo' && high.length) {
      const o = high[0]!;
      ctx.params = { ...ctx.params, capo: o.capo };
      return playQ(ctx, {
        id: `register:capo:${keyStr}:${o.capo}`,
        prompt: `${numbers.join(' ')} in ${kl(k)}, high`,
        sub: `Capo ${o.capo}, ${kl(o.shapeKey)} shapes`,
        hint: 'Above the main guitar, out of its way.',
        label: `${kl(k)} with capo ${o.capo}`,
        // The mic hears what sounds: the key's own chords.
        expect: { type: 'changes', chords: numbers.map((n) => ca(chordIn(n, k))), bpm: 70, bars: 8 },
        help: `You finger ${numbers.map((n) => cl(chordIn(n, o.shapeKey))).join(', ')}; it sounds in ${kl(k)}.`,
        explain: `Capo ${o.capo} with ${kl(o.shapeKey)} shapes sounds in ${kl(k)}, an octave above open ${kl(k)} chords, so it stays out of the main guitar's way.`,
      });
    }
    // No capo lifts this key's shapes an octave: play only the top strings of each shape.
    ctx.params = { ...ctx.params, way: 'top' };
    const chords = numbers.map((n) => chordIn(n, k));
    return playQ(ctx, {
      id: `register:top:${keyStr}`,
      prompt: `${numbers.join(' ')} in ${kl(k)}, top strings only`,
      sub: `${chords.map(cl).join(', ')} at 70 BPM`,
      hint: 'Strum only the G, B and high E strings. The main guitar has the low end.',
      label: `${kl(k)} on the top strings`,
      expect: { type: 'changes', chords: chords.map(ca), bpm: 70, bars: 8 },
      help: 'Light strums on the top three strings of each shape.',
      explain: `No capo lifts ${kl(k)} shapes a full octave, so play the top three strings of each chord: ${listText(chords.map(cl))}. That keeps you above the main guitar.`,
    });
  },
};

/** The string each open chord shape's root sits on, for arpeggios (0 = low E). */
const ARP_ROOT: Record<string, number> = { G: 0, C: 1, D: 2, A: 1, E: 0, Em: 0, Am: 1, Dm: 2 };
const ARP_STRING = ['the low E string', 'the A string', 'the D string', 'the G string', 'the B string', 'the high E string'];
/** One bar of 8ths: 'R' is the root (on its own string), then strings 3, 4, 5 (G, B, high E). */
const ARP_PATTERNS: Record<string, string[]> = {
  'up-down': ['R', 'G', 'B', 'E', 'B', 'G', 'B', 'E'],
  'up-twice': ['R', 'G', 'B', 'E', 'R', 'G', 'B', 'E'],
};
const ARP_NAME: Record<string, string> = { R: 'The root', G: 'The G string', B: 'The B string', E: 'The high E string' };

const arpeggiateFam: Family = {
  space: (rung) => (rung === 1 ? { form: ['root', 'slot'], chord: Object.keys(ARP_ROOT), pattern: Object.keys(ARP_PATTERNS), slot: range(2, 8) } : { key: OPEN5, prog: ['1-5-6m-4', '1-4-5-1', '6m-4-1-5'], bpm: [60, 66, 72] }),
  make: (ctx) => {
    if (ctx.rung === 4) {
      const keyStr = str(ctx.params, 'key');
      const k = K(keyStr);
      const numbers = str(ctx.params, 'prog').split('-');
      const bpm = num(ctx.params, 'bpm');
      const chords = numbers.map((n) => chordIn(n, k));
      return playQ(ctx, {
        id: `arp:play:${keyStr}:${numbers.join('-')}:${bpm}`,
        prompt: `Arpeggiate ${numbers.join(' ')} in ${kl(k)}`,
        sub: `${chords.map(cl).join(', ')} at ${bpm} BPM, one note per 8th`,
        hint: 'Root on 1, then the G, B and high E strings and back. Hold the whole chord down.',
        label: `${numbers.join('-')} picked in ${kl(k)}`,
        expect: { type: 'changes', chords: chords.map(ca), bpm, bars: 8 },
        help: 'The mic checks the chord notes and that each change lands on 1. It can’t hear which strings you pick, so play along with the demo first.',
        explain: `${numbers.join(' ')} in ${kl(k)} is ${listText(chords.map(cl))}. Pick each one root first, then up the top strings, eight even notes a bar.`,
      });
    }
    if (str(ctx.params, 'form') === 'slot') {
      const pid = str(ctx.params, 'pattern');
      const pat = ARP_PATTERNS[pid] ?? ARP_PATTERNS['up-down']!;
      const i = (num(ctx.params, 'slot') - 1) % pat.length;
      const at = countLabel(i * 2);
      const sc = (x: string, tag?: ConfusionTag): Choice => (tag ? wrong(ARP_NAME[x]!, x, tag) : { label: ARP_NAME[x]!, value: x });
      const distractors: Choice[] = [];
      for (const d of [1, -1, 2]) {
        const j = i + d;
        if (j >= 0 && j < pat.length) distractors.push(sc(pat[j]!, Math.abs(d) === 1 ? 'one-fret-off' : 'other'));
      }
      const spoken = pat.map((x) => (x === 'R' ? 'root' : x));
      return choiceQ(ctx, {
        id: `arp:slot:${pid}:${i + 1}`,
        prompt: `Picking ${spoken.join(', ')} in 8ths: which string is on ${at}?`,
        sub: 'Count 1 & 2 & 3 & 4 &, one note each',
        hint: 'Say 1 & 2 & under the notes, one syllable a note.',
        label: `the note on ${at}`,
        answer: sc(pat[i]!),
        distractors,
        fillers: Object.keys(ARP_NAME).map((x) => sc(x)),
        strip: pat.slice(0, i + 1).map((x, j) => ({ name: x === 'R' ? 'root' : x, num: countLabel(j * 2) })),
        stripHit: i,
        explain: (picked, c) =>
          `${offBy(c, '8th')}Count it: ${pat
            .slice(0, i + 1)
            .map((x, j) => `${countLabel(j * 2)} ${x === 'R' ? 'root' : x}`)
            .join(', ')}.`,
      });
    }
    const name = str(ctx.params, 'chord');
    const s = ARP_ROOT[name] ?? 0;
    const chord = parseChord(name)!;
    const stringChoice = (x: number, tag?: ConfusionTag): Choice => {
      const label = `${ARP_STRING[x]![0]!.toUpperCase()}${ARP_STRING[x]!.slice(1)}`;
      return tag ? wrong(label, String(x), tag) : { label, value: String(x) };
    };
    return choiceQ(ctx, {
      id: `arp:root:${name}`,
      prompt: `Arpeggiating an open ${cl(chord)}: which string starts it?`,
      sub: 'The root goes on beat 1',
      hint: `Find ${nl(chord.root)}, the lowest ${nl(chord.root)} in the shape.`,
      label: `the root string of open ${cl(chord)}`,
      answer: stringChoice(s),
      distractors: [0, 1, 2, 3].filter((x) => x !== s).map((x) => stringChoice(x, 'wrong-string')),
      explain: (picked) => `${picked ? `${picked} is not the root of the open shape. ` : ''}Open ${cl(chord)} has its root, ${nl(chord.root)}, on ${ARP_STRING[s]}. Start there, then pick up the top strings.`,
    });
  },
};

// ---------------------------------------------------------------- road electives

/**
 * A road exercise (requinto, Mexican rhythm) as a play item. The road's own
 * tab or strum is the expectation; `home` is the key it is written in, and a
 * transfer key shifts the notes. `chords` (e.g. 'Am+E7') only changes the help.
 */
function roadFam(skills: string[], home: string): Family {
  return {
    space: () => ({ skill: skills, pace: ['start', 'mid', 'target'], key: [home], chords: ['default'] }),
    make: (ctx) => {
      const skill = skillById(str(ctx.params, 'skill'))!;
      const pace = str(ctx.params, 'pace');
      const bpm = pace === 'start' ? skill.bpm.start : pace === 'target' ? skill.bpm.target : Math.round((skill.bpm.start + skill.bpm.target) / 2);
      const key = str(ctx.params, 'key');
      const shift = mod12(noteToPc(numberingTonic(K(key))) - noteToPc(numberingTonic(K(home))));
      const chords = str(ctx.params, 'chords');
      const ex = skill.exercise;
      const expect: Expect =
        ex.kind === 'tab'
          ? { type: 'notes', pcs: ex.notes.filter(isPicked).map((n) => mod12(noteMidi(n) + (ex.capo ?? 0) + shift)) }
          : { type: 'strum', pattern: roadGrid(skill.id).grid, bpm, bars: ex.chords.length };
      const over = chords !== 'default' ? ` Over ${chords.split('+').join(' and ')}.` : '';
      return playQ(ctx, {
        id: `road:${skill.id}:${bpm}:${key}:${chords}`,
        prompt: skill.title,
        sub: `${skill.about}, at ${bpm} BPM${key !== home ? `, in ${kl(K(key))}` : ''}`,
        hint: skill.how,
        label: `${skill.title} at ${bpm}`,
        expect,
        help: `${skill.how}${over}`,
        explain: skill.how,
      });
    },
  };
}

function roadRhythm(skillIds: string[], home: string): Family {
  const r1 = rhythmFam({ patterns: skillIds.map((s) => `road:${s}`), bpms: [0] });
  const r4 = roadFam(skillIds, home);
  return {
    space: (rung) => (rung === 1 ? r1.space(1) : r4.space(4)),
    make: (ctx) => (ctx.rung === 1 ? r1.make(ctx) : r4.make(ctx)),
  };
}

const requintoThirdsSixths: Family = {
  space: (rung) => (rung === 1 ? { interval: ['thirds', 'sixths'], degree: range(1, 7), key: ['G'] } : roadFam(['thirds', 'sixths'], 'G').space(4)),
  make: (ctx) => (ctx.rung === 4 ? roadFam(['thirds', 'sixths'], 'G').make(ctx) : doubleStopFam(str(ctx.params, 'interval') as 'thirds' | 'sixths', ['G']).make(ctx)),
};

// ---------------------------------------------------------------- ear

const DEGREE_WORD = ['', 'the 1', 'the 2', 'the 3', 'the 4', 'the 5', 'the 6', 'the 7'];

function earBase(ctx: Ctx, s: { id: string; key: string; prompt: string; sub: string; hint: string; label: string; play: Extract<Question, { kind: 'ear' }>['play']; answer: Choice; distractors: Choice[]; fillers?: Choice[]; n?: number; explain: (picked: string | null, c: Choice | null) => string; melody?: number[]; strip?: { name: string; num: string }[]; stripHit?: number }): Question {
  const choices = finishChoices(s.answer, s.distractors, s.n ?? 8, ctx.rng, s.fillers ?? []);
  const then = ctx.rung === 6;
  return {
    ...head(ctx, then ? `${s.id}:play` : s.id, s.label),
    kind: 'ear',
    key: s.key,
    play: s.play,
    prompt: then ? `${s.prompt} Then play it.` : s.prompt,
    sub: s.sub,
    hint: s.hint,
    choices,
    answer: s.answer.value,
    ...(then ? { thenPlay: true } : {}),
    ...(s.melody ? { melody: s.melody } : {}),
    strip: s.strip,
    stripHit: s.stripHit,
    explain: (picked) => {
      if (picked === null || picked === s.answer.value) return s.explain(null, null);
      return s.explain(labelOf(choices, picked), choices.find((c) => c.value === picked) ?? null);
    },
  };
}

function earDegree(pool: number[], keys: string[] = OPEN5): Family {
  return {
    space: () => ({ key: keys, degree: pool }),
    make: (ctx) => {
      const keyStr = str(ctx.params, 'key');
      const k = K(keyStr);
      const d = num(ctx.params, 'degree');
      const notes = scaleNotes(k, 'major').map((x) => nl(x.note));
      const down = range(1, d).reverse();
      return earBase(ctx, {
        id: `ear:deg:${keyStr}:${d}:${pool.length}`,
        key: keyStr,
        prompt: 'Which degree?',
        sub: `Key of ${kl(k)}. A cadence, then one note.`,
        hint: 'Sing it, then sing down the scale to the 1, counting the steps.',
        label: `${DEGREE_WORD[d]} in ${kl(k)}`,
        play: { type: 'degree', degree: d },
        answer: { label: String(d), value: String(d) },
        distractors: degreeMixups(d, pool),
        fillers: pool.map((x) => ({ label: String(x), value: String(x) })),
        strip: notes.slice(0, d).map((name, i) => ({ name, num: String(i + 1) })),
        stripHit: d - 1,
        explain: (picked, c) => `${mixLine(c)}It was ${DEGREE_WORD[d]}, ${notes[d - 1]}. Sing it down: ${down.join(', ')}${d === 1 ? ' (already home)' : ''}.`,
      });
    },
  };
}

/**
 * Home or not, with a direction so a guess is one in four: the 1, the 2 just
 * above it, the 7 just below it, or a degree further off (3 to 6).
 */
const HOME_CHOICES: Record<string, string> = { '1': 'Home, the 1', '2': 'A step above home', '7': 'A step below home', x: 'Further from home' };

const earHome: Family = {
  space: () => ({ key: OPEN5, near: ['home', 'above', 'below', 'far'], degree: range(3, 6) }),
  make: (ctx) => {
    const keyStr = str(ctx.params, 'key');
    const k = K(keyStr);
    const near = str(ctx.params, 'near');
    const d = near === 'home' ? 1 : near === 'above' ? 2 : near === 'below' ? 7 : num(ctx.params, 'degree');
    if (near !== 'far') ctx.params = { ...ctx.params, degree: d };
    const value = d === 1 || d === 2 || d === 7 ? String(d) : 'x';
    const notes = scaleNotes(k, 'major').map((x) => nl(x.note));
    const choice = (v: string): Choice => ({ label: HOME_CHOICES[v]!, value: v });
    const why =
      d === 1
        ? `That was the 1, ${notes[0]}: home. There is nowhere to move.`
        : d === 2
          ? `That was the 2, ${notes[1]}, a step above home. Sing one step down and it settles on ${notes[0]}.`
          : d === 7
            ? `That was the 7, ${notes[6]}, a step below home. It pulls one step up to ${notes[0]}.`
            : `That was the ${d}, ${notes[d - 1]}. Sing it down to ${notes[0]}: ${range(1, d).reverse().join(', ')}. More than one step away.`;
    return earBase(ctx, {
      id: `ear:home:${keyStr}:${d}`,
      key: keyStr,
      prompt: 'Where did it land?',
      sub: `Key of ${kl(k)}. A cadence, then one note.`,
      hint: 'Sing it to the 1. No move: home. One step down or up: next door. More: further.',
      label: `${d === 1 ? 'home' : DEGREE_WORD[d]} in ${kl(k)}`,
      play: { type: 'degree', degree: d },
      answer: choice(value),
      distractors: Object.keys(HOME_CHOICES)
        .filter((v) => v !== value)
        .map((v) => ({ ...choice(v), confusion: 'other' as ConfusionTag })),
      n: 4,
      explain: () => why,
    });
  },
};

const CONTOURS: Record<string, number[]> = { up: [1, 1, 1, 1], down: [-1, -1, -1, -1], arch: [1, 1, -1, -1], valley: [-1, -1, 1, 1], leap: [2, -1, 1, -1] };

function earMelody(len: number): Family {
  return {
    space: () => ({ key: OPEN5, start: [1, 3, 5], contour: Object.keys(CONTOURS) }),
    make: (ctx) => {
      const keyStr = str(ctx.params, 'key');
      const k = K(keyStr);
      const moves = CONTOURS[str(ctx.params, 'contour')]!;
      const mel = [num(ctx.params, 'start')];
      for (let i = 1; i < len; i++) {
        const step = moves[(i - 1) % moves.length]! * (ctx.rng() < 0.25 ? 2 : 1);
        let next = mel[i - 1]! + step;
        if (next < 1 || next > 7) next = mel[i - 1]! - step;
        mel.push(Math.min(7, Math.max(1, next)));
      }
      const label = (m: number[]) => m.join(' ');
      const variants: Choice[] = [];
      const at = Math.floor(ctx.rng() * (len - 1)) + 1;
      for (const [i, dlt, tag] of [
        [at, 1, 'neighbour-number'],
        [at, -1, 'neighbour-number'],
        [len - 1, 2, 'other'],
      ] as const) {
        const v = mel.map((x, j) => (j === i ? Math.min(7, Math.max(1, x + dlt)) : x));
        variants.push(wrong(label(v), v.join(','), tag));
      }
      const rev = [...mel].reverse();
      variants.push(wrong(label(rev), rev.join(','), 'other'));
      const notes = scaleNotes(k, 'major').map((x) => nl(x.note));
      return earBase(ctx, {
        id: `ear:mel:${keyStr}:${mel.join('')}`,
        key: keyStr,
        prompt: 'Which numbers?',
        sub: `Key of ${kl(k)}. A cadence, then ${len} notes.`,
        hint: 'Sing it back. Anchor on the notes that sound like 1, 3 or 5.',
        label: `the melody ${label(mel)} in ${kl(k)}`,
        play: { type: 'degree', degree: mel[len - 1]! },
        melody: mel,
        answer: { label: label(mel), value: mel.join(',') },
        distractors: variants,
        n: 4,
        explain: (picked, c) => `${mixLine(c)}It was ${label(mel)}: ${mel.map((d) => notes[d - 1]).join(' ')}.`,
      });
    },
  };
}

/** Where the bass goes from the 1, counted in scale steps like the degree drills. */
const BASS_MOTION: Record<string, string> = {
  '2m': 'up one scale step',
  '3m': 'up two scale steps',
  '4': 'up three scale steps, a 4th',
  '5': 'up four scale steps, a 5th',
  '6m': 'down two scale steps, a minor 3rd',
};

function earChord(answers: string[], pool: string[], prompt = 'Which chord?'): Family {
  return {
    space: () => ({ key: OPEN5, number: answers }),
    make: (ctx) => {
      const keyStr = str(ctx.params, 'key');
      const k = K(keyStr);
      const n = str(ctx.params, 'number');
      const chord = chordIn(n, k);
      const mix = numberChoiceMixups(n).filter((c) => pool.includes(c.value));
      const bassUp = mod12(noteToPc(chord.root) - noteToPc(k.tonic));
      const motion = n === '1' ? 'The bass stayed home' : `The bass went ${BASS_MOTION[n] ?? `up ${bassUp} half steps`}`;
      return earBase(ctx, {
        id: `ear:chord:${keyStr}:${n}:${pool.join('')}`,
        key: keyStr,
        prompt,
        sub: `Key of ${kl(k)}. The 1, then a chord.`,
        hint: 'Hum the bass from the 1. Then listen for major or minor.',
        label: `the ${n} in ${kl(k)} by ear`,
        play: { type: 'chord', number: n },
        answer: { label: n, value: n },
        distractors: mix,
        fillers: pool.map((x) => ({ label: x, value: x })),
        n: pool.length,
        explain: (picked, c) => `${mixLine(c)}It was the ${n}, ${cl(chord)}. ${motion}${n.endsWith('m') ? ', and it sounds minor' : ''}.`,
      });
    },
  };
}

const QUALITY_LABEL: Record<string, string> = { '': 'Major', m: 'Minor', '7': 'Dominant 7', maj7: 'Major 7', sus4: 'Sus4', dim: 'Diminished' };
const QUALITY_PAIRS: Record<string, string[]> = { '': ['m', 'sus4', 'maj7'], m: ['', 'dim'], '7': ['maj7'], maj7: ['7', ''], sus4: [''], dim: ['m'] };
const QUALITY_SOUND: Record<string, string> = {
  '': 'open and bright',
  m: 'darker: the 3rd is a fret lower',
  '7': 'restless, wanting to move on',
  maj7: 'soft and floating',
  sus4: 'hanging, wanting to fall into major',
  dim: 'tight and tense',
};

function earQuality(qualities: string[]): Family {
  return {
    space: () => ({ root: ALL12, quality: qualities, register: ['mid'] }),
    make: (ctx) => {
      const root = str(ctx.params, 'root');
      const q = str(ctx.params, 'quality');
      const rootPc = noteToPc(noteFromName(root));
      const qc = (x: string, tag?: ConfusionTag): Choice => (tag ? wrong(QUALITY_LABEL[x]!, x || 'maj', tag) : { label: QUALITY_LABEL[x]!, value: x || 'maj' });
      return earBase(ctx, {
        id: `ear:qual:${root}:${q || 'maj'}:${qualities.length}:${str(ctx.params, 'register')}`,
        key: root,
        prompt: 'Which quality?',
        sub: 'One chord.',
        hint: 'Sing the middle note. Bright or dark? Settled or leaning?',
        label: `${QUALITY_LABEL[q]!.toLowerCase()} by ear`,
        play: { type: 'quality', quality: q, rootPc },
        answer: qc(q),
        distractors: (QUALITY_PAIRS[q] ?? []).filter((x) => qualities.includes(x)).map((x) => qc(x, 'quality-swap')),
        fillers: qualities.map((x) => qc(x)),
        n: qualities.length,
        explain: (picked) => `${picked ? `Not ${picked.toLowerCase()}. ` : ''}It was ${QUALITY_LABEL[q]!.toLowerCase()}: ${QUALITY_SOUND[q]}.`,
      });
    },
  };
}

const LOOPS_4: string[][] = [
  ['1', '5', '6m', '4'],
  ['6m', '4', '1', '5'],
  ['1', '4', '6m', '5'],
  ['4', '1', '5', '6m'],
  ['1', '6m', '4', '5'],
  ['1', '4', '1', '5'],
  ['1', '5', '4', '5'],
  ['4', '5', '6m', '1'],
];
const LOOPS_ALL: string[][] = [
  ...LOOPS_4,
  ...COMMON_PROGRESSIONS.filter((p) => !p.numbers.some((n) => n.includes('/'))).map((p) => [...p.numbers]),
  ['1', '3m', '4', '5'],
  ['2m', '5', '1', '6m'],
  ['4', '5', '3m', '6m'],
  ['1', '2m', '4', '5'],
];
const LOOPS_SLASH: string[][] = [
  ['1', '5/7', '6m', '4'],
  ['1', '5/7', '6m', '5'],
  ['1', '1/3', '4', '5'],
  ['4', '1/3', '2m', '5'],
  ['6m', '5', '4', '1/3'],
];

const loopKey = (l: string[]) => l.join('-');
const uniqLoops = (ls: string[][]) => Array.from(new Map(ls.map((l) => [loopKey(l), l])).values());

function earLoop(loops: string[][], slash = false): Family {
  const pool = uniqLoops(loops);
  return {
    space: () => ({ key: OPEN5, loop: pool.map(loopKey) }),
    make: (ctx) => {
      const keyStr = str(ctx.params, 'key');
      const k = K(keyStr);
      const numbers = str(ctx.params, 'loop').split('-');
      const distractors: Choice[] = [];
      if (slash) {
        const plain = numbers.map((n) => n.split('/')[0]!);
        distractors.push(wrong(plain.join(' '), plain.join(','), 'other'));
        const at = numbers.findIndex((n) => n.includes('/'));
        for (const alt of ['5/7', '1/3', '4/1']) {
          if (alt === numbers[at]) continue;
          const moved = numbers.map((n, i) => (i === at ? alt : n));
          distractors.push(wrong(moved.join(' '), moved.join(','), 'neighbour-number'));
          break;
        }
      }
      distractors.push(...loopMixups(numbers, ctx.rng));
      return earBase(ctx, {
        id: `ear:loop:${keyStr}:${loopKey(numbers)}`,
        key: keyStr,
        prompt: 'Which loop?',
        sub: `Key of ${kl(k)}. The loop plays twice.`,
        hint: slash ? 'Follow the bass alone: does it jump or walk?' : 'Find the 1 first, then the chord after it.',
        label: `${numbers.join(' ')} by ear`,
        play: { type: 'loop', numbers },
        answer: { label: numbers.join(' '), value: numbers.join(',') },
        distractors,
        n: 4,
        explain: (picked, c) => `${mixLine(c)}It was ${numbers.join(' ')}: ${numbers.map((n) => cl(chordIn(n, k))).join(', ')}.`,
      });
    },
  };
}

/** Rung 5: one chord of a loop, named by number while the loop plays. */
const hearInSong: Family = {
  space: () => ({ key: OPEN5, loop: uniqLoops(LOOPS_4).map(loopKey), pos: [1, 2, 3, 4] }),
  make: (ctx) => {
    const keyStr = str(ctx.params, 'key');
    const k = K(keyStr);
    const numbers = str(ctx.params, 'loop').split('-');
    const pos = Math.min(numbers.length, Math.max(1, num(ctx.params, 'pos')));
    const n = numbers[pos - 1]!;
    const chord = chordIn(n, k);
    return earBase(ctx, {
      id: `ear:insong:${keyStr}:${loopKey(numbers)}:${pos}`,
      key: keyStr,
      prompt: `Which number is chord ${pos}?`,
      sub: `Key of ${kl(k)}. A four-chord loop, played twice.`,
      hint: 'Find the 1 first: it sounds like home. The 6m is the only minor one.',
      label: `chord ${pos} of ${numbers.join(' ')} in ${kl(k)}`,
      play: { type: 'loop', numbers },
      answer: { label: n, value: n },
      distractors: numberChoiceMixups(n).filter((c) => FOUR.includes(c.value)),
      fillers: FOUR.map((x) => ({ label: x, value: x })),
      n: 4,
      explain: (picked, c) =>
        `${mixLine(c)}Chord ${pos} was the ${n}, ${cl(chord)}${n === '6m' ? ', the only minor one' : n === '1' ? ', home' : ''}. The loop was ${numbers.join(' ')}: ${numbers.map((x) => cl(chordIn(x, k))).join(', ')}.`,
    });
  },
};

/** Common key changes in worship songs: up a half step, a whole step, a minor 3rd. */
const KEY_MOVES: Record<string, { semis: number; label: string; num: string }> = {
  half: { semis: 1, label: 'Up a half step', num: 'b2' },
  whole: { semis: 2, label: 'Up a whole step', num: '2' },
  m3: { semis: 3, label: 'Up a minor 3rd', num: 'b3' },
  none: { semis: 0, label: 'No key change', num: '1' },
};
const MOVE_ORDER = ['none', 'half', 'whole', 'm3'];
/** Half steps above the old 1, as a major-chord number in the old key. */
const SEMI_NUMBER = ['1', 'b2', '2', 'b3', '3', '4', 'b5', '5', 'b6', '6', 'b7', '7'];

const keyChange: Family = {
  space: (rung) => (rung === 1 ? { form: ['key', 'chords'], key: OPEN5, move: ['half', 'whole', 'm3'] } : { form: ['step', 'num'], key: OPEN5, move: MOVE_ORDER }),
  make: (ctx) => {
    const keyStr = str(ctx.params, 'key');
    const k = K(keyStr);
    const moveId = str(ctx.params, 'move');
    const mv = KEY_MOVES[moveId] ?? KEY_MOVES.whole!;
    const nk = transposeKey(k, mv.semis);
    const three = (key: Key) => ['4', '5', '1'].map((n) => cl(chordIn(n, key)));
    const landing = mv.semis ? `${mv.label}: from ${kl(k)} to ${kl(nk)}. The new 4, 5, 1 are ${three(nk).join(', ')}.` : `It stayed in ${kl(k)}: 4, 5, 1 twice, ${three(k).join(', ')}.`;
    const near = (id: string): ConfusionTag => (Math.abs(MOVE_ORDER.indexOf(id) - MOVE_ORDER.indexOf(moveId)) === 1 ? 'one-fret-off' : 'other');
    if (ctx.rung === 5) {
      const numbers = ['4', '5', '1', ...[5, 7, 0].map((x) => SEMI_NUMBER[(x + mv.semis) % 12]!)];
      const byNum = str(ctx.params, 'form') === 'num';
      const choice = (id: string, tag?: ConfusionTag): Choice => {
        const m = KEY_MOVES[id]!;
        const label = byNum ? (id === 'none' ? '1, no change' : numLabel(m.num)) : m.label;
        return tag ? wrong(label, id, tag) : { label, value: id };
      };
      return earBase(ctx, {
        id: `ear:keychange:${byNum ? 'num' : 'step'}:${keyStr}:${moveId}`,
        key: keyStr,
        prompt: byNum ? 'Where does the new 1 land?' : 'Where did the key go?',
        sub: byNum ? `Key of ${kl(k)}. 4, 5, 1, then 4, 5, 1 again. Name the new 1 as a number of the old key.` : `Key of ${kl(k)}. 4, 5, 1, then 4, 5, 1 again, maybe higher.`,
        hint: 'Hum the first 1, then the second. Count the frets between them.',
        label: `${mv.label.toLowerCase()} from ${kl(k)}`,
        play: { type: 'loop', numbers },
        answer: choice(moveId),
        distractors: MOVE_ORDER.filter((x) => x !== moveId).map((x) => choice(x, near(x))),
        n: 4,
        explain: (picked, c) => `${c?.confusion === 'one-fret-off' ? 'One half step off. ' : ''}${landing}${byNum && mv.semis ? ` ${nl(nk.tonic)} is the ${numLabel(mv.num)} of ${kl(k)}.` : ''}`,
      });
    }
    const keyChoice = (key: Key, tag?: ConfusionTag): Choice => (tag ? wrong(kl(key), keyName(key), tag) : { label: kl(key), value: keyName(key) });
    if (str(ctx.params, 'form') === 'chords') {
      const chordsChoice = (key: Key, tag?: ConfusionTag): Choice => {
        const label = three(key).join(', ');
        const value = ['4', '5', '1'].map((n) => ca(chordIn(n, key))).join(',');
        return tag ? wrong(label, value, tag) : { label, value };
      };
      return choiceQ(ctx, {
        id: `keychange:chords:${keyStr}:${moveId}`,
        prompt: `A song in ${kl(k)} goes ${mv.label.toLowerCase()} for the last chorus. The new 4, 5 and 1?`,
        hint: `Find the new key first: ${mv.semis} fret${mv.semis > 1 ? 's' : ''} above ${nl(k.tonic)}.`,
        label: `4, 5, 1 ${mv.label.toLowerCase()} from ${kl(k)}`,
        answer: chordsChoice(nk),
        distractors: [chordsChoice(transposeKey(k, mv.semis + 1), 'one-fret-off'), chordsChoice(transposeKey(k, mv.semis - 1), 'one-fret-off'), chordsChoice(k, 'other')],
        explain: (picked, c) => `${mixLine(c)}${landing}`,
      });
    }
    return choiceQ(ctx, {
      id: `keychange:key:${keyStr}:${moveId}`,
      prompt: `A song in ${kl(k)} goes ${mv.label.toLowerCase()} for the last chorus. The new key?`,
      hint: `Count up ${mv.semis} fret${mv.semis > 1 ? 's' : ''} from ${nl(k.tonic)}.`,
      label: `${mv.label.toLowerCase()} from ${kl(k)}`,
      answer: keyChoice(nk),
      distractors: [
        keyChoice(transposeKey(k, mv.semis + 1), 'one-fret-off'),
        keyChoice(transposeKey(k, mv.semis - 1), 'one-fret-off'),
        keyChoice(transposeKey(k, -mv.semis), 'other'),
      ],
      explain: (picked, c) => `${c?.value === keyName(transposeKey(k, -mv.semis)) ? 'That went down. ' : mixLine(c)}${landing}`,
    });
  },
};

const songChartEar: Family = {
  space: () => ({ key: OPEN5, verse: LOOPS_4.map(loopKey), chorus: LOOPS_4.map(loopKey) }),
  make: (ctx) => {
    const keyStr = str(ctx.params, 'key');
    const k = K(keyStr);
    let verse = str(ctx.params, 'verse').split('-');
    let chorus = str(ctx.params, 'chorus').split('-');
    if (loopKey(verse) === loopKey(chorus)) {
      chorus = LOOPS_4.find((l) => loopKey(l) !== loopKey(verse))!;
      ctx.params = { ...ctx.params, chorus: loopKey(chorus) };
    }
    const lab = (v: string[], c: string[]) => `Verse ${v.join(' ')} · Chorus ${c.join(' ')}`;
    const val = (v: string[], c: string[]) => `${v.join(',')}|${c.join(',')}`;
    const vm = loopMixups(verse, ctx.rng)[0];
    const cm = loopMixups(chorus, ctx.rng)[0];
    const distractors: Choice[] = [wrong(lab(chorus, verse), val(chorus, verse), 'other')];
    if (vm) distractors.push(wrong(lab(vm.value.split(','), chorus), val(vm.value.split(','), chorus), vm.confusion ?? 'other'));
    if (cm) distractors.push(wrong(lab(verse, cm.value.split(',')), val(verse, cm.value.split(',')), cm.confusion ?? 'other'));
    verse = [...verse];
    return earBase(ctx, {
      id: `ear:song:${keyStr}:${loopKey(verse)}|${loopKey(chorus)}`,
      key: keyStr,
      prompt: 'Chart the song',
      sub: `Key of ${kl(k)}. A verse loop, then a chorus loop.`,
      hint: 'Verse first, then the chorus. Most songs are two loops.',
      label: `a verse and chorus by ear in ${kl(k)}`,
      play: { type: 'loop', numbers: [...verse, ...chorus] },
      answer: { label: lab(verse, chorus), value: val(verse, chorus) },
      distractors,
      n: 4,
      explain: (picked, c) => `${mixLine(c)}Verse ${verse.join(' ')}, chorus ${chorus.join(' ')}.`,
    });
  },
};

const ROLES = [
  { id: 'pads', band: 'full', situation: 'Keys hold pads and the main guitar strums open chords.', answer: 'Picked triads high on the neck', wrongs: ['Strum the same open chords', 'Low power chords', 'Hold pads too'] },
  { id: 'busy-keys', band: 'full', situation: 'The keys play busy 8ths in the middle register.', answer: 'Long held chords, or swells', wrongs: ['Picked 8ths in the same register', 'A 16th strum', 'Fills on every line'] },
  { id: 'verse-1', band: 'full', situation: 'First verse, just keys and vocal.', answer: 'Stay out, or one soft swell a bar', wrongs: ['Full 16th strum', 'Fills between every line', 'Double the keys part'] },
  { id: 'big-chorus', band: 'full', situation: 'Last chorus, the whole band is in and loud.', answer: 'High triads or a ringing line above the band', wrongs: ['Low open chords', 'Drop out completely', 'Long solo'] },
  { id: 'bridge-build', band: 'full', situation: 'A bridge that builds over four times round.', answer: 'Start sparse, add rhythm each time round', wrongs: ['Full strum from the start', 'The same part four times', 'Stop playing'] },
  { id: 'no-keys-verse', band: 'no-keys', situation: 'No keys today. Acoustic and vocal on the verse.', answer: 'Sustained chords in the middle register to fill the space', wrongs: ['High picked triads only', 'Drop out completely', 'Fills on every line'] },
  { id: 'no-keys-chorus', band: 'no-keys', situation: 'No keys. The chorus needs more weight.', answer: 'Open chords with a fuller strum', wrongs: ['Single-note fills only', 'High triads only', 'Stay silent'] },
  { id: 'singer-gap', band: 'full', situation: 'The singer leaves a two-bar gap between lines.', answer: 'A short fill that lands on the next chord', wrongs: ['A long solo through the next line', 'Nothing at all, ever', 'A new strum pattern'] },
];

const rolesFam: Family = {
  space: () => ({ scenario: ROLES.filter((r) => r.band === 'full').map((r) => r.id), band: ['full'] }),
  make: (ctx) => {
    const band = str(ctx.params, 'band');
    let r = ROLES.find((x) => x.id === str(ctx.params, 'scenario'))!;
    if (r.band !== band) {
      r = pickOne(
        ROLES.filter((x) => x.band === band),
        ctx.rng,
      );
      ctx.params = { ...ctx.params, scenario: r.id };
    }
    return choiceQ(ctx, {
      id: `roles:${r.id}`,
      prompt: r.situation,
      sub: 'What is your part?',
      hint: 'Find the empty space: a register, a rhythm, or a moment nobody is using.',
      label: `your part when: ${r.situation.toLowerCase()}`,
      answer: { label: r.answer, value: r.answer },
      distractors: r.wrongs.map((w) => wrong(w, w, 'other')),
      explain: (picked, c) => `${mixLine(c)}${r.answer}: it uses space the rest of the band leaves free.`,
    });
  },
};

// ---------------------------------------------------------------- the registry

const MINOR_KEYS = ['Em', 'Am', 'Bm', 'F#m', 'Dm', 'Gm', 'C#m'];

const FAMILIES: Record<string, Family> = {
  // Stage 0
  'string-names': stringNames,
  'musical-alphabet': musicalAlphabet,
  pulse: rhythmFam({ patterns: ['quarters'], bpms: [60, 70, 80] }),
  'open-changes': changesFam({ keys: ['G', 'C', 'D'], progs: PROG_SETS.open!, bpms: [50, 60, 70], help: 'Open chords.' }),
  'barre-chords': changesFam({ keys: ['F', 'Bb', 'B'], progs: PROG_SETS.open!, bpms: [50, 60, 66], help: 'Barre chords: E shape and A shape.' }),
  // Stage 1: play Sunday’s set
  'chart-symbols': chartSymbols,
  'chart-repeats': chartRepeats,
  'hand-signals': handSignals,
  'vamps-tags': vampsTags,
  'numbers-g-d': numbersFam(['G', 'D'], ['4', '5', '6m']),
  'numbers-a-e-c': numbersFam(['A', 'E', 'C'], ['4', '5', '6m']),
  'capo-math': capoFam,
  'chords-outside': outsideFam,
  'time-signatures': timeSignatures,
  'click-2-4': rhythmFam({ patterns: ['quarters', 'eighths'], bpms: [70, 80], extra: { click: ['2-4'] }, help: (p) => (p.click === '1' ? 'The click plays on beat 1 only.' : 'The click plays on 2 and 4 only, like a snare.') }),
  pushes: rhythmFam({ patterns: ['push-4and', 'stop-3', 'stop-2and'], bpms: [64, 70, 76], help: (p) => (String(p.pattern).startsWith('stop') ? 'Lay the strumming hand on the strings right after the last hit: silence until the next bar.' : 'Change on the & of 4 and let it ring over beat 1.') }),
  dynamics: {
    space: (rung) => (rung === 7 ? { key: OPEN5 } : { level: ['soft', 'medium', 'full'], bpm: [68, 76] }),
    make: (ctx) => {
      if (ctx.rung === 7) return songQ(ctx, str(ctx.params, 'key'), ['1', '4', '6m', '5'], 76, 'soft verse, medium pre-chorus, full chorus, then pull back');
      const level = str(ctx.params, 'level');
      const pattern = level === 'soft' ? 'hold' : level === 'medium' ? 'quarters' : 'eighths';
      const how = level === 'soft' ? 'one strum a bar, let it ring' : level === 'medium' ? 'quarter notes, a medium touch' : '8ths across all the strings, dig in';
      return rhythmFam({ patterns: [pattern], bpms: [num(ctx.params, 'bpm')], help: () => `${level[0]!.toUpperCase()}${level.slice(1)}: ${how}.` }).make({ ...ctx, params: { ...ctx.params, pattern } });
    },
  },
  register: registerFam,
  'arpeggiate-chord': arpeggiateFam,
  'pads-holds': rhythmFam({ patterns: ['hold'], bpms: [60, 68, 76], help: () => 'One strum a bar. Let it ring and land the next chord on 1, or swell it in with the volume knob.' }),
  'hear-in-song': hearInSong,
  'key-change-ear': keyChange,
  // Stage 2: any key, and by ear
  'notes-e-string': fretNotes([0]),
  'notes-a-string': fretNotes([1]),
  'major-scale-shape': scaleOnString,
  'all-12-keys': spellFam,
  'circle-of-fifths': circleFam,
  'numbers-all-keys': numbersFam(OTHER7, ['4', '5', '6m']),
  'two-three-minor': numbersFam([...OPEN5, 'F', 'Bb'], ['2m', '3m']),
  'slash-chords': slashFam,
  'transpose-set': transposeFam,
  'octave-shapes': octaveFam,
  'hear-home': earHome,
  'degrees-135': earDegree([1, 3, 5]),
  'all-7-degrees': earDegree(range(1, 7)),
  'bass-motion': earChord(['4', '5', '6m'], ['4', '5', '6m'], 'From the 1, where did the bass go?'),
  'chord-numbers-ear': earChord(FOUR, FOUR),
  'eighths-70': rhythmFam({ patterns: ['eighths', 'ddu-udu'], bpms: [60, 65, 70] }),
  'sixteenth-strum': rhythmFam({ patterns: ['sixteenth-a', 'sixteenth-b', 'sixteenth-c'], bpms: [60, 66, 72] }),
  'form-bars': formBars,
  'songs-in-three': rhythmFam({ patterns: ['three-strum', 'three-bass'], bpms: [72, 84, 90] }),
  'changes-5-keys': changesFam({ keys: OPEN5, progs: PROG_SETS.four!, bpms: [50, 60, 70], help: 'Open or barre chords, a bar each.' }),
  'sus-add9': susFam,
  'notes-all-strings': fretNotes([0, 1, 2, 3, 4, 5]),
  'barre-any-root': barreRoot,
  'capo-or-barre': capoOrBarre,
  'changes-any-key': changesFam({ keys: OTHER7, progs: PROG_SETS.four!, bpms: [50, 60, 70], help: 'Barre chords from the grid.' }),
  // Stage 3: triads and fills
  'triad-build': triadBuild,
  'triad-inversions': triadShapes({ set: '1-2-3', qualities: ['maj', 'min'], roots: TRIAD_ROOTS, forms: ['top'], rungs3and4: false }),
  'interval-shapes': intervalFam,
  'triad-thirds': triadShapes({ set: '1-2-3', qualities: ['maj', 'min'], roots: TRIAD_ROOTS, forms: ['third'], rungs3and4: false }),
  'caged-map': cagedFam,
  'nearest-triad': nearestTriad,
  'major-minor': earQuality(['', 'm', 'sus4']),
  'hear-2m-3m': earChord(['2m', '3m', '6m'], ['2m', '3m', '4', '5', '6m']),
  'four-chord-loops': earLoop(LOOPS_4),
  'hear-walk-down': earLoop(LOOPS_SLASH, true),
  'picked-eighths': rhythmFam({ patterns: ['eighths'], bpms: [70, 80, 90] }),
  'sixteenth-syncopation': rhythmFam({ patterns: ['sync-332', 'sync-a', 'sync-b'], bpms: [60, 66, 72] }),
  'muted-chuck': rhythmFam({ patterns: ['chuck-24'], bpms: [70, 76, 80] }),
  'triads-top-major': triadShapes({ set: '1-2-3', qualities: ['maj'], roots: TRIAD_ROOTS, forms: ['name', 'top', 'third'], rungs3and4: true }),
  'triads-top-minor': triadShapes({ set: '1-2-3', qualities: ['min'], roots: TRIAD_ROOTS, forms: ['name', 'top', 'third'], rungs3and4: true }),
  'triad-map-top': triadMap,
  'triads-set-234': triadShapes({ set: '2-3-4', qualities: ['maj', 'min'], roots: TRIAD_ROOTS, forms: ['name', 'top', 'third'], rungs3and4: true }),
  'triads-set-345': triadShapes({ set: '3-4-5', qualities: ['maj', 'min'], roots: TRIAD_ROOTS, forms: ['name', 'top', 'third'], rungs3and4: true }),
  'voice-led-1564': changesFam({ keys: OPEN5, progs: ['1-5-6m-4'], bpms: [60, 66, 70], help: 'Nearest triads: the top note steps or stays.', song: 70 }),
  'sus-add9-fills': susFills,
  // Stage 4: lines and melodies
  'pent-from-triads': pentFromTriads,
  'thirds-sixths': thirdsSixths,
  'melody-short': earMelody(3),
  'melody-long': earMelody(5),
  'fills-land-1': fillsLand,
  'major-pentatonic': positionsFam('majorPentatonic'),
  'minor-pent-6m': positionsFam('minorPentatonic'),
  'major-positions': positionsFam('major'),
  'double-stops-3rds': doubleStopFam('thirds'),
  'double-stops-6ths': doubleStopFam('sixths'),
  arpeggios: arpeggioFam,
  'fills-on-triads': fillsFam,
  // Stage 5: chord tones and simple lead
  'seventh-chords': seventhFam,
  'aim-thirds': aimThirds,
  'chord-tone-numbers': chordToneNumbers,
  'arrangement-roles': rolesFam,
  'minor-key-numbers': numbersFam(MINOR_KEYS, ['1', '4', '5', '6m', '2m']),
  'chord-quality': earQuality(['', 'm', '7', 'maj7', 'sus4', 'dim']),
  'progressions-ear': earLoop(LOOPS_ALL),
  'song-chart-ear': songChartEar,
  'phrases-2-4': phrases,
  'play-to-loops': rhythmFam({ patterns: ['ddu-udu', 'sixteenth-b'], bpms: [68, 76, 84], help: () => 'Over a drum loop: lock to the hi-hat.' }),
  'mute-4-bars': rhythmFam({ patterns: ['eighths', 'ddu-udu'], bpms: [68, 76], extra: { rest: ['4'] }, help: (p) => `Play 4 bars, mute ${p.rest} bars, come back in on beat 1.` }),
  'chord-tones-changes': chordTonesChanges,
  'land-thirds': lineOverChanges('thirds'),
  'simple-solo': lineOverChanges('solo'),
  // Stage 6: styles (electives)
  'requinto-tremolo': roadFam(['trem-one', 'trem-melody'], 'Em'),
  'requinto-thirds-sixths': requintoThirdsSixths,
  'requinto-trio-intro': roadFam(['trio-intro'], 'Em'),
  bolero: roadRhythm(['bolero'], 'Em'),
  'vals-ranchera': roadRhythm(['ranchera'], 'G'),
  'polka-corrido': roadRhythm(['polka', 'corrido'], 'G'),
  huapango: roadRhythm(['huapango'], 'G'),
  cumbia: roadRhythm(['cumbia'], 'Am'),
};

// ---------------------------------------------------------------- public API

function familyFor(atomId: string): Family {
  const f = FAMILIES[atomId];
  if (!f) throw new Error(`No question family for atom "${atomId}"`);
  return f;
}

/** True when templates exist for the atom. */
export const hasTemplates = (atomId: string) => atomId in FAMILIES;

/**
 * The parameter values an atom's rung draws from. With `transfer`, the
 * atom's `spec.transferParams` replace the matching dimensions (new keys, a
 * new string set...), so the picker can weight weak values in either.
 */
export function paramSpace(atomId: string, rung: Rung, transfer = false): ParamSpace {
  const base: ParamSpace = {};
  for (const [k, v] of Object.entries(familyFor(atomId).space(rung))) if (v) base[k] = v;
  if (!transfer) return base;
  const atom = atomById(atomId);
  const out: ParamSpace = { ...base };
  for (const [k, v] of Object.entries(atom?.spec.transferParams ?? {})) {
    if (!(k in base)) continue;
    const vals = v.split(',').map((x) => x.trim());
    const numeric = (base[k] ?? []).every((x) => typeof x === 'number') && vals.every((x) => x !== '' && !Number.isNaN(Number(x)));
    out[k] = numeric ? vals.map(Number) : vals;
  }
  return out;
}

/**
 * One question for an atom at a rung. `params` pins any dimensions (the
 * picker passes weak values here); the rest are drawn at random. Throws if
 * the atom has no template for that rung.
 */
export function generate(atom: AtomDef, rung: Rung, opts: { rng: Rng; params?: Partial<QuestionParams>; transfer?: boolean }): Question {
  if (!atom.rungs.includes(rung)) throw new Error(`Atom "${atom.id}" has no rung ${rung}`);
  const transfer = !!opts.transfer;
  const space = paramSpace(atom.id, rung, transfer);
  const params: QuestionParams = {};
  for (const [k, vals] of Object.entries(space)) {
    const given = opts.params?.[k];
    params[k] = given !== undefined ? given : pickOne(vals, opts.rng);
  }
  return familyFor(atom.id).make({ atom, rung, rng: opts.rng, transfer, params });
}
