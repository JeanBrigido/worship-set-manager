import { formatNote, noteFromPc } from '@wsm/theory';

/**
 * A question in one of the no-guitar drills (numbers in keys, capo math):
 * the prompt, the choices, a hint that nudges without giving the answer, and
 * an explanation for any answer, right or wrong. Pure data, so the drills are
 * easy to test and the screen stays generic.
 */

export interface StripCell {
  name: string;
  /** Small label under the name: a number, or a fret count. */
  num: string;
}

export interface QuizQuestion {
  id: string;
  /** Line above the big text, e.g. "In E, the 5 is". */
  prompt: string;
  /** The big text, e.g. "5", or "?" when the prompt holds everything. */
  big: string;
  /** Line under the big text, when there is one. */
  sub?: string;
  choices: string[];
  answer: string;
  hint: string;
  /** Why the right answer is right, given what was picked. */
  explain: (picked: string) => string;
  /** The scale or half steps walked to reach the answer. */
  strip: StripCell[];
  /** Index of the answer in the strip. */
  stripHit: number;
  /** Short name of the question for the debrief: "the 5 in E". */
  label: string;
}

export type QuizDrillId = 'keys' | 'capo';

export function shuffled<T>(items: readonly T[], rng: () => number): T[] {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [out[i], out[j]] = [out[j]!, out[i]!];
  }
  return out;
}

/** "F♯" for a pitch class, with flats in flat keys. */
export const pcName = (pc: number, flats: boolean) => formatNote(noteFromPc(pc, flats), 'unicode');

/** "a, b and c" */
export function listText(items: string[]): string {
  if (items.length <= 1) return items.join('');
  return `${items.slice(0, -1).join(', ')} and ${items[items.length - 1]}`;
}
