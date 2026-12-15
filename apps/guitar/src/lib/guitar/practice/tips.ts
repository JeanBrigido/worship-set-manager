import { STRING_LABELS, fretPc, parseKey, pcNames } from '@wsm/theory';
import type { WeakSpot } from './coach';
import { pairTip } from './earPairs';
import { keyCode, keyQuestion, signatureText } from './keyDrill';
import type { StripCell } from './quiz';
import { changeName, tempoChange } from './tempo';

/**
 * The coaching words: why a weak spot matters and the trick for fixing it,
 * a few short steps at a time, plus the walkthroughs that open each new
 * no-guitar drill. Pure text, so it's easy to test and to change.
 */

export interface TrickStep {
  text: string;
  /** Fretboard: frets to light on the map for this step. */
  marks?: number[];
}

const note = (string: number, fret: number) => pcNames(fretPc(string, fret)).sharp;

export function whyItMatters(spot: WeakSpot): string {
  switch (spot.area) {
    case 'fret':
      if (spot.id === 'fret:strings') return 'Every other note, chord and tab starts from the string names. They need to be instant.';
      return spot.string! <= 1
        ? `Barre chords take their name from the ${STRING_LABELS[spot.string!]} string, so these notes are chords you’ll reach for. Miss the note and you reach for the wrong chord.`
        : 'Fills and melodies sit on these strings. Knowing the notes lets you find the 1 anywhere on the neck, not only where the chart puts it.';
    case 'keys':
      return 'When the leader calls “go to the 4,” you need the chord name before the next bar. Keys with sharps and flats take more reps.';
    case 'capo':
      return 'Someone plays with a capo most Sundays. Knowing the shapes in your head lets you follow their chart and play in the same voicing.';
    case 'ear':
      return 'When there’s no chart, hearing which chord comes next is how you follow the band.';
    case 'tempo':
      return 'Pushing a change that isn’t clean at this speed builds tension, not speed. Slower and clean gets you there sooner.';
  }
}

function fretTrick(spot: WeakSpot): TrickStep[] {
  if (spot.id === 'fret:strings') {
    return [
      { text: 'Low to high: E, A, D, G, B, E. Say it as “Eric Ate Dynamite, Good Bye Eric.”' },
      { text: 'Count from the thickest string, the one closest to your face when you hold the guitar.' },
      { text: 'Say the name out loud as you answer. It ties the name to the place.' },
    ];
  }
  const s = spot.string!;
  const [a, b] = spot.frets!;
  const center = (a + b) / 2;
  const [l1, l2] = center <= 9 ? [5, 7] : [7, 12];
  const label = STRING_LABELS[s]!;
  // Fret 5 matches the next string's open note, except on the G string.
  const same = s < 5 && s !== 3 ? ` (the same note as the open ${STRING_LABELS[s + 1]} string)` : '';
  const first =
    l2 === 12
      ? `Learn two landmarks on the ${label} string: fret 7 is ${note(s, 7)}, and fret 12 is ${note(s, 12)}, the open string’s note again.`
      : `Learn two landmarks on the ${label} string: fret 5 is ${note(s, 5)}${same}, and fret 7 is ${note(s, 7)}.`;
  // Count to the middle of the window from the nearest landmark.
  const target = a === b ? a : Math.round(center);
  const from = [l1, l2].reduce((best, l) => (Math.abs(l - target) < Math.abs(best - target) ? l : best), l1);
  const dir = target >= from ? 1 : -1;
  const path = Array.from({ length: Math.abs(target - from) + 1 }, (_, i) => from + i * dir);
  const second =
    target === from
      ? `Count from a landmark, never from the nut. Fret ${from} is ${note(s, from)}: one up is ${note(s, from + 1)}, one down is ${note(s, from - 1)}.`
      : `Count from the nearest landmark, never from the nut. Fret ${target} is ${path.length - 1} ${dir > 0 ? 'up' : 'down'} from fret ${from}: ${path.map((f) => note(s, f)).join(', ')}.`;
  return [
    { text: first, marks: [l1, l2] },
    { text: second, marks: target === from ? [from - 1, from, from + 1] : path },
    { text: 'Say the name out loud as you answer. It ties the name to the place on the neck.', marks: [] },
  ];
}

function keysTrick(spot: WeakSpot): TrickStep[] {
  const name = spot.keys?.[0] ?? 'E';
  const key = parseKey(name)!;
  const k = name.replace('#', '♯').replace(/b$/, '♭');
  const q4 = keyQuestion(`keys:${keyCode(name)}:f:4`, () => 0);
  const c = (n: string) => keyQuestion(`keys:${keyCode(name)}:f:${n}`, () => 0).answer;
  const sig = signatureText(key);
  return [
    { text: `${k} is the 1. Every number counts up the ${k} major scale from there.` },
    { text: `Walk up the ${k} scale: ${q4.strip.map((x) => x.name).join(', ')}. So the 4 is ${c('4')}, the 5 is ${c('5')} and the 6m is ${c('6m')}.` },
    {
      text:
        sig === 'no sharps or flats'
          ? `${k} has no sharps or flats, so every letter is plain.`
          : `${k} has ${sig}. Forget one and you land on the wrong chord.`,
    },
    { text: 'The 2, 3 and 6 are minor in every key, so their chords end in m.' },
  ];
}

const TEMPO_TIPS: Record<string, string> = {
  'G-C': 'If you play G with your ring finger on the low E and your middle on the A, both move over one string for C and keep their shape.',
  'G-D': 'Play G with your ring finger on fret 3 of the B string. It stays right there for D.',
  'G-Em': 'Em needs only two fingers, on fret 2 of the A and D strings. Lift everything else at once.',
  'D-A': 'Both chords press fret 2 on the G string. Let your hand pivot around that spot.',
  'A-D': 'Both chords press fret 2 on the G string. Let your hand pivot around that spot.',
  'D-Bm': 'Practice the Bm shape on its own for a few seconds first, then add the change.',
};

