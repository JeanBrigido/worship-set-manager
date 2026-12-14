/**
 * Short, plain explanations for the words the app uses. Tapping a dotted
 * term anywhere opens one of these. Number terms also show the chord in a
 * few keys and can be heard.
 */

export interface GlossaryTerm {
  title: string;
  /** Big label beside the title: the number itself, for number terms. */
  big?: string;
  body: string;
  /** Nashville number to show in G, D, A and E, and to play after the 1. */
  number?: string;
  /** Numbers to play for "Hear it", in G. */
  hear?: string[];
}

export const GLOSSARY: Record<string, GlossaryTerm> = {
  one: {
    title: 'The 1',
    big: '1',
    number: '1',
    hear: ['1'],
    body: 'The home chord of the key: where a song usually starts and ends. Every other number counts up from it.',
  },
  four: {
    title: 'The 4',
    big: '4',
    number: '4',
    hear: ['1', '4'],
    body: 'The chord built on the 4th note of the key. It’s where a song lifts, and after the 1 it’s the chord you’ll play most.',
  },
  five: {
    title: 'The 5',
    big: '5',
    number: '5',
    hear: ['1', '5', '1'],
    body: 'The chord built on the 5th note of the key. It pulls back toward the 1, so it often ends a line.',
  },
  sixm: {
    title: 'The 6m',
    big: '6m',
    number: '6m',
    hear: ['1', '6m'],
    body: 'The minor chord built on the 6th note of the key. It sounds softer and a little sad, and it shares two notes with the 1.',
  },
  number: {
    title: 'Numbers',
    body: 'Chords written by their place in the key instead of their name. 1, 4, 5 in G is G, C, D; in D it’s D, G, A. Same numbers, any key.',
  },
  key: {
    title: 'Key',
    body: 'The home note a song is built around, like G or D. The key decides which chords the numbers turn into.',
  },
  capo: {
    title: 'Capo',
    body: 'A clamp across the strings that raises every chord by the fret it sits on. With a capo on 2, a G shape sounds as A.',
  },
  shapeKey: {
    title: 'Shapes',
    body: 'The chords your hand plays, as opposed to what the band hears. With a capo you finger easy shapes (like G) that sound in another key (like A).',
  },
  beat1: {
    title: 'Beat 1',
    big: '1',
    body: 'The first beat of each bar, the strong one. Count 1, 2, 3, 4: the band changes chords on the 1.',
  },
  bar: {
    title: 'Bar',
    body: 'A group of beats, usually four. On a chart each box is one bar, and a new number means a new chord for that bar.',
  },
  loop: {
    title: 'Loop',
    body: 'A short run of chords played over and over. Most songs are two or three loops.',
  },
  triad: {
    title: 'Three-note chords',
    body: 'A chord with just its three notes, one per string, often on the top three strings. Small, bright and easy to move up the neck.',
  },
  hammeron: {
    title: 'Hammer-on',
    body: 'Sounding a note by bringing a finger down hard on the string, without picking again. It makes a smooth, connected sound.',
  },
  sus: {
    title: 'Sus chord',
    body: 'A chord with its middle note swapped for a neighbor (the 2 or the 4). It sounds open and unresolved, and usually settles back to the plain chord.',
  },
  add9: {
    title: 'Add9',
    body: 'The plain chord with one extra ringing note, the 9 (the same note as the 2). It sounds open and modern.',
  },
  doubleStop: {
    title: 'Double stop',
    body: 'Two notes played together on neighboring strings, like a two-voice harmony.',
  },
  fill: {
    title: 'Fill',
    body: 'A short phrase in a gap, usually after the singer finishes a line. In and out before the next line starts.',
  },
  pentatonic: {
    title: 'Pentatonic scale',
    body: 'A five-note scale: 1, 2, 3, 5 and 6. None of its notes clash with the 1, 4, 5 or 6m, so it’s the safest place to start a fill.',
  },
  chordTone: {
    title: 'Chord tones',
    body: 'The notes that make up the chord playing right now. Landing on one always sounds right.',
  },
  cleanMinute: {
    title: 'Clean minute',
    body: 'A full minute of changes with no late or fumbled switch. Counting them tells the app which changes to give you next.',
  },
  dynamics: {
    title: 'Dynamics',
    body: 'How loud or soft you play, and how that changes through a song. Quiet verses and a full chorus give a song its shape.',
  },
  chuck: {
    title: 'Chuck',
    body: 'A muted strum: loosen your fretting hand so the strings go dead, then strum. It makes a short, dry “chk” like a snare drum, usually on beats 2 and 4.',
  },
  push: {
    title: 'Push',
    body: 'Changing to the next chord half a beat early, on the “and” of 4, and letting it ring over beat 1. It makes the music lean forward.',
  },
  barre: {
    title: 'Barre chord',
    body: 'A chord where your first finger presses across several strings, like a moving capo. The same shape works at any fret, so one shape gives you every key.',
  },
  swell: {
    title: 'Swell',
    body: 'A chord that fades in instead of starting with a strum: pick it with the volume down, then roll the volume up. On acoustic, a single strum left to ring does a similar job.',
  },
  bpm: {
    title: 'bpm',
    body: 'Beats per minute: the tempo. 60 is one beat a second; most worship songs sit between 65 and 140.',
  },
};
