/**
 * The "Start here" course: ten short lessons in order. Each has a demo you
 * can watch and hear, a reason it matters on Sunday, a way to know you've
 * got it, and something to try. Finishing some lessons opens a tool, so
 * tools arrive one at a time with an explanation instead of all at once.
 *
 * Text may mark glossary terms as [[label|termId]]; see glossary.ts.
 */

export type ToolId = 'ear' | 'spontaneous' | 'scales' | 'lead';

export interface LoopSegment {
  key: string;
  /** Nashville numbers, one bar each. Every segment in a demo has the same count. */
  numbers: string[];
  /** Times the loop plays before the next segment. */
  loops: number;
  /** Capo fret: chord names show as the shapes you'd finger. */
  capo?: number;
}

export type DemoSpec =
  | {
      kind: 'loop';
      bpm: number;
      segments: LoopSegment[];
      /** Played evenly across the demo, one after another. */
      captions: string[];
      /** From this caption on, the 1 is drawn in blue as "home". */
      homeFrom?: number;
      click?: boolean;
    }
  | {
      kind: 'tab';
      /** A lesson in lib/guitar/lessons.ts, and which of its parts to play. */
      lesson: string;
      part: number;
      key: string;
      bpm: number;
      captions: string[];
    };

export interface CourseLesson {
  id: string;
  title: string;
  part: 1 | 2 | 3;
  minutes: number;
  demo: DemoSpec;
  why: string;
  gotIt: string;
  tryIt: { label: string; href: string };
  unlocks?: ToolId;
}

export const PART_NAMES: Record<1 | 2 | 3, string> = {
  1: 'Part 1: Hear the numbers',
  2: 'Part 2: Play any song',
  3: 'Part 3: Add color as second guitar',
};

const looper = (key: string, numbers: string, from: string, bpm?: number) =>
  `/guitar/looper?key=${key}&n=${numbers}${bpm ? `&bpm=${bpm}` : ''}&from=${encodeURIComponent(from)}`;

