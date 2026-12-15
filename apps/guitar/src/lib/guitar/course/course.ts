import { type RunSpec, buildRun, gradedCount, runNeed } from '@/lib/guitar/scaleRuns';

/**
 * The course: six levels of short lessons, in order. Each lesson has a demo
 * you can watch and hear (most do), a reason it matters, a way to know you've
 * got it, and a check. A lesson is done when you pass its check, and a level
 * opens once every lesson in the one before it is done. Some Level 1 lessons
 * open a tool, so tools arrive one at a time instead of all at once.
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
      /** Beats in a bar; 4 unless the song is in three. */
      beatsPerBar?: 3 | 4;
    }
  | {
      kind: 'tab';
      /** A lesson in lib/guitar/lessons.ts, and which of its parts to play. */
      lesson: string;
      part: number;
      key: string;
      bpm: number;
      captions: string[];
    }
  | {
      kind: 'run';
      /** The scale run, shown on the neck and played with each dot lighting up. */
      run: RunSpec;
      bpm: number;
      captions: string[];
    };

/**
 * How a lesson is passed. `clean`: play along with a click and say whether
 * each minute was clean; `minutes` clean ones in a row pass. `quiz`: get
 * `need` of `of` right in an ear or fretboard drill. `self`: tick off each
 * thing once you've really done it. `run`: play scale runs note by note to a
 * click; the app hears each note, and all but two a run must land in time.
 */
export type CheckSpec =
  | {
      kind: 'clean';
      key: string;
      numbers: string[];
      bpm: number;
      minutes: 1 | 2;
      capo?: number;
      beatsPerBar?: 3 | 4;
      /** What to play on each beat, shown under the count. */
      beats?: string[];
      /** One line on what to play, shown above the click. */
      play: string;
    }
  | { kind: 'quiz'; drill: 'find1' | 'chords' | 'fret'; key?: string; need: number; of: number }
  | { kind: 'self'; items: string[] }
  | {
      kind: 'run';
      /** Played one after another; the slips allowed add up across them. */
      runs: RunSpec[];
      bpm: number;
      /** One line on what to play, shown above the click. */
      play: string;
    };

export interface CourseLesson {
  id: string;
  title: string;
  level: number;
  minutes: number;
  demo?: DemoSpec;
  why: string;
  gotIt: string;
  tryIt?: { label: string; href: string };
  check: CheckSpec;
  unlocks?: ToolId;
}

export interface Level {
  n: number;
  title: string;
  about: string;
}

export const LEVELS: readonly Level[] = [
  { n: 1, title: 'Start here', about: 'Numbers, the four chords, hearing the 1, capo shapes and a first taste of color.' },
  { n: 2, title: 'Rhythm and feel', about: 'Steady strumming, dynamics, the chuck, pushes and songs in three.' },
  { n: 3, title: 'Hear the changes', about: 'Name the 4, the 5 and the 6m by ear, and work out a song yourself.' },
  { n: 4, title: 'The whole neck', about: 'Notes on the low strings, barre shapes and the same chords higher up.' },
  { n: 5, title: 'Lead and fills', about: 'The pentatonic box in any key, heard note by note, then fills that answer the singer, and swells.' },
  { n: 6, title: 'Playing second guitar', about: 'Stay out of the way, add pads and holds, and play a whole set part.' },
];

/** Clean check text: "2 clean minutes at 76 bpm". */
export function checkSummary(check: CheckSpec): string {
  switch (check.kind) {
    case 'clean':
      return `${check.minutes === 1 ? '1 clean minute' : `${check.minutes} clean minutes in a row`} at ${check.bpm} bpm`;
    case 'quiz':
      return `${check.need} of ${check.of} right in ${check.drill === 'find1' ? 'find the 1' : check.drill === 'chords' ? 'chord numbers' : 'the fretboard drill'}`;
    case 'self':
      return check.items.length === 1 ? check.items[0]! : `${check.items.length} things to do, ticked off honestly`;
    case 'run': {
      const runs = check.runs.map((r) => buildRun(r));
      return `${runNeed(runs)} of ${runs.reduce((a, r) => a + gradedCount(r), 0)} notes in time at ${check.bpm} bpm`;
    }
  }
}

