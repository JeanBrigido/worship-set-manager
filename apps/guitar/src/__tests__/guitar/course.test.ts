import { parseKey, parseNumber } from '@wsm/theory';
import { describe, expect, it } from 'vitest';
import { COURSE, LEVELS, TOOLS, checkSummary, courseLesson, lessonPlace, levelLessons, parseTerms, placeText, plainText } from '@/lib/guitar/course/course';
import { captionAt, loopTimeline, warmupDemo } from '@/lib/guitar/course/demo';
import { GLOSSARY } from '@/lib/guitar/course/glossary';
import { courseState, doneFromEntries } from '@/lib/guitar/course/progress';
import { TEMPO_CHANGES } from '@/lib/guitar/practice/tempo';
import { lessonById } from '@/lib/guitar/lessons';
import { type PlanSignals, WARMUP_PAIRS, planSessionWithLesson } from '@/lib/guitar/practice/plan';
import { buildRun } from '@/lib/guitar/scaleRuns';
import { builtInSong } from '@/lib/guitar/seeds';
import type { PracticeEntry } from '@/lib/guitar/types';

const texts = (l: (typeof COURSE)[number]) => [l.why, l.gotIt, ...(l.demo?.captions ?? []), ...(l.check.kind === 'clean' ? [l.check.play] : [])];
const loopDemo = (id: string) => {
  const d = courseLesson(id)?.demo;
  if (d?.kind !== 'loop') throw new Error(`expected a loop demo in ${id}`);
  return d;
};

describe('Start here course content', () => {
  it('has six levels, each with lessons, in level order with unique ids', () => {
    expect(new Set(COURSE.map((l) => l.id)).size).toBe(COURSE.length);
    expect(LEVELS.map((l) => l.n)).toEqual([1, 2, 3, 4, 5, 6]);
    const levels = COURSE.map((l) => l.level);
    expect([...levels].sort((a, b) => a - b)).toEqual(levels);
    for (const lv of LEVELS) expect(levelLessons(lv.n).length, `level ${lv.n}`).toBeGreaterThanOrEqual(3);
    expect(levelLessons(1)).toHaveLength(10);
  });

  it.each(COURSE.map((l) => [l.id, l] as const))('%s: the check can run', (_id, l) => {
    const c = l.check;
    if (c.kind === 'clean') {
      expect(parseKey(c.key)).not.toBeNull();
      for (const n of c.numbers) expect(parseNumber(n), n).not.toBeNull();
      expect(c.bpm).toBeGreaterThanOrEqual(50);
      expect(c.bpm).toBeLessThanOrEqual(120);
      if (c.beats) expect(c.beats.length).toBe(c.beatsPerBar ?? 4);
      if (c.capo) expect(c.capo).toBeLessThanOrEqual(9);
    } else if (c.kind === 'quiz') {
      if (c.drill !== 'fret') expect(parseKey(c.key ?? '')).not.toBeNull();
      expect(c.need).toBeLessThanOrEqual(c.of);
      expect(c.need / c.of).toBeGreaterThanOrEqual(0.7);
    } else if (c.kind === 'run') {
      expect(c.runs.length).toBeGreaterThan(0);
      for (const r of c.runs) expect(parseKey(r.key)).not.toBeNull();
      expect(c.bpm).toBeGreaterThanOrEqual(50);
    } else {
      expect(c.items.length).toBeGreaterThan(0);
    }
    expect(checkSummary(c).length).toBeGreaterThan(5);
  });

  it.each(COURSE.map((l) => [l.id, l] as const))('%s: every tap-to-explain term has an entry', (_id, l) => {
    for (const t of texts(l)) {
      for (const p of parseTerms(t)) if (p.term) expect(GLOSSARY[p.term], `${p.term} in ${l.id}`).toBeDefined();
    }
  });

  it.each(COURSE.filter((l) => l.demo).map((l) => [l.id, l] as const))('%s: the demo plays', (_id, l) => {
    if (!l.demo) return;
    if (l.demo.kind === 'loop') {
      for (const seg of l.demo.segments) {
        expect(parseKey(seg.key)).not.toBeNull();
        for (const n of seg.numbers) expect(parseNumber(n), n).not.toBeNull();
      }
      const tl = loopTimeline(l.demo);
      expect(tl.seconds).toBeGreaterThan(10);
      expect(tl.seconds).toBeLessThan(60);
      // Captions start in order and every one gets some time.
      for (let i = 1; i < tl.captionStarts.length; i++) expect(tl.captionStarts[i]!).toBeGreaterThan(tl.captionStarts[i - 1]!);
    } else if (l.demo.kind === 'run') {
      expect(parseKey(l.demo.run.key)).not.toBeNull();
      expect(buildRun(l.demo.run).length * (60 / l.demo.bpm)).toBeLessThan(60);
    } else {
      const lesson = lessonById(l.demo.lesson);
      expect(lesson, l.demo.lesson).toBeDefined();
      expect(lesson!.build(parseKey(l.demo.key)!).parts[l.demo.part]?.steps.length).toBeGreaterThan(0);
    }
  });

  it('links each try-it to a page that exists', () => {
    const pages = ['/looper', '/ear', '/songs', '/song', '/spontaneous', '/lesson', '/fretboard', '/chords', '/scales', '/tempo'];
    for (const l of COURSE) {
      if (!l.tryIt) continue;
      const [path, query] = l.tryIt.href.split('?');
      expect(pages, l.tryIt.href).toContain(path);
      const id = new URLSearchParams(query).get('id');
      if (path === '/lesson') expect(lessonById(id!)).toBeDefined();
      if (path === '/song') expect(builtInSong(id!), id!).toBeDefined();
    }
  });

  it('opens each locked tool from a real lesson, one tool per lesson', () => {
    const openers = TOOLS.filter((t) => t.opensWith).map((t) => t.opensWith!);
    expect(new Set(openers).size).toBe(openers.length);
    for (const id of openers) expect(courseLesson(id)?.unlocks).toBeDefined();
    for (const l of COURSE.filter((x) => x.unlocks)) expect(openers).toContain(l.id);
  });

  it('places lessons in their level', () => {
    expect(lessonPlace('numbers')).toMatchObject({ index: 1, count: 10 });
    expect(lessonPlace('hear-1').index).toBe(3);
    expect(placeText('eighths')).toBe(`Level 2: Rhythm and feel, lesson 1 of ${levelLessons(2).length}`);
  });

  it('summarizes checks', () => {
    expect(checkSummary({ kind: 'clean', key: 'G', numbers: ['1', '4'], bpm: 70, minutes: 2, play: '' })).toBe('2 clean minutes in a row at 70 bpm');
    expect(checkSummary({ kind: 'quiz', drill: 'find1', key: 'D', need: 8, of: 10 })).toBe('8 of 10 right in find the 1');
  });
});

