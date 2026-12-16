import { STATE_RANK, newProgress } from './mastery';
import { DAY_MS, dayKey, dueFrom } from './schedule';
import type { AtomDef, AtomProgress, SpineData, StoredState, Track } from './types';
import { lookup } from './unlock';

/**
 * A short adaptive placement. Probes go track by track, stage by stage
 * (stages 0 to 3 for theory and ear, so the string names and the musical
 * alphabet can be tested out too; 0 to 2 for rhythm and hands with the guitar), a few questions per skill, starting with the skills that open each
 * stage. A track stops at the first group it
 * fails. Then `applyPlacement` sets starting states:
 * - a skill passed clearly (every item right, within its target time) starts Fluent
 * - a skill passed (85%+, within 1.5x its target time) starts Practicing
 * - skills of earlier stages in a track whose probe passed, and the
 *   prerequisites of every passed skill, start Practicing
 * - skills the player tests out of on the guitar (open and barre changes,
 *   pulse and eighths) start Mastered, as the approved mocks say: "You already
 *   play these, so they count as Mastered".
 * States only ever go up. Pure, so it can be tested.
 */

export interface ProbeGroup {
  track: Track;
  stage: number;
  atomIds: string[];
  /** Questions per atom. */
  questions: number;
}

export interface ProbeResult {
  atomId: string;
  correct: number;
  total: number;
  /** Median answer time (0 when untimed). */
  medianMs: number;
}

const PHONE_STAGES = [0, 1, 2, 3];
const GUITAR_STAGES = [0, 1, 2];
const PHONE_PER_GROUP = 3;
const GUITAR_PER_GROUP = 2;
export const PASS_ACCURACY = 0.85;
export const PASS_TIME = 1.5;

/**
 * How deep an atom sits inside its own stage: 0 when no prerequisite is in the
 * same stage, else one more than its deepest same-stage prerequisite.
 */
function depthInStage(atom: AtomDef, byId: (id: string) => AtomDef | undefined, seen = new Set<string>()): number {
  let d = 0;
  for (const id of atom.prereqs) {
    const pre = byId(id);
    if (!pre || pre.stage !== atom.stage || seen.has(id)) continue;
    d = Math.max(d, 1 + depthInStage(pre, byId, new Set([...Array.from(seen), id])));
  }
  return d;
}

/** Proves more than recognition: a recall, board or play rung the probe can ask. */
const PROVING: Record<'phone' | 'guitar', readonly number[]> = { phone: [2, 3], guitar: [4] };

/**
 * The probe groups in order: theory, ear, rhythm, hands; stage by stage within
 * each. A group asks the skills that open the stage first (fewest prerequisites
 * inside it), preferring ones with a rung that proves more than recognition,
 * then catalog order. So Stage 1 theory asks the numbers and a chart, not the
 * skills built on them.
 */
export function placementProbes(atoms: readonly AtomDef[]): ProbeGroup[] {
  const out: ProbeGroup[] = [];
  const byId = lookup(atoms);
  const plan: [Track, number[], boolean][] = [
    ['theory', PHONE_STAGES, false],
    ['ear', PHONE_STAGES, false],
    ['rhythm', GUITAR_STAGES, true],
    ['hands', GUITAR_STAGES, true],
  ];
  for (const [track, stages, guitar] of plan) {
    for (const stage of stages) {
      const proving = PROVING[guitar ? 'guitar' : 'phone'];
      const rank = (a: AtomDef) => depthInStage(a, byId) * 2 + (a.rungs.some((r) => proving.includes(r)) ? 0 : 1);
      const ids = atoms
        .map((a, i) => ({ a, i }))
        .filter(({ a }) => a.track === track && a.stage === stage && a.gate !== false && !a.elective)
        .sort((x, y) => rank(x.a) - rank(y.a) || x.i - y.i)
        .map(({ a }) => a)
        .slice(0, guitar ? GUITAR_PER_GROUP : PHONE_PER_GROUP)
        .map((a) => a.id);
      if (ids.length) out.push({ track, stage, atomIds: ids, questions: guitar ? 3 : 4 });
    }
  }
  return out;
}

/** One probe result passes: 85%+ right, median within 1.5x the target time. */
export function probePassed(atom: AtomDef | undefined, r: ProbeResult): boolean {
  if (!r.total || r.correct / r.total < PASS_ACCURACY) return false;
  const t = atom?.spec.medianMs;
  return t === undefined || !r.medianMs || r.medianMs <= t * PASS_TIME;
}

