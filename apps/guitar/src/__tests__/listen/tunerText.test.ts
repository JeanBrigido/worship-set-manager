import { describe, expect, it } from 'vitest';
import { QUIET, type TunerReading } from '@/lib/listen/tuner';
import { TUNED_AFTER_MS, tunerWords } from '@/lib/listen/tunerText';
import { meterLevel } from '@/lib/listen/useTuner';

const at = (cents: number, steadyMs = 0): TunerReading => ({
  ...QUIET,
  status: 'note',
  hz: 110,
  cents,
  inTune: Math.abs(cents) <= 5,
  steadyMs,
});

describe('tunerWords', () => {
  it('asks for a string when nothing is heard', () => {
    expect(tunerWords(QUIET).main).toBe('Play a string');
  });

  it('says how far off and which way to turn', () => {
    expect(tunerWords(at(-12))).toMatchObject({ main: '12 cents flat', advice: 'Tighten it a little.' });
    expect(tunerWords(at(31)).advice).toMatch(/^Loosen the string/);
    expect(tunerWords(at(-1.2 - 5)).main).toBe('6 cents flat');
  });

  it('calls a string more than a half step off way flat or sharp', () => {
    expect(tunerWords(at(-200)).main).toBe('Way flat');
    expect(tunerWords(at(80)).main).toBe('Way sharp');
  });

  it('waits for the string to hold before calling it in tune', () => {
    expect(tunerWords(at(3, 200))).toMatchObject({ main: 'Almost there', done: false });
    expect(tunerWords(at(3, TUNED_AFTER_MS))).toMatchObject({ main: 'In tune', done: true });
  });
});

describe('meterLevel', () => {
  it('is 0 for silence and near 1 for a loud signal', () => {
    expect(meterLevel(new Float32Array(2048))).toBe(0);
    expect(meterLevel(new Float32Array(2048).fill(0.5))).toBeGreaterThan(0.9);
  });
});
