import { describe, expect, it } from 'vitest';
import { emptySpine, newProgress } from '@/lib/guitar/spine/mastery';
import { planSession } from '@/lib/guitar/spine/session';
import type { AtomProgress, SessionPlan, SpineData, StoredState } from '@/lib/guitar/spine/types';
import { QUICK_CHECK_SUB, guitarMinutes, planSunday, runSong } from '@/lib/guitar/sunday/plan';
import { addLoopPass, emptySundayStore } from '@/lib/guitar/sunday/record';
import { buildSunday } from '@/lib/guitar/sunday/sunday';
import type { SundaySet } from '@/lib/guitar/sunday/types';
import { ATOMS, STAGES } from '../spine/fixtures';
import { DAY, NOW, plan, ref, song } from './fixtures';

const total = (p: SessionPlan) => p.parts.reduce((s, x) => s + x.minutes, 0);
const kinds = (p: SessionPlan) => p.parts.map((x) => x.kind);

function makeSet(store = emptySundayStore(), skills?: string[]): SundaySet {
  const set = buildSunday({
    sets: [plan([ref('Song a', 'v-a', 'D', 72), ref('Song b', 'v-b', 'Bb', 66), ref('Not here', 'v-x', 'G')])],
    library: [song('a'), song('b', { key: 'Bb', capo: 3 })],
    store,
    records: {},
    now: NOW,
    lengthsFor: (s) => s.chords.map(() => s.beatsPerBar),
    hasAtom: () => true,
  })!;
  return skills ? { ...set, skills } : set;
}

const prog = (id: string, state: StoredState, over: Partial<AtomProgress> = {}): AtomProgress => ({
  ...newProgress(id, NOW),
  state,
  introducedAt: NOW - 30 * DAY,
  lastPracticedAt: NOW - 3 * DAY,
  halfLifeDays: 1,
  dueAt: NOW - DAY,
  ...over,
});
function spine(...ps: AtomProgress[]): SpineData {
  const d = emptySpine(NOW - 60 * DAY);
  d.placedAt = NOW - 60 * DAY;
  for (const p of ps) d.atoms[p.id] = p;
  return d;
}
const input = (over: { minutes?: number; guitar?: boolean; set?: SundaySet | null; data?: SpineData } = {}) => ({
  data: over.data ?? spine(),
  atoms: ATOMS,
  stages: STAGES,
  now: NOW,
  minutes: over.minutes ?? 30,
  guitar: over.guitar ?? true,
  set: over.set === undefined ? makeSet() : over.set,
});

