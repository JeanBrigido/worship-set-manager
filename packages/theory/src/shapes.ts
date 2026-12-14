import { type Chord, chordIntervals, chordPitchClasses, chordQuality, formatChord, parseChord } from './chords';
import { fretMidi } from './fretboard';
import { type Key, allKeys, keyName } from './keys';
import { chordToNumber } from './nashville';
import { type AccidentalStyle, type Note, formatNote, letterOffset, mod12, noteToPc, spellWithLetter } from './notes';

/**
 * Chord shapes for the chord library: open chords, movable barre chords
 * (E-shape and A-shape) and diminished chords. Frets run low E to high E;
 * null is a muted string. Every shape is checked in the tests to sound
 * exactly the notes of the chord it names.
 */

export type ShapeFamily = 'open' | 'barre' | 'diminished';
/** 0 = open or not fretted; 'T' = thumb over the neck. */
export type Finger = 0 | 1 | 2 | 3 | 4 | 'T';

export interface ChordShape {
  id: string;
  /** Chord symbol, ASCII: "F#m", "C#dim7", "D/F#". */
  name: string;
  family: ShapeFamily;
  /** "Open major", "E-shape barre, fret 2". */
  kind: string;
  frets: readonly (number | null)[];
  fingers: readonly Finger[];
  /** One finger flat across strings `from`..`to` (0 = low E) at `fret`. */
  barre?: { fret: number; from: number; to: number };
  tip: string;
}

type Raw = [name: string, kind: string, frets: string, fingers: string, tip: string];

const parseFrets = (s: string) => s.split(' ').map((f) => (f === 'x' ? null : Number(f)));
const parseFingers = (s: string) => s.split(' ').map((f) => (f === 'T' ? 'T' : Number(f))) as Finger[];

const OPEN: Raw[] = [
  ['G', 'Open major', '3 2 0 0 3 3', '2 1 0 0 3 4', 'Ring and pinky sit on fret 3 of the top two strings. Cadd9, Em7 and Dsus4 keep those same two fingers, so they stay planted when you change.'],
  ['C', 'Open major', 'x 3 2 0 1 0', '0 3 2 0 1 0', 'Arch your fingers so the open G and high E ring. Skip the low E string.'],
  ['D', 'Open major', 'x x 0 2 3 2', '0 0 0 1 3 2', 'Strum from the D string down. The low strings muddy it.'],
  ['A', 'Open major', 'x 0 2 2 2 0', '0 0 1 2 3 0', 'Three fingers squeezed into fret 2. If the high E is choked, try fingers 2, 1, 3 instead.'],
  ['E', 'Open major', '0 2 2 1 0 0', '0 2 3 1 0 0', 'The biggest, fullest open chord. Strum all six strings.'],
  ['Em', 'Open minor', '0 2 2 0 0 0', '0 2 3 0 0 0', 'Em is G with one note changed. That is why 1 to 6m sounds so smooth in G.'],
  ['Am', 'Open minor', 'x 0 2 2 1 0', '0 0 2 3 1 0', 'Same shape as E, one string over. Moving between them is just a slide across.'],
  ['Dm', 'Open minor', 'x x 0 2 3 1', '0 0 0 2 3 1', 'Keep the index finger curved so it only presses the high E.'],
  ['Cadd9', 'Open add9', 'x 3 2 0 3 3', '0 2 1 0 3 4', 'Like G, keep ring and pinky on fret 3 of the top strings and move only two fingers. The go-to C in worship songs.'],
  ['Em7', 'Open minor 7', '0 2 2 0 3 3', '0 1 2 0 3 4', 'G with two fingers moved. Soft and open; great for the 6m in G.'],
  ['Dsus4', 'Open sus4', 'x x 0 2 3 3', '0 0 0 1 2 3', 'Use it on its own, or hammer the pinky on and off a D chord for movement.'],
  ['Dsus2', 'Open sus2', 'x x 0 2 3 0', '0 0 0 1 3 0', 'Lift the middle finger off a D. Alternate D, Dsus2, D, Dsus4 to decorate a long chord.'],
  ['Asus2', 'Open sus2', 'x 0 2 2 0 0', '0 0 1 2 0 0', 'An A with the B string open. It floats, so it suits pads and intros.'],
  ['Asus4', 'Open sus4', 'x 0 2 2 3 0', '0 0 1 2 4 0', 'Pinky on fret 3 of the B string, then lift it to land back on A.'],
  ['E7', 'Open dominant 7', '0 2 0 1 0 0', '0 2 0 1 0 0', 'An E with the ring finger lifted. Strong pull toward A.'],
  ['A7', 'Open dominant 7', 'x 0 2 0 2 0', '0 0 2 0 3 0', 'An A with the G string open. Pulls toward D.'],
  ['B7', 'Open dominant 7', 'x 2 1 2 0 2', '0 2 1 3 0 4', 'The open 5 in E. Four fingers, so place them all at once rather than one by one.'],
  ['D/F#', 'Slash chord', '2 x 0 2 3 2', 'T 0 0 1 3 2', 'Wrap your thumb over the neck for the low F♯, and let the thumb mute the A string. Walks the bass from G down to Em.'],
  ['G/B', 'Slash chord', 'x 2 0 0 3 3', '0 1 0 0 3 4', 'A G with B in the bass. Walks the bass from C up to G or down to Am.'],
];

