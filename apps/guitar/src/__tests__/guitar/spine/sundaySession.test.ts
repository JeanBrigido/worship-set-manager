import { describe, expect, it } from 'vitest';
import {
  type Slot,
  afterPretest,
  attemptsFor,
  buildSlots,
  capoAnchor,
  keysLine,
  planMiss,
  pretestPlace,
  questionFor,
  readyRows,
  sameKey,
  teachIndex,
  todaysBest,
} from '@/components/guitar/spine/session/runner';
import { ATOMS, atomById } from '@/lib/guitar/spine/atoms';
import { PRETEST_ITEMS, emptySpine, newProgress } from '@/lib/guitar/spine/mastery';
import { pickQuestion, restrictKeys } from '@/lib/guitar/spine/picker';
import { seeded } from '@/lib/guitar/spine/session';
import { mulberry32 } from '@/lib/guitar/spine/templates';
import type { AtomProgress, SessionPart, SessionPlan } from '@/lib/guitar/spine/types';
import { pathSections, proofLine, proofList, reviewIn } from '@/lib/guitar/spine/view';
import { DAY, T0, atom } from './fixtures';

const capo = atomById('capo-math')!;

const newPart = (over: Partial<SessionPart> = {}): SessionPart => ({
  kind: 'new',
  title: 'New: Capo for any key',
  sub: '',
  minutes: 8,
  atoms: ['capo-math'],
  phone: true,
  items: 8,
  perAtom: { 'capo-math': 8 },
  ...over,
});

const plan = (parts: SessionPart[], guitar = true): SessionPlan => ({ date: '2026-03-02', minutes: 30, guitar, parts });

const slotsFor = (parts: SessionPart[], guitar = true) => buildSlots({ plan: plan(parts, guitar), atoms: ATOMS, data: emptySpine(T0), stage: null, rng: seeded('t') });

describe('the quick check', () => {
  it('opens a new part with 3 pretest slots, then the teach step and guided items', () => {
    const slots = slotsFor([newPart({ pretest: true })]);
    expect(slots.slice(0, PRETEST_ITEMS).every((s) => s.pretest && s.kind === 'item' && !s.guided)).toBe(true);
    expect(slots[PRETEST_ITEMS]!.kind).toBe('teach');
    expect(slots[PRETEST_ITEMS + 1]!.guided).toBe(true);
    expect(pretestPlace(slots, 1)).toEqual({ at: 2, of: 3 });
  });

  it('has no pretest slots without part.pretest', () => {
    expect(slotsFor([newPart()]).some((s) => s.pretest)).toBe(false);
  });

  it('a miss goes to the teach step', () => {
    const slots = slotsFor([newPart({ pretest: true })]);
    expect(afterPretest(slots, 0, [false])).toBe(teachIndex(slots, 0));
    expect(afterPretest(slots, 1, [true, false])).toBe(teachIndex(slots, 1));
  });

  it('a right answer moves to the next check question; all right skips teach and guided items', () => {
    const slots = slotsFor([newPart({ pretest: true })]);
    expect(afterPretest(slots, 0, [true])).toBe(1);
    const next = afterPretest(slots, 2, [true, true, true]);
    const s = slots[next]!;
    expect(s.kind).toBe('item');
    expect(s.guided || s.pretest).toBeFalsy();
    expect(s.mode).toBe('blocked');
  });

  it('all right with no practice items left moves on to the next part', () => {
    const guided = capo.teach.guided ?? 5;
    const slots = slotsFor([newPart({ pretest: true, perAtom: { 'capo-math': guided } }), { ...newPart(), kind: 'review', atoms: ['capo-math'], perAtom: { 'capo-math': 2 } }]);
    const next = afterPretest(slots, 2, [true, true, true]);
    expect(slots[next]!.part).toBe(1);
  });

  it('records pretest attempts as pretest, not guided, and a miss queues nothing', () => {
    const slots = slotsFor([newPart({ pretest: true })]);
    const q = questionFor(slots[0]!, { atoms: ATOMS, data: emptySpine(T0), recent: [], rng: seeded('q'), guitar: true, results: {} })!;
    const [a] = attemptsFor(slots[0]!, q, { correct: false, ms: 1200, picked: 'x' }, T0);
    expect(a!.pretest).toBe(true);
    expect(a!.guided).toBeUndefined();
    const miss = planMiss(slots[0]!, q, a!, { atoms: ATOMS, data: emptySpine(T0), guitar: true, rng: seeded('m'), now: T0 });
    expect(miss.extra).toEqual([]);
  });

  it('asks the first check question in the set song’s key', () => {
    const song = { songId: 's1', title: 'Cuán grande es Él', key: 'Bb', bpm: 72 };
    const slots = slotsFor([newPart({ pretest: true, song, keys: ['D', 'G', 'Bb', 'C'] })]);
    expect(slots[0]!.keys).toEqual(['Bb']);
    expect(slots[1]!.keys).toEqual(['D', 'G', 'Bb', 'C']);
    for (let i = 0; i < 10; i++) {
      const q = questionFor(slots[0]!, { atoms: ATOMS, data: emptySpine(T0), recent: [], rng: seeded(`k${i}`), guitar: true, results: {} })!;
      expect(q.params.key).toBe('Bb');
    }
  });

  it('a warm-up, loop or run part is one play slot, and none without the guitar', () => {
    const song = { songId: 's1', title: 'Song', key: 'G', bpm: 72, section: 'Chorus' };
    const parts: SessionPart[] = (['warmup', 'loop', 'run'] as const).map((kind) => ({ ...newPart(), kind, atoms: [], song }));
    expect(slotsFor(parts).map((s: Slot) => s.kind)).toEqual(['play', 'play', 'play']);
    expect(slotsFor(parts, false)).toEqual([]);
  });
});

