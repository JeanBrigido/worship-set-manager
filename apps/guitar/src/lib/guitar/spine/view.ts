import { type Key, degreeOfPc, fretPc, parseKey, pcLabel } from '@wsm/theory';
import { COLD_AFTER_MS, DAILY_DAYS, FLUENT_DAYS, MIN_TIMED_FOR_MEDIAN, STATE_RANK, countedTargetDays, needsSong, spacedEnough } from './mastery';
import { accuracyOf, canPick } from './picker';
import { dayKey, daysBetween, median } from './schedule';
import { type AtomDef, type AtomProgress, type DemoSpec, PRODUCTION_RUNGS, RUNG_NAMES, type SessionPart, type SpineData, type StageDef, TRACKS, type Track, proofRungs } from './types';
import { type EffectiveState, type StageStatus, currentStage, effectiveState, gateAtoms, lookup, prereqHolds, stageStatus } from './unlock';

/**
 * View models for Today, the Path map and the skill page: the short status
 * lines, the evidence meters, relative dates and the stage tile. Pure, so the
 * wording is tested without a browser.
 */

type Lookup = (id: string) => AtomDef | undefined;

export const TRACK_NAMES: Record<Track, string> = { theory: 'Theory', ear: 'Ear', rhythm: 'Rhythm', hands: 'Hands' };

/** Where a track is practiced: theory and ear on the phone, rhythm and hands with the guitar. */
export const trackWhere = (track: Track, n: number) =>
  `${track === 'theory' || track === 'ear' ? 'On the phone' : 'With the guitar'}, ${n} ${n === 1 ? 'skill' : 'skills'}`;

/** Catalog order within each track, tracks in their fixed order. */
export const inTrackOrder = (atoms: readonly AtomDef[]) => TRACKS.flatMap((t) => atoms.filter((a) => a.track === t));

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

// ------------------------------------------------------------------ dates

const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** "Dec 11" */
export function shortDate(at: number): string {
  const d = new Date(at);
  return `${MONTHS[d.getMonth()]} ${d.getDate()}`;
}

/** "Today", "Tomorrow", "Yesterday", a weekday within the next 6 days, else "Dec 11". */
export function relativeDay(at: number, now: number): string {
  const d = daysBetween(dayKey(now), dayKey(at));
  if (d === 0) return 'Today';
  if (d === 1) return 'Tomorrow';
  if (d === -1) return 'Yesterday';
  if (d > 1 && d < 7) return WEEKDAYS[new Date(at).getDay()]!;
  return shortDate(at);
}

/** When the next review comes: "Due now" once it's due. */
export const nextReviewLabel = (p: Pick<AtomProgress, 'dueAt'>, now: number) => (p.dueAt <= now ? 'Due now' : relativeDay(p.dueAt, now));

/** Due for review: practicing or better and past its due time. */
export const reviewDue = (state: EffectiveState, p: AtomProgress | undefined, now: number) =>
  !!p && state !== 'locked' && STATE_RANK[state] >= STATE_RANK.practicing && p.dueAt <= now;

/** "1.9 s" */
export const seconds = (ms: number) => `${(ms / 1000).toFixed(1)} s`;

// ------------------------------------------------------------------ status lines

/** Where a skill's state came from, when it wasn't practice: placement or the old progress. */
export function origin(p: AtomProgress | undefined): 'placement' | 'old' | null {
  const first = p?.history.find((h) => h.from === 'new' || h.from === 'introduced');
  if (!first) return null;
  if (first.why === 'Placement' || first.why === 'You already play this') return 'placement';
  if (first.why.startsWith('From your old progress')) return 'old';
  return null;
}

const timed = (p: AtomProgress) => (p.recentMs.length >= MIN_TIMED_FOR_MEDIAN ? median(p.recentMs) : null);
const restedLong = (p: AtomProgress, now: number) => !!p.lastPracticedAt && now - p.lastPracticedAt >= COLD_AFTER_MS;

/** Prerequisites that don't hold yet, as titles. */
export function waitingOn(atom: AtomDef, data: SpineData, byId: Lookup): string[] {
  return atom.prereqs.filter((id) => byId(id) && !prereqHolds(data.atoms[id])).map((id) => byId(id)!.title);
}

