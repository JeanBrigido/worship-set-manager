import type { AtomDef, Attempt, Rung, StageDef } from '@/lib/guitar/spine/types';

/** A small catalog for the engine tests, independent of the real one. */

export const DAY = 86_400_000;
/** Noon local time on 2026-03-02, so adding days never crosses a date boundary oddly. */
export const T0 = new Date(2026, 2, 2, 12).getTime();

export function atom(id: string, over: Partial<AtomDef> = {}): AtomDef {
  return {
    id,
    stage: 1,
    track: 'theory',
    title: `Skill ${id}`,
    what: `What ${id} is`,
    prereqs: [],
    trick: 'A trick',
    teach: { do: 'Do it', why: 'Because', gotIt: 'Got it' },
    rungs: [1, 2],
    spec: { accuracy: 0.9, medianMs: 3000, transfer: 'a new key' },
    guitar: false,
    ...over,
  };
}

const guitarSpec = (bpm: number) => ({ accuracy: 0.9, bpm, transfer: 'a new key' });

export const STAGES: StageDef[] = [
  {
    id: 1,
    title: 'Stage one',
    goal: 'The basics',
    song: { id: 'song-s1', title: 'A 1-5-6-4 song in two keys', numbers: ['1', '5', '6m', '4'], keys: ['D', 'A'], bpm: 80, play: 'open chords' },
  },
  { id: 2, title: 'Stage two', goal: 'More', song: null },
];

export const ATOMS: AtomDef[] = [
  atom('t1', { title: 'Numbers 1, 4, 5' }),
  atom('t2', { title: 'Numbers 2m, 3m, 6m', prereqs: ['t1'] }),
  atom('e1', { track: 'ear', title: 'Hear the 1', rungs: [5, 2] }),
  atom('e2', { track: 'ear', title: 'Hear the 4 and 5', rungs: [5, 2], prereqs: ['e1'] }),
  atom('r1', { track: 'rhythm', title: 'Pulse and eighths', rungs: [4], guitar: true, spec: guitarSpec(80) }),
  atom('h1', { track: 'hands', title: 'Open changes', rungs: [4, 7], guitar: true, spec: guitarSpec(90) }),
  atom('t3', { stage: 2, title: 'Capo shapes', prereqs: ['t2'] }),
  atom('e3', { stage: 2, track: 'ear', title: 'Hear the 6m', rungs: [5, 2], prereqs: ['e2'] }),
  atom('h2', { stage: 2, track: 'hands', title: 'Barre changes', rungs: [4, 7], guitar: true, spec: guitarSpec(80), prereqs: ['h1', 'r1'] }),
  atom('rec', { stage: 2, title: 'Spot the key', rungs: [1], gate: false, prereqs: ['t1'] }),
  atom('earOnly', { stage: 2, track: 'ear', title: 'Hear the quality', rungs: [5], prereqs: ['e1'] }),
];

export const byId = (id: string) => ATOMS.find((a) => a.id === id);

/** An attempt with sensible defaults. */
export function att(atomId: string, correct: boolean, over: Partial<Attempt> = {}): Attempt {
  return {
    atomId,
    questionId: `${atomId}-q${Math.random().toString(36).slice(2, 8)}`,
    rung: 2 as Rung,
    params: { key: 'G' },
    correct,
    ms: 2000,
    at: T0,
    ...over,
  };
}

/** n attempts, the first `right` of them correct. */
export function batch(atomId: string, n: number, right: number, over: Partial<Attempt> = {}): Attempt[] {
  return Array.from({ length: n }, (_, i) => att(atomId, i < right, { questionId: `${atomId}-${i}`, ...over }));
}
