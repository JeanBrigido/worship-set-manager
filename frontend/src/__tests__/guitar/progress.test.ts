import { describe, expect, it } from 'vitest';
import { bestStreak, focusAreas, keyComfort, weekStart, weekly } from '@/lib/guitar/practice/progress';
import type { PracticeEntry } from '@/lib/guitar/types';

let n = 0;
function entry(kind: PracticeEntry['kind'], startedAt: string, seconds: number, details: Record<string, unknown> = {}): PracticeEntry {
  n++;
  return { id: `e${n}`, kind, startedAt, seconds, details, clientUpdatedAt: startedAt, deletedAt: null, dirty: 0 };
}

describe('progress', () => {
  const now = new Date(2026, 11, 13, 20, 0); // Sunday 13 Dec 2026

  it('starts weeks on Monday', () => {
    expect(weekStart(now).getDate()).toBe(7);
    expect(weekStart(new Date(2026, 11, 7, 9)).getDate()).toBe(7);
  });

  it('sums minutes and drill accuracy per week', () => {
    const entries = [
      entry('fretboard', new Date(2026, 11, 12, 9).toISOString(), 600, { answered: 10, correct: 8 }),
      entry('session', new Date(2026, 11, 8, 9).toISOString(), 900, { steps: [{ kind: 'fretboard', seconds: 300, answered: 10, correct: 5 }, { kind: 'ear', seconds: 200, answered: 4, correct: 4 }] }),
      entry('looper', new Date(2026, 11, 1, 9).toISOString(), 1200, { key: 'G' }),
      entry('looper', new Date(2025, 0, 1).toISOString(), 1200, { key: 'G' }),
    ];
    const fret = weekly(entries, { now, drill: 'fretboard' });
    expect(fret).toHaveLength(8);
    const last = fret[7]!;
    expect(last.minutes).toBe(25);
    expect(last.answered).toBe(20);
    expect(last.accuracy).toBeCloseTo(0.65);
    expect(fret[6]!.minutes).toBe(20);
    expect(fret[6]!.accuracy).toBeNull();
    // Fewer than 5 answers: no accuracy.
    expect(weekly(entries, { now, drill: 'ear' })[7]!.accuracy).toBeNull();
  });

  it('finds the best streak', () => {
    const days = [1, 2, 3, 5, 6].map((d) => entry('looper', new Date(2026, 10, d, 12).toISOString(), 60));
    expect(bestStreak(days)).toBe(3);
    expect(bestStreak([])).toBe(0);
  });

  it('rates keys by time played and songs', () => {
    const entries = [
      entry('looper', now.toISOString(), 3700, { key: 'G' }),
      entry('session', now.toISOString(), 900, { steps: [{ kind: 'looper', key: 'A', seconds: 1000 }, { kind: 'warmup', key: 'D', seconds: 120 }] }),
    ];
    const keys = keyComfort(entries, ['Em', 'E', 'E']);
    const by = (name: string) => keys.find((k) => k.name === name)!;
    expect(keys).toHaveLength(12);
    expect(keys[0]!.name).toBe('G');
    expect(by('G').comfort).toBe(3);
    expect(by('G').songs).toBe(1); // Em counts toward G
    expect(by('A').comfort).toBe(2);
    expect(by('D').comfort).toBe(1);
    expect(by('E')).toMatchObject({ songs: 2, comfort: 1, minutes: 0 });
    expect(by('F♯').comfort).toBe(0);
  });

  it('suggests what to work on', () => {
    const keys = keyComfort([], ['E', 'E']);
    const focus = focusAreas({
      daysSincePractice: 3,
      fret: { level: 'Low E and A', learned: 12, total: 26, accuracy: 0.9 },
      ear: [
        { id: 'find1', name: 'Find the 1', level: 4, max: 5, accuracy: null },
        { id: 'chords', name: 'Chord numbers', level: 2, max: 7, accuracy: 0.5 },
      ],
      keys,
      warmup: { pair: '1 to 4', reps: 0 },
    });
    expect(focus).toHaveLength(3);
    expect(focus[0]!.title).toBe('Get back in the habit');
    expect(focus[1]).toMatchObject({ title: 'Loop in E', href: '/guitar/looper?key=E' });
    expect(focus[2]!.href).toBe('/guitar/fretboard');

    const practiced = focusAreas({ daysSincePractice: 0, fret: { level: 'Whole neck', learned: 78, total: 78, accuracy: 0.6 }, ear: [{ id: 'chords', name: 'Chord numbers', level: 2, max: 7, accuracy: 0.5 }], keys: keyComfort([], []), warmup: null });
    expect(practiced.map((f) => f.href)).toEqual(['/guitar/fretboard', '/guitar/ear?drill=chords']);
    expect(practiced[1]!.detail).toContain('50%');
  });
});