export const COURSE: readonly CourseLesson[] = [
  {
    id: 'numbers',
    title: 'What the numbers mean',
    part: 1,
    minutes: 6,
    demo: {
      kind: 'loop',
      bpm: 84,
      segments: [
        { key: 'G', numbers: ['1', '4', '5', '1'], loops: 2 },
        { key: 'D', numbers: ['1', '4', '5', '1'], loops: 2 },
      ],
      captions: [
        'Here’s a loop in G: G, C, D, G. On a number chart it’s 1, 4, 5, 1.',
        'The 1 is the key’s home chord. The other numbers count up the scale from it.',
        'Now the same loop in D. The chords change: D, G, A, D.',
        'The numbers stay 1, 4, 5, 1. Learn them once and they work in every key.',
      ],
      homeFrom: 1,
    },
    why: 'Leaders change keys all the time. If you think in [[numbers|number]], a new [[key|key]] changes where your hand goes, not what you play.',
    gotIt: 'You can say the numbers out loud while a loop plays, in two different keys.',
    tryIt: { label: 'Play along in G, then try D', href: looper('G', '1,4,5,1', 'Lesson 1') },
  },
  {
    id: 'four-chords',
    title: 'The four chords: 1, 4, 5 and 6m',
    part: 1,
    minutes: 7,
    demo: {
      kind: 'loop',
      bpm: 76,
      segments: [{ key: 'G', numbers: ['1', '5', '6m', '4'], loops: 4 }],
      captions: [
        'Most worship songs use just four chords: the 1, 4, 5 and 6m.',
        'In G that’s G, C, D and E minor. Listen to how each one feels.',
        'The 1 is home. The 4 lifts. The 5 pulls you back toward home.',
        'The 6m is the minor one. It sounds softer, a little sad.',
      ],
      homeFrom: 2,
    },
    why: 'Know these four and you can follow most of Sunday’s set, in any key.',
    gotIt: 'You can play [[the 1|one]], [[the 4|four]], [[the 5|five]] and [[the 6m|sixm]] in G without stopping to think.',
    tryIt: { label: 'Play 1 5 6m 4 in G', href: looper('G', '1,5,6m,4', 'Lesson 2') },
  },
  {
    id: 'hear-1',
    title: 'Hearing the 1',
    part: 1,
    minutes: 8,
    demo: {
      kind: 'loop',
      bpm: 80,
      segments: [{ key: 'D', numbers: ['1', '5', '6m', '4'], loops: 4 }],
      captions: [
        'Listen to the loop. Four chords, over and over: D, A, B minor, G.',
        'One chord feels like home. The loop keeps leaning back toward it.',
        'That home chord is the 1. Here it’s D. Hum the note that feels like rest.',
        'Now feel it come round. Every time it lands, you’re back on the 1.',
      ],
      homeFrom: 2,
    },
    why: 'When the band drifts or a song goes spontaneous, [[the 1|one]] is your anchor. Find it, and every other chord counts up from there.',
    gotIt: 'You can hum the home note within a few seconds of any loop starting, without looking at a chart.',
    tryIt: { label: 'Find the 1 in ear training', href: '/guitar/ear?drill=find1' },
    unlocks: 'ear',
  },
  {
    id: 'beat-1',
    title: 'Changing on beat 1',
    part: 1,
    minutes: 7,
    demo: {
      kind: 'loop',
      bpm: 70,
      click: true,
      segments: [{ key: 'G', numbers: ['1', '4'], loops: 4 }],
      captions: [
        'Count along: 1, 2, 3, 4. The chord changes on every 1.',
        'Beat 1 is the first beat of each bar. That’s where the whole band changes.',
        'Start moving your fingers on beat 4, so the new chord lands right on 1.',
        'A late change is the most common slip. Aim to land exactly on 1.',
      ],
    },
    why: 'When everyone changes together, the band sounds tight. Changing on [[beat 1|beat1]] is most of that.',
    gotIt: 'You can switch from [[the 1|one]] to [[the 4|four]] for a full minute without a late change.',
    tryIt: { label: 'Practice 1 to 4 with the looper', href: looper('G', '1,4', 'Lesson 4', 70) },
  },
  {
    id: 'capo',
    title: 'Capo shapes: one hand, any key',
    part: 2,
    minutes: 8,
    demo: {
      kind: 'loop',
      bpm: 80,
      segments: [{ key: 'A', numbers: ['1', '4', '5', '1'], loops: 4, capo: 2 }],
      captions: [
        'This song is in A. You could play A, D and E, but there’s an easier way.',
        'Put a capo on fret 2 and play G shapes: G, C, D, G.',
        'The capo raises everything two frets, so G shapes sound in A.',
        'The numbers don’t change: still 1, 4, 5, 1. Only your hand position does.',
      ],
    },
    why: 'With a [[capo|capo]] and five open shapes (G, C, D, E and A) you can play in any key without barre chords.',
    gotIt: 'Given a song’s key, you can pick a capo fret and the [[shapes|shapeKey]] to play.',
    tryIt: { label: 'Open a song and pick a capo', href: '/guitar/songs' },
  },
  {
    id: 'chart',
    title: 'Reading a number chart',
    part: 2,
    minutes: 7,
    demo: {
      kind: 'loop',
      bpm: 76,
      segments: [{ key: 'D', numbers: ['1', '4', '6m', '5'], loops: 4 }],
      captions: [
        'A number chart writes the song’s chords as numbers, one box per [[bar|bar]].',
        'Each bar line starts a new bar. Follow the boxes like words on a page.',
        'Read ahead: while you play one bar, glance at the next.',
        'Section names (verse, chorus) tell you which line of boxes comes next.',
      ],
    },
    why: 'Most teams share charts in numbers, so anyone can play in whatever key the leader picks.',
    gotIt: 'You can follow a chart through a whole song without losing your place.',
    tryIt: { label: 'Read the Be Thou My Vision chart', href: '/guitar/song?id=seed-be-thou-my-vision' },
  },
  {
    id: 'spontaneous',
    title: 'Following a spontaneous moment',
    part: 2,
    minutes: 8,
    demo: {
      kind: 'loop',
      bpm: 72,
      segments: [
        { key: 'D', numbers: ['1', '5', '6m', '4'], loops: 2 },
        { key: 'D', numbers: ['6m', '4', '1', '5'], loops: 2 },
      ],
      captions: [
        'Spontaneous moments usually sit on one simple loop. Here: 1, 5, 6m, 4.',
        'Listen to the bass. The note it keeps returning to is your anchor.',
        'Now the leader starts the loop on the 6m: 6m, 4, 1, 5. Same chords, new start.',
        'Don’t panic. Find the 1 again by ear and count from there.',
      ],
      homeFrom: 1,
    },
    why: 'Nobody hands you a chart for these moments. Your ear is the chart, and [[the 1|one]] is where you start.',
    gotIt: 'When the loop changes, you find your place again within a couple of bars.',
    tryIt: { label: 'Try the spontaneous worship drill', href: '/guitar/spontaneous' },
    unlocks: 'spontaneous',
  },
  {
    id: 'hammer',
    title: 'Sus and add9 hammer-ons',
    part: 3,
    minutes: 8,
    demo: {
      kind: 'tab',
      lesson: 'hammer-ons',
      part: 0,
      key: 'D',
      bpm: 66,
      captions: [
        'Strum the chord, then let one finger lift off.',
        'Hammer it back on. The note in between is the sus or add9.',
        'It adds color without changing the chord. Once a bar is plenty.',
      ],
    },
    why: 'It makes plain open chords sound fuller, and it doesn’t clash with the main guitar.',
    gotIt: 'You can add a [[hammer-on|hammeron]] to the 1 and the 4 without losing time.',
    tryIt: { label: 'Open the hammer-on lesson', href: '/guitar/lesson?id=hammer-ons' },
  },
  {
    id: 'partials',
    title: 'Three-note chords up the neck',
    part: 3,
    minutes: 8,
    demo: {
      kind: 'tab',
      lesson: 'partials',
      part: 0,
      key: 'G',
      bpm: 72,
      captions: [
        'The same chords, 1 5 6m 4, on just the top three strings.',
        'They sit around fret 8, high above the open chords.',
        'Move between them with small steps. Strum lightly or pick the notes.',
      ],
    },
    why: 'The main guitar usually strums open chords. Up here you add a new layer instead of doubling it.',
    gotIt: 'You can play 1, 5, 6m and 4 as [[three-note chords|triad]] around fret 8 in G.',
    tryIt: { label: 'Open the three-note chord lesson', href: '/guitar/lesson?id=partials' },
    unlocks: 'scales',
  },
  {
    id: 'fills',
    title: 'Fills between vocal lines',
    part: 3,
    minutes: 8,
    demo: {
      kind: 'tab',
      lesson: 'fills',
      part: 0,
      key: 'G',
      bpm: 72,
      captions: [
        'A fill is a short answer in the gap after the singer finishes a line.',
        'This one walks up 5, 6, 1 and lands home.',
        'Play it, then get out of the way before the next line starts.',
      ],
    },
    why: '[[Fills|fill]] make the band sound like it’s listening to the singer. Too many make it cluttered.',
    gotIt: 'You can play a fill in a gap and be back on the chord before the next line.',
    tryIt: { label: 'Open the fills lesson', href: '/guitar/lesson?id=fills' },
    unlocks: 'lead',
  },
];