describe('term markup', () => {
  it('splits text into plain parts and terms', () => {
    expect(parseTerms('Change from [[the 1|one]] to [[the 4|four]].')).toEqual([
      { text: 'Change from ' },
      { text: 'the 1', term: 'one' },
      { text: ' to ' },
      { text: 'the 4', term: 'four' },
      { text: '.' },
    ]);
    expect(plainText('A [[bar|bar]] is four beats.')).toBe('A bar is four beats.');
    expect(parseTerms('No terms')).toEqual([{ text: 'No terms' }]);
  });
});

describe('demo timeline', () => {
  it('lays out bars with chord names and marks the 1', () => {
    const tl = loopTimeline(loopDemo('hear-1'));
    expect(tl.bars).toHaveLength(16);
    expect(tl.bars.slice(0, 4).map((b) => b.name)).toEqual(['D', 'A', 'Bm', 'G']);
    expect(tl.bars.slice(0, 4).map((b) => b.isOne)).toEqual([true, false, false, false]);
    expect(tl.seconds).toBe(48);
    expect(tl.captionStarts).toEqual([0, 4, 8, 12]);
    expect(captionAt(tl.captionStarts, 0)).toBe(0);
    expect(captionAt(tl.captionStarts, 5)).toBe(1);
    expect(captionAt(tl.captionStarts, 15)).toBe(3);
  });

  it('changes key between segments', () => {
    const tl = loopTimeline(loopDemo('numbers'));
    expect(tl.bars.slice(0, 4).map((b) => b.name)).toEqual(['G', 'C', 'D', 'G']);
    expect(tl.bars.slice(8, 12).map((b) => b.name)).toEqual(['D', 'G', 'A', 'D']);
  });

  it('shows capo shapes and what they sound like', () => {
    const b = loopTimeline(loopDemo('capo')).bars[1]!;
    expect(b.name).toBe('C');
    expect(b.sounds).toBe('D');
    expect(b.capo).toBe(2);
  });

  it('counts three beats a bar in a song in three', () => {
    const tl = loopTimeline(loopDemo('three'));
    expect(tl.beatsPerBar).toBe(3);
    expect(tl.seconds).toBeCloseTo((tl.bars.length * 3 * 60) / loopDemo('three').bpm, 5);
  });

  it('builds a warm-up demo for every pair', () => {
    for (const pair of WARMUP_PAIRS) {
      const tl = loopTimeline(warmupDemo(pair, 'G'));
      expect(tl.bars.length).toBe(8);
    }
    expect(warmupDemo(WARMUP_PAIRS[0]!, 'G').captions[0]).toContain('the 1 is G and the 4 is C');
    for (const c of TEMPO_CHANGES) expect(loopTimeline(warmupDemo(c, c.key)).bars.length).toBe(8);
  });
});

