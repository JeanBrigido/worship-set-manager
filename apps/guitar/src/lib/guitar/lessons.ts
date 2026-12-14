import {
  type Chord,
  type FretNote,
  type Key,
  LICKS,
  TRIAD_STRINGS,
  arpeggioOrder,
  doubleStops,
  formatChord,
  keyName,
  numberToChord,
  parseNumber,
  placeLick,
  shapesFor,
  suggestCapo,
  triadPath,
} from '@wsm/theory';

/**
 * Embellishment lessons for a second guitarist: color, not doubling. Each
 * lesson builds its tab for the key you pick, so the same lesson works for
 * every song.
 */

export interface TabStep {
  notes: FretNote[];
  beats: number;
  /** Shown above the column: a chord name or a number. */
  label?: string;
  /** This note is hammered on (h) or pulled off (p) from the one before. */
  tech?: 'h' | 'p';
}

export interface LessonPart {
  title: string;
  text: string;
  steps: TabStep[];
}

export interface LessonContent {
  /** Capo for this lesson's shapes, 0 for none. Tab frets are counted from the capo. */
  capo: number;
  shapeKey: Key;
  parts: LessonPart[];
  /** The looper progression to practice it over. */
  loop: string;
}

export type LessonCategory = 'hammer' | 'partials' | 'arpeggio' | 'double-stops' | 'fills';

export interface Lesson {
  id: string;
  category: LessonCategory;
  title: string;
  summary: string;
  build: (key: Key) => LessonContent;
}

export const CATEGORY_NAMES: Record<LessonCategory, string> = {
  hammer: 'Sus and add9 hammer-ons',
  partials: 'Partial chords up the neck',
  arpeggio: 'Arpeggio patterns',
  'double-stops': 'Double stops',
  fills: 'Fills between vocal lines',
};

const chordOf = (n: string, key: Key) => numberToChord(parseNumber(n)!, key);
const name = (c: Chord) => formatChord(c, 'unicode');
const strumOf = (frets: readonly (number | null)[]): FretNote[] => frets.flatMap((fret, string) => (fret === null ? [] : [{ string, fret }]));

// ---------------------------------------------------------------- hammer-ons

interface Decoration {
  /** The chord shape, low E to high E. */
  frets: (number | null)[];
  string: number;
  /** Fret of the decoration note and of the chord note it resolves to. */
  color: number;
  chordFret: number;
  colorName: string;
  how: string;
}

/** Hand-written decorations for the open shapes in the five capo keys. */
const DECORATIONS: Record<string, Decoration> = {
  D: { frets: [null, null, 0, 2, 3, 2], string: 5, color: 0, chordFret: 2, colorName: 'Dsus2', how: 'Let the high E ring open, then hammer your middle finger onto fret 2.' },
  A: { frets: [null, 0, 2, 2, 2, 0], string: 4, color: 0, chordFret: 2, colorName: 'Asus2', how: 'Lift the finger on the B string, then hammer it back down onto fret 2.' },
  G: { frets: [3, 2, 0, 0, 3, 3], string: 1, color: 3, chordFret: 2, colorName: 'Gsus4', how: 'Move your index from fret 2 to fret 3 of the A string, then pull back off to fret 2.' },
  C: { frets: [null, 3, 2, 0, 1, 0], string: 4, color: 3, chordFret: 1, colorName: 'Cadd9', how: 'Put your pinky on fret 3 of the B string, then pull it off onto fret 1.' },
  E: { frets: [0, 2, 2, 1, 0, 0], string: 3, color: 2, chordFret: 1, colorName: 'Esus4', how: 'Add your pinky on fret 2 of the G string, then pull it off onto fret 1.' },
  Em: { frets: [0, 2, 2, 0, 0, 0], string: 2, color: 4, chordFret: 2, colorName: 'Em(add9)', how: 'Reach your pinky to fret 4 of the D string, then pull it off onto fret 2.' },
  Am: { frets: [null, 0, 2, 2, 1, 0], string: 4, color: 0, chordFret: 1, colorName: 'Asus2', how: 'Lift the index finger off the B string, then hammer it back onto fret 1.' },
  F: { frets: [1, 3, 3, 2, 1, 1], string: 3, color: 3, chordFret: 2, colorName: 'Fsus4', how: 'Add your pinky on fret 3 of the G string, then pull it off onto fret 2.' },
  Bm: { frets: [null, 2, 4, 4, 3, 2], string: 4, color: 2, chordFret: 3, colorName: 'Bsus2', how: 'Lift the middle finger so the barre sounds on the B string, then hammer back to fret 3.' },
};

