import {
  type Key,
  type Note,
  formatChord,
  formatNote,
  keyName,
  keyUsesFlats,
  numberToChord,
  parseKey,
  parseNumber,
  scaleNotes,
} from '@wsm/theory';
import { type QuizQuestion, listText, shuffled } from './quiz';

/**
 * Numbers in keys: "In E, what's the 5?" and back again, "In A, E is the…?".
 * The skill behind every Nashville chart: turning a called number into a chord
 * name before the next bar. Items are spaced-repetition ids
 * `keys:<key>:<f|r>:<number>` (f: number to chord, r: chord to number).
 */

/** Keys in teaching order: open-shape keys first, then the flat and sharp ones. */
export const KEY_ORDER = ['G', 'D', 'C', 'A', 'E', 'F', 'Bb', 'B', 'Eb', 'Ab', 'Db', 'F#'] as const;

/** The numbers asked, in teaching order. The 1 is the key itself, so it isn't asked. */
const ORDER: ReadonlyArray<['f' | 'r', string]> = [
  ['f', '4'],
  ['f', '5'],
  ['r', '4'],
  ['r', '5'],
  ['f', '6m'],
  ['r', '6m'],
  ['f', '2m'],
  ['f', '3m'],
  ['r', '2m'],
  ['r', '3m'],
];

export const NUMBERS = ['1', '2m', '3m', '4', '5', '6m'] as const;
const SCALE_NUMS = ['1', '2m', '3m', '4', '5', '6m', '7°'];

/** Ids can't hold "#", so F# is written Fs. */
export const keyCode = (name: string) => name.replace('#', 's');
export const keyFromCode = (code: string) => code.replace(/^([A-G])s$/, '$1#');

export const KEY_ITEMS: readonly string[] = KEY_ORDER.flatMap((k) => ORDER.map(([d, n]) => `keys:${keyCode(k)}:${d}:${n}`));

export function keyItemsFor(keys: string[]): string[] {
  const codes = new Set(keys.map(keyCode));
  return KEY_ITEMS.filter((id) => codes.has(id.split(':')[1]!));
}

/** The key an item is in, as written ("F#", "Bb"). */
export const itemKey = (id: string) => keyFromCode(id.split(':')[1]!);

const label = (k: Key) => keyName(k, 'unicode');
const chordIn = (n: string, k: Key) => formatChord(numberToChord(parseNumber(n)!, k), 'unicode');

/** "four sharps: F♯, C♯, G♯ and D♯" / "no sharps or flats". */
export function signatureText(k: Key): string {
  const acc = scaleNotes(k, 'major')
    .map((s) => s.note)
    .filter((n) => n.accidental !== 0);
  if (!acc.length) return 'no sharps or flats';
  const words = ['', 'one', 'two', 'three', 'four', 'five', 'six', 'seven'];
  const kind = acc[0]!.accidental > 0 ? 'sharp' : 'flat';
  return `${words[acc.length]} ${kind}${acc.length > 1 ? 's' : ''}: ${listText(acc.map((n) => formatNote(n, 'unicode')))}`;
}

/** A chord a half step off the answer, to catch a forgotten sharp or flat. */
function decoy(root: Note, flats: boolean): Note {
  if (root.accidental !== 0) return { letter: root.letter, accidental: 0 };
  const up = { letter: root.letter, accidental: flats ? -1 : 1 };
  const awkward = (n: Note) => (n.accidental > 0 && (n.letter === 'E' || n.letter === 'B')) || (n.accidental < 0 && (n.letter === 'C' || n.letter === 'F'));
  return awkward(up) ? { letter: root.letter, accidental: -up.accidental } : up;
}

export function keyQuestion(id: string, rng: () => number = Math.random): QuizQuestion {
  const [, code, dir, num] = id.split(':') as [string, string, 'f' | 'r', string];
  const key = parseKey(keyFromCode(code))!;
  const k = label(key);
  const scale = scaleNotes(key, 'major').map((s) => s.note);
  const idx = SCALE_NUMS.indexOf(num);
  const strip = scale.map((n, i) => ({ name: formatNote(n, 'unicode'), num: SCALE_NUMS[i]! }));
  const walkNames = strip.slice(0, idx + 1).map((c) => c.name);
  const walk = walkNames.join(', ');
  const answerChord = chordIn(num, key);
  const accNote = scale.some((n) => n.accidental !== 0) ? ` ${k} has ${signatureText(key)}.` : '';

  if (dir === 'f') {
    const others = NUMBERS.filter((n) => n !== '1').map((n) => chordIn(n, key));
    const root = scale[idx]!;
    const off = formatNote(decoy(root, keyUsesFlats(key)), 'unicode') + (num.endsWith('m') ? 'm' : '');
    const choices = shuffled(others.includes(off) ? others : [...others, off], rng);
    return {
      id,
      prompt: `In ${k}, the ${num} is`,
      big: num,
      choices,
      answer: answerChord,
      hint: `Walk up from ${k}, one letter at a time: ${walkNames.slice(0, -1).join(', ')}… The ${num} is the next one.`,
      explain: (picked) => {
        if (picked === answerChord) return `Walk up from ${k}: ${walk}.${num.endsWith('m') ? ` The ${num.replace('m', '')} is always minor.` : ''}`;
        const at = others.indexOf(picked);
        if (at >= 0) return `${picked} is the ${NUMBERS[at + 1]} in ${k}. Walk up: ${walk}. The ${num} is ${answerChord}.`;
        return `${picked} isn’t in the key of ${k}.${accNote} Walk up: ${walk}. The ${num} is ${answerChord}.`;
      },
      strip,
      stripHit: idx,
      label: `the ${num} in ${k}`,
    };
  }

  return {
    id,
    prompt: `In ${k}, ${answerChord} is the`,
    big: '?',
    choices: [...NUMBERS],
    answer: num,
    hint: `Count letters from ${k} up to ${strip[idx]!.name}, with ${k} as 1.`,
    explain: (picked) => {
      if (picked === num) return `Walk up from ${k}: ${walk}. ${strip[idx]!.name} is letter ${idx + 1}.`;
      return `The ${picked} in ${k} is ${chordIn(picked, key)}. Walk up to ${strip[idx]!.name}: ${walk}. That makes ${answerChord} the ${num}.`;
    },
    strip,
    stripHit: idx,
    label: `${answerChord} in ${k}`,
  };
}