/**
 * The one-line status under a skill on the map: what it waits on, how far it
 * is from its target, or how it got there. `newToday` marks skills today's
 * session introduces.
 */
export function statusLine(atom: AtomDef, data: SpineData, now: number, byId: Lookup, opts: { newToday?: boolean } = {}): string {
  const state = effectiveState(atom.id, data, byId);
  const p = data.atoms[atom.id];
  if (state === 'locked') {
    const need = waitingOn(atom, data, byId);
    return need.length ? `Needs: ${need.join(', ')}` : 'Locked';
  }
  if (state === 'new' || !p) return opts.newToday ? 'New today' : 'Not started yet';
  const from = origin(p);
  if (state === 'introduced') {
    const started = p.introducedAt ?? p.updatedAt;
    const ago = daysBetween(dayKey(started), dayKey(now));
    return ago <= 0 ? 'New today' : ago === 1 ? 'Started yesterday' : `Started ${ago} days ago`;
  }
  if (state === 'mastered') {
    if (from === 'placement') return 'Mastered in placement';
    if (from === 'old') return 'Mastered from your old progress';
    return restedLong(p, now) ? 'Mastered, cold check due' : 'Mastered';
  }
  const ms = timed(p);
  if (state === 'fluent') {
    if (restedLong(p, now)) return 'Fluent, cold check due';
    if (atom.spec.bpm && p.bestBpm) return `Fluent at ${p.bestBpm} BPM`;
    if (atom.spec.medianMs && ms !== null) return `Fluent, answers in ${seconds(ms)}`;
    return from === 'placement' ? 'Fluent in placement' : 'Fluent';
  }
  // Practicing.
  const days = countedTargetDays(p);
  if (p.seen < MIN_TIMED_FOR_MEDIAN && !days.length) {
    if (from === 'placement') return 'From placement, not practiced yet';
    if (from === 'old') return 'From your old progress';
    return 'Just started';
  }
  const acc = accuracyOf(p);
  if (acc !== null && p.seen >= MIN_TIMED_FOR_MEDIAN && acc < atom.spec.accuracy)
    return `${Math.round(acc * 100)}% right, needs ${Math.round(atom.spec.accuracy * 100)}%`;
  if (atom.spec.bpm && (p.bestBpm ?? 0) < atom.spec.bpm)
    return p.bestBpm ? `Steady at ${p.bestBpm} BPM, aiming for ${atom.spec.bpm}` : `Aiming for ${atom.spec.bpm} BPM`;
  if (atom.spec.medianMs && ms !== null && ms > atom.spec.medianMs) return `Answers in ${seconds(ms)}, aiming for ${seconds(atom.spec.medianMs)}`;
  if (days.length < FLUENT_DAYS) return days.length ? `Day ${days.length} of ${FLUENT_DAYS} at target` : 'No day at target yet';
  if (!spacedEnough(days)) return `Needs a day at target after a gap, or ${DAILY_DAYS - days.length} more ${DAILY_DAYS - days.length === 1 ? 'day' : 'days'} at target`;
  if (!p.productionPassed) return atom.rungs.some((r) => PRODUCTION_RUNGS.includes(r)) ? 'Needs a check without choices' : 'Needs a check at its top step';
  if (!p.transferPassedAt) return 'Needs the new-context check';
  return 'Ready for Fluent';
}

// ------------------------------------------------------------------ evidence

export interface Meter {
  id: 'accuracy' | 'speed' | 'tempo' | 'days' | 'transfer' | 'cold';
  title: string;
  value: string;
  sub: string;
  /** 0..1 */
  fill: number;
}

const clamp01 = (x: number) => Math.max(0, Math.min(1, x));

