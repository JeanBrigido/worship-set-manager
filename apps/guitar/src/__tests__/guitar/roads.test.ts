import { describe, expect, it } from 'vitest';
import {
  FADE_AFTER,
  type SkillTry,
  keepTries,
  nextSkill,
  reviewBpm,
  roadProgress,
  roadState,
  skillState,
} from '@/lib/guitar/roads/mastery';
import { ROADS, SKILLS, type StrumExercise, exerciseBeats, isPicked, needOf, noteMidi, skillById } from '@/lib/guitar/roads/roads';
import { gradeTab, tabScore } from '@/lib/guitar/roads/tabGrade';
import { mergeSkillTries } from '@/lib/guitar/progressSync';
import { beatName, gradeStrums, strumSpot } from '@/lib/listen/strumGrade';

const DAY = 86_400_000;
const NOW = new Date(2026, 11, 15, 20).getTime();
const tr = (at: number, bpm: number, clean: boolean): SkillTry => ({ at, bpm, score: clean ? 10 : 5, of: 10, need: 9, clean });

describe('the exercises', () => {
  it('fit their bars, in order, on real frets', () => {
    for (const s of SKILLS) {
      const x = s.exercise;
      expect(s.bpm.start).toBeLessThan(s.bpm.target);
      if (x.kind === 'tab') {
        const total = x.bars * x.beatsPerBar;
        x.notes.forEach((nn, i) => {
          expect(nn.beat + nn.beats, `${s.id} note ${i}`).toBeLessThanOrEqual(total);
          if (i) expect(nn.beat, `${s.id} note ${i}`).toBeGreaterThan(x.notes[i - 1]!.beat);
          expect(nn.fret).toBeGreaterThanOrEqual(0);
          expect(nn.fret).toBeLessThanOrEqual(15);
        });
      } else {
        x.slots.forEach((sl) => expect(sl.at).toBeLessThan(x.cycleBeats));
        expect(x.chords.length).toBeGreaterThan(3);
      }
    }
    for (const r of ROADS.filter((r) => r.id !== 'worship')) expect(SKILLS.some((s) => s.road === r.id)).toBe(true);
  });

  it('plays thirds and sixths that really are thirds and sixths', () => {
    const intervals = (id: string) => {
      const notes = (skillById(id)!.exercise as Extract<(typeof SKILLS)[number]['exercise'], { kind: 'tab' }>).notes;
      const out: number[] = [];
      for (let i = 0; i + 1 < notes.length - 1; i += 2) out.push(noteMidi(notes[i + 1]!) - noteMidi(notes[i]!));
      return out;
    };
    expect(intervals('thirds').every((d) => d === 3 || d === 4)).toBe(true);
    expect(intervals('sixths').every((d) => d === 8 || d === 9)).toBe(true);
  });

  it('needs all but one or two picked notes', () => {
    const x = skillById('trem-one')!.exercise;
    expect(needOf(x)).toEqual({ of: 7, need: 6 });
    expect(needOf(skillById('thirds')!.exercise)).toEqual({ of: 17, need: 15 });
    expect(needOf(skillById('huapango')!.exercise)).toEqual({ of: 8, need: 7 });
  });
});