function tempoTrick(spot: WeakSpot): TrickStep[] {
  const c = tempoChange(spot.change!)!;
  return [
    { text: `Drop to ${spot.bpm} bpm, where it can be clean, and play just ${changeName(c)} for a minute.` },
    { text: TEMPO_TIPS[c.id] ?? 'Look at where your fingers are going, not where they are, and lift them only just off the strings.' },
    {
      text:
        spot.slip === 'early'
          ? 'Hold the old chord right through beat 4, and move on the click, not before it.'
          : spot.slip === 'missed'
            ? 'Strum on every 1, even if the chord isn’t ready yet. Keeping time matters more than a perfect chord.'
            : 'Start moving on beat 4, so the new chord is ready on beat 1.',
    },
  ];
}

export function trickFor(spot: WeakSpot): TrickStep[] {
  switch (spot.area) {
    case 'fret':
      return fretTrick(spot);
    case 'keys':
      return keysTrick(spot);
    case 'capo':
      return [
        { text: 'A capo raises every shape. With capo 2, G shapes sound in A.' },
        { text: 'To find the shapes, count down from the song’s key, a half step per fret. B♭ with capo 3: A, A♭, G. G shapes.' },
        { text: 'Worth knowing by heart: A is G shapes at 2, B♭ is G at 3, B is G at 4, and E is D at 2.' },
      ];
    case 'ear': {
      const [heard, picked] = spot.pair!;
      return pairTip(heard, picked).steps.map((text) => ({ text }));
    }
    case 'tempo':
      return tempoTrick(spot);
  }
}

// ------------------------------------------------------------- walkthroughs

export interface WalkStep {
  text: string;
  cells: StripCell[];
  /** Cells shown so far. */
  shown: number;
  /** Cell to highlight, if any. */
  hit?: number;
  /** Cells to tint, if any. */
  tint?: number[];
}

export interface Walkthrough {
  title: string;
  lead: string;
  question: string;
  steps: WalkStep[];
  shortcutTitle: string;
  shortcut: string;
}

const A_SCALE: StripCell[] = ['A', 'B', 'C♯', 'D', 'E', 'F♯', 'G♯'].map((name, i) => ({ name, num: ['1', '2', '3', '4', '5', '6', '7'][i]! }));
const A_CHORDS: StripCell[] = ['A', 'Bm', 'C♯m', 'D', 'E', 'F♯m', 'G♯°'].map((name, i) => ({ name, num: ['1', '2m', '3m', '4', '5', '6m', '7°'][i]! }));
const BB_DOWN: StripCell[] = [
  { name: 'B♭', num: 'song' },
  { name: 'A', num: '1' },
  { name: 'A♭', num: '2' },
  { name: 'G', num: '3' },
];

export const WALKTHROUGHS: Record<'keys' | 'capo', Walkthrough> = {
  keys: {
    title: 'Numbers in keys',
    lead: 'The leader calls “go to the 4.” You need the chord name before the next bar. Here’s how to work it out, then three tries with hints.',
    question: 'In A, what’s the 4?',
    steps: [
      { text: 'Start from the key. A is home, so A is the 1. It goes in the first box.', cells: A_SCALE, shown: 1 },
      { text: 'Walk up the A major scale one letter at a time: A, B, C♯, D. Every letter gets the next number.', cells: A_SCALE, shown: 4 },
      { text: 'Box 4 is D. So in A, the 4 chord is D. Say it as a pair: “4 in A is D.”', cells: A_SCALE, shown: 4, hit: 3 },
      { text: 'The 2, 3 and 6 come out minor in every key. That’s why charts write 2m, 3m and 6m.', cells: A_CHORDS, shown: 7, tint: [1, 2, 5] },
    ],
    shortcutTitle: 'A shortcut for later',
    shortcut: 'With the 1 on the low E string, the 4 is on the A string at the same fret, and the 5 is two frets past it. Once the scale is in your head, your hand can check it.',
  },
  capo: {
    title: 'Capo math',
    lead: 'Someone says “B♭, capo 3.” You need to know which shapes to play before the song starts. Here’s how, then three tries with hints.',
    question: 'Song in B♭, capo on 3. Which shapes?',
    steps: [
      { text: 'A capo raises every shape. Each fret is a half step higher.', cells: BB_DOWN, shown: 1 },
      { text: 'So count down from the song’s key, one half step per fret: B♭, then A, A♭, G.', cells: BB_DOWN, shown: 4 },
      { text: 'Three frets down from B♭ is G. Play G shapes with the capo on 3, and the band hears B♭.', cells: BB_DOWN, shown: 4, hit: 3 },
      { text: 'Going the other way works too: from G up to B♭ is three half steps, so the capo goes on 3.', cells: BB_DOWN, shown: 4, hit: 0 },
    ],
    shortcutTitle: 'Worth knowing by heart',
    shortcut: 'A is G shapes at 2. B♭ is G at 3. B is G at 4. E is D at 2. These four cover most Sunday sets.',
  },
};

/** What each area is called on screen, and the short tag in lists. */
export const AREA_NAMES: Record<WeakSpot['area'], { name: string; tag: string }> = {
  fret: { name: 'Fretboard', tag: 'Fret' },
  keys: { name: 'Numbers in keys', tag: 'Keys' },
  capo: { name: 'Capo math', tag: 'Capo' },
  ear: { name: 'Ear', tag: 'Ear' },
  tempo: { name: 'Tempo', tag: 'bpm' },
};
