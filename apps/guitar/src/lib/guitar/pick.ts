/**
 * The Celluloid pick: a 351-shape guitar pick, tip down, in a 100 × 110 box.
 * The same path is drawn by the UI and modeled in Blender (design/blender/picks.py),
 * so rendered picks and drawn picks line up.
 */
export const PICK_PATH = 'M50 106 C40 98 8 62 4 38 C0 14 22 4 50 4 C78 4 100 14 96 38 C92 62 60 98 50 106 Z';
export const PICK_VIEWBOX = '0 0 100 110';
/** Width to height of the pick box. */
export const PICK_RATIO = 110 / 100;

/** The pick spans y 4 (shoulders) to 106 (tip). */
const TOP = 4;
const TIP = 106;

export type Celluloid = 'tortoise' | 'amber' | 'cherry' | 'mint' | 'pearloid';

export const CELLULOID: Record<Celluloid, string> = {
  tortoise: '#8B4A1C',
  amber: '#E0942F',
  cherry: '#D7263D',
  mint: '#33BFA0',
  pearloid: '#F6F1EA',
};

/**
 * Where the top of the fill sits for a pick that fills from the tip up.
 * 0 leaves it empty (fill starts below the tip), 1 fills it to the shoulders.
 */
export function fillTop(value: number): number {
  const v = Number.isFinite(value) ? Math.min(1, Math.max(0, value)) : 0;
  return TIP - v * (TIP - TOP);
}

/**
 * Lays out a streak as picks in a row, oldest first: a practiced day is a filled
 * pick, a missed day an outline. Only the most recent `max` days are shown.
 */
export function streakPicks(days: readonly boolean[], max = 14): { practiced: boolean; key: number }[] {
  const shown = days.slice(-max);
  return shown.map((practiced, i) => ({ practiced, key: days.length - shown.length + i }));
}

/** Plain-language summary for a streak row, read by screen readers. */
export function streakLabel(days: readonly boolean[]): string {
  let run = 0;
  for (let i = days.length - 1; i >= 0 && days[i]; i--) run++;
  const practiced = days.filter(Boolean).length;
  const runText = run === 1 ? '1 day in a row' : `${run} days in a row`;
  return `${runText}. Practiced ${practiced} of the last ${days.length} days.`;
}
