import { noteToPc, numberingTonic, parseKey } from '@wsm/theory';
import { generate, paramSpace, pickOne, type ParamSpace, type Rng } from './templates';
import { type AtomDef, type AtomProgress, PRODUCTION_RUNGS, type Question, type QuestionParams, type Rung } from './types';

/**
 * Picks the next question for an atom: which rung of the ladder, which
 * parameters (weak keys, strings and inversions come up about three times as
 * often), and never an item the learner just saw if anything else is left.
 *
 * Modes:
 * - guided:   the teach step's items, always the lowest rung
 * - blocked:  new material, low rungs, one atom at a time
 * - mixed:    interleaved practice; climbs the ladder as accuracy rises
 * - review:   a due review; a production rung where the atom has one
 * - cold:     the check of a mastered atom after a long gap; production rung
 * - transfer: a production rung in the new context (spec.transferParams)
 */

export type PickMode = 'guided' | 'blocked' | 'mixed' | 'review' | 'cold' | 'transfer';

/** Rungs that need the guitar in hand. */
const GUITAR_RUNGS: readonly Rung[] = [4, 6, 7];

/** How much more often a value that has been missed comes up. */
export const WEAK_WEIGHT = 3;

/** Accuracy at which new material moves from blocked into interleaved practice. */
export const INTERLEAVE_AT = 0.8;

export function phoneRungs(atom: AtomDef): Rung[] {
  return atom.rungs.filter((r) => !GUITAR_RUNGS.includes(r));
}

/** The rungs that can run today: all of them with the guitar, phone rungs without. */
export function availableRungs(atom: AtomDef, guitar: boolean): Rung[] {
  return guitar ? [...atom.rungs] : phoneRungs(atom);
}

/** False when the atom has nothing to ask without a guitar. */
export function canPick(atom: AtomDef, guitar: boolean): boolean {
  return availableRungs(atom, guitar).length > 0;
}

export function accuracyOf(progress?: AtomProgress): number | null {
  return progress && progress.seen > 0 ? progress.correct / progress.seen : null;
}

/** Ready to leave blocked practice and be mixed with other atoms. */
export function readyToInterleave(progress?: AtomProgress): boolean {
  const acc = accuracyOf(progress);
  return acc !== null && (progress?.seen ?? 0) >= 10 && acc >= INTERLEAVE_AT;
}

/**
 * The rung for this question. Song items (rung 7) belong to the song part of
 * a session, so practice modes only use them when nothing else is left.
 */
export function chooseRung(atom: AtomDef, opts: { progress?: AtomProgress; mode: PickMode; guitar: boolean; rng: Rng; recentResults?: boolean[] }): Rung {
  const all = availableRungs(atom, opts.guitar);
  if (!all.length) throw new Error(`Atom "${atom.id}" has no rung that runs without the guitar`);
  const noSong = all.filter((r) => r !== 7);
  const rungs = noSong.length ? noSong : all;
  const acc = accuracyOf(opts.progress);
  const seen = opts.progress?.seen ?? 0;
  switch (opts.mode) {
    case 'guided':
      return rungs[0]!;
    case 'blocked':
      // Lowest rung until it is going well, then alternate with the next one up.
      return rungs.length > 1 && acc !== null && seen >= 8 && acc >= INTERLEAVE_AT && opts.rng() < 0.5 ? rungs[1]! : rungs[0]!;
    case 'mixed': {
      // Climb one rung per 15 items while accuracy holds at 80%.
      let i = acc !== null && acc >= INTERLEAVE_AT ? Math.min(rungs.length - 1, Math.floor(seen / 15)) : 0;
      // Challenge point: aim for 75-85% right. Recent results win over the long-run rate.
      const recent = opts.recentResults?.slice(-10) ?? [];
      const rate = recent.length >= 4 ? recent.filter(Boolean).length / recent.length : acc;
      if (rate !== null && rate < 0.7) i = Math.max(0, i - 1);
      else if (rate !== null && rate > 0.9) i = Math.min(rungs.length - 1, i + 1);
      // Rotate prompt forms: now and then a lower rung.
      if (i > 0 && opts.rng() < 0.25) i = Math.floor(opts.rng() * i);
      return rungs[i]!;
    }
    case 'review':
    case 'cold':
    case 'transfer': {
      const prod = rungs.filter((r) => PRODUCTION_RUNGS.includes(r));
      return prod.length ? pickOne(prod, opts.rng) : rungs[rungs.length - 1]!;
    }
  }
}

/** One value of a dimension, values with misses weighted WEAK_WEIGHT times. */
export function weightedValue(dim: string, values: ReadonlyArray<string | number>, misses: Record<string, number>, rng: Rng): string | number {
  const weights = values.map((v) => ((misses[`${dim}:${v}`] ?? 0) > 0 ? WEAK_WEIGHT : 1));
  const total = weights.reduce((a, b) => a + b, 0);
  let r = rng() * total;
  for (let i = 0; i < values.length; i++) {
    r -= weights[i]!;
    if (r < 0) return values[i]!;
  }
  return values[values.length - 1]!;
}

function weightedParams(space: ParamSpace, misses: Record<string, number>, rng: Rng): QuestionParams {
  const out: QuestionParams = {};
  for (const [dim, values] of Object.entries(space)) out[dim] = weightedValue(dim, values, misses, rng);
  return out;
}