/** The evidence toward Fluent, then the cold check for Mastered, each as a meter. */
export function evidence(atom: AtomDef, p: AtomProgress | undefined): Meter[] {
  const spec = atom.spec;
  const out: Meter[] = [];
  const target = Math.round(spec.accuracy * 100);
  const acc = accuracyOf(p);
  out.push({
    id: 'accuracy',
    title: 'Accuracy',
    value: acc === null ? 'Not yet' : `${Math.round(acc * 100)}%`,
    sub: `Target ${target}%`,
    fill: acc === null ? 0 : clamp01(acc / spec.accuracy),
  });
  if (spec.medianMs) {
    const ms = p ? timed(p) : null;
    out.push({
      id: 'speed',
      title: 'Speed',
      value: ms === null ? 'Not yet' : seconds(ms),
      sub: ms === null ? `Target ${seconds(spec.medianMs)}` : `Half your answers under ${seconds(ms)}. Target ${seconds(spec.medianMs)}`,
      fill: ms === null ? 0 : clamp01(spec.medianMs / ms),
    });
  }
  if (spec.bpm) {
    const best = p?.bestBpm;
    out.push({
      id: 'tempo',
      title: 'Tempo',
      value: best ? `${best} BPM` : 'Not yet',
      sub: best ? `Clean at ${best} BPM. Target ${spec.bpm} BPM` : `Target ${spec.bpm} BPM`,
      fill: best ? clamp01(best / spec.bpm) : 0,
    });
  }
  const days = p ? countedTargetDays(p).length : 0;
  out.push({
    id: 'days',
    title: 'Days at target',
    value: `${Math.min(days, FLUENT_DAYS)} of ${FLUENT_DAYS}`,
    sub: 'Three different days, not all in a row',
    fill: clamp01(days / FLUENT_DAYS),
  });
  out.push({
    id: 'transfer',
    title: 'New context',
    value: p?.transferPassedAt ? 'Done' : 'Not yet',
    sub: spec.transfer,
    fill: p?.transferPassedAt ? 1 : 0,
  });
  out.push({
    id: 'cold',
    title: 'Cold check',
    value: p?.coldPassedAt ? 'Done' : 'Not yet',
    sub: needsSong(atom) ? 'After 14 days away, and the song, for Mastered' : 'After 14 days away, for Mastered',
    fill: p?.coldPassedAt ? 1 : 0,
  });
  return out;
}

// ------------------------------------------------------------------ stages

/** The day you're on in a stage: practice days since its first skill was introduced, today included. */
export function stageDay(stage: StageDef, data: SpineData, atoms: readonly AtomDef[], now: number): number {
  const starts = atoms
    .filter((a) => a.stage === stage.id)
    .map((a) => data.atoms[a.id]?.introducedAt)
    .filter((t): t is number => !!t);
  if (!starts.length) return 1;
  const from = dayKey(Math.min(...starts));
  const days = new Set(Object.keys(data.days).filter((d) => d >= from && (data.days[d] ?? 0) > 0));
  days.add(dayKey(now));
  return days.size;
}

export interface StageTile {
  stage: StageDef;
  day: number;
  status: StageStatus;
  /** Gate atoms in track order, with their shown state. */
  picks: { id: string; title: string; state: EffectiveState }[];
}

export function stageTile(data: SpineData, now: number, atoms: readonly AtomDef[], stages: readonly StageDef[]): StageTile {
  const byId = lookup(atoms);
  const stage = currentStage(data, stages, atoms);
  return {
    stage,
    day: stageDay(stage, data, atoms, now),
    status: stageStatus(stage, data, atoms),
    picks: inTrackOrder(gateAtoms(stage, atoms)).map((a) => ({ id: a.id, title: a.title, state: effectiveState(a.id, data, byId) })),
  };
}

/** Never placed, and the migration found nothing to carry over. */
export const needsPlacement = (data: SpineData) => !data.placedAt && !Object.values(data.atoms).some((p) => p.state !== 'new');

// ------------------------------------------------------------------ the map

export interface SkillRow {
  id: string;
  title: string;
  sub: string;
  state: EffectiveState;
  due: boolean;
}

export interface TrackGroup {
  track: Track;
  where: string;
  rows: SkillRow[];
}

/** A named group of a stage's skills on the Path: the atoms' own group ('Keys and capo'), else the track. */
export interface PathSection {
  name: string;
  rows: SkillRow[];
}

export interface StageBlock {
  stage: StageDef;
  status: StageStatus;
  /** All of the stage's atoms, electives included. */
  count: number;
  /** One line under a collapsed stage. */
  sub: string;
  groups: TrackGroup[];
  /** The rows by the atoms' display groups when the stage has them (first-appearance order), else by track. */
  sections: PathSection[];
  /** Any skill here is past Locked. */
  started: boolean;
}