const looper = (key: string, numbers: string, from: string, bpm?: number) =>
  `/looper?key=${key}&n=${numbers}${bpm ? `&bpm=${bpm}` : ''}&from=${encodeURIComponent(from)}`;

export const COURSE: readonly CourseLesson[] = [
  {
    id: 'numbers',
    title: 'What the numbers mean',
    level: 1,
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
    check: { kind: 'self', items: ['With the loop in G, you said each number out loud as it came round', 'You did the same in D, without stopping to work it out'] },
  },
  {
    id: 'four-chords',
    title: 'The four chords: 1, 4, 5 and 6m',
    level: 1,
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
    check: { kind: 'clean', key: 'G', numbers: ['1', '5', '6m', '4'], bpm: 70, minutes: 1, play: 'One strum on each beat, a bar per chord.' },
  },
  {
    id: 'hear-1',
    title: 'Hearing the 1',
    level: 1,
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
    tryIt: { label: 'Find the 1 in ear training', href: '/ear?drill=find1' },
    check: { kind: 'quiz', drill: 'find1', key: 'D', need: 8, of: 10 },
    unlocks: 'ear',
  },
  {
    id: 'beat-1',
    title: 'Changing on beat 1',
    level: 1,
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
    check: { kind: 'clean', key: 'G', numbers: ['1', '4'], bpm: 70, minutes: 2, play: 'Change from the 1 to the 4 right on every beat 1.' },
  },
  {
    id: 'capo',
    title: 'Capo shapes: one hand, any key',
    level: 1,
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
    tryIt: { label: 'Open a song and pick a capo', href: '/songs' },
    check: { kind: 'clean', key: 'A', capo: 2, numbers: ['1', '4', '5', '1'], bpm: 72, minutes: 1, play: 'Capo on fret 2, G shapes. It sounds in A.' },
  },
  {
    id: 'chart',
    title: 'Reading a number chart',
    level: 1,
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
    tryIt: { label: 'Read the Be Thou My Vision chart', href: '/song?id=seed-be-thou-my-vision' },
    check: { kind: 'self', items: ['You played Be Thou My Vision from its chart, start to finish', 'When you lost your place, you found it again within a bar'] },
  },
  {
    id: 'spontaneous',
    title: 'Following a spontaneous moment',
    level: 1,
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
    tryIt: { label: 'Try the spontaneous worship drill', href: '/spontaneous' },
    check: { kind: 'self', items: ['In the spontaneous worship drill, you followed three changes in a row without stopping'] },
    unlocks: 'spontaneous',
  },
  {
    id: 'hammer',
    title: 'Sus and add9 hammer-ons',
    level: 1,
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
    tryIt: { label: 'Open the hammer-on lesson', href: '/lesson?id=hammer-ons' },
    check: { kind: 'clean', key: 'D', numbers: ['1', '4'], bpm: 66, minutes: 1, play: 'Strum, then one hammer-on in every bar, on the 1 and the 4.' },
  },
  {
    id: 'partials',
    title: 'Three-note chords up the neck',
    level: 1,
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
    tryIt: { label: 'Open the three-note chord lesson', href: '/lesson?id=partials' },
    check: { kind: 'clean', key: 'G', numbers: ['1', '5', '6m', '4'], bpm: 66, minutes: 1, play: 'Three-note chords on the top three strings, around fret 8.' },
    unlocks: 'scales',
  },
  {
    id: 'fills',
    title: 'Fills between vocal lines',
    level: 1,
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
    tryIt: { label: 'Open the fills lesson', href: '/lesson?id=fills' },
    check: { kind: 'self', items: ['You played four different fills, each in a gap in the looper', 'Every fill landed on a note of the next chord, in time'] },
    unlocks: 'lead',
  },

  // ---------------------------------------------------------------- Level 2: Rhythm and feel
  {
    id: 'eighths',
    title: 'Steady eighth notes',
    level: 2,
    minutes: 8,
    demo: {
      kind: 'loop',
      bpm: 72,
      click: true,
      segments: [{ key: 'G', numbers: ['1', '4'], loops: 4 }],
      captions: [
        'Count along with the click: 1 and 2 and 3 and 4 and.',
        'Your strumming hand goes down on every number and up on every “and”.',
        'Keep the hand moving even when you skip a strum. That’s what keeps you steady.',
        'Change chords on beat 1 without stopping the hand.',
      ],
    },
    why: 'A steady strumming hand is what the band leans on. If your hand never stops, you never lose the beat, even during a chord change.',
    gotIt: 'Your hand keeps moving down and up through a whole minute, chord changes included.',
    tryIt: { label: 'Practice with the looper', href: looper('G', '1,4', 'Level 2', 72) },
    check: {
      kind: 'clean',
      key: 'G',
      numbers: ['1', '4'],
      bpm: 72,
      minutes: 2,
      beats: ['down up', 'down up', 'down up', 'down up'],
      play: 'Down on each beat, up on each “and”. Don’t stop the hand.',
    },
  },
  {
    id: 'dynamics',
    title: 'Build and pull back',
    level: 2,
    minutes: 8,
    why: 'A song breathes: quiet verses, a full chorus, a soft bridge. Playing the same way all the way through flattens it. [[Dynamics|dynamics]] give it shape.',
    gotIt: 'Someone listening with their eyes closed could tell the verse from the chorus.',
    tryIt: { label: 'Practice with the Amazing Grace chart', href: '/song?id=seed-amazing-grace' },
    check: {
      kind: 'self',
      items: [
        'You played a verse soft: one strum on beat 1 of each bar, low strings only',
        'You built the next part up to full strums across all six strings',
        'You pulled back down again without slowing down',
      ],
    },
  },
  {
    id: 'chuck',
    title: 'Muting and the chuck',
    level: 2,
    minutes: 8,
    demo: {
      kind: 'loop',
      bpm: 76,
      click: true,
      segments: [{ key: 'G', numbers: ['1', '4'], loops: 4 }],
      captions: [
        'The chuck is a muted strum: loosen your fretting hand so the strings go dead, then strum.',
        'It makes a short, dry “chk”, like a snare drum.',
        'Put it on beats 2 and 4, where the snare goes. Strum the chord on 1 and 3.',
        'Strum, chuck, strum, chuck. It drives the song without making it louder.',
      ],
    },
    why: 'The [[chuck|chuck]] adds rhythm without adding volume, which leaves room for the other guitar and the singer.',
    gotIt: 'The chuck lands on 2 and 4 every time, and the chords on 1 and 3 still ring.',
    tryIt: { label: 'Practice with the looper', href: looper('G', '1,4', 'Level 2', 76) },
    check: {
      kind: 'clean',
      key: 'G',
      numbers: ['1', '4'],
      bpm: 76,
      minutes: 2,
      beats: ['strum', 'chuck', 'strum', 'chuck'],
      play: 'Strum on 1 and 3, chuck on 2 and 4.',
    },
  },
  {
    id: 'pushes',
    title: 'Pushes: changing early',
    level: 2,
    minutes: 8,
    demo: {
      kind: 'loop',
      bpm: 72,
      click: true,
      segments: [{ key: 'G', numbers: ['1', '5', '6m', '4'], loops: 3 }],
      captions: [
        'A push changes to the next chord half a beat early, on the “and” of 4.',
        'Count 1 and 2 and 3 and 4 and. The new chord starts on that last “and”.',
        'Then let it ring through beat 1. Don’t strum again on the 1.',
        'Pushes make a chorus feel like it’s leaning forward.',
      ],
    },
    why: 'Lots of modern worship songs [[push|push]] into the chorus. If you change on 1 while everyone else pushed, you’ll sound late.',
    gotIt: 'You push every change in time, and the new chord rings over beat 1.',
    tryIt: { label: 'Practice with the looper', href: looper('G', '1,5,6m,4', 'Level 2', 72) },
    check: {
      kind: 'clean',
      key: 'G',
      numbers: ['1', '5', '6m', '4'],
      bpm: 72,
      minutes: 2,
      beats: ['strum', 'strum', 'strum', 'push on “and”'],
      play: 'Change half a beat early, on the “and” of 4, in every bar.',
    },
  },
  {
    id: 'three',
    title: 'Songs in three',
    level: 2,
    minutes: 8,
    demo: {
      kind: 'loop',
      bpm: 84,
      click: true,
      beatsPerBar: 3,
      segments: [{ key: 'G', numbers: ['1', '4', '1', '5'], loops: 3 }],
      captions: [
        'Some songs count in three, not four: 1, 2, 3, 1, 2, 3.',
        'Amazing Grace and Be Thou My Vision are both in three.',
        'Strum strong on 1 and lighter on 2 and 3.',
        'Count it in before you start, so you don’t drift back into four.',
      ],
    },
    why: 'Many hymns are in three. Strum them in four and the chord changes land in the wrong places.',
    gotIt: 'You can strum a song in three without slipping back into four.',
    tryIt: { label: 'Practice with the Amazing Grace chart', href: '/song?id=seed-amazing-grace' },
    check: {
      kind: 'clean',
      key: 'G',
      numbers: ['1', '4', '1', '5'],
      bpm: 84,
      minutes: 2,
      beatsPerBar: 3,
      beats: ['strong', 'light', 'light'],
      play: 'Count in three. Strong on 1, light on 2 and 3.',
    },
  },
  {
    id: 'level-2',
    title: 'Level check: a whole song',
    level: 2,
    minutes: 10,
    why: 'Everything in this level comes together in a real song: a steady hand, dynamics, and the feel of three.',
    gotIt: 'You get through a whole song without stopping, and it has a shape: quiet, full, quiet.',
    tryIt: { label: 'Practice with the Amazing Grace chart', href: '/song?id=seed-amazing-grace' },
    check: {
      kind: 'self',
      items: [
        'You played Amazing Grace start to finish without stopping',
        'The first verse was soft and the last verse was full',
        'You kept it in three the whole way through',
      ],
    },
  },

  // ---------------------------------------------------------------- Level 3: Hear the changes
  {
    id: 'hear-4-5',
    title: 'Hearing the 4 and the 5',
    level: 3,
    minutes: 8,
    demo: {
      kind: 'loop',
      bpm: 76,
      segments: [{ key: 'G', numbers: ['1', '4', '1', '5'], loops: 3 }],
      captions: [
        'Listen: 1, 4, 1, 5. The 4 and the 5 both move away from home.',
        'The 4 feels like a lift, like opening a door. It’s happy to stay there.',
        'The 5 feels restless. It wants to go back to the 1.',
        'Lift or pull? That’s how you tell them apart.',
      ],
    },
    why: 'After [[the 1|one]], [[the 4|four]] and [[the 5|five]] are the chords you’ll hear most. Telling them apart by ear lets you follow songs you’ve never seen.',
    gotIt: 'You can tell the 4 from the 5 most of the time, without guessing.',
    tryIt: { label: 'Practice chord numbers', href: '/ear?drill=chords' },
    check: { kind: 'quiz', drill: 'chords', key: 'G', need: 8, of: 10 },
  },
  {
    id: 'hear-6m',
    title: 'Hearing the 6m',
    level: 3,
    minutes: 8,
    demo: {
      kind: 'loop',
      bpm: 76,
      segments: [{ key: 'D', numbers: ['1', '6m', '4', '5'], loops: 3 }],
      captions: [
        'Here’s 1, 6m, 4, 5 in D. Listen for the one minor chord.',
        'The 6m sounds darker and softer than the others.',
        'It shares two notes with the 1, so it feels close to home, but sad.',
        'When the mood dips for a moment, it’s often the 6m.',
      ],
    },
    why: '[[The 6m|sixm]] is the only minor chord of the four. Once you know its color, it stands out in any song.',
    gotIt: 'You can pick out the 6m when it comes round, in any key.',
    tryIt: { label: 'Practice chord numbers', href: '/ear?drill=chords' },
    check: { kind: 'quiz', drill: 'chords', key: 'D', need: 8, of: 10 },
  },
  {
    id: 'by-ear',
    title: 'Work out a song by ear',
    level: 3,
    minutes: 10,
    why: 'Charts are sometimes wrong, or missing. If you can work out the numbers yourself, you’re never stuck.',
    gotIt: 'You can write down a chorus in numbers after a few listens.',
    tryIt: { label: 'Check your numbers in the looper', href: '/looper' },
    check: {
      kind: 'self',
      items: [
        'You picked a worship song you know well and found its 1 by ear',
        'You wrote down the numbers for its chorus',
        'You played those numbers in the looper and they sounded right',
      ],
    },
  },
  {
    id: 'level-3',
    title: 'Level check: name the changes',
    level: 3,
    minutes: 6,
    why: 'Ten rounds of chord numbers, nearly all right. That’s the ear you need to follow a band without a chart.',
    gotIt: 'You get 9 of 10 right.',
    check: { kind: 'quiz', drill: 'chords', key: 'A', need: 9, of: 10 },
  },

  // ---------------------------------------------------------------- Level 4: The whole neck
  {
    id: 'notes-low',
    title: 'Notes on the low strings',
    level: 4,
    minutes: 8,
    why: 'The low E and A strings carry the root of most chords. Know their notes and you can find any chord, anywhere on the neck.',
    gotIt: 'You can find any note on the low E and A strings without counting up from the open string.',
    tryIt: { label: 'Open the fretboard drill', href: '/fretboard' },
    check: { kind: 'quiz', drill: 'fret', need: 16, of: 20 },
  },
  {
    id: 'barre',
    title: 'Barre shapes for the four chords',
    level: 4,
    minutes: 10,
    demo: {
      kind: 'loop',
      bpm: 66,
      segments: [{ key: 'F', numbers: ['1', '4', '5', '1'], loops: 3 }],
      captions: [
        'In F, the 1, 4 and 5 are F, B♭ and C. F and B♭ are barre chords.',
        'F is the E shape with your first finger across all six strings at fret 1.',
        'B♭ is the A shape, barred at fret 1, with its root on the A string.',
        'Press just hard enough for a clean sound. Squeezing harder only tires your hand.',
      ],
    },
    why: 'With [[barre chords|barre]] you can play in keys like F and B♭ without a capo, and move any shape up the neck.',
    gotIt: 'F and B♭ ring clean on every string, and you change to them on time.',
    tryIt: { label: 'Practice with the looper', href: looper('F', '1,4,5,1', 'Level 4', 66) },
    check: { kind: 'clean', key: 'F', numbers: ['1', '4', '5', '1'], bpm: 66, minutes: 1, play: 'F and B♭ as barre chords, C as an open chord.' },
  },
  {
    id: 'higher',
    title: 'Same chords, higher up',
    level: 4,
    minutes: 8,
    why: 'Barre shapes move. Slide the F shape up two frets and it’s G. That gives you a new sound for the same chords.',
    gotIt: 'You can play the 1, 4 and 5 in G and in A with barre shapes, without looking up the frets.',
    tryIt: { label: 'Look up shapes in the chord library', href: '/chords' },
    check: {
      kind: 'self',
      items: [
        'You played G, C and D as barre chords: G and C at fret 3, D at fret 5',
        'You played A, D and E the same way: A and D at fret 5, E at fret 7',
        'You moved between them in time with the looper',
      ],
    },
  },
  {
    id: 'level-4',
    title: 'Level check: the whole neck',
    level: 4,
    minutes: 6,
    why: 'Twenty notes, nearly all right. Then the neck is a map, not a maze.',
    gotIt: 'You get 18 of 20 right.',
    check: { kind: 'quiz', drill: 'fret', need: 18, of: 20 },
  },

  // ---------------------------------------------------------------- Level 5: Lead and fills
  {
    // Keeps the old "One scale box, any key" id, so it stays done for anyone who passed it.
    id: 'scale-box',
    title: 'The pentatonic box',
    level: 5,
    minutes: 10,
    demo: {
      kind: 'run',
      run: { key: 'G', shape: 'box' },
      bpm: 80,
      captions: [
        'Five notes per octave: the 1, 2, 3, 5 and 6. No note in it clashes with the chords.',
        'Two notes on every string, frets 2 to 5 in G. Your first finger covers fret 2.',
        'The dark dots are the 1s: home. Start on one, end on one.',
      ],
    },
    why: 'The [[pentatonic|pentatonic]] box is where almost every worship fill comes from. Learn its shape once and you have safe notes under your fingers.',
    gotIt: 'You can play the box up and down to a click without looking, every note on the beat.',
    tryIt: { label: 'Open the scale maps', href: '/scales?key=G&type=majorPentatonic' },
    check: { kind: 'run', runs: [{ key: 'G', shape: 'box' }], bpm: 70, play: 'One note on each beat, up the box from the 1 on the low E and back down.' },
  },
  {
    id: 'box-move',
    title: 'Move the box to any key',
    level: 5,
    minutes: 10,
    demo: {
      kind: 'run',
      run: { key: 'D', shape: 'box' },
      bpm: 80,
      captions: [
        'The box hangs off the 1 on the low E string. In G that’s fret 3.',
        'In D, the 1 is at fret 10. Put your second finger there and the whole box moves with it.',
        'Same fingers, same shape, new key.',
      ],
    },
    why: 'Leaders change keys all the time. If you know where the 1 is on the low E, the box follows, and you never need to learn a new shape.',
    gotIt: 'You can find the 1 on the low E in any key, and play the box there without stopping to think.',
    tryIt: { label: 'Open the scale maps', href: '/scales?key=D&type=majorPentatonic' },
    check: {
      kind: 'run',
      runs: [
        { key: 'D', shape: 'box', findRoot: true },
        { key: 'A', shape: 'box', findRoot: true },
      ],
      bpm: 70,
      play: 'Find the 1 on the low E, then the box up and down there. First in D, then in A.',
    },
  },
  {
    id: 'box-six',
    title: 'The same notes from the 6m',
    level: 5,
    minutes: 10,
    demo: {
      kind: 'run',
      run: { key: 'G', shape: 'six' },
      bpm: 80,
      captions: [
        'Same box, same notes. Only home moves: now it’s the 6.',
        'When the band sits on the 6m, start and end your line on a 6 and it sounds sad, on purpose.',
        'The 6 on the D string, fret 2 in G, is the easiest one to land on.',
      ],
    },
    why: 'Lots of worship songs start or lean on the 6m. The box already has the notes; you just need a different place to come home to.',
    gotIt: 'Over a 6m, 4, 1, 5 loop, your lines start and end on a 6, right as the 6m comes round.',
    check: { kind: 'run', runs: [{ key: 'G', shape: 'six' }], bpm: 70, play: 'Start on the 6 on the D string as the 6m comes in, go up the box and back, and land on the 6 when the 6m comes round again.' },
  },
  {
    id: 'box-two',
    title: 'Two boxes, one neck',
    level: 5,
    minutes: 10,
    demo: {
      kind: 'run',
      run: { key: 'G', shape: 'two' },
      bpm: 80,
      captions: [
        'Box 2 sits right above box 1 and shares notes with it.',
        'Up box 1 to the G string, then slide from fret 4 to fret 7. You’re in box 2.',
        'Over the top, then all the way down box 2, and a step down to the 1.',
      ],
    },
    why: 'One box keeps you in four frets. A slide on the G string opens up the next one, so your fills can climb as a song builds.',
    gotIt: 'You can slide from box 1 into box 2 and back down without a gap or a wrong note.',
    tryIt: { label: 'Open the scale maps', href: '/scales?key=G&type=majorPentatonic' },
    check: { kind: 'run', runs: [{ key: 'G', shape: 'two' }], bpm: 66, play: 'One note a beat. The slide on the G string is free: pick fret 4, slide to fret 7, and keep going.' },
  },
  {
    id: 'answer-fills',
    title: 'Fills that answer the singer',
    level: 5,
    minutes: 10,
    why: 'A [[fill|fill]] works best as an answer: the singer finishes a line, you reply, then you get out of the way.',
    gotIt: 'Your fills start after a line ends and finish before the next one begins.',
    tryIt: { label: 'Open the fills lesson', href: '/lesson?id=fills' },
    check: {
      kind: 'self',
      items: [
        'You sang or hummed a verse and played a fill after each line',
        'Every fill finished before the next line started',
        'At least one line had no fill at all, on purpose',
      ],
    },
  },
  {
    id: 'space',
    title: 'Playing less: rings and swells',
    level: 5,
    minutes: 8,
    why: 'Sometimes the best second guitar part is almost silent. A ringing chord or a [[swell|swell]] fills the room without a single busy strum.',
    gotIt: 'You can play a whole verse with one sound per bar, and it still keeps time.',
    tryIt: { label: 'Practice with the looper', href: looper('D', '1,5,6m,4', 'Level 5', 66) },
    check: {
      kind: 'self',
      items: [
        'You played a verse of the looper with one strum per bar, letting each one ring',
        'If you play electric, you did the same with volume swells',
        'You counted through the gaps and came back in right on beat 1',
      ],
    },
  },
  {
    id: 'level-5',
    title: 'Level check: fills through a song',
    level: 5,
    minutes: 10,
    why: 'Fills, space and safe notes, all in one real song.',
    gotIt: 'Your fills answer the singer and never cover a sung line.',
    tryIt: { label: 'Open the Be Thou My Vision chart', href: '/song?id=seed-be-thou-my-vision' },
    check: {
      kind: 'self',
      items: [
        'You played Be Thou My Vision with a fill after at least four lines',
        'Every fill landed on a note of the next chord',
        'You never played over the start of a sung line',
      ],
    },
  },

  // ---------------------------------------------------------------- Level 6: Playing second guitar
  {
    id: 'out-of-way',
    title: 'Staying out of the way',
    level: 6,
    minutes: 8,
    demo: {
      kind: 'loop',
      bpm: 76,
      segments: [{ key: 'D', numbers: ['1', '5', '6m', '4'], loops: 3, capo: 7 }],
      captions: [
        'The main guitar is strumming open chords in D. You don’t want to double it.',
        'Put your capo on fret 7 and play G shapes. Same chords, much higher.',
        'Now your guitar sits above the other one instead of on top of it.',
        'Strum lighter, and leave out the low strings.',
      ],
    },
    why: 'Two guitars playing the same chords in the same place sound muddy. Moving up the neck gives each guitar its own space.',
    gotIt: 'With a [[capo|capo]] high on the neck, you can play the four chords in any key the leader picks.',
    tryIt: { label: 'Practice with the looper', href: looper('D', '1,5,6m,4', 'Level 6', 76) },
    check: { kind: 'clean', key: 'D', capo: 7, numbers: ['1', '5', '6m', '4'], bpm: 76, minutes: 1, play: 'Capo on fret 7, G shapes, top four strings only.' },
  },
  {
    id: 'holds',
    title: 'Pads and holds',
    level: 6,
    minutes: 8,
    demo: {
      kind: 'loop',
      bpm: 66,
      segments: [{ key: 'D', numbers: ['1', '5', '6m', '4'], loops: 2 }],
      captions: [
        'A hold is one strum on beat 1, then let it ring for the whole bar.',
        'It sounds like a pad: a bed of sound under the singer.',
        'Count the bar while it rings, so you’re ready for the next 1.',
      ],
    },
    why: 'When the main guitar is busy, a held chord fills the space without getting in the way. It’s also right for quiet moments.',
    gotIt: 'Each chord rings for the whole bar, and the next one lands right on 1.',
    tryIt: { label: 'Practice with the looper', href: looper('D', '1,5,6m,4', 'Level 6', 66) },
    check: {
      kind: 'clean',
      key: 'D',
      numbers: ['1', '5', '6m', '4'],
      bpm: 66,
      minutes: 2,
      beats: ['strum', 'ring', 'ring', 'ring'],
      play: 'One strum on beat 1, then let it ring.',
    },
  },
  {
    id: 'level-6',
    title: 'Level check: a whole set part',
    level: 6,
    minutes: 12,
    why: 'This is the job: three songs in a row, with a part that adds to the band instead of doubling it.',
    gotIt: 'You can plan and play your own part for a set.',
    tryIt: { label: 'Open your songs', href: '/songs' },
    check: {
      kind: 'self',
      items: [
        'You picked three songs and planned your part for each: capo, voicings, and where you play less',
        'You played all three in a row, with the looper or a recording',
        'Your part never doubled the main guitar',
      ],
    },
  },
];

