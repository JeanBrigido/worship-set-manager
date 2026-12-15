import type { StrumExercise } from '@/lib/guitar/roads/roads';

/**
 * Grades a strum pattern: for every strum, mute or bass note the pattern
 * asks for, was there a sound starting on its beat? The app can't tell a
 * down stroke from an up, or a slap-mute from a strum, so it grades only
 * timing, and says so. Accents are compared by attack strength.
 */

export type SlotMark = 'ok' | 'early' | 'late' | 'missed';

export interface HeardOnset {
  time: number;
  strength: number;
}

/** Within this of its beat, a strum is in time. Strums smear over ~30 ms, so this is looser than for single notes. */
export const STRUM_ON_TIME_MS = 80;

export interface StrumGrade {
  /** One row per go of the pattern, one mark per slot. */
  goes: SlotMark[][];
  clean: boolean[];
  /** Slots heard in time. */
  hits: number;
  /** Accented slots louder than the rest on average, or null when there's too little to say. */
  accents: boolean | null;
}

/** Audio-clock time a slot is due, from the time of each click beat (count-in included). */
export function slotDue(beatTimes: readonly number[], countIn: number, beat: number, beatLen: number): number {
  const whole = Math.floor(beat);
  const t = beatTimes[countIn + whole];
  return (t ?? (beatTimes[countIn] ?? 0) + whole * beatLen) + (beat - whole) * beatLen;
}

export function gradeStrums(input: {
  ex: StrumExercise;
  beatTimes: readonly number[];
  countIn: number;
  onsets: readonly HeardOnset[];
  /** This phone's mic delay, in seconds. */
  latency: number;
  beatLen: number;
  /** Grade only the first this many goes (while playing). */
  upTo?: number;
}): StrumGrade {
  const { ex, beatTimes, countIn, onsets, latency, beatLen } = input;
  const gaps = ex.slots.map((s, i) => ((ex.slots[i + 1]?.at ?? ex.cycleBeats + ex.slots[0]!.at) - s.at) * beatLen);
  const used = new Set<number>();
  const accent: number[] = [];
  const plain: number[] = [];
  let hits = 0;
  const goes = ex.chords.slice(0, input.upTo ?? ex.chords.length).map((_, g) =>
    ex.slots.map((slot, i) => {
      const at = slotDue(beatTimes, countIn, g * ex.cycleBeats + slot.at, beatLen) + latency;
      const prevGap = gaps[(i - 1 + gaps.length) % gaps.length]!;
      const search = Math.min(0.25, Math.min(gaps[i]!, prevGap) * 0.45);
      let best: number | null = null;
      onsets.forEach((o, j) => {
        if (used.has(j) || Math.abs(o.time - at) > search) return;
        if (best === null || Math.abs(o.time - at) < Math.abs(onsets[best]!.time - at)) best = j;
      });
      if (best === null) return 'missed' as SlotMark;
      used.add(best);
      const o = onsets[best]!;
      (slot.accent ? accent : plain).push(o.strength);
      const ms = (o.time - at) * 1000;
      if (Math.abs(ms) <= STRUM_ON_TIME_MS) {
        hits++;
        return 'ok' as SlotMark;
      }
      return (ms < 0 ? 'early' : 'late') as SlotMark;
    }),
  );
  const mean = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;
  const accents = accent.length >= 3 && plain.length >= 3 ? mean(accent) > mean(plain) * 1.15 : null;
  return { goes, clean: goes.map((row) => row.every((m) => m === 'ok')), hits, accents };
}

const times = (n: number) => (n === 1 ? 'once' : n === 2 ? 'twice' : `${n} times`);

const SLOT_NAME = { d: 'down strum', u: 'up strum', x: 'mute', b: 'bass note' } as const;

/** The slot that slipped most, in words: "The mute on 3 came late 4 times." */
export function strumSpot(ex: StrumExercise, grade: StrumGrade): string | null {
  const counts = ex.slots.map((_, i) => {
    const marks = grade.goes.map((g) => g[i]!).filter((m) => m !== 'ok');
    const late = marks.filter((m) => m === 'late').length;
    const early = marks.filter((m) => m === 'early').length;
    const missed = marks.filter((m) => m === 'missed').length;
    return { i, n: marks.length, late, early, missed };
  });
  const worst = counts.sort((a, b) => b.n - a.n)[0];
  if (!worst || worst.n < 2) return null;
  const slot = ex.slots[worst.i]!;
  const where = `The ${SLOT_NAME[slot.kind]} on ${beatName(slot.at)}`;
  if (worst.missed >= worst.late && worst.missed >= worst.early) return `${where} wasn’t heard ${times(worst.missed)}.`;
  return worst.late >= worst.early ? `${where} came late ${times(worst.late)}.` : `${where} came early ${times(worst.early)}.`;
}

/** 0 → "1", 1.5 → "the and of 2". */
export function beatName(at: number): string {
  const whole = Math.floor(at);
  return at === whole ? String(whole + 1) : `the and of ${whole + 1}`;
}
