import { type Chord, formatChord } from '@wsm/theory';
import { type Chroma, judgeChord, sumChroma } from './chroma';

/**
 * Grades a play-along bar by bar. Strum patterns differ (chucks, pushes,
 * letting it ring), so it doesn't judge every beat: in each bar it asks two
 * things, whether the change landed on time and whether the bar sounded like
 * the right chord.
 */

export interface Bar {
  /** Audio-clock time the change should land (beat 1, or the push before it), seconds. */
  at: number;
  /** When the bar ends, seconds. */
  end: number;
  chord: Chord;
}

export interface HeardChroma {
  /** Audio-clock time of the window's last sample. */
  time: number;
  chroma: Chroma;
}

export interface GradeInput {
  bars: readonly Bar[];
  /** Every chord in the progression, to compare against. */
  chords: readonly Chord[];
  onsets: readonly number[];
  chromas: readonly HeardChroma[];
  /** This phone's delay from timing setup, seconds. */
  latency: number;
  /** Length of a chroma window, seconds. */
  windowSec: number;
}

export type Timing = 'on' | 'early' | 'late' | 'missed';

export interface BarResult {
  timing: Timing;
  /** Strum time minus the change, ms (after the phone's delay), or null when missed. */
  offsetMs: number | null;
  chord: 'right' | 'wrong' | 'unclear';
  /** What it sounded like instead, when wrong. */
  heard?: Chord;
  /** On time and not the wrong chord. */
  ok: boolean;
}

/** On time: within this of the click. */
export const ON_TIME_MS = 80;
/** Further than this from the change, a strum belongs to something else. */
export const SEARCH_MS = 160;

export function gradeBars(input: GradeInput): BarResult[] {
  const { bars, chords, onsets, chromas, latency, windowSec } = input;
  return bars.map((bar) => {
    const target = bar.at + latency;
    let best: number | null = null;
    for (const o of onsets) {
      const d = (o - target) * 1000;
      if (Math.abs(d) <= SEARCH_MS && (best === null || Math.abs(d) < Math.abs(best))) best = d;
    }
    const timing: Timing = best === null ? 'missed' : Math.abs(best) <= ON_TIME_MS ? 'on' : best < 0 ? 'early' : 'late';

    // The chord: windows that start after the strum's attack and end before the next change.
    const from = (best === null ? target : target + best / 1000) + 0.05;
    // Stop short of the next change, which may come a little early.
    const until = bar.end + latency - 0.1;
    const inBar = chromas.filter((c) => c.time - windowSec >= from && c.time <= until).map((c) => c.chroma);
    const others = chords.filter((c) => formatChord(c) !== formatChord(bar.chord));
    const v = inBar.length ? judgeChord(sumChroma(inBar), bar.chord, others) : { kind: 'unclear' as const, fit: 0 };
    return {
      timing,
      offsetMs: best === null ? null : Math.round(best),
      chord: v.kind,
      heard: v.kind === 'wrong' ? v.heard : undefined,
      ok: timing === 'on' && v.kind !== 'wrong',
    };
  });
}

export interface Slip {
  kind: 'late' | 'early' | 'missed' | 'stuck';
  /** The chord the change went into. */
  into: string;
  /** The chord before it. */
  from: string;
  count: number;
}

export interface MinuteSummary {
  /** Bars graded (the first is free). */
  bars: number;
  ok: number;
  /** A minute is clean with at most `SLIPS_ALLOWED` slipped bars. */
  clean: boolean;
  /** The most common slip, when one happened more than once. */
  pattern: Slip | null;
  /** True when no strum was heard at all. */
  silent: boolean;
}

/** Slipped bars allowed in a clean minute (about one in twenty). */
export const SLIPS_ALLOWED = 1;

/**
 * Sums up a minute. The first bar is free: it's where you find the beat.
 * `name` shows a chord as the player fingers it (capo shapes).
 */
export function summarize(
  results: readonly BarResult[],
  bars: readonly Bar[],
  name: (c: Chord) => string = (c) => formatChord(c, 'unicode'),
): MinuteSummary {
  const graded = results.slice(1);
  const ok = graded.filter((r) => r.ok).length;
  const slips = graded.length - ok;
  const counts = new Map<string, Slip>();
  graded.forEach((r, j) => {
    if (r.ok) return;
    const i = j + 1;
    const kind: Slip['kind'] = r.chord === 'wrong' ? 'stuck' : r.timing === 'late' ? 'late' : r.timing === 'early' ? 'early' : 'missed';
    const into = name(bars[i]!.chord);
    const from = name(bars[i - 1]!.chord);
    const key = `${kind} ${from} ${into}`;
    const s = counts.get(key) ?? { kind, into, from, count: 0 };
    s.count++;
    counts.set(key, s);
  });
  let pattern: Slip | null = null;
  for (const s of Array.from(counts.values())) if (s.count > 1 && (!pattern || s.count > pattern.count)) pattern = s;
  return { bars: graded.length, ok, clean: slips <= SLIPS_ALLOWED, pattern, silent: results.every((r) => r.timing === 'missed') };
}

/** "Late into C, 3 times." */
export function slipText(s: Slip): string {
  const n = s.count === 2 ? 'twice' : `${s.count} times`;
  if (s.kind === 'stuck') return `Still on ${s.from} when ${s.into} came, ${n}.`;
  if (s.kind === 'missed') return `No strum on the change to ${s.into}, ${n}.`;
  return `${s.kind === 'late' ? 'Late' : 'Early'} into ${s.into}, ${n}.`;
}

/** One thing to try for that slip. */
export function slipTip(s: Slip, beatsPerBar: number): string {
  if (s.kind === 'late') return `Lift off ${s.from} on the “and” of ${beatsPerBar}, and let the open strings ring for that half beat.`;
  if (s.kind === 'early') return `Hold ${s.from} right through beat ${beatsPerBar}, and move on the click, not before it.`;
  if (s.kind === 'stuck') return `Start moving to ${s.into} on beat ${beatsPerBar}, so it’s under your fingers by the 1.`;
  return `Strum on every 1, even if ${s.into} isn’t ready yet. Keeping time matters more than a perfect chord.`;
}

/** A one-line account of one slipped change, for the strip. */
export function barText(r: BarResult, into: string): string {
  if (r.chord === 'wrong') return `Into ${into}: still on ${r.heard ? formatChord(r.heard, 'unicode') : 'the last chord'}`;
  if (r.timing === 'missed') return `Into ${into}: no strum heard`;
  if (r.timing === 'on') return `Into ${into} on time`;
  return `Into ${into}: ${Math.abs(r.offsetMs!)} ms ${r.timing}`;
}
