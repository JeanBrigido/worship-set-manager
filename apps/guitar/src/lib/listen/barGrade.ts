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
    const until = bar.end + latency;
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

export interface MinuteSummary {
  bars: number;
  ok: number;
  /** A minute is clean with at most this many slipped bars. */
  clean: boolean;
  /** The most common slip, in words, e.g. "Late into C, 3 times". Null when clean or none repeat. */
  pattern: string | null;
}

/** Slipped bars allowed in a clean minute (about one in twenty). */
export const SLIPS_ALLOWED = 1;

/** Sums up a minute. The first bar is free: it's where you find the beat. */
export function summarize(results: readonly BarResult[], bars: readonly Bar[]): MinuteSummary {
  const graded = results.slice(1);
  const ok = graded.filter((r) => r.ok).length;
  const slips = graded.length - ok;
  const counts = new Map<string, number>();
  graded.forEach((r, i) => {
    if (r.ok) return;
    const into = formatChord(bars[i + 1]!.chord, 'unicode');
    const key =
      r.chord === 'wrong' && r.heard
        ? `Still on ${formatChord(r.heard, 'unicode')} when ${into} came`
        : r.timing === 'late'
          ? `Late into ${into}`
          : r.timing === 'early'
            ? `Early into ${into}`
            : `No strum on the change to ${into}`;
    counts.set(key, (counts.get(key) ?? 0) + 1);
  });
  let pattern: string | null = null;
  let most = 1;
  for (const [k, n] of Array.from(counts)) {
    if (n > most) {
      most = n;
      pattern = `${k}, ${n} times`;
    }
  }
  return { bars: graded.length, ok, clean: slips <= SLIPS_ALLOWED, pattern };
}