export interface PathMap {
  fluent: number;
  total: number;
  done: StageBlock[];
  current: StageBlock & { day: number };
  later: StageBlock[];
}

/** Skill counts for the header: every non-elective skill. */
export function fluentCount(data: SpineData, atoms: readonly AtomDef[]) {
  const counted = atoms.filter((a) => !a.elective);
  return { fluent: counted.filter((a) => STATE_RANK[data.atoms[a.id]?.state ?? 'new'] >= STATE_RANK.fluent).length, total: counted.length };
}

function block(stage: StageDef, data: SpineData, now: number, atoms: readonly AtomDef[], byId: Lookup, newToday: ReadonlySet<string>, cur: StageDef): StageBlock {
  const here = atoms.filter((a) => a.stage === stage.id);
  const status = stageStatus(stage, data, atoms);
  const groups = TRACKS.map((track) => {
    const list = here.filter((a) => a.track === track);
    return {
      track,
      where: trackWhere(track, list.length),
      rows: list.map((a) => {
        const state = effectiveState(a.id, data, byId);
        return { id: a.id, title: a.title, sub: statusLine(a, data, now, byId, { newToday: newToday.has(a.id) }), state, due: reviewDue(state, data.atoms[a.id], now) };
      }),
    };
  }).filter((g) => g.rows.length);
  const rows = groups.flatMap((g) => g.rows);
  const sections = pathSections(here, rows);
  const started = rows.some((r) => r.state !== 'locked');
  let sub: string;
  if (status.complete) {
    const placed = here.filter((a) => origin(data.atoms[a.id]) === 'placement').length;
    const old = here.filter((a) => origin(data.atoms[a.id]) === 'old').length;
    sub = placed
      ? `${plural(placed, 'skill')} tested out in placement`
      : old
        ? `${plural(old, 'skill')} from your old progress`
        : `All ${plural(status.total, 'skill')} Fluent or better`;
  } else if (stage.id > cur.id) {
    const going = rows.filter((r) => r.state !== 'locked' && r.state !== 'new').length;
    sub = `Stage ${stage.id}, ${plural(here.length, 'skill')}, ${going ? `${going} started` : started ? 'open' : 'locked'}`;
  } else {
    sub = `${status.fluentOrBetter} of ${plural(status.total, 'skill')} Fluent or better`;
  }
  return { stage, status, count: here.length, sub, groups, sections, started };
}

/**
 * A stage's rows in display groups: by atom.group in catalog order when any
 * atom of the stage has one (atoms without one fall under their track's
 * name), else by track as before.
 */
export function pathSections(here: readonly AtomDef[], rows: readonly SkillRow[]): PathSection[] {
  const rowOf = new Map(rows.map((r) => [r.id, r]));
  const grouped = here.some((a) => a.group);
  const out: PathSection[] = [];
  const list = grouped ? here : inTrackOrder(here);
  for (const a of list) {
    const row = rowOf.get(a.id);
    if (!row) continue;
    const name = (grouped && a.group) || TRACK_NAMES[a.track];
    let sec = out.find((x) => x.name === name);
    if (!sec) out.push((sec = { name, rows: [] }));
    sec.rows.push(row);
  }
  return out;
}

/** The whole map: finished stages, the current one open, later ones folded. */
export function pathMap(data: SpineData, now: number, atoms: readonly AtomDef[], stages: readonly StageDef[], newToday: ReadonlySet<string> = new Set()): PathMap {
  const byId = lookup(atoms);
  const cur = currentStage(data, stages, atoms);
  const sorted = [...stages].sort((a, b) => a.id - b.id);
  const all = sorted.map((s) => block(s, data, now, atoms, byId, newToday, cur));
  return {
    ...fluentCount(data, atoms),
    done: all.filter((b) => b.stage.id < cur.id),
    current: { ...all.find((b) => b.stage.id === cur.id)!, day: stageDay(cur, data, atoms, now) },
    later: all.filter((b) => b.stage.id > cur.id),
  };
}