describe('mastery', () => {
  const s = skillById('trem-one')!; // 60 to 100, step 8

  it('climbs a rung after each clean go', () => {
    expect(skillState(s, [], NOW, true)).toMatchObject({ status: 'open', next: 60, best: null, progress: 0 });
    const st = skillState(s, [tr(NOW - 2 * DAY, 60, true), tr(NOW - DAY, 68, true), tr(NOW, 76, false)], NOW, true);
    expect(st).toMatchObject({ best: 68, next: 76, status: 'open' });
    expect(st.progress).toBeCloseTo(0.25 + 0.75 * (8 / 40));
  });

  it('is mastered when clean at the target, and fades after two weeks away', () => {
    const fresh = skillState(s, [tr(NOW - DAY, 100, true)], NOW, true);
    expect(fresh).toMatchObject({ status: 'mastered', fading: false, progress: 1, next: 100 });
    const old = skillState(s, [tr(NOW - FADE_AFTER - 30 * DAY, 100, true)], NOW, true);
    expect(old.fading).toBe(true);
    expect(old.progress).toBeCloseTo(0.5);
    const reviewed = skillState(s, [tr(NOW - 60 * DAY, 100, true), tr(NOW - DAY, reviewBpm(s), true)], NOW, true);
    expect(reviewed.fading).toBe(false);
  });

  it('opens each skill once the one before is mastered', () => {
    const none = roadState('requinto', {}, NOW);
    expect(none.map((x) => x.status)).toEqual(['open', 'later', 'later', 'later', 'later', 'later']);
    const one = roadState('requinto', { 'trem-one': [tr(NOW, 100, true)] }, NOW);
    expect(one.map((x) => x.status).slice(0, 3)).toEqual(['mastered', 'open', 'later']);
    expect(nextSkill(one)?.skill.id).toBe('trem-melody');
    expect(roadProgress(one)).toBeCloseTo(1 / 6);
  });

  it('keeps the best clean go when trimming old tries', () => {
    const list = [tr(1, 100, true), ...Array.from({ length: 40 }, (_, i) => tr(10 + i, 60, false))];
    const kept = keepTries(list);
    expect(kept).toHaveLength(30);
    expect(kept[0]!.bpm).toBe(100);
    const merged = mergeSkillTries({ 'trem-one': list.slice(0, 20) }, { 'trem-one': list.slice(15) }) as Record<string, SkillTry[]>;
    expect(merged['trem-one']).toHaveLength(30);
    expect(merged['trem-one']!.some((t) => t.bpm === 100 && t.clean)).toBe(true);
  });
});

describe('grading', () => {
  const beatLen = 0.5;
  const beats = (n: number) => Array.from({ length: n }, (_, i) => 1 + i * beatLen);

  it('grades a strum pattern slot by slot, and finds the slot that slips', () => {
    const ex = skillById('ranchera')!.exercise as StrumExercise;
    const times = beats(4 + exerciseBeats(ex));
    const onsets = ex.chords.flatMap((_, g) =>
      ex.slots.map((sl, i) => ({ time: times[4 + g * 3 + sl.at]! + (i === 2 && g % 2 ? 0.15 : 0.01), strength: sl.accent ? 3 : 1 })),
    );
    const grade = gradeStrums({ ex, beatTimes: times, countIn: 4, onsets, latency: 0, beatLen });
    expect(grade.clean.filter(Boolean)).toHaveLength(4);
    expect(grade.accents).toBe(true);
    expect(strumSpot(ex, grade)).toBe('The down strum on 3 came late 4 times.');
    expect(beatName(1.5)).toBe('the and of 2');
  });

  it('grades tab note by note, tremolo by its first stroke', () => {
    const ex = skillById('trem-one')!.exercise;
    if (ex.kind !== 'tab') throw new Error('tab');
    const times = beats(4 + exerciseBeats(ex));
    // Every note tremoloed: strokes every 80 ms through its length.
    const heard = ex.notes.flatMap((nn) => {
      const start = times[4 + nn.beat]! + 0.02;
      return Array.from({ length: Math.floor((nn.beats * beatLen) / 0.08) }, (_, k) => ({
        time: start + k * 0.08,
        midi: noteMidi(nn),
        cents: 0,
      }));
    });
    const res = gradeTab({ ex, beatTimes: times, countIn: 4, heard: heard as never, latency: 0, beatLen });
    expect(tabScore(res)).toBe(ex.notes.filter(isPicked).length);
  });
});

describe('road XP', () => {
  it('pays for notes heard, clean goes and mastering, once', async () => {
    const { xpEvents, xpLines } = await import('@/lib/guitar/practice/report');
    const t = (at: number, bpm: number, clean: boolean, hits: number): SkillTry => ({ at, bpm, score: hits, of: 7, need: 6, clean, hits });
    const events = xpEvents({
      entries: [],
      heard: [],
      tries: {},
      skillTries: {
        'trem-one': [t(NOW - 2 * DAY, 92, true, 7), t(NOW - DAY, 100, true, 7), t(NOW, 100, true, 6)],
        nope: [t(NOW, 60, true, 9)],
      },
    });
    const lines = Object.fromEntries(xpLines(events, 0).map((l) => [l.kind, l]));
    expect(lines.road).toMatchObject({ count: 20, xp: 20 });
    expect(lines.clean).toMatchObject({ count: 3, xp: 30 });
    expect(lines.skill).toMatchObject({ count: 1, xp: 50 });
    expect(events.find((e) => e.kind === 'skill')?.at).toBe(NOW - DAY);
  });
});
