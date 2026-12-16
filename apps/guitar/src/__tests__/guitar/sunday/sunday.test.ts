import { describe, expect, it } from 'vitest';
import { addLoopPass, addSongRun, emptySundayStore } from '@/lib/guitar/sunday/record';
import { buildSunday, hardBarOf, leastReadySong, loopWindow, prettyLine, sectionBars, setSkills, tomorrowLine, windowChords } from '@/lib/guitar/sunday/sunday';
import type { SundayInput } from '@/lib/guitar/sunday/sunday';
import { DAY, NOW, plan, ref, song } from './fixtures';

const all = () => true;
const base = (over: Partial<SundayInput> = {}): SundayInput => ({
  sets: [plan([ref('Song a', 'v-a', 'D', 72)])],
  library: [song('a')],
  store: emptySundayStore(),
  records: {},
  now: NOW,
  lengthsFor: (s) => s.chords.map(() => s.beatsPerBar),
  hasAtom: all,
  ...over,
});
const pass = (songId: string, section: string, bpm: number, clean: boolean, at = NOW - DAY, slipBar?: number) => ({ songId, section, bpm, clean, at, slipBar });

describe('buildSunday: which set', () => {
  it('takes the first set whose date has not passed, and counts the days', () => {
    const past = plan([ref('Song a', 'v-a', 'D')], '2026-12-13T00:00:00.000Z', 'sm:old');
    const next = plan([ref('Song a', 'v-a', 'D')], '2026-12-20T00:00:00.000Z', 'sm:new');
    const set = buildSunday(base({ sets: [past, next] }))!;
    expect(set.id).toBe('sm:new');
    expect(set.daysAway).toBe(4);
    expect(buildSunday(base({ sets: [past] }))).toBeNull();
    expect(buildSunday(base({ sets: [] }))).toBeNull();
    expect(buildSunday(base({ sets: null }))).toBeNull();
  });
  it('a service today is still Sunday', () => {
    const today = plan([ref('Song a', 'v-a', 'D')], '2026-12-16T00:00:00.000Z');
    expect(buildSunday(base({ sets: [today] }))?.daysAway).toBe(0);
  });
});

describe('buildSunday: a song', () => {
  it('in the set key, at the set tempo, with a second-guitar part above the main capo', () => {
    const lib = [song('a', { key: 'A', capo: 2 })]; // G shapes
    const set = buildSunday(base({ library: lib, sets: [plan([ref('Song a', 'v-a', 'Bb', 66)])] }))!;
    const s = set.songs[0]!;
    expect(s).toMatchObject({ position: 1, songId: 'a', key: 'Bb', bpm: 66, time: '4/4', beatsPerBar: 4, main: { capo: 3, shapeKey: 'G' } });
    expect(s.part!.role).toBe('second');
    expect(s.part!.capo).toBeGreaterThanOrEqual(6);
    expect(s.part!.how).toMatch(/top three strings/);
    const verse = s.sections[0]!;
    expect(verse.numbers).toEqual(['1', '4', '1', '5']);
    expect(verse.sounds).toEqual(['Bb', 'Eb', 'Bb', 'F']);
    // Shapes are the part's: E shapes at capo 6.
    expect(verse.shapes).toEqual(s.part!.shapeKey === 'E' ? ['E', 'A', 'E', 'B'] : verse.shapes);
    expect(verse.lengths).toEqual([4, 4, 4, 4]);
    expect(set.keys).toEqual(['Bb']);
  });
  it('tempo: the set’s, else the song’s, else 76', () => {
    expect(buildSunday(base({ sets: [plan([ref('Song a', 'v-a', 'D', null)])] }))!.songs[0]!.bpm).toBe(72);
    expect(buildSunday(base({ library: [song('a', { tempo: null })], sets: [plan([ref('Song a', 'v-a', 'D', null)])] }))!.songs[0]!.bpm).toBe(76);
  });
  it('6/8 counts in three, like play along', () => {
    const s = buildSunday(base({ library: [song('a', { timeSignature: '6/8', key: 'C' })], sets: [plan([ref('Song a', 'v-a', 'C')])] }))!.songs[0]!;
    expect(s).toMatchObject({ time: '6/8', beatsPerBar: 3 });
    expect(s.line).toBe('C, in 6/8. New this week');
  });
  it('merges sections with the same name, keeping the first’s chords, in chart order', () => {
    const lib = [song('a', { sections: [['Intro', ['1']], ['Verse', ['1', '4']], ['Chorus', ['4', '5']], ['Verse', ['1', '4']], ['', ['6m']]] })];
    const s = buildSunday(base({ library: lib }))!.songs[0]!;
    expect(s.sections.map((x) => x.name)).toEqual(['Intro', 'Verse', 'Chorus', 'Section 5']);
    expect(s.sections[1]!.numbers).toEqual(['1', '4']);
  });
  it('a song not in the library is missing', () => {
    const set = buildSunday(base({ sets: [plan([ref('Song a', 'v-a', 'D'), ref('Nowhere', 'v-x', 'G')])] }))!;
    expect(set.songs[1]).toMatchObject({ state: 'missing', songId: null, line: 'Not in your library yet', part: null, sections: [] });
    expect(set.readyCount).toBe(0);
  });
});

