import { allKeys, chordPitchClasses, degreeOfPc, fretPc, keyName, numberToChord, parseKey, parseProgression } from '@wsm/theory';
import { describe, expect, it } from 'vitest';
import { LESSONS, capoLine } from '@/lib/guitar/lessons';
import { capoIdea, fillIdea, triadIdea } from '@/lib/guitar/secondGuitar';

const majors = allKeys('major');

describe('embellishment lessons', () => {
  it.each(LESSONS.map((l) => [l.id, l] as const))('%s builds playable tab in every major key', (_id, lesson) => {
    for (const key of majors) {
      const c = lesson.build(key);
      expect(c.parts.length, `${lesson.id} in ${keyName(key)}`).toBeGreaterThan(0);
      for (const part of c.parts) {
        expect(part.steps.length).toBeGreaterThan(0);
        for (const step of part.steps) {
          expect(step.beats).toBeGreaterThan(0);
          for (const n of step.notes) {
            expect(n.string).toBeGreaterThanOrEqual(0);
            expect(n.string).toBeLessThan(6);
            expect(n.fret).toBeGreaterThanOrEqual(0);
            expect(n.fret + c.capo).toBeLessThanOrEqual(20);
          }
        }
      }
      expect(capoLine(c)).toMatch(c.capo ? /^Capo \d/ : /^No capo/);
    }
  });

  it('hammer-ons resolve to the chord, sounding in the song key', () => {
    const key = parseKey('A')!;
    const c = LESSONS.find((l) => l.id === 'hammer-ons')!.build(key);
    for (const part of c.parts) {
      const chordStep = part.steps[0]!;
      const pcs = chordStep.notes.map((n) => fretPc(n.string, n.fret + c.capo));
      const chord = new Set(pcs);
      expect(chord.size).toBeGreaterThanOrEqual(3);
      // The note the hammer-on lands on is in the opening chord.
      const landing = part.steps[2]!.notes[0]!;
      expect(chord.has(fretPc(landing.string, landing.fret + c.capo))).toBe(true);
    }
  });

  it('fills land on the right numbers', () => {
    const key = parseKey('E')!;
    const c = LESSONS.find((l) => l.id === 'fills')!.build(key);
    for (const part of c.parts) {
      for (const s of part.steps) expect(String(degreeOfPc(key, fretPc(s.notes[0]!.string, s.notes[0]!.fret)))).toBe(s.label);
    }
  });
});

describe('second guitar ideas', () => {
  it('suggests a capo above the main guitar, with different shapes', () => {
    const idea = capoIdea(parseKey('A')!, 2); // main guitar: capo 2, G shapes
    expect(idea).not.toBeNull();
    expect(idea!.option.capo).toBe(7); // D shapes
    expect(keyName(idea!.option.shapeKey)).not.toBe('G');
  });

  it('turns a section loop into top-string chords that sound the right chords', () => {
    const key = parseKey('G')!;
    const loop = parseProgression('1 5 6m 4')!;
    const steps = triadIdea(loop, key)!;
    expect(steps).toHaveLength(4);
    steps.forEach((s, i) => {
      const want = new Set(chordPitchClasses(numberToChord(loop[i]!, key)));
      for (const n of s.notes) expect(want.has(fretPc(n.string, n.fret))).toBe(true);
    });
    expect(triadIdea(parseProgression('1 4/1 5sus 1')!, key)).toBeNull();
  });

  it('walks up when a loop ends on the 5', () => {
    expect(fillIdea(parseProgression('1 4 1 5')!, parseKey('D')!).name).toBe('Walk-up home');
    expect(fillIdea(parseProgression('1 5 6m 4')!, parseKey('D')!).name).toBe('The sigh');
  });
});
