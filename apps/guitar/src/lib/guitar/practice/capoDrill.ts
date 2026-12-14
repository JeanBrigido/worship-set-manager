import {
  OPEN_SHAPE_KEYS,
  capoOptions,
  keyName,
  keyUsesFlats,
  noteToPc,
  numberingTonic,
  parseKey,
  shapeKeyFor,
  soundingKeyFor,
} from '@wsm/theory';
import { keyCode, keyFromCode } from './keyDrill';
import { type QuizQuestion, pcName } from './quiz';

/**
 * Capo math: "Song in B♭, capo 3: which shapes?" and "Song in A, G shapes:
 * capo on which fret?". Items are `capo:s:<key>:<capo>` (which shapes) and
 * `capo:f:<key>:<shape>` (which fret).
 */

/** Song keys in teaching order, the most common worship keys first. */
export const CAPO_KEYS = ['A', 'Bb', 'B', 'E', 'D', 'C', 'F', 'Eb', 'Ab', 'Db', 'F#'] as const;

const MAX_CAPO = 7;

export const CAPO_ITEMS: readonly string[] = CAPO_KEYS.flatMap((name) => {
  const key = parseKey(name)!;
  const opts = capoOptions(key, { maxCapo: MAX_CAPO })
    .filter((o) => o.capo > 0)
    .sort((a, b) => a.ease - b.ease || a.capo - b.capo);
  return [
    ...opts.map((o) => `capo:s:${keyCode(name)}:${o.capo}`),
    ...opts.map((o) => `capo:f:${keyCode(name)}:${keyName(o.shapeKey)}`),
  ];
});

const FRETS = ['1', '2', '3', '4', '5', '6', '7'];

/** Half steps from one pitch class, up or down, named for the song's key. */
function halfSteps(fromPc: number, n: number, dir: 1 | -1, flats: boolean): string[] {
  return Array.from({ length: n }, (_, i) => pcName(fromPc + dir * (i + 1), flats));
}

export function capoQuestion(id: string): QuizQuestion {
  const [, kind, code, value] = id.split(':') as [string, 's' | 'f', string, string];
  const key = parseKey(keyFromCode(code))!;
  const k = keyName(key, 'unicode');
  const flats = keyUsesFlats(key);
  const songPc = noteToPc(numberingTonic(key));

  if (kind === 's') {
    const capo = Number(value);
    const shape = keyName(shapeKeyFor(key, capo));
    const down = halfSteps(songPc, capo, -1, flats);
    down[down.length - 1] = shape;
    const strip = [{ name: k, num: 'song' }, ...down.map((name, i) => ({ name, num: `${i + 1}` }))];
    return {
      id,
      prompt: `Song in ${k}, capo on ${capo}.`,
      big: '?',
      sub: 'Which shapes do you play?',
      choices: [...OPEN_SHAPE_KEYS],
      answer: shape,
      hint: `Count down ${capo} half step${capo > 1 ? 's' : ''} from ${k}, one for each fret.`,
      explain: (picked) => {
        const walk = `Count down ${capo} from ${k}: ${down.join(', ')}.`;
        if (picked === shape) return `${walk} The capo raises ${shape} shapes back up to ${k}.`;
        const sounds = keyName(soundingKeyFor(parseKey(picked)!, capo), 'unicode');
        return `${picked} shapes with capo ${capo} sound in ${sounds}. ${walk} You play ${shape} shapes.`;
      },
      strip,
      stripHit: strip.length - 1,
      label: `${k} with capo ${capo}`,
    };
  }

  const shapeKey = parseKey(value)!;
  const shape = keyName(shapeKey);
  const capo = (songPc - noteToPc(numberingTonic(shapeKey)) + 12) % 12;
  const up = halfSteps(noteToPc(numberingTonic(shapeKey)), capo, 1, flats);
  up[up.length - 1] = k;
  const strip = [{ name: shape, num: 'shape' }, ...up.map((name, i) => ({ name, num: `${i + 1}` }))];
  return {
    id,
    prompt: `Song in ${k}, with ${shape} shapes.`,
    big: '?',
    sub: 'Capo on which fret?',
    choices: FRETS,
    answer: String(capo),
    hint: `Count up from ${shape} to ${k}, one fret for each half step.`,
    explain: (picked) => {
      const walk = `From ${shape} up to ${k}: ${up.join(', ')}. That’s ${capo} half step${capo > 1 ? 's' : ''}.`;
      if (picked === String(capo)) return walk;
      const sounds = keyName(soundingKeyFor(shapeKey, Number(picked)), 'unicode');
      return `${shape} shapes with capo ${picked} sound in ${sounds}. ${walk} Capo ${capo}.`;
    },
    strip,
    stripHit: strip.length - 1,
    label: `${shape} shapes for ${k}`,
  };
}