export const courseLesson = (id: string) => COURSE.find((l) => l.id === id);

export const levelLessons = (n: number) => COURSE.filter((l) => l.level === n);

/** Where a lesson sits: its level, and its number within the level. */
export function lessonPlace(id: string): { level: Level; index: number; count: number } {
  const lesson = courseLesson(id) ?? COURSE[0]!;
  const lessons = levelLessons(lesson.level);
  return { level: LEVELS[lesson.level - 1]!, index: lessons.findIndex((l) => l.id === lesson.id) + 1, count: lessons.length };
}

/** "Level 2: Rhythm and feel, lesson 3 of 6" */
export function placeText(id: string): string {
  const p = lessonPlace(id);
  return `Level ${p.level.n}: ${p.level.title}, lesson ${p.index} of ${p.count}`;
}

export interface Tool {
  id: string;
  href: string;
  title: string;
  note: string;
  /** Lesson that opens it; tools without one are always open. */
  opensWith?: string;
}

export const TOOLS: readonly Tool[] = [
  { id: 'tuner', href: '/tuner', title: 'Tuner', note: 'Listens through the mic and tunes you string by string' },
  { id: 'timing', href: '/timing', title: 'Timing setup', note: 'Measures your phone’s delay, so timing checks are fair' },
  { id: 'looper', href: '/looper', title: 'Looper', note: 'Play along with a progression in any key' },
  { id: 'along', href: '/along', title: 'Play along', note: 'Play a song with the band; the app hears every change and gives picks' },
  { id: 'set', href: '/set', title: 'Survive the set', note: 'Play a whole set straight through; every song has to earn a pick' },
  { id: 'chords', href: '/chords', title: 'Chord library', note: 'How to play any chord, and the songs that use it' },
  { id: 'fretboard', href: '/fretboard', title: 'Fretboard', note: 'Learn where the notes are' },
  { id: 'tempo', href: '/tempo', title: 'Tempo ladder', note: 'How fast you can change chords cleanly, and a climb a day' },
  { id: 'keys', href: '/keys', title: 'Numbers in keys', note: 'Turn a number into a chord name in any key. No guitar needed' },
  { id: 'capo', href: '/capo', title: 'Capo math', note: 'Which shapes go with which capo fret. No guitar needed' },
  { id: 'progress', href: '/log', title: 'Progress', note: 'Streaks, accuracy, your keys and what to work on' },
  { id: 'ear', href: '/ear', title: 'Ear training', note: 'Find the 1, name the numbers, name the key', opensWith: 'hear-1' },
  { id: 'spontaneous', href: '/spontaneous', title: 'Spontaneous worship', note: 'The band changes without warning; follow it by ear', opensWith: 'spontaneous' },
  { id: 'scales', href: '/scales', title: 'Scale maps', note: 'Scales on the neck, around shapes you know', opensWith: 'partials' },
  { id: 'lead', href: '/lessons', title: 'Lead and color', note: 'Fills, double stops and voicings for the second guitar', opensWith: 'fills' },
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
