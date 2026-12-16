import { STATE_RANK, emptySpine, newProgress } from './mastery';
import { DAY_MS, dayKey, dueFrom } from './schedule';
import type { AtomDef, AtomProgress, SpineData, StoredState } from './types';

/**
 * A one-time mapping of the old progress onto atoms, deleting nothing.
 *
 * Old keys are named by where they came from:
 * - `course:<lessonId>`      a Start-here lesson passed ('wsm-guitar-course-done')
 * - `drill:<idPrefix>`       fretboard, numbers-in-keys and capo SRS items whose id starts
 *                            with the prefix, e.g. 'drill:fret:n:0:' or 'drill:keys:G:'
 * - `road:<skillId>`         a road skill clean at its target tempo
 * - `tempo:<changeId>`       the tempo ladder's best clean tempo for a change, e.g. 'tempo:G-C'
 * - `ear:<drillId>:<level>`  an ear drill reached that level, e.g. 'ear:chords:3'
 *
 * `map` sends each old key to an atom id. Old evidence gives at most
 * Practicing: strong evidence fills three spaced target days (Fluent pending a
 * production, transfer and cold check), weak evidence gives Practicing, a little
 * gives Introduced. States never go down and existing progress is kept.
 * Pure, so it can be tested.
 */

export interface OldDrillStat {
  id: string;
  box: number;
  correct: number;
  seen: number;
  avgMs: number | null;
}

export interface OldProgress {
  courseDone?: string[];
  drillStats?: OldDrillStat[];
  roadMastered?: string[];
  tempoBest?: Record<string, number>;
  earLevels?: Record<string, number>;
}

/**
 * Suggested old keys for the mapping, by the kind of atom they show. The atom
 * ids on the right are hints for whoever writes the final map against the
 * catalog; keys whose atom isn't in the catalog are ignored.
 */
export const MIGRATION_HINTS: Record<string, string> = {
  'course:numbers': 'numbers-1-4-5',
  'course:four-chords': 'numbers-6m',
  'course:hear-1': 'hear-the-1',
  'course:beat-1': 'pulse-quarters',
  'course:capo': 'capo-shapes',
  'course:chart': 'read-number-chart',
  'course:hear-4-5': 'hear-4-and-5',
  'course:hear-6m': 'hear-6m',
  'course:eighths': 'strum-eighths',
  'course:barre': 'barre-changes',
  'course:notes-low': 'notes-low-strings',
  'course:scale-box': 'pentatonic-box-1',
  'drill:fret:s:': 'string-names',
  'drill:fret:n:0:': 'notes-low-strings',
  'drill:fret:n:1:': 'notes-low-strings',
  'drill:keys:': 'numbers-1-4-5',
  'drill:capo:': 'capo-shapes',
  'road:fill-answer': 'fills-answer',
  'road:trem-one': 'tremolo-one-string',
  'tempo:G-C': 'open-changes',
  'tempo:G-D': 'open-changes',
  'tempo:D-A': 'open-changes',
  'ear:find1:3': 'hear-the-1',
  'ear:chords:3': 'hear-4-and-5',
};

/** Evidence strength for one atom: 0 a little, 1 some, 2 strong. */
type Strength = 0 | 1 | 2;

interface Evidence {
  strength: Strength;
  seen: number;
  correct: number;
  bestBpm?: number;
  /** Heard played on the guitar (road, tempo): a production rung. */
  played: boolean;
}

const STATE_FOR: Record<Strength, StoredState> = { 0: 'introduced', 1: 'practicing', 2: 'practicing' };
const WHY: Record<Strength, string> = { 0: 'From your old progress', 1: 'From your old progress', 2: 'From your old progress, strong' };

/** Drill items in a group count as strong at 20+ answers, 85%+ right, 60% learned (box 3+) and quick enough. */
function drillStrength(rows: readonly OldDrillStat[], atom: AtomDef): Strength | null {
  const seen = rows.reduce((s, r) => s + r.seen, 0);
  if (!seen) return null;
  const correct = rows.reduce((s, r) => s + r.correct, 0);
  const learned = rows.filter((r) => r.box >= 3).length / rows.length;
  const times = rows.filter((r) => r.avgMs !== null).map((r) => r.avgMs!);
  const avg = times.length ? times.reduce((s, t) => s + t, 0) / times.length : null;
  const quick = atom.spec.medianMs === undefined || (avg !== null && avg <= atom.spec.medianMs);
  if (seen >= 20 && correct / seen >= 0.85 && learned >= 0.6 && quick) return 2;
  return seen >= 5 ? 1 : 0;
}