/** Every combination of the space, shuffled; sampled down when the space is large. */
function sweep(space: ParamSpace, rng: Rng, cap = 2000): QuestionParams[] {
  const dims = Object.entries(space);
  const size = dims.reduce((n, [, v]) => n * Math.max(1, v.length), 1);
  if (size > cap) {
    return Array.from({ length: cap }, () => Object.fromEntries(dims.map(([d, v]) => [d, pickOne(v, rng)])));
  }
  let combos: QuestionParams[] = [{}];
  for (const [d, values] of dims) combos = combos.flatMap((c) => values.map((v) => ({ ...c, [d]: v })));
  for (let i = combos.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [combos[i], combos[j]] = [combos[j]!, combos[i]!];
  }
  return combos;
}

export interface PickArgs {
  atom: AtomDef;
  progress?: AtomProgress;
  /** Visible question ids asked recently (the no-repeat window), newest last. */
  recent: string[];
  rng: Rng;
  mode: PickMode;
  guitar: boolean;
  /** This session's results for the atom, newest last, for the challenge point. */
  recentResults?: boolean[];
  /** Keys to ask in (this week's set keys), when the atom's questions have a key. */
  keys?: readonly string[];
}

/** The pitch class a key is numbered from (Em and G match), or null when it doesn't parse. */
function keyPc(key: string | number): number | null {
  const k = typeof key === 'string' ? parseKey(key) : null;
  return k ? noteToPc(numberingTonic(k)) : null;
}

/**
 * The space with its 'key' dimension cut to the given keys, matched by sound
 * (B♭ and A♯ are the same key; Em counts as G). Unchanged when the space has
 * no key, no keys are given, or none of them is in it.
 */
export function restrictKeys(space: ParamSpace, keys: readonly string[] | undefined): ParamSpace {
  const values = space.key;
  if (!values || !keys?.length) return space;
  const want = new Set(keys.map(keyPc).filter((pc): pc is number => pc !== null));
  const kept = values.filter((v) => {
    const pc = keyPc(v);
    return pc !== null && want.has(pc);
  });
  return kept.length ? { ...space, key: kept } : space;
}

/**
 * The next question. Tries weighted parameters first; if every try lands in
 * the recent window, sweeps the whole parameter space, then the other
 * available rungs, and only repeats an item when nothing else exists.
 */
export function pickQuestion(args: PickArgs): Question {
  const { atom, progress, rng, mode, guitar } = args;
  const transfer = mode === 'transfer';
  const recent = new Set(args.recent);
  const misses = progress?.paramMisses ?? {};
  const first = chooseRung(atom, { progress, mode, guitar, rng, recentResults: args.recentResults });
  let last: Question | null = null;

  const attempt = (rung: Rung, params: QuestionParams): Question | null => {
    const q = generate(atom, rung, { rng, params, transfer });
    last = q;
    return recent.has(q.id) ? null : q;
  };

  const tryRung = (rung: Rung, tries: number): Question | null => {
    const space = restrictKeys(paramSpace(atom.id, rung, transfer), args.keys);
    for (let i = 0; i < tries; i++) {
      const q = attempt(rung, weightedParams(space, misses, rng));
      if (q) return q;
    }
    for (const params of sweep(space, rng)) {
      const q = attempt(rung, params);
      if (q) return q;
    }
    return null;
  };

  const found = tryRung(first, 16);
  if (found) return found;
  const others = availableRungs(atom, guitar)
    .filter((r) => r !== first && (mode === 'review' || mode === 'cold' || mode === 'transfer' || r !== 7))
    .sort((a, b) => Math.abs(a - first) - Math.abs(b - first));
  for (const r of others) {
    const q = tryRung(r, 4);
    if (q) return q;
  }
  return last ?? generate(atom, first, { rng, transfer, params: weightedParams(restrictKeys(paramSpace(atom.id, first, transfer), args.keys), misses, rng) });
}

/**
 * The order of atoms for a mixed block: 2 to 4 atoms interleaved, never the
 * same atom twice in a row (unless only one is given), weaker atoms a little
 * more often, and each atom at least once when there is room.
 */
export function mixedQueue(atoms: readonly AtomDef[], progressMap: Record<string, AtomProgress | undefined>, count: number, rng: Rng): AtomDef[] {
  if (!atoms.length || count <= 0) return [];
  const weight = (a: AtomDef) => 1 + 2 * (1 - (accuracyOf(progressMap[a.id]) ?? 0.5));
  // Keep at most four, the weakest first.
  const chosen = [...atoms].sort((a, b) => weight(b) - weight(a)).slice(0, 4);
  if (chosen.length === 1) return Array.from({ length: count }, () => chosen[0]!);

  const out: AtomDef[] = [];
  // First pass: each atom once, in a shuffled order.
  const firstPass = [...chosen];
  for (let i = firstPass.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [firstPass[i], firstPass[j]] = [firstPass[j]!, firstPass[i]!];
  }
  for (const a of firstPass) if (out.length < count) out.push(a);
  while (out.length < count) {
    const prev = out[out.length - 1]!;
    const options = chosen.filter((a) => a.id !== prev.id);
    const ws = options.map(weight);
    let r = rng() * ws.reduce((x, y) => x + y, 0);
    let pick = options[options.length - 1]!;
    for (let i = 0; i < options.length; i++) {
      r -= ws[i]!;
      if (r < 0) {
        pick = options[i]!;
        break;
      }
    }
    out.push(pick);
  }
  return out;
}
