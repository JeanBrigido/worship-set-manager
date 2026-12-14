import { parseKey, parseNumber } from '@wsm/theory';
import { describe, expect, it } from 'vitest';
import { COURSE, TOOLS, courseLesson, lessonNumber, parseTerms, plainText } from '@/lib/guitar/course/course';
import { captionAt, loopTimeline, warmupDemo } from '@/lib/guitar/course/demo';
import { GLOSSARY } from '@/lib/guitar/course/glossary';
import { courseState, doneFromEntries } from '@/lib/guitar/course/progress';
import { lessonById } from '@/lib/guitar/lessons';
import { type PlanSignals, WARMUP_PAIRS, planSessionWithLesson } from '@/lib/guitar/practice/plan';
import { builtInSong } from '@/lib/guitar/seeds';
import type { PracticeEntry } from '@/lib/guitar/types';

const texts = (l: (typeof COURSE)[number]) => [l.why, l.gotIt, ...l.demo.captions];

describe('Start here course content', () => {
  it('has ten lessons with unique ids in part order', () => {
    expect(COURSE).toHaveLength(10);
    expect(new Set(COURSE.map((l) => l.id)).size).toBe(10);
    const parts = COURSE.map((l) => l.part);
    expect([...parts].sort()).toEqual(parts);
  });

  it.each(COURSE.map((l) => [l.id, l] as const))('%s: every tap-to-explain term has an entry', (_id, l) => {
    for (const t of texts(l)) {
      for (const p of parseTerms(t)) if (p.term) expect(GLOSSARY[p.term], `${p.term} in ${l.id}`).toBeDefined();
    }
  });

  it.each(COURSE.map((l) => [l.id, l] as const))('%s: the demo plays', (_id, l) => {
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
    } else {
      const lesson = lessonById(l.demo.lesson);
      expect(lesson, l.demo.lesson).toBeDefined();
      expect(lesson!.build(parseKey(l.demo.key)!).parts[l.demo.part]?.steps.length).toBeGreaterThan(0);
    }
  });

  it('links each try-it to a page that exists', () => {
    const pages = ['/guitar/looper', '/guitar/ear', '/guitar/songs', '/guitar/song', '/guitar/spontaneous', '/guitar/lesson'];
    for (const l of COURSE) {
      const [path, query] = l.tryIt.href.split('?');
      expect(pages, l.tryIt.href).toContain(path);
      const id = new URLSearchParams(query).get('id');
      if (path === '/guitar/lesson') expect(lessonById(id!)).toBeDefined();
      if (path === '/guitar/song') expect(builtInSong(id!), id!).toBeDefined();
    }
  });

  it('opens each locked tool from a real lesson, one tool per lesson', () => {
    const openers = TOOLS.filter((t) => t.opensWith).map((t) => t.opensWith!);
    expect(new Set(openers).size).toBe(openers.length);
    for (const id of openers) expect(courseLesson(id)?.unlocks).toBeDefined();
    for (const l of COURSE.filter((x) => x.unlocks)) expect(openers).toContain(l.id);
  });

  it('numbers lessons from 1', () => {
    expect(lessonNumber('numbers')).toBe(1);
    expect(lessonNumber('hear-1')).toBe(3);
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
  const hear1 = courseLesson('hear-1')!.demo;
  it('lays out bars with chord names and marks the 1', () => {
    if (hear1.kind !== 'loop') throw new Error('expected a loop demo');
    const tl = loopTimeline(hear1);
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
    const d = courseLesson('numbers')!.demo;
    if (d.kind !== 'loop') throw new Error('expected a loop demo');
    const tl = loopTimeline(d);
    expect(tl.bars.slice(0, 4).map((b) => b.name)).toEqual(['G', 'C', 'D', 'G']);
    expect(tl.bars.slice(8, 12).map((b) => b.name)).toEqual(['D', 'G', 'A', 'D']);
  });

  it('shows capo shapes and what they sound like', () => {
    const d = courseLesson('capo')!.demo;
    if (d.kind !== 'loop') throw new Error('expected a loop demo');
    const b = loopTimeline(d).bars[1]!;
    expect(b.name).toBe('C');
    expect(b.sounds).toBe('D');
    expect(b.capo).toBe(2);
  });

  it('builds a warm-up demo for every pair', () => {
    for (const pair of WARMUP_PAIRS) {
      const tl = loopTimeline(warmupDemo(pair, 'G'));
      expect(tl.bars.length).toBe(8);
    }
    expect(warmupDemo(WARMUP_PAIRS[0]!, 'G').captions[0]).toContain('the 1 is G and the 4 is C');
  });
});

describe('course progress', () => {
  it('starts at lesson 1 with the basic tools open', () => {
    const s = courseState(new Set(), false);
    expect(s.next?.id).toBe('numbers');
    expect(s.openTools.map((t) => t.id)).toEqual(['looper', 'chords', 'fretboard', 'progress']);
    expect(s.lockedTools).toHaveLength(4);
  });

  it('opens a tool when its lesson is done, and skips to the first lesson not done', () => {
    const s = courseState(new Set(['numbers', 'four-chords', 'hear-1', 'capo']), false);
    expect(s.next?.id).toBe('beat-1');
    expect(s.openTools.map((t) => t.id)).toContain('ear');
    expect(s.openTools.map((t) => t.id)).not.toContain('spontaneous');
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
  const base: PlanSignals = { day: 0, fretAccuracy: null, earAccuracy: null, warmupReps: {}, looperMinutesByKey: {}, songKeys: [] };
  it('is the lesson, then a warm-up and the looper', () => {
    const plan = planSessionWithLesson(15, base, { id: 'hear-1', minutes: 8 });
    expect(plan.map((s) => s.kind)).toEqual(['lesson', 'warmup', 'looper']);
    expect(plan.reduce((a, s) => a + s.minutes, 0)).toBe(15);
  });
  it('keeps at least six minutes of practice', () => {
    const plan = planSessionWithLesson(10, base, { id: 'hear-1', minutes: 8 });
    expect(plan.slice(1).reduce((a, s) => a + s.minutes, 0)).toBe(6);
  });
});
