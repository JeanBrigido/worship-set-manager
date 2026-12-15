import type { PracticeEntry } from '../types';
import type { HeardChange } from '../../listen/heardLog';
import { weakSpots } from './coach';
import type { PlanSignals } from './plan';
import type { ItemStat } from './srs';
import { changeName, ladder, pickClimb, tempoChange, tempoResults } from './tempo';

/**
 * What the practice log says about recent practice, for planning the next
 * session. Pure: takes entries, returns numbers.
 */

export interface StepResult {
  kind: 'lesson' | 'tempo' | 'warmup' | 'fretboard' | 'looper' | 'ear' | 'fix' | 'keys' | 'capo';
  seconds: number;
  /** Course lesson id, for a lesson step. */
  lesson?: string;
  pair?: string;
  key?: string;
  reps?: number;
  progression?: string;
  answered?: number;
  correct?: number;
  /** Tempo climb: the change, its tempo, and whether the minute was clean. */
  change?: string;
  bpm?: number;
  clean?: boolean;
  /** Lesson step: whether its check was passed. */
  passed?: boolean;
  /** Weak-spot step: the spot's id and area. */
  spot?: string;
  area?: string;
  /** Short names of the questions missed, for the debrief: "the 5 in E". */
  missed?: string[];
}

/** Every step-like record in the log: standalone drills and the steps inside sessions. */
export function stepsOf(entries: PracticeEntry[]): StepResult[] {
  const out: StepResult[] = [];
  for (const e of entries) {
    if (e.kind === 'session') {
      const steps = (e.details.steps ?? []) as StepResult[];
      if (Array.isArray(steps)) out.push(...steps.filter((s) => s && typeof s.kind === 'string'));
    } else if (e.kind === 'looper' || e.kind === 'fretboard' || e.kind === 'warmup' || e.kind === 'ear') {
      out.push({ ...(e.details as Partial<StepResult>), kind: e.kind, seconds: e.seconds });
    } else if (e.kind === 'theory') {
      const drill = e.details.drill;
      if (drill === 'keys' || drill === 'capo') out.push({ ...(e.details as Partial<StepResult>), kind: drill, seconds: e.seconds });
    }
  }
  return out;
}

const ratio = (steps: StepResult[]): number | null => {
  const answered = steps.reduce((n, s) => n + (s.answered ?? 0), 0);
  if (answered < 10) return null;
  return steps.reduce((n, s) => n + (s.correct ?? 0), 0) / answered;
};

export function planSignals(
  entries: PracticeEntry[],
  opts: { now: Date; day: number; songKeys: string[]; stats?: Record<string, ItemStat>; heard?: HeardChange[] },
): PlanSignals {
  const weekAgo = opts.now.getTime() - 7 * 86_400_000;
  const tempo = tempoResults(entries);
  const weak = weakSpots({ stats: opts.stats ?? {}, tempo, heard: opts.heard, now: opts.now.getTime() });
  const all = stepsOf(entries);
  const week = stepsOf(entries.filter((e) => Date.parse(e.startedAt) >= weekAgo));

  const looperMinutesByKey: Record<string, number> = {};
  for (const s of all) {
    if (s.kind !== 'looper' || !s.key) continue;
    const k = s.key.replace('♯', '#').replace('♭', 'b');
    looperMinutesByKey[k] = (looperMinutesByKey[k] ?? 0) + s.seconds / 60;
  }

  return {
    day: opts.day,
    fretAccuracy: ratio(week.filter((s) => s.kind === 'fretboard')),
    earAccuracy: ratio(week.filter((s) => s.kind === 'ear')),
    looperMinutesByKey,
    climb: (() => {
      // A stuck change comes first, slowed down to where it can be clean.
      const stuck = weak.find((w) => w.area === 'tempo');
      if (stuck) return { change: stuck.change!, bpm: stuck.bpm!, eased: true };
      const row = pickClimb(ladder(tempo));
      return { change: row.change.id, bpm: row.next };
    })(),
    songKeys: opts.songKeys,
    weak,
  };
}