const DIMINISHED: Raw[] = [
  ['G#dim', 'Diminished, root on low E', '4 5 6 4 x x', '1 2 4 1 0 0', 'A passing chord in G: G, G♯dim, Am. The bass climbs a half step at a time and the tension resolves into the 2m.'],
  ['F#dim', 'Diminished, root on low E', '2 3 4 2 x x', '1 2 4 1 0 0', 'The 7° in G. Same shape as G♯dim, two frets lower.'],
  ['Bdim', 'Diminished, root on A', 'x 2 3 4 3 x', '0 1 2 4 3 0', 'Mute the low E with the tip of your index and the high E with the underside of your fingers.'],
  ['C#dim', 'Diminished, root on A', 'x 4 5 6 5 x', '0 1 2 4 3 0', 'Same shape as Bdim, two frets higher. Passes from D up to Em, or from C to Dm.'],
  ['D#dim', 'Diminished, root on A', 'x 6 7 8 7 x', '0 1 2 4 3 0', 'Passes from E up to F♯m, or from D to Em.'],
  ['C#dim7', 'Diminished 7, top four strings', 'x x 2 3 2 3', '0 0 1 3 2 4', 'Four notes, all a minor third apart, so the same shape moved up three frets is the same chord.'],
];

/** Barre chords worship keys use most. Any other root comes from `barreShape`. */
const BARRE_NAMES = ['F', 'F#m', 'Gm', 'G#m', 'Bb', 'Bm', 'B', 'Cm', 'C#m', 'Eb', 'Ab', 'F#'];

function fromRaw(family: ShapeFamily, [name, kind, frets, fingers, tip]: Raw): ChordShape {
  return { id: `${family}:${name}`, name, family, kind, frets: parseFrets(frets), fingers: parseFingers(fingers), tip };
}

export type BarreForm = 'E' | 'A';
export type BarreQuality = '' | 'm' | '7' | 'm7';

const E_FORMS: Record<BarreQuality, { offsets: number[]; fingers: string }> = {
  '': { offsets: [0, 2, 2, 1, 0, 0], fingers: '1 3 4 2 1 1' },
  m: { offsets: [0, 2, 2, 0, 0, 0], fingers: '1 3 4 1 1 1' },
  '7': { offsets: [0, 2, 0, 1, 0, 0], fingers: '1 3 1 2 1 1' },
  m7: { offsets: [0, 2, 0, 0, 0, 0], fingers: '1 3 1 1 1 1' },
};
const A_FORMS: Record<BarreQuality, { offsets: number[]; fingers: string }> = {
  '': { offsets: [0, 2, 2, 2, 0], fingers: '0 1 3 3 3 1' },
  m: { offsets: [0, 2, 2, 1, 0], fingers: '0 1 3 4 2 1' },
  '7': { offsets: [0, 2, 0, 2, 0], fingers: '0 1 3 1 4 1' },
  m7: { offsets: [0, 2, 0, 1, 0], fingers: '0 1 3 1 2 1' },
};

const ordinalFret = (n: number) => `fret ${n}`;