describe('buildSunday: states and lines', () => {
  const at = (store = emptySundayStore(), over: Partial<SundayInput> = {}) => buildSunday(base({ store, ...over }))!.songs[0]!;

  it('new with nothing played', () => {
    const s = at();
    expect(s.state).toBe('new');
    expect(s.line).toBe('D. New this week');
  });
  it('practicing: the least ready section at its best of Sunday’s tempo', () => {
    let st = addLoopPass(emptySundayStore(), pass('a', 'Verse', 72, true));
    st = addLoopPass(st, pass('a', 'Chorus', 64, true));
    st = addLoopPass(st, pass('a', 'Chorus', 68, false));
    const s = at(st);
    expect(s.sections.map((x) => x.state)).toEqual(['ready', 'practicing']);
    expect(s.state).toBe('practicing');
    expect(s.line).toBe('D. Chorus at 64 of 72 BPM');
    expect(prettyLine('Bb. Chorus at 64 of 72 BPM')).toBe('B♭. Chorus at 64 of 72 BPM');
  });
  it('practicing without a clean pass yet', () => {
    const s = at(addLoopPass(emptySundayStore(), pass('a', 'Chorus', 60, false)));
    expect(s.line).toBe('D. Chorus, not clean yet');
  });
  it('ready: every section clean at tempo; mastered once a run at tempo lands', () => {
    let st = addLoopPass(emptySundayStore(), pass('a', 'Verse', 72, true));
    st = addLoopPass(st, pass('a', 'Chorus', 76, true));
    expect(at(st).state).toBe('ready');
    expect(at(st).line).toBe('D. Ready');
    expect(at(st, { library: [song('a', { timeSignature: '3/4', key: 'G' })], sets: [plan([ref('Song a', 'v-a', 'G', 72)])] }).line).toBe('G, in 3/4. Ready');
    const slow = addSongRun(st, { songId: 'a', bpm: 64, onTime: 0.95, at: NOW - DAY });
    expect(at(slow).state).toBe('ready');
    const old = addSongRun(st, { songId: 'a', bpm: 72, onTime: 0.95, at: NOW - 20 * DAY });
    expect(at(old).state).toBe('ready');
    const good = addSongRun(st, { songId: 'a', bpm: 72, onTime: 0.9, at: NOW - DAY });
    expect(at(good).state).toBe('mastered');
  });
  it('past play-along picks at tempo count: ready, mastered when recent', () => {
    const records = (at: number, picks: 0 | 1 | 2 | 3, bpm = 72) => ({ a: { best: { [bpm]: { picks, landed: 9, total: 10, at } }, lastBpm: bpm, at } });
    expect(at(undefined, { records: records(NOW - 60 * DAY, 2) }).state).toBe('ready');
    expect(at(undefined, { records: records(NOW - DAY, 3) }).state).toBe('mastered');
    expect(at(undefined, { records: records(NOW - DAY, 1) }).state).toBe('new');
    expect(at(undefined, { records: records(NOW - DAY, 3, 60) }).state).toBe('new');
  });
  it('the ready count and the least ready song', () => {
    const lib = [song('a'), song('b')];
    const st = ['Verse', 'Chorus'].reduce((s, sec) => addLoopPass(s, pass('a', sec, 80, true)), emptySundayStore());
    const set = buildSunday(base({ library: lib, store: st, sets: [plan([ref('Song a', 'v-a', 'D'), ref('Song b', 'v-b', 'G')])] }))!;
    expect(set.readyCount).toBe(1);
    expect(leastReadySong(set)?.songId).toBe('b');
    expect(tomorrowLine(set, st, NOW)).toBe('Song b, the verse.');
  });
});