/** The song step row: passed, open or waiting. */
export function songLine(stage: StageDef, data: SpineData, status: StageStatus): { state: EffectiveState; sub: string } | null {
  const song = stage.song;
  if (!song) return null;
  const passed = data.songs[song.id]?.keys ?? [];
  if (status.songPassed) return { state: 'mastered', sub: `Passed in ${song.keys.join(' and ')}` };
  if (!status.songOpen) return { state: 'locked', sub: 'Opens when every skill here is Practicing' };
  const left = song.keys.filter((k) => !passed.includes(k));
  return passed.length
    ? { state: 'practicing', sub: `Passed in ${passed.join(' and ')}, next in ${left.join(' and ')}` }
    : { state: 'introduced', sub: `Open: in ${song.keys.join(', then ')} at ${song.bpm} BPM` };
}

// ------------------------------------------------------------------ Today

/** A part that still runs without the guitar: not the song, and every skill in it has a phone rung. */
/** Parts played on the guitar whatever their atoms: song steps and Sunday's warm-up, loop and run. */
const GUITAR_PARTS = new Set<SessionPart['kind']>(['song', 'warmup', 'loop', 'run']);

export const runsOnPhone = (part: Pick<SessionPart, 'kind' | 'atoms'>, byId: Lookup) =>
  !GUITAR_PARTS.has(part.kind) && part.atoms.every((id) => {
    const a = byId(id);
    return !!a && canPick(a, false);
  });

/** "Parts 1 to 3 run on the phone." from the guitar plan's parts, or null when none do. */
export function phoneLine(parts: readonly Pick<SessionPart, 'kind' | 'atoms'>[], byId: Lookup): string | null {
  const nums = parts.flatMap((p, i) => (runsOnPhone(p, byId) ? [i + 1] : []));
  if (!nums.length) return null;
  if (nums.length === parts.length) return parts.length === 1 ? 'It runs on the phone.' : 'All of it runs on the phone.';
  if (nums.length === 1) return `Part ${nums[0]} runs on the phone.`;
  const run = nums.every((n, i) => i === 0 || n === nums[i - 1]! + 1);
  if (run) return nums.length === 2 ? `Parts ${nums[0]} and ${nums[1]} run on the phone.` : `Parts ${nums[0]} to ${nums[nums.length - 1]} run on the phone.`;
  return `Parts ${nums.slice(0, -1).join(', ')} and ${nums[nums.length - 1]} run on the phone.`;
}

/** The no-guitar choice holds for the day it was made: the stored value is that day's date. */
export const noGuitarToday = (stored: string | null, now: number) => stored === dayKey(now);

// ------------------------------------------------------------------ mini neck

export interface NeckDot {
  string: number;
  fret: number;
  label: string;
  filled: boolean;
}

export interface MiniNeck {
  title: string;
  legend: string;
  /** Strings drawn, low E = 0, drawn high on top. */
  strings: number[];
  from: number;
  to: number;
  dots: NeckDot[];
}

const LANDMARKS = [3, 5, 12];
const NATURALS = new Set([0, 2, 4, 5, 7, 9, 11]);

/** The small neck on a skill page, for 'string' and 'neck' demos; null for other demos. */
export function miniNeck(demo: DemoSpec | undefined): MiniNeck | null {
  if (!demo || (demo.kind !== 'string' && demo.kind !== 'neck')) return null;
  const key: Key | null = parseKey(demo.key);
  if (demo.kind === 'string') {
    if (!key) return null;
    const dots: NeckDot[] = [];
    for (let f = demo.from; f <= demo.to; f++) {
      const deg = degreeOfPc(key, fretPc(demo.string, f));
      if (deg !== null) dots.push({ string: demo.string, fret: f, label: String(deg), filled: deg === 1 });
    }
    return { title: demo.label, legend: 'Filled: the 1', strings: [demo.string], from: demo.from, to: demo.to, dots };
  }
  const strings = demo.strings?.length ? [...demo.strings] : [0, 1, 2, 3, 4, 5];
  const dots: NeckDot[] = [];
  for (const s of strings)
    for (let f = 0; f <= 12; f++) {
      const pc = fretPc(s, f);
      if (demo.dots === 'naturals') {
        if (NATURALS.has(pc)) dots.push({ string: s, fret: f, label: pcLabel(pc), filled: LANDMARKS.includes(f) });
        continue;
      }
      if (!key) continue;
      const deg = degreeOfPc(key, pc);
      if (deg === null || (demo.dots === 'triads' && ![1, 3, 5].includes(deg))) continue;
      dots.push({ string: s, fret: f, label: String(deg), filled: deg === 1 });
    }
  return { title: demo.label, legend: demo.dots === 'naturals' ? 'Filled: landmarks' : 'Filled: the 1', strings, from: 0, to: 12, dots };
}

