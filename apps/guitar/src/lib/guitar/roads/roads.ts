import { fretMidi } from '@wsm/theory';
import type { Celluloid } from '../pick';

/**
 * Roads by style: the worship course, plus Lead and fills, Requinto and
 * Regional Mexican rhythm. A road is units of skills; each skill is one
 * exercise the app hears, climbed tempo by tempo until it's clean at the
 * target. Every exercise here is written for the app, none transcribed.
 */

// ---------------------------------------------------------------- tab

/** How a note is played. Legato notes (hammer, pull, slide) have no pick to hear, so they aren't graded. */
export type Tech = 'trem' | 'h' | 'p' | 'sl';

export interface TabNote {
  /** 0 = low E, 5 = high E. */
  string: number;
  fret: number;
  /** Beat it starts on, from the first beat of the exercise (0.5 = the "and" of 1). */
  beat: number;
  /** How long it lasts, in beats. */
  beats: number;
  tech?: Tech;
}

export interface TabExercise {
  kind: 'tab';
  beatsPerBar: 3 | 4;
  bars: number;
  notes: TabNote[];
  /** Frets count from a capo here (song parts); the notes sound this many semitones higher. */
  capo?: number;
}

// ---------------------------------------------------------------- strum

/** d down strum, u up strum, x slap-mute or chop, b a bass note picked. */
export type StrumKind = 'd' | 'u' | 'x' | 'b';

export interface StrumSlot {
  /** Beat in the pattern, from 0. */
  at: number;
  kind: StrumKind;
  accent?: boolean;
}

export interface StrumExercise {
  kind: 'strum';
  /** How the click groups beats. */
  beatsPerBar: 3 | 4;
  /** What a musician would call it: "3/4", "6/8". */
  meter: string;
  /** Click beats in one go of the pattern. */
  cycleBeats: number;
  slots: StrumSlot[];
  /** One chord per go of the pattern; the length is how many goes. */
  chords: string[];
}

export type Exercise = TabExercise | StrumExercise;

// ---------------------------------------------------------------- roads

export type RoadId = 'worship' | 'lead' | 'requinto' | 'mexican';

export interface Road {
  id: RoadId;
  title: string;
  blurb: string;
  color: Celluloid;
  /** Unit titles, in order. Worship has none: it's the course. */
  units: string[];
}

export interface Skill {
  id: string;
  road: RoadId;
  /** Index into the road's units. */
  unit: number;
  title: string;
  /** One line under the title on the map. */
  about: string;
  /** How to play it, before the first go. */
  how: string;
  exercise: Exercise;
  bpm: { start: number; target: number; step: number };
}

export const ROADS: readonly Road[] = [
  { id: 'worship', title: 'Worship rhythm', blurb: 'The course: numbers, rhythm, ears, the neck.', color: 'amber', units: [] },
  {
    id: 'lead',
    title: 'Lead and fills',
    blurb: 'Fills that answer the singer, climbs into the next chord, notes left to ring.',
    color: 'mint',
    units: ['Fills in the gaps', 'Let it ring'],
  },
  {
    id: 'requinto',
    title: 'Requinto',
    blurb: 'Tremolo, runs in thirds and sixths, and a trio-style intro.',
    color: 'cherry',
    units: ['Tremolo', 'Runs in thirds and sixths', 'The trio intro'],
  },
  {
    id: 'mexican',
    title: 'Regional Mexican rhythm',
    blurb: 'Ranchera waltz, corrido, bolero, polka, huapango with its slap-mute, and cumbia.',
    color: 'tortoise',
    units: ['In three', 'Bolero and polka', 'Huapango and cumbia'],
  },
];

export const roadById = (id: string) => ROADS.find((r) => r.id === id);

// Strings, for writing the tab below.
const E = 0,
  A = 1,
  D = 2,
  G = 3,
  B = 4,
  e = 5; // eslint-disable-line one-var

const n = (string: number, fret: number, beat: number, beats: number, tech?: Tech): TabNote => ({
  string,
  fret,
  beat,
  beats,
  ...(tech ? { tech } : {}),
});

/** Notes one after another, each `beats` long, from `from`. */
function line(from: number, beats: number, notes: Array<[number, number, Tech?]>): TabNote[] {
  return notes.map(([s, f, t], i) => n(s, f, from + i * beats, beats, t));
}

/** Broken intervals: lower then upper note of each pair, in eighths. */
function broken(from: number, pairs: Array<[[number, number], [number, number]]>): TabNote[] {
  return pairs.flatMap(([lo, hi], i) => [n(lo[0], lo[1], from + i, 0.5), n(hi[0], hi[1], from + i + 0.5, 0.5)]);
}