function hammerLesson(key: Key): LessonContent {
  const capo = suggestCapo(key);
  const shapeKey = capo.shapeKey;
  const parts: LessonPart[] = [];
  for (const n of ['1', '4', '5', '6m']) {
    const c = chordOf(n, shapeKey);
    const d = DECORATIONS[formatChord(c)];
    if (!d) continue;
    const from = d.color < d.chordFret || d.color === 0 ? 'h' : 'p';
    parts.push({
      title: `The ${n}: ${name(c)} with ${d.colorName.replace('#', '♯')}`,
      text: d.how,
      steps: [
        { notes: strumOf(d.frets), beats: 2, label: name(c) },
        { notes: [{ string: d.string, fret: d.color }], beats: 1, label: d.colorName.replace('#', '♯') },
        { notes: [{ string: d.string, fret: d.chordFret }], beats: 1, tech: from },
        { notes: strumOf(d.frets.map((f, s) => (s === d.string ? d.color : f))), beats: 2, label: d.colorName.replace('#', '♯') },
        { notes: strumOf(d.frets), beats: 2, label: name(c) },
      ],
    });
  }
  return { capo: capo.capo, shapeKey, parts, loop: '1-5-6m-4' };
}

// ---------------------------------------------------------------- partial chords

function partialsLesson(key: Key): LessonContent {
  const numbers = ['1', '5', '6m', '4'];
  const chords = numbers.map((n) => chordOf(n, key));
  const parts: LessonPart[] = [];
  for (const [around, strings, where] of [
    [8, TRIAD_STRINGS.top, 'top three strings, around fret 8'],
    [12, TRIAD_STRINGS.top, 'top three strings, around fret 12'],
    [6, TRIAD_STRINGS.middle, 'D, G and B strings, around fret 6'],
  ] as const) {
    const path = triadPath(chords, around, strings);
    if (path.length !== chords.length) continue;
    parts.push({
      title: `1 5 6m 4 on the ${where}`,
      text:
        around === 8
          ? 'Three notes per chord, high above the open chords the main guitarist plays. Each shape is a slice of a barre chord. Strum lightly or pick the three notes one at a time.'
          : around === 12
            ? 'The same loop an octave above the open chords. Thin and bright: good for a big chorus where the main guitar is strumming hard.'
            : 'A warmer middle voicing for verses. Mute the high E with the underside of your fingers.',
      steps: path.map((t, i) => ({ notes: t.notes, beats: 4, label: `${numbers[i]} ${name(chords[i]!)}` })),
    });
  }
  return { capo: 0, shapeKey: key, parts, loop: '1-5-6m-4' };
}

// ---------------------------------------------------------------- arpeggios

