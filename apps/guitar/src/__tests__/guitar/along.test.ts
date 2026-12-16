import { describe, expect, it, beforeEach } from 'vitest';
import {
  alongSong,
  barsFor,
  bestOf,
  changeIndexes,
  chordStarts,
  lengthLabel,
  loadRecords,
  nextLength,
  nextPickAt,
  picksFor,
  playOrder,
  sectionLabel,
  writtenIndex,
  recordPlay,
  saveBars,
  slipLine,
  songPosition,
  startBpm,
  summarizeAlong,
  type ChangeHeard,
} from '@/lib/guitar/along/along';
import { builtInSong } from '@/lib/guitar/seeds';

const vision = builtInSong('seed-be-thou-my-vision')!;
const loop = builtInSong('seed-progression-everyday')!;

describe('alongSong', () => {
  it('reads a hymn’s chords in order, with their words', () => {
    const s = alongSong(vision)!;
    expect(s.beatsPerBar).toBe(3);
    expect(s.tempo).toBe(92);
    expect(s.chords.slice(0, 5).map((c) => c.name)).toEqual(['D', 'G', 'D', 'G', 'A']);
    expect(s.chords.slice(0, 5).map((c) => c.numberText)).toEqual(['1', '4', '1', '4', '5']);
    const c = s.chords[1]!;
    expect(s.lines[c.section]![c.line]![c.segment]!.lyric).toBe('vi');
  });

  it('plays a progression round to at least 16 bars, with no bars to set', () => {
    const s = alongSong(loop)!;
    expect(s.chords.length).toBeGreaterThanOrEqual(16);
    expect(barsFor(s).set).toBe(true);
  });

  it('only counts real changes', () => {
    const s = alongSong(vision)!;
    const idx = changeIndexes(s);
    expect(idx[0]).toBe(1);
    for (const i of idx) expect(s.chords[i]!.name).not.toBe(s.chords[i - 1]!.name);
  });
});

describe('bars', () => {
  it('cycles a chord through the lengths a tap gives', () => {
    expect([4, 8, 2].map((b) => nextLength(b, 4))).toEqual([8, 2, 4]);
    expect([3, 6, 2, 1].map((b) => nextLength(b, 3))).toEqual([6, 2, 1, 3]);
    expect(lengthLabel(2, 4)).toBe('half');
    expect(lengthLabel(2, 3)).toBe('2 beats');
    expect(lengthLabel(8, 4)).toBe('2 bars');
  });

  it('finds where a beat falls, changes mid-bar included', () => {
    const lengths = [3, 2, 1, 3, 6];
    expect(chordStarts(lengths)).toEqual([0, 3, 5, 6, 9]);
    expect(songPosition(4, lengths, 3)).toMatchObject({ chord: 1, beatInChord: 1, beat: 1, change: false });
    expect(songPosition(5, lengths, 3)).toMatchObject({ chord: 2, beatInChord: 0, beat: 2, change: true });
    expect(songPosition(14, lengths, 3)).toMatchObject({ chord: 4, beatInChord: 5, beat: 2 });
  });

  beforeEach(() => localStorage.clear());

  it('keeps bars set for a song until its chart changes', () => {
    const s = alongSong(vision)!;
    expect(barsFor(s).set).toBe(false);
    const lengths = s.chords.map((_, i) => (i === 1 || i === 2 ? (i === 1 ? 2 : 1) : 3));
    saveBars(s, lengths);
    expect(barsFor(s)).toEqual({ lengths, set: true });
    expect(barsFor({ ...s, sig: s.sig + ' 5' }).set).toBe(false);
  });
});