export const courseLesson = (id: string) => COURSE.find((l) => l.id === id);
export const lessonNumber = (id: string) => COURSE.findIndex((l) => l.id === id) + 1;

export interface Tool {
  id: string;
  href: string;
  title: string;
  note: string;
  /** Lesson that opens it; tools without one are always open. */
  opensWith?: string;
}

export const TOOLS: readonly Tool[] = [
  { id: 'looper', href: '/guitar/looper', title: 'Looper', note: 'Play along with a progression in any key' },
  { id: 'chords', href: '/guitar/chords', title: 'Chord library', note: 'How to play any chord, and the songs that use it' },
  { id: 'fretboard', href: '/guitar/fretboard', title: 'Fretboard', note: 'Learn where the notes are' },
  { id: 'progress', href: '/guitar/log', title: 'Progress', note: 'Streaks, accuracy, your keys and what to work on' },
  { id: 'ear', href: '/guitar/ear', title: 'Ear training', note: 'Find the 1, name the numbers, name the key', opensWith: 'hear-1' },
  { id: 'spontaneous', href: '/guitar/spontaneous', title: 'Spontaneous worship', note: 'The band changes without warning; follow it by ear', opensWith: 'spontaneous' },
  { id: 'scales', href: '/guitar/scales', title: 'Scale maps', note: 'Scales on the neck, around shapes you know', opensWith: 'partials' },
  { id: 'lead', href: '/guitar/lessons', title: 'Lead and color', note: 'Fills, double stops and voicings for the second guitar', opensWith: 'fills' },
];

/** Splits "[[label|term]]" markup into plain text and term pieces. */
export function parseTerms(text: string): Array<{ text: string; term?: string }> {
  const out: Array<{ text: string; term?: string }> = [];
  const re = /\[\[([^|\]]+)\|([^\]]+)\]\]/g;
  let last = 0;
  for (let m = re.exec(text); m; m = re.exec(text)) {
    if (m.index > last) out.push({ text: text.slice(last, m.index) });
    out.push({ text: m[1]!, term: m[2]! });
    last = m.index + m[0].length;
  }
  if (last < text.length) out.push({ text: text.slice(last) });
  return out;
}

/** The text with term markup removed, for places that can't show buttons. */
export const plainText = (text: string) => parseTerms(text).map((p) => p.text).join('');