function arpeggioLesson(key: Key): LessonContent {
  const capo = suggestCapo(key);
  const shapeKey = capo.shapeKey;
  const parts: LessonPart[] = [];
  const numbers = ['1', '4', '5', '6m'];
  const steps: TabStep[] = [];
  for (const n of numbers) {
    const c = chordOf(n, shapeKey);
    const shape = shapesFor(c)[0];
    if (!shape) continue;
    arpeggioOrder(shape.frets).forEach((note, i) => steps.push({ notes: [note], beats: 0.5, label: i === 0 ? `${n} ${name(c)}` : undefined }));
  }
  parts.push({
    title: 'Up and back down each chord',
    text: 'Hold the chord and pick from the root string up to the high E, then back down: eight even notes a bar. Let every note ring into the next.',
    steps,
  });
  const top: TabStep[] = [];
  for (const n of numbers) {
    const c = chordOf(n, shapeKey);
    const shape = shapesFor(c)[0];
    if (!shape) continue;
    const highs = shape.frets.map((fret, string) => ({ string, fret })).filter((x): x is FretNote => x.fret !== null && x.string >= 3);
    const pattern = [highs[0], highs[2], highs[1], highs[2]].filter(Boolean) as FretNote[];
    [...pattern, ...pattern].forEach((note, i) => top.push({ notes: [note], beats: 0.5, label: i === 0 ? `${n} ${name(c)}` : undefined }));
  }
  parts.push({
    title: 'Top three strings only',
    text: 'G, E, B, E: a rolling pattern on the top strings that stays out of the bass and the main guitar’s strum.',
    steps: top,
  });
  return { capo: capo.capo, shapeKey, parts, loop: '1-4-6m-5' };
}

// ---------------------------------------------------------------- double stops

function doubleStopLesson(key: Key): LessonContent {
  const parts: LessonPart[] = [];
  for (const interval of ['thirds', 'sixths'] as const) {
    const all = doubleStops(key, interval, 0, 15);
    const start = all.findIndex((d) => d.low.degree === 1 && d.low.fret >= 2);
    const ladder = (start >= 0 ? all.slice(start, start + 8) : all.slice(0, 8)).filter(Boolean);
    parts.push({
      title: interval === 'thirds' ? 'Thirds on the G and B strings' : 'Sixths on the G and high E strings',
      text:
        interval === 'thirds'
          ? 'Two notes, a third apart, climbing the scale. Slide between neighbours for a sweet, vocal sound.'
          : 'Skip the B string and mute it with the finger on the G string. Sixths sound wide and open: classic gospel fills.',
      steps: ladder.map((d) => ({ notes: [d.low, d.high], beats: 1, label: `${d.low.degree}` })),
    });
  }
  return { capo: 0, shapeKey: key, parts, loop: '1-4-1-5' };
}

// ---------------------------------------------------------------- fills

function fillsLesson(key: Key): LessonContent {
  const parts: LessonPart[] = LICKS.map((lick) => ({
    title: lick.name,
    text: lick.when,
    steps: placeLick(key, lick, 7).map((note, i) => ({ notes: [note], beats: i === lick.notes.length - 1 ? 2 : 0.5, label: String(lick.notes[i]![0]) })),
  }));
  return { capo: 0, shapeKey: key, parts, loop: '1-5-6m-4' };
}

export const LESSONS: readonly Lesson[] = [
  { id: 'hammer-ons', category: 'hammer', title: 'Sus and add9 hammer-ons', summary: 'Decorate the 1, 4, 5 and 6m with one finger, in open shapes.', build: hammerLesson },
  { id: 'partials', category: 'partials', title: 'Three-note chords up the neck', summary: 'Play the loop high, where the main guitar isn’t.', build: partialsLesson },
  { id: 'arpeggios', category: 'arpeggio', title: 'Arpeggio patterns', summary: 'Pick through the chords instead of strumming them.', build: arpeggioLesson },
  { id: 'double-stops', category: 'double-stops', title: 'Thirds and sixths', summary: 'Two-note harmonies that sound like a second voice.', build: doubleStopLesson },
  { id: 'fills', category: 'fills', title: 'Fills between vocal lines', summary: 'Short answers in the gaps, built from the pentatonic.', build: fillsLesson },
];

export const lessonById = (id: string) => LESSONS.find((l) => l.id === id);

/** "Capo 2, play in A shapes" or "No capo". */
export function capoLine(c: LessonContent): string {
  return c.capo ? `Capo ${c.capo}, play ${keyName(c.shapeKey, 'unicode')} shapes. Tab frets count from the capo.` : 'No capo. Frets are counted from the nut.';
}