describe('course progress', () => {
  it('starts at lesson 1 with the basic tools open', () => {
    const s = courseState(new Set(), false);
    expect(s.next?.id).toBe('numbers');
    expect(s.openTools.map((t) => t.id)).toEqual(['tuner', 'timing', 'looper', 'along', 'set', 'chords', 'fretboard', 'tempo', 'keys', 'capo', 'progress']);
    expect(s.lockedTools).toHaveLength(4);
  });

  it('opens a tool when its lesson is done, and skips to the first lesson not done', () => {
    const s = courseState(new Set(['numbers', 'four-chords', 'hear-1', 'capo']), false);
    expect(s.next?.id).toBe('beat-1');
    expect(s.openTools.map((t) => t.id)).toContain('ear');
    expect(s.openTools.map((t) => t.id)).not.toContain('spontaneous');
  });

  it('opens a level once every earlier lesson is passed', () => {
    const one = levelLessons(1).map((l) => l.id);
    expect(courseState(new Set(one.slice(0, -1)), false).levelOpen(2)).toBe(false);
    const s = courseState(new Set(one), false);
    expect(s.levelOpen(2)).toBe(true);
    expect(s.levelOpen(3)).toBe(false);
    expect(s.currentLevel).toBe(2);
    expect(s.next?.id).toBe('eighths');
  });

  it('opens everything when the course is skipped or finished', () => {
    expect(courseState(new Set(), true).lockedTools).toHaveLength(0);
    const all = courseState(new Set(COURSE.map((l) => l.id)), false);
    expect(all.next).toBeNull();
    expect(all.lockedTools).toHaveLength(0);
  });

  it('reads finished lessons from the practice log', () => {
    const e = (kind: PracticeEntry['kind'], details: Record<string, unknown>): PracticeEntry => ({
      id: kind,
      kind,
      startedAt: '2026-12-13T20:00:00Z',
      seconds: 0,
      details,
      clientUpdatedAt: '2026-12-13T20:00:00Z',
      deletedAt: null,
      dirty: 0,
    });
    expect(Array.from(doneFromEntries([e('lesson', { course: 'hear-1' }), e('lesson', { lesson: 'fills' }), e('looper', { course: 'x' })]))).toEqual(['hear-1']);
  });
});

describe('session with a lesson', () => {
  const base: PlanSignals = { day: 0, fretAccuracy: null, earAccuracy: null, climb: { change: 'G-C', bpm: 60 }, looperMinutesByKey: {}, songKeys: [], weak: [] };
  it('is the lesson, then a tempo climb, the fretboard and a no-guitar drill', () => {
    const plan = planSessionWithLesson(15, base, { id: 'hear-1', minutes: 8 });
    expect(plan.map((s) => s.kind)).toEqual(['lesson', 'tempo', 'fretboard', 'keys']);
    expect(plan.reduce((a, s) => a + s.minutes, 0)).toBe(15);
  });
  it('adds the looper when there is time', () => {
    const plan = planSessionWithLesson(30, base, { id: 'hear-1', minutes: 8 });
    expect(plan.map((s) => s.kind)).toEqual(['lesson', 'tempo', 'fretboard', 'keys', 'looper']);
  });
  it('keeps at least six minutes of practice', () => {
    const plan = planSessionWithLesson(10, base, { id: 'hear-1', minutes: 8 });
    expect(plan.slice(1).reduce((a, s) => a + s.minutes, 0)).toBe(6);
  });
});
