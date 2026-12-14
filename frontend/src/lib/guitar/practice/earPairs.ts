import { parseNumber } from '@wsm/theory';
import { type ItemStat, newStat } from './srs';

/**
 * What the chord-number ear drill gets right and wrong, per number, plus which
 * numbers get mixed up: "heard the 4, picked the 2m". Stored as drill stats
 * (`ear:chord:<n>` and `ear:mix:<heard>:<picked>`) so they back up and sync
 * like the fretboard's, with no new kind of record.
 */

export const mixId = (heard: string, picked: string) => `ear:mix:${heard}:${picked}`;

/** One count more for a mix-up. `seen` is the count; `last` is when it last happened. */
export function bumpMix(prev: ItemStat | undefined, id: string, now: number): ItemStat {
  const s = prev ?? newStat(id);
  return { ...s, seen: s.seen + 1, last: now, due: now };
}

/** Degree order for sorting a pair: "4 and 2m" reads lowest first as "2m and 4". */
export const degreeOf = (n: string) => parseNumber(n)?.degree ?? 9;

/** How two numbers that get confused sound different, for the tip and the drill. */
export function pairTip(a: string, b: string): { listen: string; steps: string[] } {
  const key = [a, b].sort((x, y) => degreeOf(x) - degreeOf(y)).join('|');
  const tips: Record<string, { listen: string; steps: string[] }> = {
    '2m|4': {
      listen: 'Listen for the color: the 2m is minor and sounds darker. The 4 is major, bright and open.',
      steps: [
        'The 2m and the 4 share two notes, so they sound close. Both usually lead to the 5.',
        'Listen for the color: the 2m is minor and sounds darker. The 4 is major, bright and open.',
        'Hum the bass note. In the key of C, the 2m’s is D and the 4’s is F, a little higher.',
      ],
    },
    '4|5': {
      listen: 'The 5 pulls back to the 1, like a question. The 4 floats and doesn’t need to go anywhere.',
      steps: [
        'The 4 and the 5 are both major and right next to each other, so they’re easy to mix up.',
        'The 5 pulls hard back to the 1, like a question. The 4 floats; it’s happy to stay.',
        'Sing the 1 over the chord. Over the 4 it feels at rest; over the 5 it feels tense.',
      ],
    },
    '4|6m': {
      listen: 'The 6m is minor and sounds sad or serious. The 4 is major and sounds hopeful.',
      steps: [
        'The 6m and the 4 share two notes, and they often follow each other.',
        'The 6m is minor and sounds sad or serious. The 4 is major and sounds hopeful.',
        'Follow the bass: in the key of C, the 6m’s is A and the 4’s is F, lower.',
      ],
    },
    '1|6m': {
      listen: 'The 1 sounds like home. The 6m sounds like home in the minor: darker, but settled.',
      steps: [
        'The 1 and the 6m share two notes. The 6m is the 1’s minor relative.',
        'The 1 sounds like home. The 6m sounds settled too, but darker.',
        'Listen for the bass: the 6m’s is lower, three half steps below the 1.',
      ],
    },
    '3m|5': {
      listen: 'The 3m is minor and passes through. The 5 is major and pulls toward the 1.',
      steps: [
        'The 3m and the 5 share two notes.',
        'The 3m is minor and usually passes through to the 4 or the 6m. The 5 is major and pulls to the 1.',
        'If it sounds like it wants to go home right away, it’s the 5.',
      ],
    },
    '3m|6m': {
      listen: 'Both are minor. The 6m feels settled; the 3m feels like it’s on its way somewhere.',
      steps: [
        'Both are minor, so color won’t tell them apart.',
        'The 6m feels settled, almost like home. The 3m feels like it’s on its way somewhere.',
        'Sing up the scale from the 1 to the bass note and count the steps: three for the 3m, six for the 6m.',
      ],
    },
    '1|5': {
      listen: 'The 1 sounds finished. The 5 sounds like it’s waiting for the 1.',
      steps: [
        'The 1 and the 5 are both major and share one note.',
        'The 1 sounds finished. The 5 sounds like it’s waiting for the 1.',
        'Sing the 1 over the chord: it fits the 1 perfectly and rubs a little against the 5.',
      ],
    },
    '1|4': {
      listen: 'The 1 is home. The 4 sounds like leaving home: brighter, lifted.',
      steps: [
        'The 1 and the 4 are both major and share one note.',
        'The 1 is home. The 4 sounds like leaving home, a lift.',
        'Follow the bass: the 4’s is higher.',
      ],
    },
  };
  return (
    tips[key] ?? {
      listen: `Follow the bass note, and listen for major (bright) or minor (darker).`,
      steps: [
        `The ${a} and the ${b} can sound close.`,
        'Follow the bass note first. It tells you the number more than the rest of the chord does.',
        'Then listen for the color: major sounds bright, minor sounds darker.',
      ],
    }
  );
}
