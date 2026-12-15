import { describe, expect, it } from 'vitest';
import { skillById } from '@/lib/guitar/roads/roads';
import { fretOn, tabExpected, tremNotes, writtenSpot } from '@/lib/guitar/roads/tabGrade';
import type { WrittenNote } from '@/lib/listen/transcribe';
import { fillSteps, freeSummary, placeOnNeck, writeFree } from '@/lib/listen/freeWrite';
import { compareWritten, countStrokes, dropOvertones, strokeSummary, writtenScore } from '@/lib/listen/written';

const n = (time: number, midi: number, amp = 0.8): WrittenNote => ({ time, dur: 0.1, midi, amp });

describe('overtone ghosts', () => {
  it('drops an octave or twelfth that starts with a louder note, and keeps real notes', () => {
    const notes = [n(1, 55), n(1.01, 67, 0.4), n(1.5, 59), n(1.52, 78, 0.3), n(2, 67), n(2.5, 71)];
    expect(dropOvertones(notes).map((x) => x.midi)).toEqual([55, 59, 67, 71]);
  });
});

describe('comparing a run note by note', () => {
  const expected = [60, 62, 64, 65, 67].map((midi, i) => ({ midi, due: 1 + i * 0.12 }));

  it('names a wrong note, a missed one, and late ones', () => {
    const notes = [n(1.01, 60), n(1.125, 62), n(1.24, 63), n(1.47, 67), n(1.6, 50)];
    const { results, extras } = compareWritten({ expected, notes, latency: 0 });
    expect(results.map((r) => r.mark)).toEqual(['ok', 'ok', 'wrong', 'missed', 'ok']);
    expect(results[2]!.played).toBe(63);
    expect(writtenScore(results)).toBe(3);
    expect(extras.map((e) => e.midi)).toEqual([50]);
  });

  it('allows for the phone’s delay, and an octave off', () => {
    const notes = expected.map((e, i) => n(e.due + 0.1 + (i === 4 ? 0.06 : 0), e.midi + (i === 1 ? 12 : 0)));
    const { results } = compareWritten({ expected, notes, latency: 0.1 });
    expect(results.map((r) => r.mark)).toEqual(['ok', 'ok', 'ok', 'ok', 'ok']);
  });

  it('lets legato notes pass without a pick', () => {
    const { results } = compareWritten({
      expected: [
        { midi: 60, due: 1 },
        { midi: 62, due: 1.5, free: true },
      ],
      notes: [n(1, 60)],
      latency: 0,
    });
    expect(results.map((r) => r.mark)).toEqual(['ok', 'free']);
  });
});

describe('a tab exercise, written down', () => {
  const ex = skillById('thirds')!.exercise;
  if (ex.kind !== 'tab') throw new Error('tab');
  const beatLen = 0.5;
  const beatTimes = Array.from({ length: 30 }, (_, i) => 10 + i * beatLen);

  it('names the wrong note by its fret on the same string', () => {
    const exp = tabExpected(ex, beatTimes, 4, beatLen);
    const notes = exp.map((e, i) => n(e.due + 0.01, i === 11 ? e.midi + 1 : e.midi)).filter((_, i) => i !== 12);
    const { results } = compareWritten({ expected: exp, notes, latency: 0 });
    const spot = writtenSpot(ex, results)!;
    expect(spot.title).toBe(`Note 12: fret ${ex.notes[11]!.fret + 1}, not ${ex.notes[11]!.fret}`);
    expect(spot.text).toContain('The note after it didn’t sound.');
    expect([spot.from, spot.to]).toEqual([11, 12]);
    expect(fretOn(5, 64)).toBe(0);
    expect(fretOn(0, 30)).toBeNull();
  });
});

describe('tremolo strokes', () => {
  const ex = skillById('trem-across')!.exercise;
  if (ex.kind !== 'tab') throw new Error('tab');
  const beatLen = 60 / 84;
  const beatTime = (b: number) => 5 + (4 + b) * beatLen;

  it('counts strokes beat by beat and finds where they thinned out crossing strings', () => {
    const trem = tremNotes(ex);
    expect(trem.length).toBeGreaterThan(1);
    const crossAt = trem.findIndex((t, i) => i > 0 && t.string !== trem[i - 1]!.string);
    const thinBeat = trem[crossAt]!.beat;
    const notes: WrittenNote[] = [];
    for (const t of trem) {
      for (let b = 0; b < t.beats; b++) {
        const beat = t.beat + b;
        const k = beat === thinBeat ? 3 : 6;
        for (let s = 0; s < k; s++) notes.push(n(beatTime(beat) + (s * beatLen) / k, t.midi));
      }
    }
    const beats = countStrokes({ trem, beatTime, notes, latency: 0 });
    expect(beats.find((b) => b.beat === thinBeat)!.strokes).toBe(3);
    const sum = strokeSummary(beats);
    expect(sum.band).toEqual([4.5, 8]);
    expect(sum.steady).toBe(sum.of - 1);
    expect(sum.thin).toEqual({ from: thinBeat, to: thinBeat, crossing: true });
  });
});

describe('free play, written down', () => {
  it('places a run where a hand would play it and numbers it in the key', () => {
    // G major scale up from the G on the low E string, then the D above.
    const midis = [55, 57, 59, 60, 62, 64, 66, 67];
    const notes = midis.map((m, i) => n(10 + i * 0.25 + 0.005, m));
    const w = writeFree({ notes, start: 10, beatLen: 0.5, totalBeats: 16, latency: 0, tonicPc: 7 });
    expect(w.map((x) => x.beat)).toEqual([0, 0.5, 1, 1.5, 2, 2.5, 3, 3.5]);
    expect(w.map((x) => x.number)).toEqual(['1', '2', '3', '4', '5', '6', '7', '1']);
    const frets = w.map((x) => x.fret);
    expect(Math.max(...frets) - Math.min(...frets)).toBeLessThanOrEqual(5);
    expect(fillSteps(w)[0]).toEqual({ midi: [55], beats: 0.5 });
  });

  it('keeps the top note of a chord and says where it landed', () => {
    const notes = [n(10, 59), n(10.01, 55), n(11, 62), n(11, 71)];
    const w = writeFree({ notes, start: 10, beatLen: 0.5, totalBeats: 16, latency: 0, tonicPc: 7 });
    expect(w.map((x) => x.midi)).toEqual([59, 71]);
    const s = freeSummary(w, 7, () => ({ number: '5', pcs: [2, 6, 9] }));
    expect(s.inScale).toBe(2);
    expect(s.landed).toEqual({ number: '3', tone: null, chordNumber: '5' });
    const t = freeSummary(w, 7, () => ({ number: '1', pcs: [7, 11, 2] }));
    expect(t.landed?.tone).toBe('3');
  });

  it('puts a note no lower than the guitar can play', () => {
    expect(placeOnNeck([40, 88]).map((p) => p.string)).toEqual([0, 5]);
  });
});

describe('strokes with hardly any tremolo', () => {
  it('keeps the steady band the right way round', () => {
    const s = strokeSummary([0, 1, 1, 0, 1].map((strokes, beat) => ({ beat, strokes, string: 5 })));
    expect(s.band[0]).toBeLessThan(s.band[1]);
    expect(s.perBeat).toBeLessThan(2);
  });
});