// ------------------------------------------------------------------ how a skill is proven

export type ProofStatus = 'done' | 'partial' | 'todo';

export interface ProofItem {
  id: 'tempo' | 'accuracy' | 'days' | 'production' | 'transfer' | 'song' | 'cold';
  title: string;
  sub: string;
  status: ProofStatus;
  /** What the check counts toward. */
  toward: 'fluent' | 'mastered';
}

const NUMBER_WORDS = ['No', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten'];
const word = (n: number) => NUMBER_WORDS[n] ?? String(n);
const dayAt = (key: string) => {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y!, (m ?? 1) - 1, d ?? 1, 12).getTime();
};
const sentence = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/**
 * The checks a skill needs, from its real mastery conditions, each done,
 * partly done or still to do. Toward Fluent: the target (tempo for guitar
 * skills, accuracy and speed for phone skills), 3 spaced days at target (or 5
 * in a row), a production or top-step check, the new-context check. Guitar
 * skills played in songs also list the song (it counts toward Mastered),
 * and a Fluent skill lists the cold check. `songs` names this Sunday's songs
 * that use the skill.
 */
export function proofList(atom: AtomDef, p: AtomProgress | undefined, now: number, songs: readonly string[] = []): ProofItem[] {
  const spec = atom.spec;
  const out: ProofItem[] = [];
  const days = p ? countedTargetDays(p) : [];
  const fluent = !!p && STATE_RANK[p.state] >= STATE_RANK.fluent;
  const ear = atom.track === 'ear';
  const doneOn = (key: string | undefined) => (key ? `Done ${pastDay(dayAt(key), now)}` : 'Done');
  const doneAt = (at: number | undefined) => (at ? doneOn(dayKey(at)) : 'Done');

  // The target.
  if (atom.guitar && spec.bpm) {
    const best = p?.bestBpm ?? 0;
    const hit = best >= spec.bpm || fluent;
    out.push({
      id: 'tempo',
      title: `Clean at ${spec.bpm} BPM`,
      sub: hit ? doneOn(days[0]) : best ? `Clean at ${best} BPM so far` : 'Not yet',
      status: hit ? 'done' : best ? 'partial' : 'todo',
      toward: 'fluent',
    });
  } else {
    const acc = accuracyOf(p);
    const target = Math.round(spec.accuracy * 100);
    const ms = p ? timed(p) : null;
    const accOk = acc !== null && acc >= spec.accuracy;
    const speedOk = !spec.medianMs || (ms !== null && ms <= spec.medianMs);
    const hit = fluent || (accOk && speedOk && (p?.seen ?? 0) >= MIN_TIMED_FOR_MEDIAN);
    const title = `${ear ? 'Hear it right' : 'Right'} ${target}% of the time${spec.medianMs ? `, in under ${seconds(spec.medianMs)}` : ''}`;
    const parts: string[] = [];
    if (acc !== null) parts.push(`${Math.round(acc * 100)}% so far`);
    if (spec.medianMs && ms !== null) parts.push(`answers in ${seconds(ms)}`);
    out.push({
      id: 'accuracy',
      title,
      sub: hit ? 'Done' : parts.length ? sentence(parts.join(', ')) : 'Not yet',
      status: hit ? 'done' : acc !== null ? 'partial' : 'todo',
      toward: 'fluent',
    });
  }

  // Days at target.
  const spaced = spacedEnough(days);
  out.push({
    id: 'days',
    title: `At target on ${FLUENT_DAYS} days`,
    sub:
      spaced || fluent
        ? doneOn(days[days.length - 1])
        : days.length >= FLUENT_DAYS
          ? `${days.length} days in a row: one more after a gap, or ${DAILY_DAYS} in a row`
          : `${Math.min(days.length, FLUENT_DAYS)} of ${FLUENT_DAYS} days`,
    status: spaced || fluent ? 'done' : days.length ? 'partial' : 'todo',
    toward: 'fluent',
  });

  // Made, not picked; then moved to a new context.
  const prod = atom.rungs.some((r) => PRODUCTION_RUNGS.includes(r));
  const top = proofRungs(atom);
  const made = fluent || !!p?.productionPassed;
  const moved = fluent || !!p?.transferPassedAt;
  if (atom.guitar) {
    out.push({
      id: 'transfer',
      title: 'Over a track that doesn’t stop',
      sub: made && moved ? doneAt(p?.transferPassedAt) : sentence(spec.transfer),
      status: made && moved ? 'done' : made || moved ? 'partial' : 'todo',
      toward: 'fluent',
    });
  } else {
    const r = top[top.length - 1];
    out.push({
      id: 'production',
      title: prod ? (ear ? 'By ear, without choices' : 'Without choices') : ear ? 'By ear, at its top step' : 'At its top step',
      sub: made ? 'Done' : r ? `Step ${r} of 7: ${RUNG_NAMES[r]}` : 'Not yet',
      status: made ? 'done' : 'todo',
      toward: 'fluent',
    });
    out.push({
      id: 'transfer',
      title: 'In a new context',
      sub: moved ? doneAt(p?.transferPassedAt) : sentence(spec.transfer),
      status: moved ? 'done' : 'todo',
      toward: 'fluent',
    });
  }

  // In a song (guitar skills: the song counts toward Mastered).
  if (atom.guitar && needsSong(atom)) {
    const sung = !!p?.songPassedAt;
    out.push({
      id: 'song',
      title: 'In a song on a Sunday set',
      sub: sung ? doneAt(p?.songPassedAt) : songs.length ? `${songs[0]}, this Sunday` : 'When a set song uses it',
      status: sung ? 'done' : 'todo',
      toward: 'mastered',
    });
  }
  if (fluent) {
    const cold = !!p?.coldPassedAt;
    out.push({
      id: 'cold',
      title: 'A check after two weeks away',
      sub: cold ? doneAt(p?.coldPassedAt) : 'Comes up after 14 days without it',
      status: cold ? 'done' : 'todo',
      toward: 'mastered',
    });
  }
  return out;
}

