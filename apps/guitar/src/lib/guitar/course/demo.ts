import {
  type Chord,
  type Key,
  chordQuality,
  formatChord,
  formatNumber,
  keyName,
  numberToChord,
  parseKey,
  parseNumber,
  shapeKeyFor,
} from '@wsm/theory';
import type { WarmupPair } from '../practice/plan';
import type { DemoSpec } from './course';

/**
 * Turns a loop demo into a bar-by-bar timeline: what sounds in each bar, what
 * the chart shows, and which caption is up. Pure, so it can be tested.
 */

export interface DemoBar {
  segment: number;
  /** Position within the loop. */
  slot: number;
  numberText: string;
  isOne: boolean;
  /** What sounds. */
  chord: Chord;
  /** What the hand plays: the shape name with a capo, otherwise the chord name. */
  name: string;
  /** Sounding chord name when a capo makes it differ from `name`. */
  sounds?: string;
  keyText: string;
  capo: number;
}

export interface LoopTimeline {
  bars: DemoBar[];
  loopLength: number;
  beatsPerBar: 3 | 4;
  /** Seconds for the whole demo. */
  seconds: number;
  /** First bar of each caption. */
  captionStarts: number[];
}

export function loopTimeline(demo: Extract<DemoSpec, { kind: 'loop' }>): LoopTimeline {
  const loopLength = demo.segments[0]!.numbers.length;
  const bars: DemoBar[] = [];
  demo.segments.forEach((seg, segment) => {
    if (seg.numbers.length !== loopLength) throw new Error('Demo segments must be the same length');
    const key = parseKey(seg.key)!;
    const capo = seg.capo ?? 0;
    const shapeKey = shapeKeyFor(key, capo);
    for (let l = 0; l < seg.loops; l++) {
      seg.numbers.forEach((text, slot) => {
        const n = parseNumber(text)!;
        const chord = numberToChord(n, key);
        const sounding = formatChord(chord, 'unicode');
        const shape = formatChord(numberToChord(n, shapeKey), 'unicode');
        bars.push({
          segment,
          slot,
          numberText: formatNumber(n, 'unicode'),
          isOne: n.degree === 1 && n.accidental === 0 && chordQuality(n) !== 'minor',
          chord,
          name: capo ? shape : sounding,
          sounds: capo ? sounding : undefined,
          keyText: keyName(key, 'unicode'),
          capo,
        });
      });
    }
  });
  const n = demo.captions.length;
  // Captions split the demo evenly, each starting at the top of a loop where possible.
  // When there are more captions than loops, a caption that would land on the
  // previous one's bar falls back to its even share instead.
  const captionStarts: number[] = [];
  demo.captions.forEach((_, i) => {
    const raw = Math.round((i * bars.length) / n);
    const aligned = Math.round(raw / loopLength) * loopLength;
    const prev = captionStarts[i - 1] ?? -1;
    const start = i === 0 ? 0 : aligned > prev ? aligned : Math.max(raw, prev + 1);
    captionStarts.push(Math.min(bars.length - 1, start));
  });
  const beatsPerBar = demo.beatsPerBar ?? 4;
  return { bars, loopLength, beatsPerBar, seconds: (bars.length * beatsPerBar * 60) / demo.bpm, captionStarts };
}

/** Which caption is up at a bar. */
export function captionAt(starts: number[], bar: number): number {
  let i = 0;
  while (i + 1 < starts.length && bar >= starts[i + 1]!) i++;
  return i;
}

/** A short demo for a session warm-up: the two chords, one bar each, with a click. */
export function warmupDemo(pair: Pick<WarmupPair, 'from' | 'to'>, key: string): Extract<DemoSpec, { kind: 'loop' }> {
  const k: Key = parseKey(key)!;
  const name = (t: string) => formatChord(numberToChord(parseNumber(t)!, k), 'unicode');
  return {
    kind: 'loop',
    bpm: 60,
    click: true,
    segments: [{ key, numbers: [pair.from, pair.to], loops: 4 }],
    captions: [
      `In ${keyName(k, 'unicode')}, the ${pair.from} is ${name(pair.from)} and the ${pair.to} is ${name(pair.to)}. One bar each.`,
      'Count 1, 2, 3, 4. Start moving on beat 4 so the new chord lands on 1.',
      'Keep strumming through the change. A rough chord on time beats a clean one late.',
    ],
  };
}

export const demoClock = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
