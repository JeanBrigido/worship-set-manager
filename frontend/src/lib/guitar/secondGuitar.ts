import {
  type CapoOption,
  type Key,
  LICKS,
  type NumberChord,
  TRIAD_STRINGS,
  capoOptions,
  chordQuality,
  formatChord,
  keyName,
  numberParts,
  numberToChord,
  placeLick,
  shapeKeyFor,
  triadPath,
} from '@wsm/theory';
import type { TabStep } from './lessons';

/**
 * Ideas for the second guitarist in a specific song: a capo position that
 * sits above the main guitar's, the song's loops as three-note chords up
 * the neck, and a fill for the ends of lines. The point is to complement
 * the main guitar, not to double it.
 */

export interface CapoIdea {
  option: CapoOption;
  text: string;
}

/** A different capo from the main guitarist's, high enough to ring above it. */
export function capoIdea(key: Key, mainCapo: number): CapoIdea | null {
  const mainShape = shapeKeyFor(key, mainCapo);
  const options = capoOptions(key, { maxCapo: 9 }).filter((o) => keyName(o.shapeKey) !== keyName(mainShape) && o.capo >= mainCapo + 3);
  // Above fret 7 the neck gets cramped, so prefer capos at 7 or below, then the easiest shapes.
  const best = options.sort((a, b) => Number(a.capo > 7) - Number(b.capo > 7) || a.ease - b.ease || a.capo - b.capo)[0];
  if (!best) return null;
  const main = mainCapo ? `capo ${mainCapo} with ${keyName(mainShape, 'unicode')} shapes` : `${keyName(mainShape, 'unicode')} shapes with no capo`;
  return {
    option: best,
    text: `If the main guitar plays ${main}, put your capo on ${best.capo} and play ${keyName(best.shapeKey, 'unicode')} shapes. Same chords, different voicings, higher up: you ring above the main guitar instead of doubling it.`,
  };
}

const simple = (n: NumberChord) => {
  const q = chordQuality(n);
  return !n.bass && (q === 'major' || q === 'minor');
};

/** The section loop as top-string triads near fret 7-9, or null if a chord has no simple triad. */
export function triadIdea(loop: readonly NumberChord[], key: Key): TabStep[] | null {
  if (!loop.length || loop.length > 8 || !loop.every(simple)) return null;
  const chords = loop.map((n) => numberToChord({ ...n, suffix: chordQuality(n) === 'minor' ? 'm' : '' }, key));
  for (const around of [8, 10, 6]) {
    const path = triadPath(chords, around, TRIAD_STRINGS.top);
    if (path.length === chords.length) {
      return path.map((t, i) => {
        const p = numberParts(loop[i]!, 'unicode');
        return { notes: t.notes, beats: 4, label: `${p.prefix}${p.degree}${p.quality} ${formatChord(chords[i]!, 'unicode')}` };
      });
    }
  }
  return null;
}

/** A fill to play where a section's loop comes back to the 1. */
export function fillIdea(loop: readonly NumberChord[], key: Key): { name: string; when: string; steps: TabStep[] } {
  const endsOn5 = loop.length > 0 && loop[loop.length - 1]!.degree === 5;
  const lick = LICKS.find((l) => l.id === (endsOn5 ? 'walk-up' : 'sigh'))!;
  const notes = placeLick(key, lick, 7);
  return {
    name: lick.name,
    when: endsOn5 ? 'Over the last chord (the 5), walking up into the 1 as the loop comes round.' : 'After the singer finishes a line, over the 1.',
    steps: notes.map((n, i) => ({ notes: [n], beats: i === notes.length - 1 ? 2 : 1, label: String(lick.notes[i]![0]) })),
  };
}
