/**
 * Timing calibration. Between the app scheduling a click and the mic hearing
 * a sound there is a delay: the speaker's output buffer, the mic's input
 * buffer, and with Bluetooth headphones a lot more. Grading "on the beat"
 * subtracts this delay, measured once per device.
 *
 * Two ways to measure it:
 * - speaker: the phone plays clicks and hears them itself. Exact, needs quiet.
 * - play-along: you play a muted strum on each click (for headphones, where
 *   the mic can't hear the clicks). Includes how you hear the beat, which is
 *   what grading needs anyway.
 */

export type CalibrationMethod = 'speaker' | 'play-along';

export interface CalibrationResult {
  ok: boolean;
  /** Median delay from a scheduled click to the sound heard, in ms. */
  offsetMs: number;
  /** How much the delays varied (median absolute deviation), in ms. */
  spreadMs: number;
  /** Clicks with a sound matched to them. */
  heard: number;
  of: number;
  /** Delay per click, ms, or null where nothing was heard. Shown on the chart. */
  perClick: Array<number | null>;
  /**
   * not-heard: too few clicks matched. uneven: they didn't agree.
   * early: on the speaker, they agreed on a sound before the click, which no
   * phone can do, so it wasn't the click. (Playing along, a little ahead is
   * normal: people anticipate a click, and grading should allow for it.)
   */
  problem?: 'not-heard' | 'uneven' | 'early';
}

export interface MeasureOptions {
  method: CalibrationMethod;
  /** Earliest a sound can come before its click, ms (players rush a little). */
  earlyMs?: number;
  /** Latest a sound can come after its click, ms (Bluetooth can take 300). */
  lateMs?: number;
}

const RULES: Record<CalibrationMethod, { cluster: number; maxSpread: number; minShare: number }> = {
  // The phone hearing itself is machine-steady.
  speaker: { cluster: 12, maxSpread: 6, minShare: 0.75 },
  // A person playing along is steady to within a few tens of ms.
  'play-along': { cluster: 60, maxSpread: 25, minShare: 0.75 },
};

const median = (xs: number[]) => {
  const s = [...xs].sort((a, b) => a - b);
  const m = s.length >> 1;
  return s.length % 2 ? s[m]! : (s[m - 1]! + s[m]!) / 2;
};

/**
 * Matches heard sounds to the clicks that caused them. Every sound within
 * the window of a click is a candidate delay; the delay most candidates
 * agree on wins (so a cough or a chair creak doesn't), and each click keeps
 * the candidate nearest to it.
 */
export function measureOffset(clicks: number[], onsets: number[], opts: MeasureOptions): CalibrationResult {
  const { method, earlyMs = 150, lateMs = 450 } = opts;
  const rule = RULES[method];
  const cands: number[][] = clicks.map((c) =>
    onsets.map((o) => (o - c) * 1000).filter((d) => d >= -earlyMs && d <= lateMs),
  );
  const all = cands.flat();
  const fail = (problem: CalibrationResult['problem'], perClick: Array<number | null>): CalibrationResult => ({
    ok: false,
    offsetMs: 0,
    spreadMs: 0,
    heard: perClick.filter((d) => d !== null).length,
    of: clicks.length,
    perClick,
    problem,
  });
  if (all.length === 0) return fail('not-heard', clicks.map(() => null));

  // The delay with the most clicks agreeing (each click votes once).
  let best = all[0]!;
  let bestVotes = -1;
  for (const d of all) {
    const votes = cands.filter((cs) => cs.some((x) => Math.abs(x - d) <= rule.cluster / 2)).length;
    if (votes > bestVotes) {
      bestVotes = votes;
      best = d;
    }
  }
  const center = median(cands.flatMap((cs) => cs.filter((x) => Math.abs(x - best) <= rule.cluster / 2)));
  const perClick = cands.map((cs) => {
    const near = cs.filter((x) => Math.abs(x - center) <= rule.cluster);
    if (!near.length) return null;
    return near.reduce((a, b) => (Math.abs(a - center) <= Math.abs(b - center) ? a : b));
  });
  const got = perClick.filter((d): d is number => d !== null);
  const need = Math.ceil(rule.minShare * clicks.length);
  if (got.length < need) {
    // Sounds came, but at delays that don't agree: uneven, not unheard.
    return fail(cands.filter((cs) => cs.length > 0).length >= need ? 'uneven' : 'not-heard', perClick);
  }

  const offsetMs = median(got);
  const spreadMs = median(got.map((d) => Math.abs(d - offsetMs)));
  const result: CalibrationResult = { ok: true, offsetMs, spreadMs, heard: got.length, of: clicks.length, perClick };
  if (spreadMs > rule.maxSpread) return { ...result, ok: false, problem: 'uneven' };
  if (method === 'speaker' && offsetMs < 0) return { ...result, ok: false, problem: 'early' };
  return result;
}

/** Delays this long usually mean Bluetooth headphones, which grade unfairly. */
export const SLOW_MS = 150;

export interface SavedLatency {
  ms: number;
  method: CalibrationMethod;
  /** ISO date it was measured. */
  at: string;
}

// Per device, never synced: another phone has its own delay.
const KEY = 'gtr-latency-v1';

export function loadLatency(): SavedLatency | null {
  try {
    const raw = typeof localStorage === 'undefined' ? null : localStorage.getItem(KEY);
    if (!raw) return null;
    const v = JSON.parse(raw) as Partial<SavedLatency>;
    if (typeof v.ms !== 'number' || !Number.isFinite(v.ms) || (v.method !== 'speaker' && v.method !== 'play-along') || typeof v.at !== 'string') {
      return null;
    }
    return { ms: v.ms, method: v.method, at: v.at };
  } catch {
    return null;
  }
}

export function saveLatency(v: SavedLatency): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(v));
  } catch {
    // Private mode or storage full: grading falls back to no correction.
  }
}

export function clearLatency(): void {
  try {
    localStorage.removeItem(KEY);
  } catch {
    // Nothing to clear.
  }
}
