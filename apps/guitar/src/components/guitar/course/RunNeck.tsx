'use client';

import { type DotTone, FretMap, type MapDot } from '@/components/guitar/FretMap';
import { type RunNote, runWindow, stringName } from '@/lib/guitar/scaleRuns';
import type { NoteResult } from '@/lib/listen/runGrade';

/** How a note went, as a dot tone. A slide counts as in time: there's no pick to hear. */
export function markTone(r: NoteResult): DotTone {
  return r.mark === 'ok' || r.mark === 'slide' ? 'ok' : r.mark === 'early' || r.mark === 'late' ? 'late' : 'miss';
}

const WORST: Record<DotTone, number> = { miss: 3, late: 2, ok: 1, now: 0, home: 0, chord: 0, scale: 0, faint: 0 };

/**
 * A scale run on the neck: each spot once, labeled with its number. While it
 * plays, `current` lights the note due now and `results` color the ones
 * already heard; a spot played going up and coming down shows its worse go.
 */
export function RunNeck({
  run,
  home,
  current = null,
  results = [],
  label,
}: {
  run: readonly RunNote[];
  /** The number drawn dark as home: 1, or 6 over the 6m. */
  home: number;
  current?: number | null;
  results?: readonly NoteResult[];
  label: string;
}) {
  const tones = new Map<string, DotTone>();
  results.forEach((r, i) => {
    const n = run[i];
    if (!n) return;
    const id = `${n.string}-${n.fret}`;
    const t = markTone(r);
    const had = tones.get(id);
    if (!had || WORST[t] > WORST[had]) tones.set(id, t);
  });
  const seen = new Set<string>();
  const dots: MapDot[] = [];
  for (const n of run) {
    const id = `${n.string}-${n.fret}`;
    if (seen.has(id)) continue;
    seen.add(id);
    dots.push({ string: n.string, fret: n.fret, label: String(n.degree), tone: tones.get(id) ?? (n.degree === home ? 'home' : 'scale') });
  }
  const now = current === null ? undefined : run[current];
  if (now) {
    const d = dots.find((x) => x.string === now.string && x.fret === now.fret);
    if (d) d.tone = 'now';
  }
  // Near the nut, draw it: it's the easiest landmark there is.
  const [lo, hi] = runWindow(run);
  return <FretMap inset dots={dots} fit={[lo <= 1 ? 0 : lo, hi]} label={label} />;
}

/** "The 6 on the B string, fret 5." */
export const noteName = (n: RunNote) => `the ${n.degree} on the ${stringName(n.string)} string, fret ${n.fret}`;
