import type { SkillState } from '@/lib/guitar/roads/mastery';

/** The board the path hangs on, in px. */
export const BOARD_W = 350;
export const ROW = 150;
/** Below a node's pick and its label (two lines of name, one of state). */
export const LABEL_BOTTOM = 126;
const TOP = 20;
const LEFT = 90;
const RIGHT = 260;
const MID = BOARD_W / 2;

export interface Spot {
  x: number;
  y: number;
}

/**
 * Where each node hangs: the first one centered, then two to a row, snaking
 * so each string runs to the next node in order. A row's lone last node is
 * centered.
 */
export function pathSpots(n: number): Spot[] {
  const out: Spot[] = [];
  for (let i = 0; i < n; i++) {
    if (i === 0) {
      out.push({ x: MID, y: TOP });
      continue;
    }
    const row = Math.floor((i - 1) / 2) + 1;
    const k = (i - 1) % 2;
    const lone = k === 0 && i === n - 1;
    const leftFirst = row % 2 === 1;
    const x = lone ? MID : (k === 0) === leftFirst ? LEFT : RIGHT;
    out.push({ x, y: TOP + row * ROW });
  }
  return out;
}

/** The string from one node to the next: a sag along a row, a drop between rows. */
export function stringPath(a: Spot, b: Spot): string {
  if (a.y === b.y) {
    const dir = b.x > a.x ? 1 : -1;
    const ax = a.x + dir * 34;
    const bx = b.x - dir * 34;
    const y = a.y + 36;
    return `M${ax} ${y} C${ax + dir * 20} ${y + 18} ${bx - dir * 20} ${y + 18} ${bx} ${y}`;
  }
  const ay = a.y + LABEL_BOTTOM;
  const by = b.y + 4;
  const my = (ay + by) / 2 + 14;
  return `M${a.x} ${ay} C${a.x} ${my} ${b.x} ${my - 18} ${b.x} ${by}`;
}

/** The board's height for n nodes, with the finish below them. */
export const boardHeight = (n: number) => (n ? pathSpots(n).at(-1)!.y : 0) + LABEL_BOTTOM + 16 + 100;

/** Stars on a skill: one for a clean go, two past the ladder's middle, three at the target. */
export function skillStars(s: SkillState): 0 | 1 | 2 | 3 {
  if (s.status === 'mastered') return 3;
  if (s.best === null) return 0;
  return s.progress >= 0.625 ? 2 : 1;
}
