import { STRING_LABELS, fretPc, pcNames } from '@wsm/theory';
import { type ItemStat, mastery } from './srs';

/**
 * The fretboard trainer's three levels: string names, then the notes on the
 * low E and A strings (where chord roots live), then the whole neck.
 */

export type FretLevelId = 'strings' | 'lowEA' | 'neck';

export interface FretLevel {
  id: FretLevelId;
  name: string;
  question: string;
  why: string;
  items: string[];
}

const fretItems = (strings: number[], maxFret = 12) => {
  const ids: string[] = [];
  // Teaching order: open strings and landmarks first, then the frets between.
  const order = [0, 5, 7, 3, 12, 2, 9, 10, 1, 4, 8, 6, 11].filter((f) => f <= maxFret);
  for (const fret of order) for (const s of strings) ids.push(`fret:n:${s}:${fret}`);
  return ids;
};

export const FRET_LEVELS: readonly FretLevel[] = [
  {
    id: 'strings',
    name: 'String names',
    question: 'Which string is this?',
    why: 'Every other drill starts from the string names. Say them low to high: E, A, D, G, B, E.',
    items: [0, 1, 2, 3, 4, 5].map((s) => `fret:s:${s}`),
  },
  {
    id: 'lowEA',
    name: 'Low E and A',
    question: 'What note is this?',
    why: 'Barre chords take their name from the low E or A string. Know these two and you can find any chord.',
    items: fretItems([0, 1]),
  },
  {
    id: 'neck',
    name: 'Whole neck',
    question: 'What note is this?',
    why: 'Fills and solos live on the top strings. Knowing every note lets you find the 1 anywhere.',
    items: fretItems([0, 1, 2, 3, 4, 5]),
  },
];

/** Mastery needed on a level before the next one opens. */
export const UNLOCK_AT = 0.8;

export function levelById(id: FretLevelId): FretLevel {
  return FRET_LEVELS.find((l) => l.id === id)!;
}

export function levelUnlocked(index: number, stats: Record<string, ItemStat | undefined>): boolean {
  return index === 0 || mastery(FRET_LEVELS[index - 1]!.items, stats) >= UNLOCK_AT;
}

/** The level to practice now: the first open level not yet mastered, else the last open one. */
export function currentLevel(stats: Record<string, ItemStat | undefined>): FretLevel {
  let current = FRET_LEVELS[0]!;
  for (let i = 0; i < FRET_LEVELS.length; i++) {
    if (!levelUnlocked(i, stats)) break;
    current = FRET_LEVELS[i]!;
    if (mastery(current.items, stats) < UNLOCK_AT) break;
  }
  return current;
}

export interface FretQuestion {
  id: string;
  string: number;
  /** Null when the question is the string's name. */
  fret: number | null;
  answerPc: number;
}

export function questionFor(id: string): FretQuestion {
  const parts = id.split(':');
  const string = Number(parts[2]);
  if (parts[1] === 's') return { id, string, fret: null, answerPc: fretPc(string, 0) };
  const fret = Number(parts[3]);
  return { id, string, fret, answerPc: fretPc(string, fret) };
}

/** "low E string, fret 5" / "the G string". */
export function describeItem(id: string): string {
  const q = questionFor(id);
  const s = `${STRING_LABELS[q.string]} string`;
  return q.fret === null ? `the ${s}` : q.fret === 0 ? `open ${s}` : `${s}, fret ${q.fret}`;
}

/**
 * A nudge for a fretboard question that doesn't give the answer away: the
 * nearest landmark and which way to count.
 */
export function fretHint(id: string): string {
  const q = questionFor(id);
  if (q.fret === null) return 'Count from the thickest string: E, A, D, G, B, E.';
  const f = q.fret;
  if (f === 0) return `An open string is just the string’s name.`;
  if (f === 12) return 'Fret 12 is the open string’s note again, an octave up.';
  const landmarks = [0, 5, 7, 12];
  const others = landmarks.filter((l) => l !== f);
  const from = others.reduce((best, l) => (Math.abs(l - f) < Math.abs(best - f) ? l : best), others[0]!);
  const name = pcNames(fretPc(q.string, from)).sharp;
  const where = from === 0 ? `The open ${STRING_LABELS[q.string]} string` : `Fret ${from}`;
  const n = Math.abs(f - from);
  return `${where} is ${name}. Count ${n} ${f > from ? 'up' : 'down'} from there, a half step a fret.`;
}