describe('setSkills', () => {
  const s = (over: object = {}) => ({ key: 'D', time: '4/4', main: { capo: 0, shapeKey: 'D' }, part: null, bpmKnown: false, ...over });
  const second = { role: 'second' as const, capo: 7, shapeKey: 'G', how: '' };
  it('by capo, time, key and part', () => {
    expect(setSkills(null, s(), all)).toEqual(['numbers-g-d', 'hand-signals', 'hear-in-song']);
    expect(setSkills(null, s({ key: 'Bb', part: second, bpmKnown: true }), all)).toEqual([
      'capo-math',
      'numbers-all-keys',
      'register',
      'arpeggiate-chord',
      'dynamics',
      'hand-signals',
      'hear-in-song',
      'click-2-4',
    ]);
    expect(setSkills(null, s({ key: 'C', time: '6/8' }), all)).toContain('songs-in-three');
    expect(setSkills(null, s({ key: 'C' }), all)).toContain('numbers-a-e-c');
  });
  it('by what the chart asks for', () => {
    const outside = song('x', { sections: [['Verse', ['1', '2', '4']]] });
    expect(setSkills(outside, s(), all)).toContain('chords-outside');
    expect(setSkills(song('x', { sections: [['Verse', ['1', 'b7', '4']]] }), s(), all)).toContain('chords-outside');
    expect(setSkills(song('x', { sections: [['Verse', ['1', '4m', '1']]] }), s(), all)).toContain('chords-outside');
    expect(setSkills(song('x', { sections: [['Verse', ['1', '2m', '5', '6m']]] }), s(), all)).not.toContain('chords-outside');
    expect(setSkills(song('x', { sections: [['Chorus', ['1'], { repeat: 2 }]] }), s(), all)).toContain('chart-repeats');
    expect(setSkills(song('x', { sections: [['Chorus', ['1']], ['Chorus', ['1']]] }), s(), all)).toContain('chart-repeats');
    expect(setSkills(song('x', { sections: [['Verse', ['1']]] }), s(), all)).not.toContain('chart-repeats');
    expect(setSkills(song('x', { sections: [['Tag', ['4', '5']]] }), s(), all)).toContain('vamps-tags');
  });
  it('keeps only skills in the catalog', () => {
    expect(setSkills(null, s({ part: second }), (id) => id === 'register' || id === 'capo-math')).toEqual(['capo-math', 'register']);
  });
  it('the set’s skills are the union, in song order', () => {
    const set = buildSunday(base({ library: [song('a'), song('b', { key: 'Bb' })], sets: [plan([ref('Song a', 'v-a', 'D'), ref('Song b', 'v-b', 'Bb')])] }))!;
    expect(set.skills.indexOf('numbers-g-d')).toBeLessThan(set.skills.indexOf('numbers-all-keys'));
    expect(new Set(set.skills).size).toBe(set.skills.length);
  });
});

describe('bars', () => {
  it('groups chords into bars, a held chord in both', () => {
    expect(sectionBars([4, 4, 2, 2, 8], 4)).toEqual([[0], [1], [2, 3], [4], [4]]);
    expect(sectionBars([3, 6], 3)).toEqual([[0], [1], [1]]);
  });
  it('loops four bars: around the hard bar, else the busiest four, or a short section whole', () => {
    const lengths = Array.from({ length: 10 }, () => 4);
    expect(loopWindow({ lengths, hardBar: null }, 4)).toEqual({ from: 0, to: 4 });
    // Bars 5-8 change chord every two beats.
    expect(loopWindow({ lengths: [16, 2, 2, 2, 2, 2, 2, 2, 2, 8], hardBar: null }, 4)).toEqual({ from: 4, to: 8 });
    expect(loopWindow({ lengths, hardBar: 6 }, 4)).toEqual({ from: 4, to: 8 });
    expect(loopWindow({ lengths, hardBar: 9 }, 4)).toEqual({ from: 6, to: 10 });
    expect(loopWindow({ lengths: [4, 4, 4], hardBar: 1 }, 4)).toEqual({ from: 0, to: 3 });
  });
  it('clips chords to the window', () => {
    expect(windowChords([4, 8, 2, 2], 4, 2, 4)).toEqual({ index: [1, 2, 3], lengths: [4, 2, 2] });
    expect(windowChords([4, 4], 4, 1, 2)).toEqual({ index: [1], lengths: [4] });
  });
  it('the hard bar: the one that slipped most lately, none once clean at tempo', () => {
    const p = (bpm: number, clean: boolean, slipBar?: number, at = 0) => ({ at, bpm, clean, slipBar });
    expect(hardBarOf([p(64, false, 2, 1), p(64, false, 2, 2), p(64, false, 1, 3)], 72)).toBe(2);
    expect(hardBarOf([p(64, false, 2, 1), p(64, false, 1, 2)], 72)).toBe(1);
    expect(hardBarOf([p(64, false, 2, 1), p(72, true, undefined, 2)], 72)).toBeNull();
    expect(hardBarOf([p(64, false, 2, 1), p(64, true, undefined, 2)], 72)).toBe(2);
    expect(hardBarOf([], 72)).toBeNull();
  });
  it('the section’s hard bar comes from its passes', () => {
    const st = addLoopPass(emptySundayStore(), pass('a', 'Chorus', 64, false, NOW - DAY, 3));
    expect(buildSunday(base({ store: st }))!.songs[0]!.sections[1]!.hardBar).toBe(3);
  });
});