const tab = (bars: number, notes: TabNote[], beatsPerBar: 3 | 4 = 4): TabExercise => ({ kind: 'tab', beatsPerBar, bars, notes });

export const SKILLS: readonly Skill[] = [
  // ---------------------------------------------------------------- Lead and fills
  {
    id: 'fill-answer',
    road: 'lead',
    unit: 0,
    title: 'A fill that answers',
    about: 'Four notes after the line, home on the 1',
    how: 'Rest while the singer sings, then answer down the G pentatonic box and land on G. Pick every note.',
    exercise: tab(4, [
      ...line(2, 0.5, [
        [e, 3],
        [B, 5],
        [B, 3],
        [G, 4],
      ]),
      n(D, 5, 4, 2),
      ...line(10, 0.5, [
        [e, 5],
        [e, 3],
        [B, 5],
        [B, 3],
      ]),
      n(G, 4, 12, 2),
    ]),
    bpm: { start: 64, target: 96, step: 8 },
  },
  {
    id: 'fill-climb',
    road: 'lead',
    unit: 0,
    title: 'A climb into the next chord',
    about: 'Walk up and land on the new chord',
    how: 'Over G, climb three notes and land on C as the 4 arrives; then climb again and land on D for the 5.',
    exercise: tab(4, [
      ...line(2, 0.5, [
        [D, 5],
        [D, 7],
      ]),
      n(G, 4, 3, 1),
      n(G, 5, 4, 2),
      ...line(10, 0.5, [
        [G, 2],
        [G, 4],
      ]),
      n(G, 5, 11, 1),
      n(B, 3, 12, 2),
    ]),
    bpm: { start: 64, target: 96, step: 8 },
  },
  {
    id: 'fill-ring',
    road: 'lead',
    unit: 1,
    title: 'Let it ring',
    about: 'G, C and D picked one string at a time',
    how: 'Hold each chord shape and pick up through it, one note a beat. Keep the fingers down so every note rings into the next.',
    exercise: tab(4, [
      ...line(0, 1, [
        [D, 5],
        [G, 4],
        [B, 3],
        [e, 3],
      ]),
      ...line(4, 1, [
        [A, 3],
        [D, 2],
        [G, 0],
        [B, 1],
      ]),
      ...line(8, 1, [
        [D, 0],
        [G, 2],
        [B, 3],
        [e, 2],
      ]),
      n(e, 3, 12, 4),
    ]),
    bpm: { start: 60, target: 100, step: 8 },
  },

  // ---------------------------------------------------------------- Requinto
  {
    id: 'trem-one',
    road: 'requinto',
    unit: 0,
    title: 'Tremolo on one string',
    about: 'A slow melody on the high E, every note in tremolo',
    how: 'Pick each note fast and even, down-up, for its whole length, and move to the next note on the beat. The app hears the start of each note and its pitch.',
    exercise: tab(4, [
      ...line(0, 2, [
        [e, 12, 'trem'],
        [e, 10, 'trem'],
        [e, 8, 'trem'],
        [e, 7, 'trem'],
        [e, 8, 'trem'],
        [e, 10, 'trem'],
      ]),
      n(e, 12, 12, 4, 'trem'),
    ]),
    bpm: { start: 60, target: 100, step: 8 },
  },
  {
    id: 'trem-melody',
    road: 'requinto',
    unit: 0,
    title: 'Tremolo on a melody',
    about: 'Across the B and high E strings, in Em',
    how: 'Keep the tremolo going as you cross from the B string to the high E. Land each new note on its beat.',
    exercise: tab(4, [
      ...line(0, 1, [
        [B, 8, 'trem'],
        [B, 10, 'trem'],
        [e, 7, 'trem'],
        [e, 8, 'trem'],
      ]),
      ...line(4, 2, [
        [e, 10, 'trem'],
        [e, 8, 'trem'],
      ]),
      ...line(8, 1, [
        [e, 7, 'trem'],
        [e, 8, 'trem'],
      ]),
      n(B, 10, 10, 2, 'trem'),
      n(e, 7, 12, 4, 'trem'),
    ]),
    bpm: { start: 60, target: 100, step: 8 },
  },
  {
    id: 'trem-across',
    road: 'requinto',
    unit: 0,
    title: 'Tremolo across strings',
    about: 'Moving between the G, B and high E strings',
    how: 'Each note changes string. Keep the picking hand steady and let the fretting hand lead.',
    exercise: tab(4, [
      ...line(0, 2, [
        [B, 8, 'trem'],
        [G, 9, 'trem'],
        [B, 10, 'trem'],
        [G, 11, 'trem'],
        [e, 7, 'trem'],
        [B, 8, 'trem'],
      ]),
      n(G, 9, 12, 4, 'trem'),
    ]),
    bpm: { start: 60, target: 96, step: 6 },
  },
  {
    id: 'thirds',
    road: 'requinto',
    unit: 1,
    title: 'Thirds up the G scale',
    about: 'Broken thirds on the G and B strings',
    how: 'Each pair is a third: the lower note on the G string, then the upper on the B. Play them one after the other in eighths, up the scale.',
    exercise: tab(3, [
      ...broken(0, [
        [
          [G, 0],
          [B, 0],
        ],
        [
          [G, 2],
          [B, 1],
        ],
        [
          [G, 4],
          [B, 3],
        ],
        [
          [G, 5],
          [B, 5],
        ],
        [
          [G, 7],
          [B, 7],
        ],
        [
          [G, 9],
          [B, 8],
        ],
        [
          [G, 11],
          [B, 10],
        ],
        [
          [G, 12],
          [B, 12],
        ],
      ]),
      n(G, 12, 8, 2),
    ]),
    bpm: { start: 60, target: 100, step: 8 },
  },
  {
    id: 'sixths',
    road: 'requinto',
    unit: 1,
    title: 'Sixths on the G and high E',
    about: 'Broken sixths, skipping the B string',
    how: 'The lower note on the G string, the upper on the high E, skipping the B. Up the G scale in eighths, then land on G.',
    exercise: tab(2, [
      ...broken(0, [
        [
          [G, 4],
          [e, 3],
        ],
        [
          [G, 5],
          [e, 5],
        ],
        [
          [G, 7],
          [e, 7],
        ],
        [
          [G, 9],
          [e, 8],
        ],
        [
          [G, 11],
          [e, 10],
        ],
        [
          [G, 12],
          [e, 12],
        ],
      ]),
      n(G, 12, 6, 2),
    ]),
    bpm: { start: 60, target: 96, step: 6 },
  },
  {
    id: 'trio-intro',
    road: 'requinto',
    unit: 2,
    title: 'A bolero intro in Em',
    about: 'Four bars, ending in tremolo on the 5',
    how: 'Down from E with the leading tone D#, down the scale to G, back up to B, and hold it in tremolo.',
    exercise: tab(4, [
      ...line(0, 1, [
        [e, 12],
        [e, 11],
        [e, 12],
        [e, 7],
      ]),
      ...line(4, 1, [
        [e, 8],
        [e, 7],
        [e, 5],
        [e, 3],
      ]),
      ...line(8, 1, [
        [e, 2],
        [e, 3],
        [e, 5],
        [e, 7],
      ]),
      n(e, 7, 12, 4, 'trem'),
    ]),
    bpm: { start: 60, target: 88, step: 4 },
  },

  // ---------------------------------------------------------------- Regional Mexican rhythm
  {
    id: 'ranchera',
    road: 'mexican',
    unit: 0,
    title: 'The ranchera waltz',
    about: 'Bass, strum, strum, in 3',
    how: 'Pick the root on 1, then strum down on 2 and 3. The bass carries the beat; keep the strums short.',
    exercise: {
      kind: 'strum',
      beatsPerBar: 3,
      meter: '3/4',
      cycleBeats: 3,
      slots: [
        { at: 0, kind: 'b', accent: true },
        { at: 1, kind: 'd' },
        { at: 2, kind: 'd' },
      ],
      chords: ['G', 'G', 'D7', 'D7', 'D7', 'D7', 'G', 'G'],
    },
    bpm: { start: 96, target: 144, step: 8 },
  },
  {
    id: 'corrido',
    road: 'mexican',
    unit: 0,
    title: 'Corrido in 3',
    about: 'Bass, down-up, down',
    how: 'The root on 1, a down and an up on 2, a down on 3.',
    exercise: {
      kind: 'strum',
      beatsPerBar: 3,
      meter: '3/4',
      cycleBeats: 3,
      slots: [
        { at: 0, kind: 'b', accent: true },
        { at: 1, kind: 'd' },
        { at: 1.5, kind: 'u' },
        { at: 2, kind: 'd' },
      ],
      chords: ['D', 'D', 'A7', 'A7', 'A7', 'A7', 'D', 'D'],
    },
    bpm: { start: 90, target: 130, step: 8 },
  },
  {
    id: 'bolero',
    road: 'mexican',
    unit: 1,
    title: 'Bolero rhythm',
    about: 'Bass and strums, slow and even',
    how: 'Root on 1, down-up on 2, the root again on 3, down-up on 4. Lean on the first bass note.',
    exercise: {
      kind: 'strum',
      beatsPerBar: 4,
      meter: '4/4',
      cycleBeats: 4,
      slots: [
        { at: 0, kind: 'b', accent: true },
        { at: 1, kind: 'd' },
        { at: 1.5, kind: 'u' },
        { at: 2, kind: 'b' },
        { at: 3, kind: 'd' },
        { at: 3.5, kind: 'u' },
      ],
      chords: ['Em', 'Em', 'Am', 'Am', 'B7', 'B7', 'Em', 'Em'],
    },
    bpm: { start: 60, target: 84, step: 4 },
  },
  {
    id: 'polka',
    road: 'mexican',
    unit: 1,
    title: 'Polka, bass and chop',
    about: 'Bass on 1, a muted chop on the off-beat',
    how: 'Two bars of 2/4 for each click bar: root, chop, alternate bass, chop. Mute the chop with the side of your picking hand right after the strum.',
    exercise: {
      kind: 'strum',
      beatsPerBar: 4,
      meter: '2/4',
      cycleBeats: 4,
      slots: [
        { at: 0, kind: 'b', accent: true },
        { at: 1, kind: 'x' },
        { at: 2, kind: 'b' },
        { at: 3, kind: 'x' },
      ],
      chords: ['G', 'G', 'D7', 'D7', 'D7', 'D7', 'G', 'G'],
    },
    bpm: { start: 80, target: 120, step: 8 },
  },
  {
    id: 'huapango',
    road: 'mexican',
    unit: 2,
    title: 'Huapango strum',
    about: 'Down, up, slap-mute, twice, in 6/8',
    how: 'The click is every eighth. Down, up, then slap the strings with the strumming hand to mute them, and again. Feel it in two big beats, not six small ones.',
    exercise: {
      kind: 'strum',
      beatsPerBar: 3,
      meter: '6/8',
      cycleBeats: 6,
      slots: [
        { at: 0, kind: 'd', accent: true },
        { at: 1, kind: 'u' },
        { at: 2, kind: 'x' },
        { at: 3, kind: 'd', accent: true },
        { at: 4, kind: 'u' },
        { at: 5, kind: 'x' },
      ],
      chords: ['D', 'D', 'A7', 'A7', 'A7', 'A7', 'D', 'D'],
    },
    bpm: { start: 150, target: 210, step: 10 },
  },
  {
    id: 'cumbia',
    road: 'mexican',
    unit: 2,
    title: 'Cumbia strum',
    about: 'Down, chop, up, in 4',
    how: 'Down on 1, a muted chop on 2 and an up on its "and"; the same on 3 and 4.',
    exercise: {
      kind: 'strum',
      beatsPerBar: 4,
      meter: '4/4',
      cycleBeats: 4,
      slots: [
        { at: 0, kind: 'd', accent: true },
        { at: 1, kind: 'x' },
        { at: 1.5, kind: 'u' },
        { at: 2, kind: 'd' },
        { at: 3, kind: 'x' },
        { at: 3.5, kind: 'u' },
      ],
      chords: ['Am', 'Am', 'G', 'G', 'Am', 'Am', 'E7', 'Am'],
    },
    bpm: { start: 80, target: 104, step: 4 },
  },
];

export const skillById = (id: string) => SKILLS.find((s) => s.id === id);
export const roadSkills = (road: RoadId) => SKILLS.filter((s) => s.road === road);

// ---------------------------------------------------------------- helpers

export const noteMidi = (t: TabNote) => fretMidi(t.string, t.fret);

/** Notes with a pick to hear: legato notes sound without one. */
export const isPicked = (t: TabNote) => t.tech !== 'h' && t.tech !== 'p' && t.tech !== 'sl';

/** Click beats in an exercise, count-in not included. */
export const exerciseBeats = (x: Exercise) => (x.kind === 'tab' ? x.bars * x.beatsPerBar : x.cycleBeats * x.chords.length);

/** What a clean go needs: all but one or two picked notes, or all but one go of the pattern. */
export function needOf(x: Exercise): { need: number; of: number } {
  if (x.kind === 'tab') {
    const of = x.notes.filter(isPicked).length;
    return { of, need: of - (of >= 12 ? 2 : 1) };
  }
  return { of: x.chords.length, need: x.chords.length - 1 };
}