/** Clearly strong: every item right and within the target time. */
export function probeStrong(atom: AtomDef | undefined, r: ProbeResult): boolean {
  if (!r.total || r.correct < r.total) return false;
  const t = atom?.spec.medianMs;
  return t === undefined || !r.medianMs || r.medianMs <= t;
}

/** A group passes when every probed atom in it passed. */
export function groupPassed(g: ProbeGroup, results: readonly ProbeResult[], atoms: readonly AtomDef[]): boolean {
  const byId = lookup(atoms);
  return g.atomIds.every((id) => {
    const r = results.find((x) => x.atomId === id);
    return !!r && probePassed(byId(id), r);
  });
}

/**
 * The next group to probe, or null when placement is done. Groups already
 * answered are skipped, and so is the rest of a track once one of its groups failed.
 */
export function nextProbeGroup(probes: readonly ProbeGroup[], results: readonly ProbeResult[], atoms: readonly AtomDef[]): ProbeGroup | null {
  const stopped = new Set<Track>();
  for (const g of probes) {
    if (stopped.has(g.track)) continue;
    const answered = g.atomIds.every((id) => results.some((r) => r.atomId === id));
    if (!answered) return g;
    if (!groupPassed(g, results, atoms)) stopped.add(g.track);
  }
  return null;
}

const HALF_LIFE: Record<StoredState, number> = { new: 0.5, introduced: 0.5, practicing: 2, fluent: 8, mastered: 30 };

function raise(prev: AtomProgress | undefined, id: string, to: StoredState, now: number, motor: boolean): AtomProgress {
  const p = prev ?? newProgress(id, now);
  if (STATE_RANK[p.state] >= STATE_RANK[to]) return p;
  const h = HALF_LIFE[to] * (motor && to !== 'practicing' ? 1.5 : 1);
  const out: AtomProgress = {
    ...p,
    state: to,
    introducedAt: p.introducedAt ?? now,
    halfLifeDays: Math.max(p.halfLifeDays, h),
    lastPracticedAt: now,
    dueAt: dueFrom(Math.max(p.halfLifeDays, h), now),
    history: [...p.history, { at: now, from: p.state, to, why: to === 'mastered' ? 'You already play this' : 'Placement' }].slice(-12),
    updatedAt: now,
  };
  if (to === 'mastered') {
    // Tested out on the guitar: every check counts as passed today.
    out.productionPassed = true;
    out.transferPassedAt = now;
    out.coldPassedAt = now;
    out.songPassedAt = now;
    out.targetDays = Array.from(new Set([...out.targetDays, dayKey(now - 4 * DAY_MS), dayKey(now - 2 * DAY_MS), dayKey(now)])).sort();
  }
  return out;
}

/**
 * Sets starting states from placement results. `testedOut` lists atoms the
 * player showed on the guitar they already play (open and barre chord
 * changes, pulse and eighths): those start Mastered.
 */
export function applyPlacement(
  data: SpineData,
  results: readonly ProbeResult[],
  now: number,
  atoms: readonly AtomDef[],
  testedOut: readonly string[] = [],
): SpineData {
  const byId = lookup(atoms);
  const target = new Map<string, StoredState>();
  const want = (id: string, s: StoredState) => {
    if (!byId(id)) return;
    const was = target.get(id);
    if (!was || STATE_RANK[s] > STATE_RANK[was]) target.set(id, s);
  };

  // Probed atoms, and the best stage passed per track.
  const bestStage: Partial<Record<Track, number>> = {};
  for (const r of results) {
    const atom = byId(r.atomId);
    if (!atom || !probePassed(atom, r)) continue;
    want(atom.id, probeStrong(atom, r) ? 'fluent' : 'practicing');
    bestStage[atom.track] = Math.max(bestStage[atom.track] ?? -1, atom.stage);
  }
  // Earlier stages of a track that passed.
  for (const a of atoms) {
    const best = bestStage[a.track];
    if (best !== undefined && a.stage < best && a.gate !== false && !a.elective) want(a.id, 'practicing');
  }
  for (const id of testedOut) want(id, 'mastered');
  // Prerequisites of everything placed, all the way down.
  const stack = Array.from(target.keys());
  while (stack.length) {
    for (const pre of byId(stack.pop()!)?.prereqs ?? []) {
      if (!byId(pre)) continue;
      const had = target.get(pre);
      want(pre, 'practicing');
      if (!had) stack.push(pre);
    }
  }

  const next: Record<string, AtomProgress> = { ...data.atoms };
  for (const [id, s] of Array.from(target.entries())) next[id] = raise(next[id], id, s, now, byId(id)!.guitar);
  return { ...data, atoms: next, placedAt: now, updatedAt: now };
}