describe('keys', () => {
  it('cuts the key dimension to the given keys, by sound', () => {
    expect(restrictKeys({ key: ['A', 'Bb', 'B', 'E', 'D', 'C'], shape: ['G'] }, ['D', 'G', 'A#', 'C']).key).toEqual(['Bb', 'D', 'C']);
  });

  it('keeps every key when none match, none are given, or there is no key', () => {
    const space = { key: ['A', 'E'], shape: ['G'] };
    expect(restrictKeys(space, ['F'])).toBe(space);
    expect(restrictKeys(space, [])).toBe(space);
    expect(restrictKeys({ n: [1, 2] }, ['G'])).toEqual({ n: [1, 2] });
  });

  it('pickQuestion asks only in this week’s keys when the atom has them', () => {
    const rng = mulberry32(3);
    for (let i = 0; i < 30; i++) {
      const q = pickQuestion({ atom: capo, recent: [], rng, mode: 'mixed', guitar: true, keys: ['D', 'G', 'Bb', 'C'] });
      expect(['D', 'Bb', 'C']).toContain(q.params.key);
    }
  });

  it('writes keys with flats and sharps for the screen, and compares them by sound', () => {
    expect(keysLine(['D', 'G', 'Bb', 'C'])).toBe('D, G, B♭, C');
    expect(sameKey('Bb', 'A#')).toBe(true);
    expect(sameKey('Em', 'G')).toBe(false);
  });
});