/** The atom ids each old key maps to, for keys present in the input. */
function gather(input: OldProgress, atoms: readonly AtomDef[], map: Record<string, string>): Map<string, Evidence> {
  const byId = new Map(atoms.map((a) => [a.id, a]));
  const out = new Map<string, Evidence>();
  const add = (atomId: string | undefined, e: Partial<Evidence> & { strength: Strength }) => {
    if (!atomId || !byId.has(atomId)) return;
    const was = out.get(atomId) ?? { strength: 0, seen: 0, correct: 0, played: false };
    out.set(atomId, {
      strength: Math.max(was.strength, e.strength) as Strength,
      seen: was.seen + (e.seen ?? 0),
      correct: was.correct + (e.correct ?? 0),
      bestBpm: Math.max(was.bestBpm ?? 0, e.bestBpm ?? 0) || undefined,
      played: was.played || !!e.played,
    });
  };

  for (const id of input.courseDone ?? []) add(map[`course:${id}`], { strength: 1 });
  for (const id of input.roadMastered ?? []) add(map[`road:${id}`], { strength: 2, played: true });
  for (const [change, bpm] of Object.entries(input.tempoBest ?? {})) {
    const atomId = map[`tempo:${change}`];
    const atom = atomId ? byId.get(atomId) : undefined;
    if (!atom) continue;
    add(atomId, { strength: atom.spec.bpm !== undefined && bpm >= atom.spec.bpm ? 2 : 1, bestBpm: bpm, played: true });
  }
  for (const [key, atomId] of Object.entries(map)) {
    const m = /^ear:([^:]+):(\d+)$/.exec(key);
    if (!m) continue;
    const reached = input.earLevels?.[m[1]!] ?? 0;
    const level = Number(m[2]);
    if (reached >= level) add(atomId, { strength: reached > level ? 2 : 1 });
  }
  // Drill items: each row goes to the longest prefix that matches it.
  const prefixes = Object.keys(map)
    .filter((k) => k.startsWith('drill:'))
    .sort((a, b) => b.length - a.length);
  const rowsByAtom = new Map<string, OldDrillStat[]>();
  for (const row of input.drillStats ?? []) {
    if (row.id.startsWith('atom:')) continue;
    const key = prefixes.find((k) => row.id.startsWith(k.slice('drill:'.length)));
    if (!key) continue;
    const atomId = map[key]!;
    rowsByAtom.set(atomId, [...(rowsByAtom.get(atomId) ?? []), row]);
  }
  for (const [atomId, rows] of Array.from(rowsByAtom.entries())) {
    const atom = byId.get(atomId);
    const strength = atom ? drillStrength(rows, atom) : null;
    if (strength === null) continue;
    add(atomId, { strength, seen: rows.reduce((s, r) => s + r.seen, 0), correct: rows.reduce((s, r) => s + r.correct, 0) });
  }
  return out;
}

/** Three local dates, spaced so one gap is 2 days or more: 7, 4 and 1 days ago. */
const spacedDays = (now: number) => [7, 4, 1].map((d) => dayKey(now - d * DAY_MS));

export function migrateOldProgress(
  input: OldProgress,
  atoms: readonly AtomDef[],
  now: number,
  map: Record<string, string>,
  prev: SpineData = emptySpine(now),
): SpineData {
  const evidence = gather(input, atoms, map);
  const next: Record<string, AtomProgress> = { ...prev.atoms };
  for (const [id, e] of Array.from(evidence.entries())) {
    const p = next[id] ?? newProgress(id, now);
    const to = STATE_FOR[e.strength];
    const raised = STATE_RANK[to] > STATE_RANK[p.state];
    const h = Math.max(p.halfLifeDays, e.strength === 2 ? 3 : 1);
    const out: AtomProgress = {
      ...p,
      seen: p.seen + e.seen,
      correct: p.correct + e.correct,
      bestBpm: Math.max(p.bestBpm ?? 0, e.bestBpm ?? 0) || undefined,
      updatedAt: now,
    };
    if (raised) {
      out.state = to;
      out.introducedAt = p.introducedAt ?? now;
      out.halfLifeDays = h;
      out.lastPracticedAt = now;
      out.dueAt = dueFrom(h, now);
      out.history = [...p.history, { at: now, from: p.state, to, why: WHY[e.strength] }].slice(-12);
    }
    if (e.strength === 2 && STATE_RANK[out.state] <= STATE_RANK.practicing) {
      out.targetDays = Array.from(new Set([...out.targetDays, ...spacedDays(now)])).sort();
      if (e.played) out.productionPassed = true;
    }
    next[id] = out;
  }
  return { ...prev, atoms: next, migratedAt: now, updatedAt: now };
}
