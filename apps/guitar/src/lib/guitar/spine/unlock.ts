import { STATE_RANK, atLeast, countedTargetDays } from './mastery';
import { type AtomDef, type AtomProgress, type SpineData, type StageDef, type StoredState, TRACKS, type Track } from './types';

/**
 * Which skills are open, how far each stage has come, and what to learn next.
 *
 * The unlock rule: an atom opens when every prerequisite is Fluent or
 * Mastered, OR every prerequisite is Practicing with at least 2 days at target.
 * The second half keeps the flow going: Fluent needs spaced days and a transfer
 * item, which take a week or more, and waiting for that on every prerequisite
 * would stall the map. Two days at target already shows the prerequisite holds.
 * An atom that already has progress (from practice, placement or migration) is
 * never shown as locked again. Pure, so it can be tested.
 */

/** A stored state, or 'locked' when the prerequisites aren't met yet. */
export type EffectiveState = StoredState | 'locked';

export const UNLOCK_TARGET_DAYS = 2;

type Lookup = (id: string) => AtomDef | undefined;

/** Builds an id lookup from a catalog list. */
export function lookup(atoms: readonly AtomDef[]): Lookup {
  const byId = new Map(atoms.map((a) => [a.id, a]));
  return (id) => byId.get(id);
}

/** A prerequisite holds: Fluent or better, or Practicing with 2+ days at target. */
export function prereqHolds(p: AtomProgress | undefined): boolean {
  if (!p) return false;
  if (atLeast(p.state, 'fluent')) return true;
  return p.state === 'practicing' && countedTargetDays(p).length >= UNLOCK_TARGET_DAYS;
}

/** Every known prerequisite holds (unknown ids are ignored). */
export function prereqsMet(atom: AtomDef, data: SpineData, atomsById: Lookup): boolean {
  return atom.prereqs.every((id) => !atomsById(id) || prereqHolds(data.atoms[id]));
}

export function effectiveState(id: string, data: SpineData, atomsById: Lookup): EffectiveState {
  const p = data.atoms[id];
  if (p && p.state !== 'new') return p.state;
  const atom = atomsById(id);
  if (!atom) return 'locked';
  return prereqsMet(atom, data, atomsById) ? 'new' : 'locked';
}

/** A stage whose skills are all electives. */
export const electiveStage = (stageId: number, atoms: readonly AtomDef[]) => {
  const here = atoms.filter((a) => a.stage === stageId);
  return here.length > 0 && here.every((a) => a.elective);
};

/** Atoms that count toward finishing a stage. */
export const gateAtoms = (stage: StageDef, atoms: readonly AtomDef[]) =>
  atoms.filter((a) => a.stage === stage.id && a.gate !== false && !a.elective);

export interface StageStatus {
  fluentOrBetter: number;
  /** Gate atoms only. */
  total: number;
  /** The stage's song step passed in both of its keys (true when it has none). */
  songPassed: boolean;
  /** The song step is open: every gate atom is at least Practicing. */
  songOpen: boolean;
  /** Every gate atom Fluent or better and the song passed in both keys. */
  complete: boolean;
}

export function stageStatus(stage: StageDef, data: SpineData, atoms: readonly AtomDef[]): StageStatus {
  const gate = gateAtoms(stage, atoms);
  const fluentOrBetter = gate.filter((a) => atLeast(data.atoms[a.id]?.state, 'fluent')).length;
  const passedKeys = stage.song ? (data.songs[stage.song.id]?.keys ?? []) : [];
  const songPassed = !stage.song || stage.song.keys.every((k) => passedKeys.includes(k));
  return {
    fluentOrBetter,
    total: gate.length,
    songPassed,
    songOpen: gate.every((a) => atLeast(data.atoms[a.id]?.state, 'practicing')),
    complete: fluentOrBetter === gate.length && songPassed,
  };
}

/** The first stage not complete, or the last one when all are. */
export function currentStage(data: SpineData, stages: readonly StageDef[], atoms: readonly AtomDef[]): StageDef {
  const sorted = [...stages].sort((a, b) => a.id - b.id);
  return sorted.find((s) => !stageStatus(s, data, atoms).complete) ?? sorted[sorted.length - 1]!;
}

export interface NextNewOptions {
  /** False on a day without the guitar: phone-only atoms. Default true. */
  guitar?: boolean;
  /** Include elective atoms. Default false. */
  electives?: boolean;
  /**
   * The learner's current stage. New atoms come from it, or from the next
   * stage once it has nothing left to start; never from further ahead, even
   * when their prerequisites happen to be met.
   */
  stage?: number;
}

/**
 * The next atoms to introduce, at most `max`: open and never introduced,
 * lowest stage first; within a stage, round-robin across tracks starting with
 * the track whose last new atom is oldest; within a track, catalog order.
 */
export function nextNewAtoms(data: SpineData, atoms: readonly AtomDef[], max: number, opts: NextNewOptions = {}): AtomDef[] {
  const { guitar = true, electives = false, stage: current } = opts;
  const atomsById = lookup(atoms);
  // A stage made only of electives (the styles stage) offers them like any other stage.
  const open = atoms.filter(
    (a) => (guitar || !a.guitar) && (electives || !a.elective || electiveStage(a.stage, atoms)) && effectiveState(a.id, data, atomsById) === 'new',
  );
  const within = (n: number) => open.filter((a) => a.stage <= n);
  const pool = current === undefined ? open : within(current).length ? within(current) : within(current + 1);
  // When each track last got a new atom.
  const last: Record<Track, number> = { theory: 0, ear: 0, rhythm: 0, hands: 0 };
  for (const a of atoms) {
    const at = data.atoms[a.id]?.introducedAt ?? 0;
    if (at > last[a.track]) last[a.track] = at;
  }
  const out: AtomDef[] = [];
  let tick = Number.MAX_SAFE_INTEGER - 100;
  while (out.length < max) {
    const left = pool.filter((a) => !out.includes(a));
    if (!left.length) break;
    const stage = Math.min(...left.map((a) => a.stage));
    const here = left.filter((a) => a.stage === stage);
    const tracks = TRACKS.filter((t) => here.some((a) => a.track === t)).sort((x, y) => last[x] - last[y] || TRACKS.indexOf(x) - TRACKS.indexOf(y));
    const track = tracks[0]!;
    out.push(here.find((a) => a.track === track)!);
    last[track] = tick++;
  }
  return out;
}

/** Sort key for "how far along": stored rank, -1 for locked. */
export const effectiveRank = (s: EffectiveState) => (s === 'locked' ? -1 : STATE_RANK[s]);