/** The movable barre shape for `root` + quality, with the barre on frets 1-12. */
export function barreShape(root: Note, quality: BarreQuality, form: BarreForm): ChordShape {
  const name = formatNote(root) + quality;
  const pc = noteToPc(root);
  const fret = mod12(pc - (form === 'E' ? 4 : 9)) || 12;
  const table = form === 'E' ? E_FORMS[quality] : A_FORMS[quality];
  const frets = form === 'E' ? table.offsets.map((o) => fret + o) : [null, ...table.offsets.map((o) => fret + o)];
  const open = form === 'E' ? (quality === 'm' ? 'Em' : quality === '7' ? 'E7' : quality === 'm7' ? 'Em7' : 'E') : quality === 'm' ? 'Am' : quality === '7' ? 'A7' : quality === 'm7' ? 'Am7' : 'A';
  const tip =
    form === 'E'
      ? `An open ${open} shape moved up so your index finger is the nut, at ${ordinalFret(fret)}. The root is on the low E string, so slide the same shape to any fret for a new chord.`
      : quality === ''
        ? `An open A shape moved up to ${ordinalFret(fret)}. Flatten your ring finger across three strings and let it mute the high E if it has to. The root is on the A string.`
        : `An open ${open} shape moved up to ${ordinalFret(fret)}. Only the A and high E strings need the barre, so don't squeeze the whole finger.`;
  return {
    id: `barre:${form}:${name}`,
    name,
    family: 'barre',
    kind: `${form}-shape barre, ${ordinalFret(fret)}`,
    frets,
    fingers: parseFingers(table.fingers),
    barre: { fret, from: form === 'E' ? 0 : 1, to: 5 },
    tip,
  };
}

/** The easier of the two barre shapes: the one lower on the neck, E-shape on a tie. */
function preferredBarre(root: Note, quality: BarreQuality): ChordShape {
  const e = barreShape(root, quality, 'E');
  const a = barreShape(root, quality, 'A');
  return (a.barre!.fret < e.barre!.fret ? a : e);
}

let library: { open: ChordShape[]; barre: ChordShape[]; diminished: ChordShape[] } | null = null;

/** The chord library, by tab. */
export function chordLibrary(): { open: ChordShape[]; barre: ChordShape[]; diminished: ChordShape[] } {
  library ??= {
    open: OPEN.map((r) => fromRaw('open', r)),
    barre: BARRE_NAMES.map((n) => {
      const c = parseChord(n)!;
      return preferredBarre(c.root, c.suffix as BarreQuality);
    }),
    diminished: DIMINISHED.map((r) => fromRaw('diminished', r)),
  };
  return library;
}

/** Sounding MIDI notes of a shape, low string first. */
export function shapeMidi(shape: Pick<ChordShape, 'frets'>): number[] {
  const out: number[] = [];
  shape.frets.forEach((f, s) => {
    if (f !== null) out.push(fretMidi(s, f));
  });
  return out;
}

/** True if the shape sounds exactly the chord's notes, with the right bass note. */
export function shapePlays(shape: Pick<ChordShape, 'frets'>, chord: Chord): boolean {
  const midi = shapeMidi(shape);
  if (!midi.length) return false;
  const pcs = new Set(midi.map(mod12));
  const want = new Set(chordPitchClasses(chord));
  if (pcs.size !== want.size || Array.from(want).some((p) => !pcs.has(p))) return false;
  const bass = noteToPc(chord.bass ?? chord.root);
  // A diminished 7th is symmetrical: any of its notes can sit at the bottom.
  if (chord.suffix === 'dim7') return true;
  return mod12(midi[0]!) === bass;
}

function sameChord(a: Chord, b: Chord): boolean {
  if (noteToPc(a.root) !== noteToPc(b.root) || a.suffix !== b.suffix) return false;
  if (!a.bass !== !b.bass) return false;
  return !a.bass || noteToPc(a.bass) === noteToPc(b.bass!);
}

/**
 * Every shape the library has for a chord, easiest first. Roots and qualities
 * not in the fixed lists get generated barre or diminished shapes.
 */
export function shapesFor(chord: Chord): ChordShape[] {
  const lib = chordLibrary();
  const out: ChordShape[] = [];
  for (const s of [...lib.open, ...lib.barre, ...lib.diminished]) {
    const c = parseChord(s.name);
    if (c && sameChord(c, chord)) out.push(s);
  }
  if (!chord.bass && ['', 'm', '7', 'm7'].includes(chord.suffix)) {
    for (const form of ['E', 'A'] as const) {
      const b = barreShape(chord.root, chord.suffix as BarreQuality, form);
      if (!out.some((s) => s.family === 'barre' && s.frets.join() === b.frets.join())) out.push(b);
    }
  }
  if (!chord.bass && chord.suffix === 'dim' && !out.length) out.push(...movableDim(chord));
  if (!chord.bass && chord.suffix === 'dim7' && !out.length) out.push(movableDim7(chord));
  return out
    .map((s) => (s.family === 'barre' || s.family === 'diminished' ? { ...s, name: chordSymbol(chord) } : s))
    .sort((a, b) => familyRank(a) - familyRank(b) || lowestFret(a) - lowestFret(b));
}

const familyRank = (s: ChordShape) => (s.family === 'open' ? 0 : 1);
const lowestFret = (s: ChordShape) => Math.min(...s.frets.filter((f): f is number => f !== null && f > 0), 99);

