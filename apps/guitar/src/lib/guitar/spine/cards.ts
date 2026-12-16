/**
 * Flip cards: memory facts you recall, flip and grade yourself (Again, Good,
 * Easy). A card's grade sets when it comes back; it never counts toward a
 * skill's Fluent, which only checked questions prove. Each deck belongs to
 * one skill and opens once that skill is introduced.
 */
import { formatChord, numberToChord, parseKey, parseNumber } from '@wsm/theory';
import { atLeast } from './mastery';
import type { AtomDef, CardGrade, CardProgress, SpineData } from './types';

export interface FlipCard {
  /** 'musical-alphabet:pairs' */
  id: string;
  atomId: string;
  /** The deck line above the card, e.g. 'The order of sharps'. */
  deck: string;
  /** The question on the front. */
  front: string;
  /** The answer: letter tiles, a line of text, or both. */
  tiles?: string[];
  answer?: string;
  /** A memory trick, shown under the answer. */
  trick?: string;
  /** One line on why or how it works. */
  why?: string;
  /** For the skill page's list: a short name and a one-line sub. */
  title: string;
  sub: string;
}

const NUMBERS = ['1', '4', '5', '6m'];
const chordsIn = (key: string) => {
  const k = parseKey(key)!;
  return NUMBERS.map((n) => formatChord(numberToChord(parseNumber(n)!, k), 'unicode'));
};
const pretty = (s: string) => s.replace(/b/g, '♭').replace(/#/g, '♯');

function numbersCard(atomId: string, key: string): FlipCard {
  const tiles = chordsIn(key);
  return {
    id: `${atomId}:${key}`,
    atomId,
    deck: '1, 4, 5 and 6m',
    front: `The 1, 4, 5 and 6m in ${pretty(key)}?`,
    tiles,
    trick: 'Count up the major scale: 1, then the 4th and 5th notes, and the 6th made minor.',
    title: `In ${pretty(key)}: ${tiles.join(', ')}`,
    sub: 'The four chords most songs use',
  };
}

const SHARP_KEYS: [string, number][] = [['G', 1], ['D', 2], ['A', 3], ['E', 4], ['B', 5], ['F#', 6]];
const FLAT_KEYS: [string, number][] = [['F', 1], ['Bb', 2], ['Eb', 3], ['Ab', 4], ['Db', 5], ['Gb', 6]];
const SHARPS = ['F♯', 'C♯', 'G♯', 'D♯', 'A♯', 'E♯', 'B♯'];
const FLATS = ['B♭', 'E♭', 'A♭', 'D♭', 'G♭', 'C♭', 'F♭'];
const WORDS = ['', 'One', 'Two', 'Three', 'Four', 'Five', 'Six'];

const INTERVALS: [number, string, string][] = [
  [1, 'Minor 2nd', 'A half step: one fret.'],
  [2, 'Major 2nd', 'A whole step: two frets.'],
  [3, 'Minor 3rd', 'The 3rd of a minor chord.'],
  [4, 'Major 3rd', 'The 3rd of a major chord.'],
  [5, 'Perfect 4th', 'The next string up, same fret (except onto the B string).'],
  [6, 'Tritone', 'Halfway to the octave: the tense one.'],
  [7, 'Perfect 5th', 'The power-chord note: next string up, two frets higher.'],
  [8, 'Minor 6th', 'A 5th plus a half step.'],
  [9, 'Major 6th', 'From the 1 up to the 6.'],
  [10, 'Minor 7th', 'The 7 in a G7 or an A7.'],
  [11, 'Major 7th', 'A half step under the octave.'],
  [12, 'Octave', 'The same note, higher: two strings up, two frets higher.'],
];

/** Every deck, by skill. Only skills that exist in the catalog get theirs. */
export const DECKS: Record<string, FlipCard[]> = {
  'musical-alphabet': [
    {
      id: 'musical-alphabet:loop',
      atomId: 'musical-alphabet',
      deck: 'The musical alphabet',
      front: 'What comes after G?',
      answer: 'A',
      trick: 'Seven letters, A to G, then they start again.',
      title: 'A–G, then back to A',
      sub: 'Seven letters, then they repeat',
    },
    {
      id: 'musical-alphabet:pairs',
      atomId: 'musical-alphabet',
      deck: 'The musical alphabet',
      front: 'Which two pairs of letters have no note between them?',
      tiles: ['B', 'C', 'E', 'F'],
      trick: 'B–C and E–F are next-door neighbours: no black key between them.',
      why: 'Every other pair has a sharp or flat in between: A, A♯, B.',
      title: 'No note between B–C and E–F',
      sub: 'Next-door neighbours, no black key',
    },
    {
      id: 'musical-alphabet:enharmonic',
      atomId: 'musical-alphabet',
      deck: 'The musical alphabet',
      front: 'Another name for F♯?',
      answer: 'G♭',
      trick: 'A sharp raises a note one fret, a flat lowers it one: F♯ and G♭ land on the same fret.',
      title: 'F♯ is G♭',
      sub: 'One key, two names',
    },
    {
      id: 'musical-alphabet:steps',
      atomId: 'musical-alphabet',
      deck: 'The musical alphabet',
      front: 'The major scale, in whole and half steps?',
      tiles: ['W', 'W', 'H', 'W', 'W', 'W', 'H'],
      trick: 'Two wholes, a half, three wholes, a half.',
      why: 'From C it lands on the two neighbour pairs: E–F and B–C are the half steps.',
      title: 'W W H W W W H',
      sub: 'The major scale, in steps',
    },
  ],
  'circle-of-fifths': [
    {
      id: 'circle-of-fifths:sharps',
      atomId: 'circle-of-fifths',
      deck: 'The order of sharps',
      front: 'Which seven notes get a sharp, in order?',
      tiles: ['F', 'C', 'G', 'D', 'A', 'E', 'B'],
      trick: 'Father Charles Goes Down And Ends Battle',
      why: 'G has one sharp: F♯. D has two: F♯ and C♯. Each key up the circle adds the next one.',
      title: 'F C G D A E B',
      sub: 'Father Charles Goes Down And Ends Battle',
    },
    {
      id: 'circle-of-fifths:flats',
      atomId: 'circle-of-fifths',
      deck: 'The order of flats',
      front: 'Which seven notes get a flat, in order?',
      tiles: ['B', 'E', 'A', 'D', 'G', 'C', 'F'],
      trick: 'The order of sharps, backwards: Battle Ends And Down Goes Charles’ Father.',
      why: 'F has one flat: B♭. B♭ has two: B♭ and E♭.',
      title: 'B E A D G C F',
      sub: 'The sharps, backwards',
    },
    ...SHARP_KEYS.map(([key, n]): FlipCard => ({
      id: `circle-of-fifths:${key}`,
      atomId: 'circle-of-fifths',
      deck: 'Sharps in each key',
      front: `How many sharps in ${pretty(key)}, and which?`,
      tiles: SHARPS.slice(0, n),
      answer: WORDS[n],
      trick: 'The last sharp is a half step below the key.',
      title: `${pretty(key)}: ${WORDS[n]!.toLowerCase()} sharp${n > 1 ? 's' : ''}`,
      sub: SHARPS.slice(0, n).join(' '),
    })),
    ...FLAT_KEYS.map(([key, n]): FlipCard => ({
      id: `circle-of-fifths:${key}`,
      atomId: 'circle-of-fifths',
      deck: 'Flats in each key',
      front: `How many flats in ${pretty(key)}, and which?`,
      tiles: FLATS.slice(0, n),
      answer: WORDS[n],
      trick: n > 1 ? 'The next-to-last flat is the key.' : 'F is the one flat key to just remember: B♭.',
      title: `${pretty(key)}: ${WORDS[n]!.toLowerCase()} flat${n > 1 ? 's' : ''}`,
      sub: FLATS.slice(0, n).join(' '),
    })),
  ],
  'interval-shapes': INTERVALS.map(([n, name, why]) => ({
    id: `interval-shapes:${n}`,
    atomId: 'interval-shapes',
    deck: 'Interval names',
    front: `${n} half step${n > 1 ? 's' : ''} up: what interval?`,
    answer: name,
    why,
    title: name,
    sub: `${n} half step${n > 1 ? 's' : ''}`,
  })),
  'numbers-g-d': ['G', 'D'].map((k) => numbersCard('numbers-g-d', k)),
  'numbers-a-e-c': ['A', 'E', 'C'].map((k) => numbersCard('numbers-a-e-c', k)),
  'numbers-all-keys': ['F', 'Bb', 'Eb', 'Ab', 'Db', 'B', 'F#'].map((k) => numbersCard('numbers-all-keys', k)),
};

const ALL = Object.values(DECKS).flat();
const BY_ID = new Map(ALL.map((c) => [c.id, c]));
export const cardById = (id: string) => BY_ID.get(id);
export const deckFor = (atomId: string): FlipCard[] => DECKS[atomId] ?? [];

/** Seconds a card takes, front to grade. */
export const CARD_S = 25;
/** Cards in one session part. */
export const CARDS_PER_SESSION = 8;
/** An Again card comes back this soon, later in the same part. */
export const AGAIN_MS = 60 * 1000;
const DAY_MS = 86400000;

/** Days until a card comes back after this grade; 0 means later today. */
export function nextDays(prev: CardProgress | undefined, grade: CardGrade): number {
  if (grade === 'again') return 0;
  const d = prev?.days ?? 0;
  if (grade === 'good') return d > 0 ? Math.round(d * 2.5) : 3;
  return d > 0 ? Math.round(d * 4) : 8;
}

/** "In a minute", "Tomorrow", "In 3 days", "In 2 weeks". */
export function whenText(days: number): string {
  if (days <= 0) return 'In a minute';
  if (days === 1) return 'Tomorrow';
  if (days < 14) return `In ${days} days`;
  if (days < 60) return `In ${Math.round(days / 7)} weeks`;
  return `In ${Math.round(days / 30)} months`;
}

export function gradeCard(prev: CardProgress | undefined, grade: CardGrade, now: number): CardProgress {
  const days = nextDays(prev, grade);
  return { days, due: days ? now + days * DAY_MS : now + AGAIN_MS, last: grade, at: now, seen: (prev?.seen ?? 0) + 1 };
}

/** Grades into the spine data (a new object), newest last. */
export function applyCardGrades(data: SpineData, grades: readonly { cardId: string; grade: CardGrade; at: number }[]): SpineData {
  if (!grades.length) return data;
  const cards = { ...(data.cards ?? {}) };
  for (const g of grades) cards[g.cardId] = gradeCard(cards[g.cardId], g.grade, g.at);
  return { ...data, cards, updatedAt: Math.max(data.updatedAt, ...grades.map((g) => g.at)) };
}

/**
 * Cards to go over now, at most `max`: from decks of skills already
 * introduced, overdue first, then ones never seen (in deck order).
 */
export function dueCards(data: SpineData, atoms: readonly AtomDef[], now: number, max = CARDS_PER_SESSION): FlipCard[] {
  const open = atoms.filter((a) => DECKS[a.id] && atLeast(data.atoms[a.id]?.state, 'introduced'));
  const due: { c: FlipCard; due: number }[] = [];
  const fresh: FlipCard[] = [];
  for (const a of open)
    for (const c of DECKS[a.id]!) {
      const p = data.cards?.[c.id];
      if (!p) fresh.push(c);
      else if (p.due <= now) due.push({ c, due: p.due });
    }
  due.sort((x, y) => x.due - y.due);
  return [...due.map((d) => d.c), ...fresh].slice(0, max);
}

/** How a card stands, for the skill page's list: 'known' once graded Good or Easy and not yet due. */
export function cardStanding(data: SpineData, cardId: string, now: number): 'known' | 'due' | 'new' {
  const p = data.cards?.[cardId];
  if (!p) return 'new';
  return p.last !== 'again' && p.due > now ? 'known' : 'due';
}