describe('planSunday on a guitar day', () => {
  it('warm-up, loop, new, run, in that order, close to the minutes', () => {
    const p = planSunday(input());
    expect(kinds(p)).toEqual(['warmup', 'loop', 'new', 'run']);
    expect(total(p)).toBeLessThanOrEqual(30);
    expect(total(p)).toBeGreaterThanOrEqual(27);
    expect(p.guitar).toBe(true);
    for (const part of p.parts.filter((x) => x.kind === 'warmup' || x.kind === 'loop' || x.kind === 'run')) expect(part.phone).toBe(false);
  });
  it('titles and subs like the mock', () => {
    const p = planSunday(input());
    const [warm, loop, fresh, run] = p.parts;
    expect(warm!.title).toBe('Warm-up: this week’s changes');
    // Song a in D: the part sits at capo 7 with G shapes; 70% of 72 is 50.
    expect(warm!.sub).toBe('G, C, D at capo 7, 50 BPM');
    expect(warm!.song).toMatchObject({ songId: 'a', bpm: 50, chords: ['G', 'C', 'D'], capo: 7 });
    expect(loop!.title).toBe('Loop: Song a');
    expect(loop!.sub).toBe('Verse bars 1 to 4, up to 72');
    expect(loop!.song).toMatchObject({ songId: 'a', section: 'Verse', bpm: 72, key: 'D' });
    expect(fresh!.sub).toBe(QUICK_CHECK_SUB);
    expect(fresh!.pretest).toBe(true);
    expect(fresh!.keys).toEqual(['D', 'Bb', 'G']);
    expect(run!.title).toMatch(/^Run: Song /);
    expect(run!.sub).toBe('Whole song with the track');
  });
  it('the loop goes to the hard bar’s four bars', () => {
    const long = buildSunday({
      sets: [plan([ref('Song a', 'v-a', 'D', 72)])],
      library: [song('a', { sections: [['Chorus', ['1', '4', '1', '5', '6m', '4', '1', '5']]] })],
      store: addLoopPass(emptySundayStore(), { songId: 'a', section: 'Chorus', bpm: 64, clean: false, slipBar: 6, at: NOW - DAY }),
      records: {},
      now: NOW,
      lengthsFor: (s) => s.chords.map(() => s.beatsPerBar),
      hasAtom: () => true,
    })!;
    expect(planSunday(input({ set: long })).parts[1]!.sub).toBe('Chorus bars 5 to 8, up to 72');
  });
  it('prefers a new skill this week’s songs use', () => {
    const plain = planSunday(input({ set: makeSet(undefined, []) }));
    expect(plain.parts.find((x) => x.kind === 'new')!.atoms).toEqual(['t1']);
    const p = planSunday(input({ set: makeSet(undefined, ['e1']) }));
    const fresh = p.parts.find((x) => x.kind === 'new')!;
    expect(fresh.atoms).toEqual(['e1']);
    expect(fresh.title).toBe('New: Hear the 1');
  });
  it('drops the warm-up at 20 minutes, grows at 40', () => {
    const short = planSunday(input({ minutes: 20 }));
    expect(kinds(short)).toEqual(['loop', 'new', 'run']);
    expect(total(short)).toBeLessThanOrEqual(20);
    const long = planSunday(input({ minutes: 40 }));
    expect(kinds(long)[0]).toBe('warmup');
    expect(total(long)).toBeLessThanOrEqual(40);
    expect(total(long)).toBeGreaterThanOrEqual(37);
  });
  it('reviews come last and stay within 40% of the session', () => {
    const data = spine(...['t1', 't2', 'e1', 'e2'].map((id) => prog(id, 'practicing')), prog('r1', 'fluent'), prog('h1', 'practicing'));
    for (const minutes of [20, 30, 40]) {
      const p = planSunday(input({ minutes, data }));
      const rev = p.parts.filter((x) => x.kind === 'review' || x.kind === 'cold');
      expect(rev.length).toBeGreaterThan(0);
      expect(p.parts[p.parts.length - 1]!.kind === 'review' || p.parts[p.parts.length - 1]!.kind === 'cold').toBe(true);
      expect(rev.reduce((s, x) => s + x.minutes, 0)).toBeLessThanOrEqual(Math.floor(minutes * 0.4));
      expect(total(p)).toBeLessThanOrEqual(minutes);
      const r = p.parts.find((x) => x.kind === 'review')!;
      expect(r.title).toBe(`Reviews, ${r.atoms.length} due`);
      expect(r.items).toBe(Object.values(r.perAtom!).reduce((a, b) => a + b, 0));
    }
  });
  it('counts the minutes on the guitar', () => {
    const p = planSunday(input());
    expect(guitarMinutes(p)).toBe(p.parts.filter((x) => !x.phone).reduce((s, x) => s + x.minutes, 0));
  });
});

describe('the song to run', () => {
  it('the most nearly ready song not yet mastered', () => {
    let st = emptySundayStore();
    for (const sec of ['Verse', 'Chorus']) st = addLoopPass(st, { songId: 'b', section: sec, bpm: 66, clean: true, at: NOW - DAY });
    expect(runSong(makeSet(st))?.songId).toBe('b');
    expect(runSong(makeSet())?.songId).toBe('a');
    expect(runSong(null)).toBeNull();
  });
});

describe('planSunday falls back to the spine', () => {
  it('on a phone day: the spine’s plan, the new part with a quick check and the set keys', () => {
    const p = planSunday(input({ guitar: false }));
    const base = planSession({ ...input({ guitar: false }) });
    expect(kinds(p)).toEqual(kinds(base));
    const fresh = p.parts.find((x) => x.kind === 'new')!;
    expect(fresh).toMatchObject({ pretest: true, keys: ['D', 'Bb', 'G'], sub: QUICK_CHECK_SUB });
    expect(p.dropped).toBe(base.dropped);
  });
  it('without a set, or with no song to play', () => {
    const none = planSunday(input({ set: null }));
    expect(kinds(none)).toEqual(kinds(planSession(input())));
    expect(none.parts.find((x) => x.kind === 'new')).toMatchObject({ pretest: true });
    expect(none.parts.find((x) => x.kind === 'new')!.keys).toBeUndefined();
    const missing = { ...makeSet(), songs: makeSet().songs.filter((s) => !s.songId) };
    expect(kinds(planSunday(input({ set: missing })))).not.toContain('loop');
  });
});