describe('capoAnchor', () => {
  const song = { songId: 's1', title: 'Cuán grande es Él', key: 'Bb', bpm: 72 };

  it('counts up from the main guitar’s shapes to the set key', () => {
    const a = capoAnchor(song, 'G')!;
    expect(a.line).toBe('Cuán grande es Él is in B♭. With G shapes:');
    expect(a.tiles.map((t) => t.name)).toEqual(['G', 'A♭', 'A', 'B♭']);
    expect(a.tiles.map((t) => t.sub)).toEqual(['shape', 'fret 1', 'fret 2', 'fret 3']);
    expect(a.capo).toBe(3);
  });

  it('uses the part’s own capo when it has one', () => {
    const a = capoAnchor({ ...song, capo: 8 }, 'G')!;
    expect(a.capo).toBe(8);
    expect(a.tiles[0]!.name).toBe('D');
    expect(a.tiles[a.tiles.length - 1]!.name).toBe('B♭');
  });

  it('spells with sharps in sharp keys and finds a capo when the shapes need none', () => {
    const b = capoAnchor({ ...song, key: 'B' }, 'G')!;
    expect(b.tiles.map((t) => t.name)).toEqual(['G', 'G♯', 'A', 'A♯', 'B']);
    const g = capoAnchor({ ...song, key: 'G' }, 'G')!;
    expect(g.capo).toBeGreaterThan(0);
  });
});

describe('the wrap-up', () => {
  const title = (id: string) => (id === 's1' ? 'Cuán grande es Él' : 'Noche de paz');

  it('picks a loop that reached Sunday’s tempo, with its ladder', () => {
    const best = todaysBest([{ songId: 's1', section: 'Chorus', bestBpm: 72, clean: true, reachedTarget: true, fromBpm: 60 }], [], title, [], 0.85);
    expect(best).toEqual({ title: 'Cuán grande es Él chorus, clean at 72', ladder: { from: 60, to: 72, steps: 4 } });
  });

  it('falls back to a passed run, then the biggest skill move', () => {
    expect(todaysBest([], [{ songId: 's2', onTime: 0.9, bpm: 60 }], title, [], 0.85)!.title).toBe('Noche de paz, all the way through at 60');
    const moved = [{ atomId: 'capo-math', title: 'Capo for any key', sub: 'Passed the quick check, skipped the lesson', state: 'practicing' as const }];
    expect(todaysBest([{ songId: 's1', bestBpm: null, clean: false, reachedTarget: false }], [], title, moved, 0.85)).toEqual({ title: 'Capo for any key', note: 'Passed the quick check, skipped the lesson' });
    expect(todaysBest([], [], title, [], 0.85)).toBeNull();
  });

  it('lists the songs with how ready they are', () => {
    const songs = [
      { title: 'Santo', songId: 'a', state: 'mastered' as const, sections: [] },
      { title: 'Cuán grande es Él', songId: 's1', state: 'ready' as const, sections: [] },
      { title: 'Noche de paz', songId: 's2', state: 'new' as const, sections: [{ name: 'Intro', state: 'new' }, { name: 'Verse', state: 'practicing' }, { name: 'Chorus', state: 'ready' }] },
      { title: 'Missing', songId: null, state: 'missing' as const, sections: [] },
    ];
    const before = new Map([['a', 'mastered' as const], ['s1', 'practicing' as const]]);
    expect(readyRows(songs, before).map((r) => r.sub)).toEqual(['Ready', 'Ready as of today', 'Intro and verse to go', 'Not in your songs yet']);
  });
});