/** Song keys, most common first. */
export function keysByUse(keys: string[]): string[] {
  const counts = new Map<string, number>();
  for (const k of keys) counts.set(k, (counts.get(k) ?? 0) + 1);
  return Array.from(counts.entries())
    .sort((a, b) => b[1] - a[1])
    .map(([k]) => k);
}

const KIND_NAMES: Record<PracticeEntry['kind'], string> = {
  session: 'Guided session',
  looper: 'Looper',
  fretboard: 'Fretboard',
  warmup: 'Chord changes',
  ear: 'Ear',
  song: 'Song practice',
  lesson: 'Lesson',
  theory: 'No-guitar drill',
};

/** One line for the log: "Looper: 1 5 6m 4 in A" / "Fretboard: 18 of 20 right". */
export function describeEntry(e: PracticeEntry): { title: string; detail: string | null } {
  const d = e.details as Partial<StepResult> & { level?: string; steps?: StepResult[] };
  const title = KIND_NAMES[e.kind];
  if (e.kind === 'lesson') {
    const l = e.details as { lesson?: string; key?: string; title?: string; course?: string; placedThrough?: number };
    if (typeof l.placedThrough === 'number') return { title: 'Found your level', detail: l.placedThrough === 1 ? 'Level 1 passed' : `Levels 1 to ${l.placedThrough} passed` };
    if (l.course && l.title) return { title: 'Lesson passed', detail: l.title };
    return { title, detail: l.lesson ? `${l.lesson.replace(/-/g, ' ')}${l.key ? ` in ${l.key}` : ''}` : null };
  }
  const t = (e.details as { tempo?: { change?: string; bpm?: number; clean?: boolean } }).tempo;
  const tc = t?.change ? tempoChange(t.change) : undefined;
  if (tc && t) return { title: 'Tempo climb', detail: `${changeName(tc)} at ${t.bpm} bpm, ${t.clean ? 'clean' : 'not clean yet'}` };
  if (e.kind === 'looper' && d.progression) return { title, detail: `${d.progression} in ${d.key ?? '?'}` };
  if (e.kind === 'theory') {
    const name = e.details.drill === 'capo' ? 'Capo math' : 'Numbers in keys';
    return { title: name, detail: d.answered ? `${d.correct ?? 0} of ${d.answered} right` : null };
  }
  const drills = (e.details as { drills?: Record<string, unknown> }).drills;
  if (e.kind === 'ear' && drills && d.answered) {
    const names: Record<string, string> = { find1: 'find the 1', chords: 'chord numbers', key: 'name the key', spontaneous: 'spontaneous' };
    return { title, detail: `${d.correct ?? 0} of ${d.answered} right, ${Object.keys(drills).map((k) => names[k] ?? k).join(', ')}` };
  }
  if ((e.kind === 'fretboard' || e.kind === 'ear') && d.answered) {
    return { title, detail: `${d.correct ?? 0} of ${d.answered} right${d.level ? `, ${d.level.toLowerCase()}` : ''}` };
  }
  if (e.kind === 'session' && Array.isArray(d.steps)) {
    const names: Record<string, string> = { warmup: 'warm-up', tempo: 'tempo climb', fix: 'weak spot', keys: 'numbers in keys', capo: 'capo math' };
    return { title, detail: d.steps.map((s) => names[s.kind] ?? s.kind).join(', ') };
  }
  return { title, detail: null };
}

/** "1 h 5 min", "12 min", "40 s". */
export function formatDuration(seconds: number): string {
  if (seconds < 60) return `${seconds} s`;
  const m = Math.round(seconds / 60);
  if (m < 60) return `${m} min`;
  return `${Math.floor(m / 60)} h ${m % 60} min`;
}
