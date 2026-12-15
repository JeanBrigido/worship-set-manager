import { STANDARD_TUNING, STRING_LABELS, pcNames } from '@wsm/theory';

export const A4 = 440;

export const hzToMidi = (hz: number, a4 = A4): number => 69 + 12 * Math.log2(hz / a4);
export const midiToHz = (midi: number, a4 = A4): number => a4 * 2 ** ((midi - 69) / 12);
/** Cents from `target` Hz to `hz`: positive is sharp. */
export const centsOff = (hz: number, target: number): number => 1200 * Math.log2(hz / target);

export interface NoteName {
  midi: number;
  /** "C♯", "A". Sharps, the way tuners name notes. */
  name: string;
  octave: number;
}

export function noteName(midi: number): NoteName {
  const pc = ((midi % 12) + 12) % 12;
  return { midi, name: pcNames(pc).sharp, octave: Math.floor(midi / 12) - 1 };
}

/** The nearest note to a pitch and how far off it is. */
export function nearestNote(hz: number, a4 = A4): NoteName & { cents: number } {
  const midi = Math.round(hzToMidi(hz, a4));
  return { ...noteName(midi), cents: centsOff(hz, midiToHz(midi, a4)) };
}

export interface GuitarString {
  /** 0 is the low E, 5 the high E. */
  index: number;
  midi: number;
  label: string;
}

export type TuningId = 'standard' | 'requinto' | 'dropd';

export interface Tuning {
  id: TuningId;
  label: string;
  /** Open strings, low to high, as MIDI notes. */
  midi: readonly number[];
}

/** The tunings the tuner offers: a guitar, a requinto (a fourth up), and drop D. */
export const TUNINGS: readonly Tuning[] = [
  { id: 'standard', label: 'Standard', midi: STANDARD_TUNING },
  { id: 'requinto', label: 'Requinto', midi: [45, 50, 55, 60, 64, 69] },
  { id: 'dropd', label: 'Drop D', midi: [38, 45, 50, 55, 59, 64] },
];

export function tuningStrings(tuning: readonly number[] = STANDARD_TUNING): GuitarString[] {
  const standard = tuning.length === STANDARD_TUNING.length && tuning.every((m, i) => m === STANDARD_TUNING[i]);
  const names = tuning.map((m) => noteName(m).name);
  return tuning.map((midi, index) => {
    if (standard) return { index, midi, label: STRING_LABELS[index] ?? names[index]! };
    // A letter that appears twice gets "low" or "high", as with the two E strings.
    const name = names[index]!;
    const twice = names.filter((n) => n === name).length > 1;
    const label = !twice ? name : names.indexOf(name) === index ? `low ${name}` : `high ${name}`;
    return { index, midi, label };
  });
}

/** The open string a pitch is closest to, by cents, and how far off it is. */
export function nearestString(hz: number, tuning: readonly number[] = STANDARD_TUNING, a4 = A4): GuitarString & { cents: number } {
  let best: (GuitarString & { cents: number }) | null = null;
  for (const s of tuningStrings(tuning)) {
    const cents = centsOff(hz, midiToHz(s.midi, a4));
    if (!best || Math.abs(cents) < Math.abs(best.cents)) best = { ...s, cents };
  }
  return best!;
}