function movableDim(chord: Chord): ChordShape[] {
  const pc = noteToPc(chord.root);
  const name = chordSymbol(chord);
  const e = mod12(pc - 4) || 12;
  const a = mod12(pc - 9) || 12;
  return [
    { id: `diminished:E:${name}`, name, family: 'diminished', kind: 'Diminished, root on low E', frets: [e, e + 1, e + 2, e, null, null], fingers: [1, 2, 4, 1, 0, 0], tip: 'Roll the index finger so it touches the G string as well. Mute the top two strings.' },
    { id: `diminished:A:${name}`, name, family: 'diminished', kind: 'Diminished, root on A', frets: [null, a, a + 1, a + 2, a + 1, null], fingers: [0, 1, 2, 4, 3, 0], tip: 'Mute the low E with the tip of your index and the high E with the underside of your fingers.' },
  ];
}

function movableDim7(chord: Chord): ChordShape {
  const pcs = new Set(chordPitchClasses(chord));
  let b = 1;
  while (!pcs.has(mod12(2 + b))) b++;
  const name = chordSymbol(chord);
  return {
    id: `diminished:7:${name}`,
    name,
    family: 'diminished',
    kind: 'Diminished 7, top four strings',
    frets: [null, null, b, b + 1, b, b + 1],
    fingers: [0, 0, 1, 3, 2, 4],
    tip: 'Four notes, all a minor third apart, so the same shape moved up three frets is the same chord.',
  };
}

const chordSymbol = (c: Chord) => formatChord(c);

// ---------------------------------------------------------------- describing a chord

/** Letter steps above the root for each interval, so tones are spelled properly (F♯, not G♭, in D). */
function letterSteps(semitones: number, quality: string): number {
  switch (semitones) {
    case 0:
      return 0;
    case 1:
    case 2:
      return 1;
    case 3:
    case 4:
      return 2;
    case 5:
      return 3;
    case 6:
      return quality === 'diminished' || quality === 'half-diminished' ? 4 : 3;
    case 7:
      return 4;
    case 8:
      return quality === 'augmented' ? 4 : 5;
    case 9:
      return quality === 'diminished' ? 6 : 5;
    default:
      return 6;
  }
}

/** The chord's notes, spelled: G♯dim → G♯, B, D. */
export function chordToneNames(chord: Chord, style: AccidentalStyle = 'unicode'): string[] {
  const quality = chordQuality(chord);
  const rootPc = noteToPc(chord.root);
  const seen = new Set<number>();
  const out: string[] = [];
  for (const i of chordIntervals(chord)) {
    const pc = mod12(rootPc + i);
    if (seen.has(pc)) continue;
    seen.add(pc);
    const note = spellWithLetter(letterOffset(chord.root.letter, letterSteps(mod12(i), quality)), pc);
    out.push(formatNote(note, style));
  }
  return out;
}

const DIATONIC: Record<number, string> = { 1: 'major', 2: 'minor', 3: 'minor', 4: 'major', 5: 'major', 6: 'minor', 7: 'diminished' };
/** Guitar-friendly keys first, then the rest. */
const KEY_ORDER = ['G', 'C', 'D', 'A', 'E', 'F', 'Bb', 'Eb', 'B', 'Ab', 'Db', 'F#'];

/**
 * Where the chord belongs as a plain diatonic chord: "the 1 in G", "the 4 in D".
 * Easiest keys first.
 */
export function chordRoles(chord: Chord, max = 3): Array<{ key: Key; number: string }> {
  if (chord.bass) return [];
  const raw = chordQuality(chord);
  // Sus and add chords stand in for the plain major chord; a dominant 7 only lives on the 5.
  const quality = raw === 'suspended' ? 'major' : raw;
  const dominantOnly = /^(7|9|13)/.test(chord.suffix);
  const keys = allKeys('major').sort((a, b) => KEY_ORDER.indexOf(keyName(a)) - KEY_ORDER.indexOf(keyName(b)));
  const out: Array<{ key: Key; number: string }> = [];
  for (const key of keys) {
    const n = chordToNumber(chord, key);
    if (n.accidental !== 0 || DIATONIC[n.degree] !== quality) continue;
    if (dominantOnly && n.degree !== 5) continue;
    if (raw === 'suspended' && n.degree === 7) continue;
    out.push({ key, number: `${n.degree}${quality === 'minor' ? 'm' : quality === 'diminished' ? '°' : ''}` });
    if (out.length >= max) break;
  }
  return out;
}
