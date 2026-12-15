import { describe, expect, it } from 'vitest';
import { midiToHz, TUNINGS, tuningStrings } from '@/lib/listen/notes';
import { TunerFilter } from '@/lib/listen/tuner';

const at = (midi: number, cents = 0) => ({ hz: midiToHz(midi) * 2 ** (cents / 1200), clarity: 0.97, rms: 0.1 });

describe('TunerFilter', () => {
  it('follows the nearest string and reports cents from it', () => {
    const f = new TunerFilter();
    let r = f.push(at(45, -20), 0);
    r = f.push(at(45, -20), 40);
    expect(r.status).toBe('note');
    expect(r.string).toMatchObject({ index: 1, label: 'A' });
    expect(r.cents).toBeCloseTo(-20, 3);
    expect(r.inTune).toBe(false);
  });

  it('measures against the chosen string even when far off', () => {
    const f = new TunerFilter({ target: 0 });
    // Low E tuned down to D: 200 cents flat of the target.
    const r = f.push(at(38), 0);
    expect(r.string).toMatchObject({ index: 0 });
    expect(r.cents).toBeCloseTo(-200, 3);
  });

  it('counts how long the string stays in tune', () => {
    const f = new TunerFilter();
    f.push(at(55, 2), 0);
    const r = f.push(at(55, -1), 500);
    expect(r.inTune).toBe(true);
    expect(r.steadyMs).toBe(500);
    // The string drifts sharp: once the median follows, the count resets.
    f.push(at(55, 9), 540);
    f.push(at(55, 9), 580);
    const drifted = f.push(at(55, 9), 620);
    expect(drifted.inTune).toBe(false);
    expect(drifted.steadyMs).toBe(0);
  });

  it('ignores unclear readings and a one-off jump to another note', () => {
    const f = new TunerFilter();
    f.push(at(50), 0);
    f.push(at(50), 40);
    expect(f.push({ ...at(62), clarity: 0.5 }, 80).note?.midi).toBe(50);
    expect(f.push(at(62), 120).note?.midi).toBe(50); // one reading: held back
    expect(f.push(at(62), 160).note?.midi).toBe(62); // twice in a row: switch
  });

  it('smooths a stray reading with the median', () => {
    const f = new TunerFilter();
    [0, 0, 30, 0, 0].forEach((c, i) => f.push(at(59, c), i * 40));
    expect(f.push(at(59, 0), 200).cents).toBeCloseTo(0, 6);
  });

  it('goes quiet after silence but keeps the last note visible', () => {
    const f = new TunerFilter();
    f.push(at(64), 0);
    expect(f.push(null, 300).status).toBe('note');
    const r = f.push(null, 1000);
    expect(r.status).toBe('quiet');
    expect(r.note?.midi).toBe(64);
    expect(r.inTune).toBe(false);
  });
});

describe('tunings', () => {
  it('names requinto and drop D strings by their notes', () => {
    const req = tuningStrings(TUNINGS.find((t) => t.id === 'requinto')!.midi).map((s) => s.label);
    expect(req).toEqual(['low A', 'D', 'G', 'C', 'E', 'high A']);
    const drop = tuningStrings(TUNINGS.find((t) => t.id === 'dropd')!.midi).map((s) => s.label);
    expect(drop).toEqual(['low D', 'A', 'high D', 'G', 'B', 'E']);
  });

  it('hears a requinto high A as the sixth string after switching tunings', () => {
    const f = new TunerFilter();
    f.setTuning(TUNINGS.find((t) => t.id === 'requinto')!.midi);
    let r = f.push(at(69), 0);
    for (let t = 20; t < 200; t += 20) r = f.push(at(69), t);
    expect(r.string?.index).toBe(5);
    expect(r.inTune).toBe(true);
  });
});
