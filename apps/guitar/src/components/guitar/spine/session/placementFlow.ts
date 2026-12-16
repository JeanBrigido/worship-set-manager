import { canPick } from '@/lib/guitar/spine/picker';
import { type ProbeGroup, type ProbeResult, nextProbeGroup, placementProbes } from '@/lib/guitar/spine/placement';
import { median } from '@/lib/guitar/spine/schedule';
import type { AtomDef, Track } from '@/lib/guitar/spine/types';
import { lookup } from '@/lib/guitar/spine/unlock';

/**
 * The placement screen's pure parts: which probes run (phone tracks always,
 * rhythm and hands only with the guitar), which skill is asked next, and when
 * a skill's probe is done (all its questions, or the first miss, since one
 * miss in 3 or 4 already fails the 85% bar).
 */

/** Skills the learner can say they already play; they start Mastered. */
export const TESTED_OUT_CHOICES: readonly string[] = ['open-changes', 'changes-5-keys', 'barre-chords', 'pulse', 'eighths-70'];

const GUITAR_TRACKS: readonly Track[] = ['rhythm', 'hands'];

/** Whether a probe group asks on the guitar (rhythm and hands do). */
export const groupGuitar = (g: ProbeGroup) => GUITAR_TRACKS.includes(g.track);

/** The probe groups to run, each trimmed to skills that can be asked that way. */
export function probesFor(atoms: readonly AtomDef[], guitar: boolean): ProbeGroup[] {
  const byId = lookup(atoms);
  return placementProbes(atoms)
    .filter((g) => guitar || !groupGuitar(g))
    .map((g) => ({ ...g, atomIds: g.atomIds.filter((id) => !!byId(id) && canPick(byId(id)!, groupGuitar(g))) }))
    .filter((g) => g.atomIds.length > 0);
}

export interface ProbeAnswer {
  correct: boolean;
  ms: number;
}

/** The next skill to probe, or null when placement is done. */
export function nextProbe(probes: readonly ProbeGroup[], results: readonly ProbeResult[], atoms: readonly AtomDef[]): { group: ProbeGroup; atomId: string } | null {
  const group = nextProbeGroup(probes, results, atoms);
  if (!group) return null;
  const atomId = group.atomIds.find((id) => !results.some((r) => r.atomId === id));
  return atomId ? { group, atomId } : null;
}

/** A skill's probe is done after all its questions or its first miss. */
export const probeDone = (answers: readonly ProbeAnswer[], questions: number) => answers.length >= questions || answers.some((a) => !a.correct);

export function probeResult(atomId: string, answers: readonly ProbeAnswer[]): ProbeResult {
  const times = answers.filter((a) => a.correct && a.ms > 0).map((a) => a.ms);
  return { atomId, correct: answers.filter((a) => a.correct).length, total: answers.length, medianMs: median(times) ?? 0 };
}

/** How far through the probes, 0..1, by group. */
export function probeProgress(probes: readonly ProbeGroup[], at: { group: ProbeGroup; atomId: string } | null): number {
  if (!at) return 1;
  const g = probes.indexOf(at.group);
  if (g < 0 || !probes.length) return 0;
  return (g + at.group.atomIds.indexOf(at.atomId) / at.group.atomIds.length) / probes.length;
}