/** "today", "yesterday", "Monday" within the last week, else "Dec 11". */
export function pastDay(at: number, now: number): string {
  const d = daysBetween(dayKey(at), dayKey(now));
  if (d <= 0) return 'today';
  if (d === 1) return 'yesterday';
  if (d < 7) return WEEKDAYS[new Date(at).getDay()]!;
  return shortDate(at);
}

/** "Three of four checks left for Fluent": counts the checks for the next state. */
export function proofLine(items: readonly ProofItem[], state: EffectiveState): string {
  if (state === 'mastered') return 'Every check done';
  const toward = STATE_RANK[state === 'locked' ? 'new' : state] >= STATE_RANK.fluent ? 'mastered' : 'fluent';
  const list = items.filter((i) => i.toward === toward || toward === 'mastered');
  const left = list.filter((i) => i.status !== 'done').length;
  if (!left) return toward === 'fluent' ? 'Every check done: Fluent at the next session' : 'Every check done';
  const goal = toward === 'fluent' ? 'Fluent' : 'Mastered';
  if (left === list.length) return `${word(left)} ${left === 1 ? 'check' : 'checks'} left for ${goal}`;
  return `${word(left)} of ${word(list.length).toLowerCase()} ${list.length === 1 ? 'check' : 'checks'} left for ${goal}`;
}

/** When the next check comes without practice: "in 4 weeks", "in 5 days", "tomorrow", "today". */
export function reviewIn(p: Pick<AtomProgress, 'dueAt'>, now: number): string {
  const d = daysBetween(dayKey(now), dayKey(p.dueAt));
  if (d <= 0) return 'today';
  if (d === 1) return 'tomorrow';
  if (d < 14) return `in ${d} days`;
  const w = Math.round(d / 7);
  return w < 9 ? `in ${w} weeks` : `in ${Math.round(d / 30)} months`;
}
