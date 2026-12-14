/**
 * Notes and pitch classes.
 *
 * A Note keeps its spelling (letter + accidental) so that keys can be spelled
 * correctly: the 7th of F# major is E#, not F. A pitch class (0-11, C = 0)
 * throws the spelling away and is what we compare when spelling doesn't matter.
 */

export type Letter = 'C' | 'D' | 'E' | 'F' | 'G' | 'A' | 'B';

export const LETTERS: readonly Letter[] = ['C', 'D', 'E', 'F', 'G', 'A', 'B'];

const NATURAL_PC: Record<Letter, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };

export interface Note {
  readonly letter: Letter;
  /** -2 (double flat) to +2 (double sharp). */
  readonly accidental: number;
}

export type AccidentalStyle = 'ascii' | 'unicode';

export const mod = (n: number, m: number): number => ((n % m) + m) % m;
export const mod12 = (n: number): number => mod(n, 12);

const ACCIDENTALS: Record<string, number> = {
  '': 0,
  '#': 1,
  '♯': 1,
  b: -1,
  '♭': -1,
  '##': 2,
  x: 2,
  '♯♯': 2,
  '𝄪': 2,
  bb: -2,
  '♭♭': -2,
  '𝄫': -2,
};

const NOTE_RE = /^([A-G])(##|bb|x|#|b|♯♯|♭♭|♯|♭|𝄪|𝄫)?$/;

/** Parses "C", "F#", "Bb", "E♭", "Cx". Letters must be upper case. */
export function parseNote(input: string): Note | null {
  const m = NOTE_RE.exec(input.trim());
  if (!m) return null;
  const accidental = ACCIDENTALS[m[2] ?? ''];
  if (accidental === undefined) return null;
  return { letter: m[1] as Letter, accidental };
}

export function noteToPc(note: Note): number {
  return mod12(NATURAL_PC[note.letter] + note.accidental);
}

export function naturalPc(letter: Letter): number {
  return NATURAL_PC[letter];
}

export function letterIndex(letter: Letter): number {
  return LETTERS.indexOf(letter);
}

export function letterOffset(letter: Letter, steps: number): Letter {
  return LETTERS[mod(letterIndex(letter) + steps, 7)] as Letter;
}

/** Spells a pitch class with a given letter: (E, pc 5) gives E#. */
export function spellWithLetter(letter: Letter, pc: number): Note {
  let accidental = mod12(pc - NATURAL_PC[letter]);
  if (accidental > 6) accidental -= 12;
  return { letter, accidental };
}

const SHARP_SPELLINGS: readonly Note[] = [
  { letter: 'C', accidental: 0 },
  { letter: 'C', accidental: 1 },
  { letter: 'D', accidental: 0 },
  { letter: 'D', accidental: 1 },
  { letter: 'E', accidental: 0 },
  { letter: 'F', accidental: 0 },
  { letter: 'F', accidental: 1 },
  { letter: 'G', accidental: 0 },
  { letter: 'G', accidental: 1 },
  { letter: 'A', accidental: 0 },
  { letter: 'A', accidental: 1 },
  { letter: 'B', accidental: 0 },
];

const FLAT_SPELLINGS: readonly Note[] = [
  { letter: 'C', accidental: 0 },
  { letter: 'D', accidental: -1 },
  { letter: 'D', accidental: 0 },
  { letter: 'E', accidental: -1 },
  { letter: 'E', accidental: 0 },
  { letter: 'F', accidental: 0 },
  { letter: 'G', accidental: -1 },
  { letter: 'G', accidental: 0 },
  { letter: 'A', accidental: -1 },
  { letter: 'A', accidental: 0 },
  { letter: 'B', accidental: -1 },
  { letter: 'B', accidental: 0 },
];

/** Plain spelling of a pitch class: naturals when possible, else sharps or flats. */
export function noteFromPc(pc: number, preferFlats = false): Note {
  const table = preferFlats ? FLAT_SPELLINGS : SHARP_SPELLINGS;
  return table[mod12(pc)] as Note;
}

export function accidentalText(accidental: number, style: AccidentalStyle = 'ascii'): string {
  if (style === 'unicode') {
    return ['𝄫', '♭', '', '♯', '𝄪'][accidental + 2] ?? '';
  }
  return ['bb', 'b', '', '#', '##'][accidental + 2] ?? '';
}

export function formatNote(note: Note, style: AccidentalStyle = 'ascii'): string {
  return note.letter + accidentalText(note.accidental, style);
}

export function sameSpelling(a: Note, b: Note): boolean {
  return a.letter === b.letter && a.accidental === b.accidental;
}

export function enharmonic(a: Note, b: Note): boolean {
  return noteToPc(a) === noteToPc(b);
}