describe('picks', () => {
  it('gives picks at 70, 85 and 95 in 100', () => {
    expect([picksFor(23, 34), picksFor(24, 34), picksFor(29, 34), picksFor(33, 34), picksFor(0, 0)]).toEqual([0, 1, 2, 3, 0]);
    expect(nextPickAt(34, 2)).toBe(33);
    expect(nextPickAt(20, 2)).toBe(19);
    expect(nextPickAt(20, 3)).toBeNull();
  });

  it('starts a little under the song’s tempo, on a rung', () => {
    expect(startBpm(92)).toBe(80);
    expect(startBpm(72)).toBe(60);
    expect(startBpm(40)).toBe(40);
  });

  it('remembers the best at each tempo', () => {
    localStorage.clear();
    expect(recordPlay('x', 80, { picks: 2, landed: 29, total: 34, at: 1 })).toBe(-1);
    expect(recordPlay('x', 80, { picks: 1, landed: 25, total: 34, at: 2 })).toBe(2);
    expect(recordPlay('x', 84, { picks: 2, landed: 30, total: 34, at: 3 })).toBe(-1);
    const r = loadRecords().x!;
    expect(r.best['80']!.picks).toBe(2);
    expect(r.lastBpm).toBe(84);
    expect(bestOf(r)).toMatchObject({ bpm: 84 });
  });
});

describe('summarizeAlong', () => {
  it('counts landed changes, the best streak and the slip that repeats', () => {
    const s = alongSong(vision)!;
    const idx = changeIndexes(s);
    const intoA = idx.filter((i) => s.chords[i]!.name === 'A' && s.chords[i - 1]!.name === 'D');
    const heard: ChangeHeard[] = idx.map((i) => ({ index: i, kind: intoA.includes(i) ? 'late' : 'ok', offsetMs: 0 }));
    const sum = summarizeAlong(s, heard);
    expect(sum.total).toBe(idx.length);
    expect(sum.landed).toBe(idx.length - intoA.length);
    if (intoA.length > 1) {
      expect(sum.slip).toMatchObject({ kind: 'late', count: intoA.length });
      expect(slipLine(sum.slip!)).toBe(`D to A, late ${intoA.length === 2 ? 'twice' : `${intoA.length} times`}.`);
    }
    expect(sum.bestStreak).toBeGreaterThan(0);
  });
});

describe('repeats', () => {
  // The hymn as an intro, then its verse marked "x2".
  const verse = vision.chart.sections[0]!;
  const intro = { name: 'Intro', lines: [{ segments: verse.lines[0]!.segments.filter((g) => g.chord).slice(0, 2).map((g) => ({ ...g, lyric: '' })) }] };
  const twice = { ...vision, chart: { ...vision.chart, sections: [intro, { ...verse, repeat: 2 }] } };
  const s = alongSong(twice)!;
  const lengths = s.chords.map((_, i) => (i === 0 ? 6 : 3));
  const first = s.chords.filter((c) => c.section === 0).length;
  const second = s.chords.filter((c) => c.section === 1).length;

  it('plays a section marked x2 twice before the next one', () => {
    const p = playOrder(s, lengths);
    expect(p.song.chords).toHaveLength(s.chords.length + second);
    const sections = p.song.chords.map((c) => c.section);
    expect(sections.slice(first, first + 2 * second).every((x) => x === 1)).toBe(true);
    expect(p.song.chords.slice(first, first + second).map((c) => c.name)).toEqual(p.song.chords.slice(first + second, first + 2 * second).map((c) => c.name));
  });

  it('keeps bars set on the written chords, and maps back to them', () => {
    const p = playOrder(s, lengths);
    expect(p.lengths[0]).toBe(6);
    expect(p.lengths).toHaveLength(p.song.chords.length);
    expect(writtenIndex(p.song, first + second)).toBe(first);
    expect(p.song.sig).toBe(s.sig);
  });

  it('says which time round it is', () => {
    const p = playOrder(s, lengths);
    const name = s.sections[1]!;
    expect(second).toBeGreaterThan(4);
    expect(sectionLabel(p.song, first)).toBe(`${name}, 1st time`);
    expect(sectionLabel(p.song, first + second)).toBe(`${name}, 2nd time`);
    expect(sectionLabel(p.song, 0)).toBe('Intro');
  });

  it('leaves a song with no repeats as it is', () => {
    const plain = alongSong(vision)!;
    const p = playOrder(plain, plain.chords.map(() => 3));
    expect(p.song).toBe(plain);
    expect(writtenIndex(p.song, 4)).toBe(4);
  });

  it('never repeats a progression’s sections', () => {
    expect(alongSong(loop)!.repeats.every((n) => n === 1)).toBe(true);
  });
});
