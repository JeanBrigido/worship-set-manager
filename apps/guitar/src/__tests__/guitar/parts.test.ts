import { describe, expect, it } from 'vitest';
import { alongSong, defaultLengths } from '@/lib/guitar/along/along';
import {
  type PartTry,
  type SongPart,
  keyShift,
  nextRung,
  partState,
  partTab,
  partWindow,
  placesFor,
  rungsFor,
  songWindow,
  unsureNotes,
  whereText,
  withLeadIn,
  daysUntil,
  partNeed,
  sundayParts,
} from '@/lib/guitar/parts/parts';
import { noteMidi } from '@/lib/guitar/roads/roads';
import { tabSteps } from '@/lib/guitar/roads/tabGrade';
import { mergePartTries, mergeParts } from '@/lib/guitar/progressSync';
import { builtInSongs } from '@/lib/guitar/seeds';

const hymn = builtInSongs().find((s) => s.kind === 'song')!;
const song = alongSong(hymn)!;
const lengths = defaultLengths(song);

// G3 B3 D4 E4 on the G, B, B and high E strings: an original little lick in G.
const part: SongPart = {
  id: 'p1',
  songId: hymn.id,
  songTitle: hymn.title,
  kind: 'fill',
  name: 'Fill',
  at: 2,
  where: '',
  key: 'G',
  capo: 0,
  beatsPerBar: song.beatsPerBar,
  bars: 1,
  notes: [
    { beat: 0, beats: 1, midi: 55, string: 3 },
    { beat: 1, beats: 1, midi: 59, string: 4 },
    { beat: 2, beats: 1, midi: 62, string: 4 },
    { beat: 3, beats: 1, midi: 64, string: 5 },
  ],
  createdAt: 0,
  updatedAt: 0,
};

describe('a part as tab', () => {
  it('keeps each note on its string in the key it was written in', () => {
    expect(partTab(part, 'G', 0).notes.map((n) => `${n.string}:${n.fret}`)).toEqual(['3:0', '4:0', '4:3', '5:0']);
  });

  it('follows the song to another key the nearest way, and counts frets from a capo', () => {
    expect(keyShift('G', 'A')).toBe(2);
    expect(keyShift('G', 'E')).toBe(-3);
    const inA = partTab(part, 'A', 0);
    expect(inA.notes.map((n) => noteMidi(n))).toEqual([57, 61, 64, 66]);
    const capo2 = partTab(part, 'A', 2);
    expect(capo2.capo).toBeUndefined();
    expect(capo2.notes.map((n) => n.fret)).toEqual([0, 0, 3, 0]);
  });

  it('places the notes again when a string runs out of room', () => {
    const low = { ...part, notes: [{ beat: 0, beats: 1, midi: 40, string: 0 }] };
    const t = partTab(low, 'E', 0);
    expect(t.notes[0]).toMatchObject({ string: 0, fret: 0 });
    // A step down from E leaves the low E string: it is placed where it can sound, an octave up.
    expect(noteMidi(partTab(low, 'Eb', 0).notes[0]!)).toBeGreaterThanOrEqual(40);
  });

  it('sounds a capo’s notes higher when graded and played', () => {
    const t = { ...partTab(part, 'A', 2), capo: 2 };
    expect(tabSteps(t).map((s) => s.midi[0])).toEqual([57, 61, 64, 66]);
  });
});

describe('where on the neck', () => {
  it('lists every place a pitch sits', () => {
    expect(placesFor(64).map((p) => `${p.string}:${p.fret}`)).toEqual(['5:0', '4:5', '3:9', '2:14']);
  });

  it('asks about notes an open string could play as easily', () => {
    expect(unsureNotes(partTab(part, 'G', 0))).toEqual([0, 1, 3]);
    const fretted = {
      kind: 'tab' as const,
      beatsPerBar: 4 as const,
      bars: 1,
      notes: [
        { string: 4, fret: 5, beat: 0, beats: 1 },
        { string: 4, fret: 3, beat: 1, beats: 1 },
      ],
    };
    expect(unsureNotes(fretted)).toEqual([0]);
  });
});