describe('how a skill is proven', () => {
  const prog = (over: Partial<AtomProgress>): AtomProgress => ({ ...newProgress('x', T0), state: 'practicing', ...over });
  const guitar = atom('arp', { track: 'hands', guitar: true, rungs: [4, 7], spec: { accuracy: 0.9, bpm: 72, transfer: 'in a key you didn’t practise' } });
  const phone = atom('num', { rungs: [1, 2], spec: { accuracy: 0.9, medianMs: 3000, transfer: 'a key you haven’t practised' } });
  const ear = atom('hear', { track: 'ear', rungs: [5], spec: { accuracy: 0.85, transfer: 'a new sound' } });

  it('a guitar skill: tempo, days, the track that doesn’t stop, then the song', () => {
    const days = ['2026-02-27', '2026-02-28'];
    const list = proofList(guitar, prog({ bestBpm: 72, targetDays: days }), T0, ['Cuán grande es Él']);
    expect(list.map((c) => [c.id, c.status])).toEqual([
      ['tempo', 'done'],
      ['days', 'partial'],
      ['transfer', 'todo'],
      ['song', 'todo'],
    ]);
    expect(list[0]!.title).toBe('Clean at 72 BPM');
    expect(list[0]!.sub).toBe('Done Friday');
    expect(list[1]!.sub).toBe('2 of 3 days');
    expect(list[2]!.sub).toBe('In a key you didn’t practise');
    expect(list[3]!.sub).toBe('Cuán grande es Él, this Sunday');
    expect(list[3]!.toward).toBe('mastered');
    expect(proofLine(list, 'practicing')).toBe('Two of three checks left for Fluent');
  });

  it('days in a row ask for a gap or five in a row', () => {
    const list = proofList(guitar, prog({ targetDays: ['2026-02-28', '2026-03-01', '2026-03-02'] }), T0);
    expect(list.find((c) => c.id === 'days')!.sub).toBe('3 days in a row: one more after a gap, or 5 in a row');
  });

  it('a phone skill: accuracy and speed, days, without choices, the new context', () => {
    const list = proofList(phone, prog({ seen: 10, correct: 8, recentMs: [2000, 2000, 2000, 2000, 2000], productionPassed: true }), T0);
    expect(list.map((c) => c.id)).toEqual(['accuracy', 'days', 'production', 'transfer']);
    expect(list[0]!.title).toBe('Right 90% of the time, in under 3.0 s');
    expect(list[0]!.status).toBe('partial');
    expect(list[0]!.sub).toBe('80% so far, answers in 2.0 s');
    expect(list[2]!.title).toBe('Without choices');
    expect(list[2]!.status).toBe('done');
    expect(list[3]!.sub).toBe('A key you haven’t practised');
  });

  it('an ear skill is worded by ear, its top step when nothing is produced', () => {
    const list = proofList(ear, undefined, T0);
    expect(list[0]!.title).toBe('Hear it right 85% of the time');
    expect(list[2]!.title).toBe('By ear, at its top step');
    expect(list[2]!.sub).toBe('Step 5 of 7: hear it');
    expect(proofLine(list, 'new')).toBe('Four checks left for Fluent');
  });

  it('a Fluent skill lists the cold check toward Mastered', () => {
    const list = proofList(phone, prog({ state: 'fluent' }), T0);
    expect(list.filter((c) => c.status !== 'done').map((c) => c.id)).toEqual(['cold']);
    expect(proofLine(list, 'fluent')).toBe('One of five checks left for Mastered');
  });

  it('says when the next check comes', () => {
    expect(reviewIn({ dueAt: T0 + 28 * DAY }, T0)).toBe('in 4 weeks');
    expect(reviewIn({ dueAt: T0 + 5 * DAY }, T0)).toBe('in 5 days');
    expect(reviewIn({ dueAt: T0 + DAY }, T0)).toBe('tomorrow');
  });
});

describe('Path groups', () => {
  const row = (id: string) => ({ id, title: id, sub: '', state: 'new' as const, due: false });

  it('groups by atom.group in catalog order when the stage has groups', () => {
    const here = [
      atom('a', { group: 'Charts and leading' }),
      atom('b', { group: 'Keys and capo' }),
      atom('c', { group: 'Charts and leading', track: 'ear' }),
      atom('d', { track: 'hands' }),
    ];
    const secs = pathSections(here, here.map((a) => row(a.id)));
    expect(secs.map((s) => [s.name, s.rows.map((r) => r.id)])).toEqual([
      ['Charts and leading', ['a', 'c']],
      ['Keys and capo', ['b']],
      ['Hands', ['d']],
    ]);
  });

  it('groups by track when no atom has a group', () => {
    const here = [atom('h', { track: 'hands' }), atom('t', { track: 'theory' }), atom('e', { track: 'ear' })];
    expect(pathSections(here, here.map((a) => row(a.id))).map((s) => s.name)).toEqual(['Theory', 'Ear', 'Hands']);
  });
});