describe('ready for Sunday', () => {
  const day = 86_400_000;
  const now = 100 * day;
  const t = (bpm: number, ago: number, clean: boolean, inSong = false): PartTry => ({
    at: now - ago * day,
    bpm,
    score: 6,
    of: 6,
    clean,
    inSong,
  });

  it('is ready once clean at tempo inside the song in the last 3 days', () => {
    expect(partState([t(90, 1, true, true)], 90, now).kind).toBe('ready');
    expect(partState([t(90, 4, true, true)], 90, now).kind).toBe('faded');
    expect(partState([t(90, 1, true)], 90, now).kind).toBe('song');
    expect(partState([t(84, 1, true), t(90, 0, false)], 90, now)).toEqual({ kind: 'close', best: 84 });
    expect(partState([t(84, 0, false)], 90, now).kind).toBe('new');
    expect(partState([t(84, 1, true, true)], 90, now).kind).toBe('close');
  });

  it('needs every note of a short part', () => {
    expect([4, 6, 7, 12].map(partNeed)).toEqual([4, 6, 6, 10]);
  });

  it('climbs six rungs to the song’s tempo', () => {
    expect(rungsFor(90)).toEqual([60, 66, 72, 78, 84, 90]);
    expect(rungsFor(60)).toEqual([40, 44, 48, 52, 56, 60]);
    expect(nextRung([], 90)).toBe(60);
    expect(nextRung([{ at: 1, bpm: 78, score: 6, of: 6, clean: true, inSong: false }], 90)).toBe(84);
    expect(nextRung([{ at: 1, bpm: 90, score: 6, of: 6, clean: true, inSong: false }], 90)).toBe(90);
  });
});

describe('the part in its song', () => {
  it('cuts the song’s chords around the part, with the bar before it as the lead-in', () => {
    const w = partWindow(part, song, lengths);
    const bpb = song.beatsPerBar;
    expect(w.start).toBe(2 * bpb);
    expect(w.lengths.reduce((a, b) => a + b, 0)).toBe(bpb);
    expect(w.chords[0]).toBe(song.chords[2]!.chord);
    expect(w.leadIn.lengths.reduce((a, b) => a + b, 0)).toBe(2 * bpb);
    expect(w.leadIn.chords[0]).toBe(song.chords[1]!.chord);
    expect(w.leadIn.lanes).toEqual([song.chords[1]!.numberText, song.chords[2]!.numberText]);
  });

  it('holds the first chord through a lead-in before the song starts', () => {
    const bpb = song.beatsPerBar;
    const w = songWindow(song, lengths, -bpb, 2 * bpb);
    expect(w.lengths).toEqual([bpb, bpb]);
    expect(w.chords[0]).toBe(song.chords[0]!.chord);
  });

  it('moves the notes a bar later for the lead-in', () => {
    const ex = withLeadIn(partTab(part, 'G', 0));
    expect(ex.bars).toBe(2);
    expect(ex.notes[0]!.beat).toBe(song.beatsPerBar);
  });

  it('names where a chord is', () => {
    expect(whereText(song, lengths, 0)).toMatch(/, bar 1$/);
  });
});

describe('syncing parts', () => {
  it('keeps the newer edit of each part, a delete included', () => {
    const a = { p1: { id: 'p1', updatedAt: 5, name: 'old' }, p2: { id: 'p2', updatedAt: 1 } };
    const b = { p1: { id: 'p1', updatedAt: 9, deleted: true }, p3: { id: 'p3', updatedAt: 2 } };
    expect(mergeParts(a, b)).toEqual({ p1: b.p1, p2: a.p2, p3: b.p3 });
  });

  it('keeps every go from both phones once', () => {
    const merged = mergePartTries({ p1: [{ at: 1 }, { at: 3 }] }, { p1: [{ at: 2 }, { at: 3 }], p2: [{ at: 4 }] }) as Record<
      string,
      Array<{ at: number }>
    >;
    expect(merged.p1!.map((t) => t.at)).toEqual([1, 2, 3]);
    expect(merged.p2!.map((t) => t.at)).toEqual([4]);
  });
});

describe('Sunday', () => {
  it('counts calendar days to a service date', () => {
    const sat = new Date(2026, 11, 19, 21, 30).getTime();
    expect(daysUntil('2026-12-20T00:00:00.000Z', sat)).toBe(1);
    expect(daysUntil('2026-12-20', new Date(2026, 11, 17, 8).getTime())).toBe(3);
    expect(daysUntil(null, sat)).toBeNull();
  });

  it('sums each set song’s parts', () => {
    const songs = [{ id: hymn.id, tempo: 90 }];
    const s = sundayParts(['a', 'b'], (r) => (r === 'a' ? songs[0]! : null), [part], {
      p1: [{ at: Date.now(), bpm: 90, score: 4, of: 4, clean: true, inSong: true }],
    });
    expect(s.total).toBe(1);
    expect(s.ready).toBe(1);
    expect(s.songs[1]!.song).toBeNull();
  });
});
